import { app, session, webContents, type Session, type WebContents } from 'electron';
import type { GeoSpoofPayload, ProxyNode } from '../src/core/types';
import { formatElectronProxy } from '../src/core/rotator';

export interface PaneSessionInput {
  partition: string;
  userAgent?: string;
  proxy?: ProxyNode | null;
  geo?: GeoSpoofPayload | null;
}

interface ProxyCreds {
  username: string;
  password: string;
}

const sessionGeoMap = new WeakMap<Session, GeoSpoofPayload>();
const sessionProxyCreds = new WeakMap<Session, ProxyCreds>();
const sessionLocaleMap = new WeakMap<Session, string>();
const sessionProxyActive = new WeakSet<Session>();
const configuredSessions = new WeakSet<Session>();
const attachedDebuggerContents = new WeakSet<WebContents>();

function ensureSessionHooks(ses: Session): void {
  if (configuredSessions.has(ses)) return;
  configuredSessions.add(ses);

  ses.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === 'geolocation') {
      const geo = sessionGeoMap.get(ses);
      callback(Boolean(geo?.enabled));
      return;
    }
    if (permission === 'media' || permission === 'fullscreen' || permission === 'pointerLock') {
      callback(true);
      return;
    }
    callback(false);
  });

  ses.setPermissionCheckHandler((_webContents, permission) => {
    if (permission === 'geolocation') {
      return Boolean(sessionGeoMap.get(ses)?.enabled);
    }
    return false;
  });

  ses.webRequest.onBeforeSendHeaders((details, callback) => {
    const locale = sessionLocaleMap.get(ses);
    if (locale) {
      details.requestHeaders['Accept-Language'] = `${locale},en;q=0.8`;
    }
    callback({ requestHeaders: details.requestHeaders });
  });
}

async function applyCdpOverrides(contents: WebContents, geo: GeoSpoofPayload | undefined): Promise<void> {
  if (contents.isDestroyed()) return;

  if (!geo || !geo.enabled) {
    if (attachedDebuggerContents.has(contents)) {
      try {
        await contents.debugger.sendCommand('Emulation.clearGeolocationOverride');
      } catch {
        // Ignore if page navigated or debugger detached
      }
    }
    return;
  }

  if (!attachedDebuggerContents.has(contents)) {
    try {
      contents.debugger.attach('1.3');
      attachedDebuggerContents.add(contents);
      contents.once('destroyed', () => {
        attachedDebuggerContents.delete(contents);
      });
      contents.debugger.on('detach', () => {
        attachedDebuggerContents.delete(contents);
      });
    } catch {
      // Debugger might already be attached by DevTools; webviewPreload fallback handles it.
      return;
    }
  }

  try {
    await contents.debugger.sendCommand('Emulation.setGeolocationOverride', {
      latitude: geo.lat,
      longitude: geo.lng,
      accuracy: Math.max(1, geo.accuracyMeters || 25),
    });
  } catch {
    // Ignore transient navigation errors
  }

  if (geo.timezone) {
    try {
      await contents.debugger.sendCommand('Emulation.setTimezoneOverride', {
        timezoneId: geo.timezone,
      });
    } catch {
      // Invalid or unsupported timezone ID
    }
  }
}

export function getGeoForSession(ses: Session): GeoSpoofPayload | null {
  return sessionGeoMap.get(ses) ?? null;
}

export function attachWebviewSessionSync(contents: WebContents): void {
  const ses = contents.session;
  ensureSessionHooks(ses);

  const syncNow = () => {
    const geo = sessionGeoMap.get(ses);
    void applyCdpOverrides(contents, geo);
    if (!contents.isDestroyed()) {
      contents.setWebRTCIPHandlingPolicy(
        sessionProxyActive.has(ses) ? 'disable_non_proxied_udp' : 'default'
      );
      contents.send('geo:update', geo ?? null);
    }
  };

  contents.on('did-finish-load', syncNow);
  contents.on('dom-ready', syncNow);
  syncNow();
}

export async function applyPaneSession(input: PaneSessionInput): Promise<{ ok: boolean; proxyRules: string }> {
  const ses = session.fromPartition(input.partition);
  ensureSessionHooks(ses);

  if (typeof input.userAgent === 'string') {
    if (input.userAgent.trim()) {
      ses.setUserAgent(input.userAgent.trim());
    } else {
      ses.setUserAgent(app.userAgentFallback);
    }
  }

  const formatted = formatElectronProxy(input.proxy);
  if (formatted.username && formatted.password) {
    sessionProxyCreds.set(ses, {
      username: formatted.username,
      password: formatted.password,
    });
  } else {
    sessionProxyCreds.delete(ses);
  }

  await ses.setProxy({
    proxyRules: formatted.proxyRules,
    proxyBypassRules: '<-loopback>',
  });

  // Mitigate WebRTC UDP IP leaks when routing a pane through a proxy
  const proxyActive = formatted.proxyRules !== 'direct://';
  if (proxyActive) {
    sessionProxyActive.add(ses);
  } else {
    sessionProxyActive.delete(ses);
  }

  if (input.geo) {
    sessionGeoMap.set(ses, input.geo);
    if (input.geo.enabled && input.geo.locale) {
      sessionLocaleMap.set(ses, input.geo.locale);
    } else {
      sessionLocaleMap.delete(ses);
    }
  } else {
    sessionGeoMap.delete(ses);
    sessionLocaleMap.delete(ses);
  }

  // Push live geo & WebRTC policy update to all webviews sharing this session
  for (const wc of webContents.getAllWebContents()) {
    if (!wc.isDestroyed() && wc.getType() === 'webview' && wc.session === ses) {
      wc.setWebRTCIPHandlingPolicy(proxyActive ? 'disable_non_proxied_udp' : 'default');
      void applyCdpOverrides(wc, input.geo ?? undefined);
      wc.send('geo:update', input.geo ?? null);
    }
  }

  return { ok: true, proxyRules: formatted.proxyRules };
}

export async function clearPaneStorage(partition: string): Promise<void> {
  const ses = session.fromPartition(partition);
  await ses.clearStorageData({
    storages: ['cookies', 'localstorage', 'indexdb', 'serviceworkers', 'cachestorage'],
  });
  await ses.clearCache();
}

export function registerProxyAuthHandler(): void {
  app.on('login', (event, wc, _request, authInfo, callback) => {
    if (!authInfo.isProxy) return;
    const creds = sessionProxyCreds.get(wc.session);
    if (creds) {
      event.preventDefault();
      callback(creds.username, creds.password);
    }
  });
}
