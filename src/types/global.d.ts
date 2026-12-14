import type { DetailedHTMLProps, HTMLAttributes } from 'react';
import type {
  AppConfigState,
  ExternalIpInfo,
  GeoSpoofPayload,
  ProxyNode,
  VpnBackend,
  VpnOperationResult,
  VpnProfile,
} from '../core/types';

export interface PaneSessionInput {
  partition: string;
  userAgent?: string;
  proxy?: ProxyNode | null;
  geo?: GeoSpoofPayload | null;
}

export interface MultiviewerAPI {
  platform: string;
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

export interface WebviewElement extends HTMLElement {
  src: string;
  partition: string;
  preload: string;
  useragent: string;
  reload: () => void;
  reloadIgnoringCache: () => void;
  stop: () => void;
  goBack: () => void;
  goForward: () => void;
  canGoBack: () => boolean;
  canGoForward: () => boolean;
  setAudioMuted: (muted: boolean) => void;
  setZoomFactor: (factor: number) => void;
  openDevTools: () => void;
  loadURL: (url: string) => Promise<void>;
  getURL: () => string;
}

declare global {
  interface Window {
    multiviewerAPI?: MultiviewerAPI;
  }

  namespace JSX {
    interface IntrinsicElements {
      webview: DetailedHTMLProps<
        HTMLAttributes<WebviewElement> & {
          src?: string;
          partition?: string;
          preload?: string;
          useragent?: string;
          allowpopups?: string;
          webpreferences?: string;
        },
        WebviewElement
      >;
    }
  }
}
