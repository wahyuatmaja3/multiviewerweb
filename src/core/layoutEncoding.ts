import type { AppConfigState, ProxyNode } from './types';

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(encoded: string): Uint8Array {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export interface ShareableLayout {
  v: 1;
  layoutMode: AppConfigState['layoutMode'];
  gridPreset: AppConfigState['gridPreset'];
  stagePaneId: string | null;
  stageRatio: number;
  panes: AppConfigState['panes'];
  waypoints: AppConfigState['waypoints'];
  proxies?: ProxyNode[];
}

function stripProxySecrets(proxies: ProxyNode[]): ProxyNode[] {
  return proxies.map((p) => ({
    ...p,
    username: undefined,
    password: undefined,
  }));
}

/**
 * Encodes current multiviewer layout into a compact Base64URL string
 * (inspired by Tiktok-Multiviewer & stream-multiview shareable links).
 */
export function encodeLayoutShareCode(
  state: AppConfigState,
  includeProxiesWithoutCredentials = true
): string {
  const payload: ShareableLayout = {
    v: 1,
    layoutMode: state.layoutMode,
    gridPreset: state.gridPreset,
    stagePaneId: state.stagePaneId,
    stageRatio: state.stageRatio,
    panes: state.panes,
    waypoints: state.waypoints,
    proxies: includeProxiesWithoutCredentials ? stripProxySecrets(state.proxies) : [],
  };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return toBase64Url(bytes);
}

/**
 * Decodes and validates a Base64URL share code or raw JSON layout export.
 */
export function decodeLayoutShareCode(rawInput: string): ShareableLayout {
  const trimmed = rawInput.trim();
  let jsonStr = trimmed;

  // Support full share URL like `multiviewer://layout?c=...` or `?layout=...`
  if (trimmed.includes('layout=')) {
    const match = trimmed.match(/[?&]layout=([A-Za-z0-9_-]+)/);
    if (match?.[1]) {
      jsonStr = new TextDecoder().decode(fromBase64Url(match[1]));
    }
  } else if (!trimmed.startsWith('{')) {
    jsonStr = new TextDecoder().decode(fromBase64Url(trimmed));
  }

  const parsed = JSON.parse(jsonStr) as Partial<ShareableLayout>;
  if (!parsed || !Array.isArray(parsed.panes)) {
    throw new Error('Invalid layout payload: missing panes array');
  }

  return {
    v: 1,
    layoutMode: parsed.layoutMode === 'stage' ? 'stage' : 'grid',
    gridPreset: parsed.gridPreset ?? 'auto',
    stagePaneId: parsed.stagePaneId ?? null,
    stageRatio: typeof parsed.stageRatio === 'number' ? parsed.stageRatio : 0.65,
    panes: parsed.panes,
    waypoints: Array.isArray(parsed.waypoints) ? parsed.waypoints : [],
    proxies: Array.isArray(parsed.proxies) ? parsed.proxies : [],
  };
}
