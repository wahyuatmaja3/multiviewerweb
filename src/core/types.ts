export type LayoutMode = 'grid' | 'stage';

export type GridPreset = 'auto' | '1x1' | '2x1' | '2x2' | '3x2' | '3x3' | '4x3';

export type RotationStrategy = 'sequential' | 'random' | 'manual';

export type VpnBackend =
  | 'nmcli'
  | 'wireguard'
  | 'openvpn'
  | 'mullvad'
  | 'nordvpn'
  | 'custom';

export type PaneKind = 'web' | 'youtube' | 'twitch' | 'tiktok' | 'map';

export interface MapWaypoint {
  id: string;
  name: string;
  country?: string;
  lat: number;
  lng: number;
  accuracyMeters: number;
  timezone?: string;
  locale?: string;
  color?: string;
}

export type ProxyProtocol = 'direct' | 'http' | 'https' | 'socks5' | 'socks4';

export interface ProxyNode {
  id: string;
  label: string;
  protocol: ProxyProtocol;
  host: string;
  port: number;
  username?: string;
  password?: string;
  country?: string;
  waypointId?: string;
}

export interface VpnProfile {
  id: string;
  label: string;
  backend: VpnBackend;
  /** Interface name, connection UUID/name, Mullvad/NordVPN target, or custom arg */
  target: string;
  country?: string;
  waypointId?: string;
  customUpCmd?: string;
  customDownCmd?: string;
}

export interface PaneAutoReload {
  enabled: boolean;
  intervalSec: number;
  jitterSec: number;
  clearStorageOnReload: boolean;
  rotateGeoOnReload: boolean;
  rotateProxyOnReload: boolean;
}

export interface PaneConfig {
  id: string;
  title: string;
  originalInput: string;
  resolvedUrl: string;
  kind: PaneKind;
  partition: string;
  persistSession: boolean;
  userAgent: string;
  muted: boolean;
  zoomFactor: number;
  reloadNonce?: number;
  autoReload: PaneAutoReload;
  geoSpoofEnabled: boolean;
  activeWaypointId: string | null;
  waypointPoolIds: string[];
  geoRotationMode: RotationStrategy;
  activeProxyId: string | null;
  proxyPoolIds: string[];
  proxyRotationMode: RotationStrategy;
}

export interface VpnSettings {
  backend: VpnBackend;
  activeProfileId: string | null;
  autoRotateEnabled: boolean;
  autoRotateSec: number;
  rotateWithGlobalReload: boolean;
  dryRun: boolean;
  syncWaypointOnVpnSwitch: boolean;
}

export interface AppConfigState {
  panes: PaneConfig[];
  layoutMode: LayoutMode;
  gridPreset: GridPreset;
  stagePaneId: string | null;
  stageRatio: number;
  waypoints: MapWaypoint[];
  proxies: ProxyNode[];
  vpnProfiles: VpnProfile[];
  vpnSettings: VpnSettings;
  globalPaused: boolean;
  campaign: CampaignConfig;
}

export interface GeoSpoofPayload {
  enabled: boolean;
  lat: number;
  lng: number;
  accuracyMeters: number;
  timezone?: string;
  locale?: string;
  label?: string;
}

export interface ExternalIpInfo {
  ip: string;
  country?: string;
  countryCode?: string;
  city?: string;
  region?: string;
  isp?: string;
  lat?: number;
  lng?: number;
  timezone?: string;
  checkedAt: number;
  error?: string;
}

export interface VpnOperationResult {
  ok: boolean;
  dryRun: boolean;
  command: string;
  stdout: string;
  stderr: string;
  profileId: string | null;
  timestamp: number;
}

export type UrlSelectionMode = 'shuffle-cycle' | 'pure-random' | 'sequential';

export interface CampaignConfig {
  rawUrlsText: string;
  tabCount: number;
  durationSec: number;
  selectionMode: UrlSelectionMode;
  randomVpnOnSwitch: boolean;
  randomProxyPerTab: boolean;
  randomGeoPerTab: boolean;
  clearStorageOnSwitch: boolean;
}

export interface CampaignRuntimeState {
  running: boolean;
  cycleCount: number;
  batchNumber: number;
  nextSwitchAt: number | null;
  currentBatchUrls: string[];
  visitedInCycle: string[];
  urlRunCounts: Record<string, number>;
  lastVpnLabel: string | null;
}

