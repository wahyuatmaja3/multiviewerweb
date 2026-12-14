import type {
  AppConfigState,
  ExternalIpInfo,
  VpnBackend,
  VpnOperationResult,
  VpnProfile,
} from '../core/types';
import type { PaneSessionInput } from '../types/global';

const LOCAL_STORAGE_KEY = 'geopulse.multiviewer.state.v1';

export function isElectronEnv(): boolean {
  return typeof window !== 'undefined' && Boolean(window.multiviewerAPI);
}

export function getPlatformName(): string {
  if (window.multiviewerAPI) return window.multiviewerAPI.platform;
  return 'browser';
}

export async function getWebviewPreloadUrl(): Promise<string> {
  if (window.multiviewerAPI) {
    return window.multiviewerAPI.getWebviewPreloadUrl();
  }
  return '';
}

export async function applyPaneSession(input: PaneSessionInput): Promise<{ ok: boolean; proxyRules: string }> {
  if (window.multiviewerAPI) {
    return window.multiviewerAPI.applyPaneSession(input);
  }
  return { ok: true, proxyRules: 'direct:// (browser-preview)' };
}

export async function clearPaneStorage(partition: string): Promise<void> {
  if (window.multiviewerAPI) {
    await window.multiviewerAPI.clearPaneStorage(partition);
  }
}

export async function connectVpn(options: {
  backend: VpnBackend;
  profile: VpnProfile;
  previousProfile: VpnProfile | null;
  dryRun: boolean;
}): Promise<VpnOperationResult> {
  if (window.multiviewerAPI) {
    return window.multiviewerAPI.connectVpn(options);
  }
  return {
    ok: true,
    dryRun: true,
    command: `[Browser Preview] ${options.backend} -> ${options.profile.target}`,
    stdout: 'Simulated in browser preview mode',
    stderr: '',
    profileId: options.profile.id,
    timestamp: Date.now(),
  };
}

export async function disconnectVpn(options: {
  backend: VpnBackend;
  profile: VpnProfile | null;
  dryRun: boolean;
}): Promise<VpnOperationResult> {
  if (window.multiviewerAPI) {
    return window.multiviewerAPI.disconnectVpn(options);
  }
  return {
    ok: true,
    dryRun: true,
    command: `[Browser Preview] disconnect ${options.backend}`,
    stdout: 'Simulated disconnect',
    stderr: '',
    profileId: null,
    timestamp: Date.now(),
  };
}

export async function getExternalIp(): Promise<ExternalIpInfo> {
  if (window.multiviewerAPI) {
    return window.multiviewerAPI.getExternalIp();
  }
  try {
    const resp = await fetch('https://ipwho.is/');
    const data = (await resp.json()) as {
      ip?: string;
      country?: string;
      country_code?: string;
      city?: string;
      latitude?: number;
      longitude?: number;
      connection?: { isp?: string };
    };
    return {
      ip: data.ip || 'Unknown',
      country: data.country,
      countryCode: data.country_code,
      city: data.city,
      isp: data.connection?.isp,
      lat: data.latitude,
      lng: data.longitude,
      checkedAt: Date.now(),
    };
  } catch (err) {
    return {
      ip: 'Unavailable',
      checkedAt: Date.now(),
      error: err instanceof Error ? err.message : 'Lookup failed',
    };
  }
}

export async function loadAppState(): Promise<AppConfigState | null> {
  if (window.multiviewerAPI) {
    const state = await window.multiviewerAPI.loadAppState();
    if (state) return state;
  }
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AppConfigState) : null;
  } catch {
    return null;
  }
}

export async function saveAppState(state: AppConfigState): Promise<void> {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
  if (window.multiviewerAPI) {
    await window.multiviewerAPI.saveAppState(state);
  }
}

export async function openExternalUrl(url: string): Promise<void> {
  if (window.multiviewerAPI) {
    await window.multiviewerAPI.openExternalUrl(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}
