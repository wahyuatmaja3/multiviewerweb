import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppConfigState,
  ExternalIpInfo,
  VpnBackend,
  VpnOperationResult,
  VpnProfile,
} from '../src/core/types';
import type { PaneSessionInput } from './sessionManager';

export interface MultiviewerBridge {
  platform: NodeJS.Platform;
  getWebviewPreloadUrl: () => Promise<string>;
  applyPaneSession: (input: PaneSessionInput) => Promise<{ ok: boolean; proxyRules: string }>;
  clearPaneStorage: (partition: string) => Promise<void>;
  connectVpn: (options: {
    backend: VpnBackend;
    profile: VpnProfile;
    previousProfile: VpnProfile | null;
    dryRun: boolean;
  }) => Promise<VpnOperationResult>;
  disconnectVpn: (options: {
    backend: VpnBackend;
    profile: VpnProfile | null;
    dryRun: boolean;
  }) => Promise<VpnOperationResult>;
  getExternalIp: () => Promise<ExternalIpInfo>;
  loadAppState: () => Promise<AppConfigState | null>;
  saveAppState: (state: AppConfigState) => Promise<void>;
  openExternalUrl: (url: string) => Promise<void>;
}

const api: MultiviewerBridge = {
  platform: process.platform,
  getWebviewPreloadUrl: () => ipcRenderer.invoke('app:get-webview-preload-url'),
  applyPaneSession: (input) => ipcRenderer.invoke('session:apply', input),
  clearPaneStorage: (partition) => ipcRenderer.invoke('session:clear-storage', partition),
  connectVpn: (options) => ipcRenderer.invoke('vpn:connect', options),
  disconnectVpn: (options) => ipcRenderer.invoke('vpn:disconnect', options),
  getExternalIp: () => ipcRenderer.invoke('network:external-ip'),
  loadAppState: () => ipcRenderer.invoke('state:load'),
  saveAppState: (state) => ipcRenderer.invoke('state:save', state),
  openExternalUrl: (url) => ipcRenderer.invoke('app:open-external', url),
};

contextBridge.exposeInMainWorld('multiviewerAPI', api);
