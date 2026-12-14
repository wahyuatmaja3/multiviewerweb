import type { AppConfigState, MapWaypoint, PaneConfig, VpnProfile } from './types';
import { parseMultiviewInput } from './urlParser';

export const DEFAULT_WAYPOINTS: MapWaypoint[] = [
  {
    id: 'wp-jakarta',
    name: 'Jakarta, ID',
    country: 'ID',
    lat: -6.2088,
    lng: 106.8456,
    accuracyMeters: 25,
    timezone: 'Asia/Jakarta',
    locale: 'id-ID',
    color: '#06b6d4',
  },
  {
    id: 'wp-singapore',
    name: 'Singapore, SG',
    country: 'SG',
    lat: 1.3521,
    lng: 103.8198,
    accuracyMeters: 20,
    timezone: 'Asia/Singapore',
    locale: 'en-SG',
    color: '#10b981',
  },
  {
    id: 'wp-tokyo',
    name: 'Tokyo, JP',
    country: 'JP',
    lat: 35.6762,
    lng: 139.6503,
    accuracyMeters: 30,
    timezone: 'Asia/Tokyo',
    locale: 'ja-JP',
    color: '#f59e0b',
  },
  {
    id: 'wp-seoul',
    name: 'Seoul, KR',
    country: 'KR',
    lat: 37.5665,
    lng: 126.978,
    accuracyMeters: 25,
    timezone: 'Asia/Seoul',
    locale: 'ko-KR',
    color: '#8b5cf6',
  },
  {
    id: 'wp-london',
    name: 'London, UK',
    country: 'GB',
    lat: 51.5074,
    lng: -0.1278,
    accuracyMeters: 35,
    timezone: 'Europe/London',
    locale: 'en-GB',
    color: '#ec4899',
  },
  {
    id: 'wp-frankfurt',
    name: 'Frankfurt, DE',
    country: 'DE',
    lat: 50.1109,
    lng: 8.6821,
    accuracyMeters: 30,
    timezone: 'Europe/Berlin',
    locale: 'de-DE',
    color: '#3b82f6',
  },
  {
    id: 'wp-newyork',
    name: 'New York, US',
    country: 'US',
    lat: 40.7128,
    lng: -74.006,
    accuracyMeters: 35,
    timezone: 'America/New_York',
    locale: 'en-US',
    color: '#ef4444',
  },
  {
    id: 'wp-sydney',
    name: 'Sydney, AU',
    country: 'AU',
    lat: -33.8688,
    lng: 151.2093,
    accuracyMeters: 30,
    timezone: 'Australia/Sydney',
    locale: 'en-AU',
    color: '#14b8a6',
  },
];

export const DEFAULT_VPN_PROFILES: VpnProfile[] = [
  {
    id: 'vpn-sg',
    label: 'Singapore Node',
    backend: 'wireguard',
    target: 'wg-sg',
    country: 'SG',
    waypointId: 'wp-singapore',
  },
  {
    id: 'vpn-jp',
    label: 'Tokyo Node',
    backend: 'wireguard',
    target: 'wg-jp',
    country: 'JP',
    waypointId: 'wp-tokyo',
  },
  {
    id: 'vpn-de',
    label: 'Frankfurt Node',
    backend: 'wireguard',
    target: 'wg-de',
    country: 'DE',
    waypointId: 'wp-frankfurt',
  },
  {
    id: 'vpn-us',
    label: 'New York Node',
    backend: 'wireguard',
    target: 'wg-us',
    country: 'US',
    waypointId: 'wp-newyork',
  },
];

export const USER_AGENT_PRESETS = [
  {
    id: 'default',
    label: 'Default Chromium (Linux)',
    value: '',
  },
  {
    id: 'linux-chrome',
    label: 'Chrome 132 (Ubuntu Linux)',
    value:
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
  },
  {
    id: 'win-chrome',
    label: 'Chrome 132 (Windows 11)',
    value:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
  },
  {
    id: 'mobile-android',
    label: 'Chrome Mobile (Android)',
    value:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Mobile Safari/537.36',
  },
];

export function createPaneFromInput(
  rawInput: string,
  options?: {
    id?: string;
    title?: string;
    waypointId?: string | null;
    waypointPoolIds?: string[];
    intervalSec?: number;
    autoReloadEnabled?: boolean;
    rotateGeoOnReload?: boolean;
  }
): PaneConfig {
  const id = options?.id ?? `pane-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const parsed = parseMultiviewInput(rawInput);

  return {
    id,
    title: options?.title || parsed.label,
    originalInput: parsed.originalInput,
    resolvedUrl: parsed.resolvedUrl,
    kind: parsed.kind,
    partition: `persist:${id}`,
    persistSession: true,
    userAgent: '',
    muted: false,
    zoomFactor: 1,
    autoReload: {
      enabled: options?.autoReloadEnabled ?? true,
      intervalSec: options?.intervalSec ?? 30,
      jitterSec: 3,
      clearStorageOnReload: false,
      rotateGeoOnReload: options?.rotateGeoOnReload ?? true,
      rotateProxyOnReload: false,
    },
    geoSpoofEnabled: true,
    activeWaypointId: options?.waypointId ?? DEFAULT_WAYPOINTS[0].id,
    waypointPoolIds: options?.waypointPoolIds ?? DEFAULT_WAYPOINTS.map((w) => w.id),
    geoRotationMode: 'sequential',
    activeProxyId: null,
    proxyPoolIds: [],
    proxyRotationMode: 'sequential',
  };
}

export function createInitialAppState(): AppConfigState {
  const allWpIds = DEFAULT_WAYPOINTS.map((w) => w.id);
  const panes: PaneConfig[] = [
    createPaneFromInput('https://www.openstreetmap.org', {
      id: 'pane-1',
      title: 'OpenStreetMap Live',
      waypointId: 'wp-jakarta',
      waypointPoolIds: allWpIds,
      intervalSec: 45,
      autoReloadEnabled: false,
      rotateGeoOnReload: true,
    }),
    createPaneFromInput('https://browserleaks.com/geo', {
      id: 'pane-2',
      title: 'Geo Spoof Check',
      waypointId: 'wp-tokyo',
      waypointPoolIds: allWpIds,
      intervalSec: 30,
      autoReloadEnabled: true,
      rotateGeoOnReload: true,
    }),
  ];

  return {
    panes,
    layoutMode: 'grid',
    gridPreset: 'auto',
    stagePaneId: panes[0].id,
    stageRatio: 0.65,
    waypoints: DEFAULT_WAYPOINTS,
    proxies: [],
    vpnProfiles: DEFAULT_VPN_PROFILES,
    vpnSettings: {
      backend: 'wireguard',
      activeProfileId: null,
      autoRotateEnabled: false,
      autoRotateSec: 120,
      rotateWithGlobalReload: false,
      dryRun: true,
      syncWaypointOnVpnSwitch: true,
    },
    globalPaused: false,
    campaign: {
      rawUrlsText: [
        'https://browserleaks.com/geo',
        'https://www.openstreetmap.org',
        'https://ipleak.net',
        'https://whatismyipaddress.com',
      ].join('\n'),
      tabCount: 2,
      durationSec: 120,
      selectionMode: 'shuffle-cycle',
      randomVpnOnSwitch: true,
      randomProxyPerTab: false,
      randomGeoPerTab: true,
      clearStorageOnSwitch: false,
    },
  };
}
