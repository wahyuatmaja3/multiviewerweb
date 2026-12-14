import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eraser,
  ExternalLink,
  MapPin,
  Maximize2,
  RefreshCw,
  Settings2,
  Shield,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { MapWaypoint, PaneConfig, ProxyNode, RotationStrategy } from '../core/types';
import { computeNextReloadMs } from '../core/rotator';
import { USER_AGENT_PRESETS } from '../core/presets';
import { parseMultiviewInput } from '../core/urlParser';
import { isElectronEnv, openExternalUrl } from '../services/bridge';
import type { WebviewElement } from '../types/global';

interface WebPaneProps {
  pane: PaneConfig;
  waypoints: MapWaypoint[];
  proxies: ProxyNode[];
  webviewPreloadUrl: string;
  globalPaused: boolean;
  isStage: boolean;
  reloadSignal: number;
  onUpdatePane: (paneId: string, updater: (prev: PaneConfig) => PaneConfig) => void;
  onClosePane: (paneId: string) => void;
  onPromoteToStage: (paneId: string) => void;
  onExecutePaneReload: (paneId: string, forceRotateGeo?: boolean) => Promise<void>;
}

export function WebPane({
  pane,
  waypoints,
  proxies,
  webviewPreloadUrl,
  globalPaused,
  isStage,
  reloadSignal,
  onUpdatePane,
  onClosePane,
  onPromoteToStage,
  onExecutePaneReload,
}: WebPaneProps) {
  const webviewRef = useRef<WebviewElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [editUrl, setEditUrl] = useState(pane.resolvedUrl);
  const [remainingMs, setRemainingMs] = useState<number>(pane.autoReload.intervalSec * 1000);
  const [totalWindowMs, setTotalWindowMs] = useState<number>(pane.autoReload.intervalSec * 1000);
  const [iframeTick, setIframeTick] = useState(0);

  const electronMode = isElectronEnv();
  const activeWaypoint = waypoints.find((w) => w.id === pane.activeWaypointId) ?? null;
  const activeProxy = proxies.find((p) => p.id === pane.activeProxyId) ?? null;

  const reloadNow = useCallback(
    async (rotateGeo = false) => {
      await onExecutePaneReload(pane.id, rotateGeo);
      if (electronMode && webviewRef.current) {
        try {
          webviewRef.current.reload();
        } catch {
          // Ignore if webview is not yet attached
        }
      } else {
        setIframeTick((t) => t + 1);
      }
    },
    [electronMode, onExecutePaneReload, pane.id]
  );

  // Respond to global "Reload All" signal
  const prevSignalRef = useRef(reloadSignal);
  useEffect(() => {
    if (reloadSignal !== prevSignalRef.current) {
      prevSignalRef.current = reloadSignal;
      void reloadNow(false);
    }
  }, [reloadSignal, reloadNow]);

  // Respond to campaign-driven forced reloads only when URL did not change
  // (when URL changes, updating `<webview src={...}>` already triggers navigation)
  const prevUrlForNonceRef = useRef(pane.resolvedUrl);
  const prevNonceRef = useRef(pane.reloadNonce ?? 0);
  useEffect(() => {
    const currentNonce = pane.reloadNonce ?? 0;
    const urlChanged = pane.resolvedUrl !== prevUrlForNonceRef.current;
    prevUrlForNonceRef.current = pane.resolvedUrl;

    if (currentNonce !== prevNonceRef.current) {
      prevNonceRef.current = currentNonce;
      if (!urlChanged) {
        if (electronMode && webviewRef.current) {
          try {
            webviewRef.current.reload();
          } catch {
            // Ignore if not attached
          }
        } else {
          setIframeTick((t) => t + 1);
        }
      }
    }
  }, [electronMode, pane.reloadNonce, pane.resolvedUrl]);

  // Attach Electron <webview> event listeners
  useEffect(() => {
    const wv = webviewRef.current;
    if (!electronMode || !wv) return;

    const handleStart = () => {
      setIsLoading(true);
      setLoadError(null);
    };
    const handleStop = () => {
      setIsLoading(false);
      try {
        wv.setAudioMuted(pane.muted);
        wv.setZoomFactor(pane.zoomFactor || 1);
      } catch {
        // Ignore
      }
    };
    const handleFail = (e: Event) => {
      const detail = e as CustomEvent & { errorCode?: number; errorDescription?: string; isMainFrame?: boolean };
      if (detail.isMainFrame && detail.errorCode !== -3) {
        setIsLoading(false);
        setLoadError(`${detail.errorDescription || 'Load failed'} (${detail.errorCode ?? '?'})`);
      }
    };
    const handleTitle = (e: Event) => {
      const ev = e as Event & { title?: string };
      if (ev.title) {
        onUpdatePane(pane.id, (prev) => ({
          ...prev,
          title: ev.title!.slice(0, 60),
        }));
      }
    };

    wv.addEventListener('did-start-loading', handleStart);
    wv.addEventListener('did-stop-loading', handleStop);
    wv.addEventListener('did-fail-load', handleFail);
    wv.addEventListener('page-title-updated', handleTitle);

    return () => {
      wv.removeEventListener('did-start-loading', handleStart);
      wv.removeEventListener('did-stop-loading', handleStop);
      wv.removeEventListener('did-fail-load', handleFail);
      wv.removeEventListener('page-title-updated', handleTitle);
    };
  }, [electronMode, onUpdatePane, pane.id, pane.muted, pane.zoomFactor, webviewPreloadUrl]);

  // Sync mute & zoom factor live
  useEffect(() => {
    const wv = webviewRef.current;
    if (!electronMode || !wv) return;
    try {
      wv.setAudioMuted(pane.muted);
      wv.setZoomFactor(pane.zoomFactor || 1);
    } catch {
      // Ignore before dom-ready
    }
  }, [electronMode, pane.muted, pane.zoomFactor]);

  // Auto-reload countdown loop
  const reloadNowRef = useRef(reloadNow);
  reloadNowRef.current = reloadNow;

  useEffect(() => {
    if (globalPaused || !pane.autoReload.enabled) {
      return;
    }

    let nextDelay = computeNextReloadMs(pane.autoReload.intervalSec, pane.autoReload.jitterSec);
    setTotalWindowMs(nextDelay);
    setRemainingMs(nextDelay);
    let targetTime = Date.now() + nextDelay;

    const timer = window.setInterval(() => {
      const diff = targetTime - Date.now();
      if (diff <= 0) {
        nextDelay = computeNextReloadMs(pane.autoReload.intervalSec, pane.autoReload.jitterSec);
        setTotalWindowMs(nextDelay);
        setRemainingMs(nextDelay);
        targetTime = Date.now() + nextDelay;
        void reloadNowRef.current(false);
      } else {
        setRemainingMs(diff);
      }
    }, 250);

    return () => window.clearInterval(timer);
  }, [
    globalPaused,
    pane.autoReload.enabled,
    pane.autoReload.intervalSec,
    pane.autoReload.jitterSec,
  ]);

  useEffect(() => {
    setEditUrl(pane.resolvedUrl);
  }, [pane.resolvedUrl]);

  const progressPct =
    pane.autoReload.enabled && !globalPaused && totalWindowMs > 0
      ? Math.max(0, Math.min(100, ((totalWindowMs - remainingMs) / totalWindowMs) * 100))
      : 0;

  const remainingSec = Math.ceil(remainingMs / 1000);

  const handleApplyUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseMultiviewInput(editUrl);
    onUpdatePane(pane.id, (prev) => ({
      ...prev,
      originalInput: parsed.originalInput,
      resolvedUrl: parsed.resolvedUrl,
      kind: parsed.kind,
      title: parsed.label,
    }));
  };

  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden rounded-lg border bg-[#0c1220] transition-colors ${
        isStage ? 'border-cyan-500/60 shadow-lg shadow-cyan-950/30' : 'border-slate-800/90'
      }`}
    >
      {/* Pane Header */}
      <div className="relative flex h-8 shrink-0 items-center gap-1.5 border-b border-slate-800/90 bg-[#101829] px-2 text-xs">
        {/* Status Indicator */}
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${
            loadError
              ? 'bg-rose-500'
              : isLoading
                ? 'animate-ping bg-cyan-400'
                : 'bg-emerald-400'
          }`}
          title={loadError || (isLoading ? 'Loading...' : 'Ready')}
        />

        {/* Title */}
        <span className="min-w-0 flex-1 truncate font-medium text-slate-200" title={pane.resolvedUrl}>
          {pane.title || pane.resolvedUrl}
        </span>

        {/* Active Map Waypoint Badge (Click to Hop Immediately) */}
        {pane.geoSpoofEnabled && activeWaypoint && (
          <button
            type="button"
            onClick={() => void reloadNow(true)}
            className="inline-flex h-5 shrink-0 items-center gap-1 rounded bg-emerald-500/15 px-1.5 text-[10px] font-medium text-emerald-300 ring-1 ring-emerald-500/30 hover:bg-emerald-500/25 cursor-pointer"
            title={`GPS Spoof: ${activeWaypoint.name} (${activeWaypoint.lat.toFixed(3)}, ${activeWaypoint.lng.toFixed(3)}). Klik untuk pindah titik map & reload`}
          >
            <MapPin className="h-2.5 w-2.5" />
            <span className="max-w-[76px] truncate">{activeWaypoint.name}</span>
          </button>
        )}

        {/* Active Proxy Badge */}
        {activeProxy && activeProxy.protocol !== 'direct' && (
          <span
            className="inline-flex h-5 shrink-0 items-center gap-1 rounded bg-cyan-500/15 px-1.5 text-[10px] font-medium text-cyan-300 ring-1 ring-cyan-500/30"
            title={`Proxy: ${activeProxy.protocol}://${activeProxy.host}:${activeProxy.port}`}
          >
            <Shield className="h-2.5 w-2.5" />
            <span className="max-w-[60px] truncate">{activeProxy.label}</span>
          </span>
        )}

        {/* Auto-Reload Countdown Pill */}
        <button
          type="button"
          onClick={() =>
            onUpdatePane(pane.id, (prev) => ({
              ...prev,
              autoReload: { ...prev.autoReload, enabled: !prev.autoReload.enabled },
            }))
          }
          className={`inline-flex h-5 shrink-0 items-center gap-1 rounded px-1.5 font-mono text-[10px] cursor-pointer ${
            pane.autoReload.enabled && !globalPaused
              ? 'bg-slate-800 text-cyan-300 ring-1 ring-slate-700'
              : 'bg-slate-800/50 text-slate-500'
          }`}
          title={
            pane.autoReload.enabled
              ? 'Auto-reload aktif (klik untuk pause pane ini)'
              : 'Auto-reload nonaktif (klik untuk aktifkan)'
          }
        >
          <RefreshCw className={`h-2.5 w-2.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>{pane.autoReload.enabled ? (globalPaused ? 'PAUSE' : `${remainingSec}s`) : 'OFF'}</span>
        </button>

        {/* Controls */}
        <div className="flex items-center gap-0.5">
          {electronMode && (
            <>
              <button
                type="button"
                onClick={() => webviewRef.current?.goBack()}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
                title="Back"
              >
                <ArrowLeft className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => webviewRef.current?.goForward()}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
                title="Forward"
              >
                <ArrowRight className="h-3 w-3" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => void reloadNow(false)}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-cyan-300 cursor-pointer"
            title="Reload pane"
          >
            <RefreshCw className="h-3 w-3" />
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdatePane(pane.id, (prev) => ({ ...prev, muted: !prev.muted }))
            }
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
            title={pane.muted ? 'Unmute' : 'Mute'}
          >
            {pane.muted ? <VolumeX className="h-3 w-3 text-rose-400" /> : <Volume2 className="h-3 w-3" />}
          </button>

          {!isStage && (
            <button
              type="button"
              onClick={() => onPromoteToStage(pane.id)}
              className="rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-300 hover:bg-slate-800 hover:text-cyan-300 cursor-pointer"
              title="Promote to Stage"
            >
              <Maximize2 className="h-3 w-3" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowSettings((s) => !s)}
            className={`rounded p-1 cursor-pointer ${
              showSettings
                ? 'bg-cyan-500/20 text-cyan-300'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
            }`}
            title="Pane Settings (Auto-reload, Map Pool, Proxy, Session)"
          >
            <Settings2 className="h-3 w-3" />
          </button>

          <button
            type="button"
            onClick={() => onClosePane(pane.id)}
            className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer"
            title="Close Pane"
          >
            <X className="h-3 w-3" />
          </button>
        </div>

        {/* Auto-Reload Progress Line */}
        {pane.autoReload.enabled && !globalPaused && (
          <div
            className="absolute bottom-0 left-0 h-[2px] bg-cyan-400/80 transition-[width] duration-200"
            style={{ width: `${progressPct}%` }}
          />
        )}
      </div>

      {/* Inline Settings Overlay */}
      {showSettings && (
        <div className="absolute inset-x-0 top-8 bottom-0 z-30 overflow-y-auto bg-[#0b1120]/95 p-3 text-xs backdrop-blur-sm">
          <div className="mx-auto max-w-md space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <span className="font-semibold text-slate-100">Pane Configuration</span>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="rounded bg-slate-800 px-2 py-0.5 text-slate-300 hover:bg-slate-700 cursor-pointer"
              >
                Done
              </button>
            </div>

            <form onSubmit={handleApplyUrl} className="space-y-1.5">
              <label className="block text-[11px] text-slate-400">Target URL</label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={editUrl}
                  onChange={(e) => setEditUrl(e.target.value)}
                  className="h-7 flex-1 rounded border border-slate-700 bg-slate-900 px-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded bg-cyan-600 px-2.5 text-xs font-medium text-white hover:bg-cyan-500 cursor-pointer"
                >
                  Go
                </button>
              </div>
            </form>

            {/* Auto-reload settings */}
            <div className="rounded-md border border-slate-800 bg-slate-900/60 p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-200">Auto-Reload</span>
                <input
                  type="checkbox"
                  checked={pane.autoReload.enabled}
                  onChange={(e) =>
                    onUpdatePane(pane.id, (prev) => ({
                      ...prev,
                      autoReload: { ...prev.autoReload, enabled: e.target.checked },
                    }))
                  }
                  className="accent-cyan-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-slate-400">Interval (detik)</label>
                  <input
                    type="number"
                    min={3}
                    max={86400}
                    value={pane.autoReload.intervalSec}
                    onChange={(e) =>
                      onUpdatePane(pane.id, (prev) => ({
                        ...prev,
                        autoReload: {
                          ...prev.autoReload,
                          intervalSec: Math.max(3, Number(e.target.value) || 30),
                        },
                      }))
                    }
                    className="mt-0.5 h-7 w-full rounded border border-slate-700 bg-slate-950 px-2 text-xs text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400">Random Jitter (±detik)</label>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    value={pane.autoReload.jitterSec}
                    onChange={(e) =>
                      onUpdatePane(pane.id, (prev) => ({
                        ...prev,
                        autoReload: {
                          ...prev.autoReload,
                          jitterSec: Math.max(0, Number(e.target.value) || 0),
                        },
                      }))
                    }
                    className="mt-0.5 h-7 w-full rounded border border-slate-700 bg-slate-950 px-2 text-xs text-slate-100"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-[11px] text-slate-300">
                <input
                  type="checkbox"
                  checked={pane.autoReload.clearStorageOnReload}
                  onChange={(e) =>
                    onUpdatePane(pane.id, (prev) => ({
                      ...prev,
                      autoReload: { ...prev.autoReload, clearStorageOnReload: e.target.checked },
                    }))
                  }
                  className="accent-cyan-500"
                />
                <span>Bersihkan cookie & cache tiap reload (sesi fresh)</span>
              </label>
            </div>

            {/* Map / Geolocation Spoofing */}
            <div className="rounded-md border border-slate-800 bg-slate-900/60 p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-medium text-emerald-300">Peta & GPS Spoofing</span>
                <input
                  type="checkbox"
                  checked={pane.geoSpoofEnabled}
                  onChange={(e) =>
                    onUpdatePane(pane.id, (prev) => ({
                      ...prev,
                      geoSpoofEnabled: e.target.checked,
                    }))
                  }
                  className="accent-emerald-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-slate-400">Titik Map Aktif</label>
                  <select
                    value={pane.activeWaypointId ?? ''}
                    onChange={(e) =>
                      onUpdatePane(pane.id, (prev) => ({
                        ...prev,
                        activeWaypointId: e.target.value || null,
                      }))
                    }
                    className="mt-0.5 h-7 w-full rounded border border-slate-700 bg-slate-950 px-1.5 text-xs text-slate-100"
                  >
                    <option value="">-- Tidak ada --</option>
                    {waypoints.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400">Mode Rotasi Titik</label>
                  <select
                    value={pane.geoRotationMode}
                    onChange={(e) =>
                      onUpdatePane(pane.id, (prev) => ({
                        ...prev,
                        geoRotationMode: e.target.value as RotationStrategy,
                      }))
                    }
                    className="mt-0.5 h-7 w-full rounded border border-slate-700 bg-slate-950 px-1.5 text-xs text-slate-100"
                  >
                    <option value="sequential">Berurutan (Round-Robin)</option>
                    <option value="random">Acak (Random)</option>
                    <option value="manual">Manual</option>
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-[11px] text-slate-300">
                <input
                  type="checkbox"
                  checked={pane.autoReload.rotateGeoOnReload}
                  onChange={(e) =>
                    onUpdatePane(pane.id, (prev) => ({
                      ...prev,
                      autoReload: { ...prev.autoReload, rotateGeoOnReload: e.target.checked },
                    }))
                  }
                  className="accent-emerald-500"
                />
                <span>Pindah titik map otomatis setiap reload</span>
              </label>
            </div>

            {/* Proxy & Session */}
            <div className="rounded-md border border-slate-800 bg-slate-900/60 p-2.5 space-y-2">
              <div className="font-medium text-cyan-300">Proxy & Browser Identity</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-slate-400">Proxy Node</label>
                  <select
                    value={pane.activeProxyId ?? ''}
                    onChange={(e) =>
                      onUpdatePane(pane.id, (prev) => ({
                        ...prev,
                        activeProxyId: e.target.value || null,
                      }))
                    }
                    className="mt-0.5 h-7 w-full rounded border border-slate-700 bg-slate-950 px-1.5 text-xs text-slate-100"
                  >
                    <option value="">Direct (System / VPN)</option>
                    {proxies.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label} ({p.protocol})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400">User-Agent</label>
                  <select
                    value={pane.userAgent}
                    onChange={(e) =>
                      onUpdatePane(pane.id, (prev) => ({
                        ...prev,
                        userAgent: e.target.value,
                      }))
                    }
                    className="mt-0.5 h-7 w-full rounded border border-slate-700 bg-slate-950 px-1.5 text-xs text-slate-100"
                  >
                    {USER_AGENT_PRESETS.map((ua) => (
                      <option key={ua.id} value={ua.value}>
                        {ua.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-[11px] text-slate-300">
                <input
                  type="checkbox"
                  checked={pane.autoReload.rotateProxyOnReload}
                  onChange={(e) =>
                    onUpdatePane(pane.id, (prev) => ({
                      ...prev,
                      autoReload: { ...prev.autoReload, rotateProxyOnReload: e.target.checked },
                    }))
                  }
                  className="accent-cyan-500"
                />
                <span>Rotasi proxy dari pool setiap reload</span>
              </label>

              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-slate-400">Zoom: {Math.round(pane.zoomFactor * 100)}%</span>
                  <input
                    type="range"
                    min={0.5}
                    max={1.5}
                    step={0.1}
                    value={pane.zoomFactor}
                    onChange={(e) =>
                      onUpdatePane(pane.id, (prev) => ({
                        ...prev,
                        zoomFactor: Number(e.target.value),
                      }))
                    }
                    className="w-24 accent-cyan-500"
                  />
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void openExternalUrl(pane.resolvedUrl)}
                    className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-700 cursor-pointer"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Browser
                  </button>
                  {electronMode && (
                    <button
                      type="button"
                      onClick={() => webviewRef.current?.openDevTools()}
                      className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-700 cursor-pointer"
                    >
                      <Eraser className="h-3 w-3" />
                      DevTools
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Content Viewport */}
      <div className="relative flex-1 bg-black">
        {loadError && (
          <div className="absolute inset-x-3 top-3 z-20 flex items-center justify-between rounded-md border border-rose-500/40 bg-rose-950/90 px-3 py-2 text-xs text-rose-200">
            <span>Gagal memuat: {loadError}</span>
            <button
              type="button"
              onClick={() => void reloadNow(false)}
              className="rounded bg-rose-600 px-2 py-0.5 text-[11px] text-white hover:bg-rose-500 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {electronMode ? (
          <webview
            ref={webviewRef}
            src={pane.resolvedUrl}
            partition={pane.partition}
            preload={webviewPreloadUrl || undefined}
            useragent={pane.userAgent || undefined}
            allowpopups={true}
            className="h-full w-full"
          />
        ) : (
          <div className="relative h-full w-full">
            <iframe
              key={`${pane.id}-${iframeTick}-${pane.reloadNonce ?? 0}`}
              ref={iframeRef}
              src={pane.resolvedUrl}
              title={pane.title}
              className="h-full w-full border-0 bg-white"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            />
            <div className="pointer-events-none absolute bottom-2 right-2 rounded bg-slate-950/85 px-2 py-1 text-[10px] text-amber-300 ring-1 ring-amber-500/30">
              Browser preview: jalankan via Electron untuk bypass iframe & VPN/Proxy penuh
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
