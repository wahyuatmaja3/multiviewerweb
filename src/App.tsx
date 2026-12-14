import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Clock,
  ListVideo,
  MapPin,
  Plus,
  Shield,
  SkipForward,
  Square,
} from 'lucide-react';
import type {
  AppConfigState,
  CampaignRuntimeState,
  ExternalIpInfo,
  GridPreset,
  MapWaypoint,
  PaneConfig,
  ProxyNode,
  VpnOperationResult,
  VpnProfile,
} from './core/types';
import {
  createInitialAppState,
  createPaneFromInput,
} from './core/presets';
import { pickNextItemId } from './core/rotator';
import {
  parseCampaignUrls,
  pickRandomItemsForTabs,
  selectNextBatchUrls,
} from './core/campaign';
import {
  applyPaneSession,
  clearPaneStorage,
  connectVpn,
  disconnectVpn,
  getExternalIp,
  getPlatformName,
  getWebviewPreloadUrl,
  isElectronEnv,
  loadAppState,
  saveAppState,
} from './services/bridge';
import { TopBar } from './components/TopBar';
import { WebPane } from './components/WebPane';
import { MapStudioModal } from './components/MapStudioModal';
import { VpnProxyModal } from './components/VpnProxyModal';
import { ShareLayoutModal } from './components/ShareLayoutModal';
import { CampaignModal } from './components/CampaignModal';

function getGridClass(preset: GridPreset, count: number): string {
  switch (preset) {
    case '1x1':
      return 'grid-cols-1';
    case '2x1':
      return 'grid-cols-2 grid-rows-1';
    case '2x2':
      return 'grid-cols-2 grid-rows-2';
    case '3x2':
      return 'grid-cols-3 grid-rows-2';
    case '3x3':
      return 'grid-cols-3 grid-rows-3';
    case '4x3':
      return 'grid-cols-4 grid-rows-3';
    case 'auto':
    default: {
      if (count <= 1) return 'grid-cols-1 grid-rows-1';
      if (count === 2) return 'grid-cols-1 md:grid-cols-2';
      if (count <= 4) return 'grid-cols-2';
      if (count <= 6) return 'grid-cols-3';
      if (count <= 9) return 'grid-cols-3';
      return 'grid-cols-4';
    }
  }
}

export default function App() {
  const [state, setState] = useState<AppConfigState>(() => createInitialAppState());
  const stateRef = useRef(state);
  stateRef.current = state;

  const [hydrated, setHydrated] = useState(false);
  const [webviewPreloadUrl, setWebviewPreloadUrl] = useState('');
  const [reloadSignal, setReloadSignal] = useState(0);
  const [showMapModal, setShowMapModal] = useState(false);
  const [showVpnModal, setShowVpnModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showCampaignModal, setShowCampaignModal] = useState(false);

  const [campaignRuntime, setCampaignRuntime] = useState<CampaignRuntimeState>({
    running: false,
    cycleCount: 1,
    batchNumber: 0,
    nextSwitchAt: null,
    currentBatchUrls: [],
    visitedInCycle: [],
    urlRunCounts: {},
    lastVpnLabel: null,
  });
  const campaignRuntimeRef = useRef(campaignRuntime);
  campaignRuntimeRef.current = campaignRuntime;
  const [campaignRemainingSec, setCampaignRemainingSec] = useState(0);

  const [externalIp, setExternalIp] = useState<ExternalIpInfo | null>(null);
  const [ipLoading, setIpLoading] = useState(false);
  const [vpnLogs, setVpnLogs] = useState<VpnOperationResult[]>([]);

  // Stage mode vertical resize tracking
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const [isDraggingDivider, setIsDraggingDivider] = useState(false);

  const syncPaneSession = useCallback(
    async (pane: PaneConfig, waypoints: MapWaypoint[], proxies: ProxyNode[]) => {
      const wp = waypoints.find((w) => w.id === pane.activeWaypointId) ?? null;
      const proxy = proxies.find((p) => p.id === pane.activeProxyId) ?? null;

      await applyPaneSession({
        partition: pane.partition,
        userAgent: pane.userAgent,
        proxy,
        geo:
          pane.geoSpoofEnabled && wp
            ? {
                enabled: true,
                lat: wp.lat,
                lng: wp.lng,
                accuracyMeters: wp.accuracyMeters,
                timezone: wp.timezone,
                locale: wp.locale,
                label: wp.name,
              }
            : {
                enabled: false,
                lat: 0,
                lng: 0,
                accuracyMeters: 25,
              },
      });
    },
    []
  );

  const refreshIp = useCallback(async () => {
    setIpLoading(true);
    try {
      const info = await getExternalIp();
      setExternalIp(info);
    } finally {
      setIpLoading(false);
    }
  }, []);

  // Boot sequence: load persisted state & preload URL
  useEffect(() => {
    let active = true;
    (async () => {
      const [preloadUrl, saved] = await Promise.all([
        getWebviewPreloadUrl(),
        loadAppState(),
      ]);
      if (!active) return;
      setWebviewPreloadUrl(preloadUrl);
      if (saved && Array.isArray(saved.panes)) {
        const defaults = createInitialAppState();
        const mergedSaved: AppConfigState = {
          ...defaults,
          ...saved,
          campaign: saved.campaign ? { ...defaults.campaign, ...saved.campaign } : defaults.campaign,
        };
        setState(mergedSaved);
        for (const pane of mergedSaved.panes) {
          void syncPaneSession(pane, mergedSaved.waypoints, mergedSaved.proxies);
        }
      } else {
        const init = stateRef.current;
        for (const pane of init.panes) {
          void syncPaneSession(pane, init.waypoints, init.proxies);
        }
      }
      setHydrated(true);
      void refreshIp();
    })();
    return () => {
      active = false;
    };
  }, [refreshIp, syncPaneSession]);

  // Persist state changes (debounced)
  useEffect(() => {
    if (!hydrated) return;
    const t = window.setTimeout(() => {
      void saveAppState(state);
    }, 350);
    return () => window.clearTimeout(t);
  }, [hydrated, state]);

  // Sync sessions whenever pane geo/proxy/UA config changes
  const sessionFingerprint = useMemo(
    () =>
      JSON.stringify(
        state.panes.map((p) => ({
          id: p.id,
          partition: p.partition,
          ua: p.userAgent,
          geoOn: p.geoSpoofEnabled,
          wp: p.activeWaypointId,
          px: p.activeProxyId,
        }))
      ),
    [state.panes]
  );

  useEffect(() => {
    if (!hydrated) return;
    for (const pane of stateRef.current.panes) {
      void syncPaneSession(pane, stateRef.current.waypoints, stateRef.current.proxies);
    }
  }, [hydrated, sessionFingerprint, state.waypoints, state.proxies, syncPaneSession]);

  // Stage mode divider drag handler
  useEffect(() => {
    if (!isDraggingDivider) return;
    const handleMove = (e: MouseEvent) => {
      const container = stageContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const ratio = (e.clientY - rect.top) / Math.max(1, rect.height);
      const clamped = Math.max(0.28, Math.min(0.84, ratio));
      setState((prev) => ({ ...prev, stageRatio: clamped }));
    };
    const handleUp = () => setIsDraggingDivider(false);
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [isDraggingDivider]);

  const handleAddPane = useCallback((rawInput: string) => {
    setState((prev) => {
      const wpIndex = prev.panes.length % Math.max(1, prev.waypoints.length);
      const wpId = prev.waypoints[wpIndex]?.id ?? null;
      const newPane = createPaneFromInput(rawInput, {
        waypointId: wpId,
        waypointPoolIds: prev.waypoints.map((w) => w.id),
      });
      newPane.proxyPoolIds = prev.proxies.map((p) => p.id);
      return {
        ...prev,
        panes: [...prev.panes, newPane],
        stagePaneId: prev.stagePaneId ?? newPane.id,
      };
    });
  }, []);

  const handleUpdatePane = useCallback(
    (paneId: string, updater: (prev: PaneConfig) => PaneConfig) => {
      setState((prev) => ({
        ...prev,
        panes: prev.panes.map((p) => (p.id === paneId ? updater(p) : p)),
      }));
    },
    []
  );

  const handleClosePane = useCallback((paneId: string) => {
    setState((prev) => {
      const remaining = prev.panes.filter((p) => p.id !== paneId);
      return {
        ...prev,
        panes: remaining,
        stagePaneId:
          prev.stagePaneId === paneId ? (remaining[0]?.id ?? null) : prev.stagePaneId,
      };
    });
  }, []);

  const handlePromoteToStage = useCallback((paneId: string) => {
    setState((prev) => ({
      ...prev,
      layoutMode: 'stage',
      stagePaneId: paneId,
    }));
  }, []);

  const handleExecutePaneReload = useCallback(
    async (paneId: string, forceRotateGeo = false) => {
      const current = stateRef.current;
      const pane = current.panes.find((p) => p.id === paneId);
      if (!pane) return;

      let nextWaypointId = pane.activeWaypointId;
      let nextProxyId = pane.activeProxyId;
      let changed = false;

      if ((forceRotateGeo || pane.autoReload.rotateGeoOnReload) && pane.geoSpoofEnabled) {
        const pool =
          pane.waypointPoolIds.length > 0
            ? pane.waypointPoolIds.filter((id) => current.waypoints.some((w) => w.id === id))
            : current.waypoints.map((w) => w.id);
        const strategy = forceRotateGeo && pane.geoRotationMode === 'manual' ? 'sequential' : pane.geoRotationMode;
        const picked = pickNextItemId(pane.activeWaypointId, pool, strategy);
        if (picked !== pane.activeWaypointId) {
          nextWaypointId = picked;
          changed = true;
        }
      }

      if (pane.autoReload.rotateProxyOnReload && current.proxies.length > 0) {
        const pool =
          pane.proxyPoolIds.length > 0
            ? pane.proxyPoolIds.filter((id) => current.proxies.some((pr) => pr.id === id))
            : current.proxies.map((pr) => pr.id);
        const pickedProxy = pickNextItemId(pane.activeProxyId, pool, pane.proxyRotationMode);
        if (pickedProxy !== pane.activeProxyId) {
          nextProxyId = pickedProxy;
          changed = true;
        }
      }

      if (pane.autoReload.clearStorageOnReload) {
        await clearPaneStorage(pane.partition);
      }

      const updatedPane: PaneConfig = {
        ...pane,
        activeWaypointId: nextWaypointId,
        activeProxyId: nextProxyId,
      };

      if (changed) {
        setState((prev) => ({
          ...prev,
          panes: prev.panes.map((p) => (p.id === paneId ? updatedPane : p)),
        }));
      }

      await syncPaneSession(updatedPane, current.waypoints, current.proxies);
    },
    [syncPaneSession]
  );

  const handleRotateAllLocations = useCallback(() => {
    setState((prev) => {
      const allWpIds = prev.waypoints.map((w) => w.id);
      if (allWpIds.length === 0) return prev;
      const nextPanes = prev.panes.map((pane) => {
        const pool = pane.waypointPoolIds.length > 0 ? pane.waypointPoolIds : allWpIds;
        const nextWp = pickNextItemId(
          pane.activeWaypointId,
          pool,
          pane.geoRotationMode === 'manual' ? 'sequential' : pane.geoRotationMode
        );
        return {
          ...pane,
          geoSpoofEnabled: true,
          activeWaypointId: nextWp,
        };
      });
      return { ...prev, panes: nextPanes };
    });
    // Trigger reload so pages using getCurrentPosition() on load pick up the new map point immediately
    setTimeout(() => setReloadSignal((s) => s + 1), 60);
  }, []);

  const handleConnectVpn = useCallback(
    async (profile: VpnProfile) => {
      const current = stateRef.current;
      const prevProfile =
        current.vpnProfiles.find((p) => p.id === current.vpnSettings.activeProfileId) ?? null;
      const res = await connectVpn({
        backend: current.vpnSettings.backend,
        profile,
        previousProfile: prevProfile,
        dryRun: current.vpnSettings.dryRun,
      });
      setVpnLogs((logs) => [res, ...logs].slice(0, 30));

      if (res.ok) {
        setState((prev) => {
          let nextPanes = prev.panes;
          if (prev.vpnSettings.syncWaypointOnVpnSwitch && profile.waypointId) {
            nextPanes = prev.panes.map((pane) => ({
              ...pane,
              geoSpoofEnabled: true,
              activeWaypointId: profile.waypointId!,
            }));
          }
          return {
            ...prev,
            panes: nextPanes,
            vpnSettings: { ...prev.vpnSettings, activeProfileId: profile.id },
          };
        });
        void refreshIp();
      }
    },
    [refreshIp]
  );

  const handleDisconnectVpn = useCallback(async () => {
    const current = stateRef.current;
    const activeProfile =
      current.vpnProfiles.find((p) => p.id === current.vpnSettings.activeProfileId) ?? null;
    const res = await disconnectVpn({
      backend: current.vpnSettings.backend,
      profile: activeProfile,
      dryRun: current.vpnSettings.dryRun,
    });
    setVpnLogs((logs) => [res, ...logs].slice(0, 30));
    if (res.ok) {
      setState((prev) => ({
        ...prev,
        vpnSettings: { ...prev.vpnSettings, activeProfileId: null },
      }));
      void refreshIp();
    }
  }, [refreshIp]);

  // Scheduled VPN Auto-Rotation
  const connectVpnRef = useRef(handleConnectVpn);
  connectVpnRef.current = handleConnectVpn;

  useEffect(() => {
    if (!state.vpnSettings.autoRotateEnabled || state.vpnProfiles.length === 0) {
      return;
    }
    const intervalMs = Math.max(15, state.vpnSettings.autoRotateSec) * 1000;
    const timer = window.setInterval(() => {
      const cur = stateRef.current;
      const ids = cur.vpnProfiles.map((p) => p.id);
      const nextId = pickNextItemId(cur.vpnSettings.activeProfileId, ids, 'sequential');
      const nextProfile = cur.vpnProfiles.find((p) => p.id === nextId);
      if (nextProfile) {
        void connectVpnRef.current(nextProfile);
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [
    state.vpnSettings.autoRotateEnabled,
    state.vpnSettings.autoRotateSec,
    state.vpnProfiles.length,
  ]);

  const runCampaignBatch = useCallback(
    async (isInitialStart = false) => {
      const current = stateRef.current;
      const runtime = campaignRuntimeRef.current;
      const pool = parseCampaignUrls(current.campaign.rawUrlsText);

      if (pool.length === 0) {
        setCampaignRuntime((prev) => ({ ...prev, running: false, nextSwitchAt: null }));
        return;
      }

      const tabCount = Math.max(1, Math.min(12, current.campaign.tabCount));
      const selection = selectNextBatchUrls({
        pool,
        tabCount,
        mode: current.campaign.selectionMode,
        visitedInCycle: isInitialStart ? [] : runtime.visitedInCycle,
        previousBatchUrls: isInitialStart ? [] : runtime.currentBatchUrls,
        cycleCount: isInitialStart ? 1 : runtime.cycleCount,
      });

      // 1. Optional Random VPN Switch
      let chosenVpnLabel: string | null =
        current.vpnProfiles.find((p) => p.id === current.vpnSettings.activeProfileId)?.label ??
        null;
      let vpnLinkedWaypointId: string | undefined;

      if (current.campaign.randomVpnOnSwitch && current.vpnProfiles.length > 0) {
        const vpnIds = current.vpnProfiles.map((p) => p.id);
        const nextVpnId = pickNextItemId(
          current.vpnSettings.activeProfileId,
          vpnIds,
          'random'
        );
        const nextProfile = current.vpnProfiles.find((p) => p.id === nextVpnId);
        if (nextProfile) {
          chosenVpnLabel = nextProfile.label;
          vpnLinkedWaypointId = nextProfile.waypointId;
          await handleConnectVpn(nextProfile);
        }
      }

      // 2. Optional Random Map Waypoints & Proxies per tab
      const randomWaypoints =
        current.campaign.randomGeoPerTab && current.waypoints.length > 0
          ? pickRandomItemsForTabs(current.waypoints, tabCount)
          : [];
      const randomProxies =
        current.campaign.randomProxyPerTab && current.proxies.length > 0
          ? pickRandomItemsForTabs(current.proxies, tabCount)
          : [];

      // 3. Build/resize `tabCount` panes with the selected batch URLs
      const existingPanes = current.panes;
      const nextPanes: PaneConfig[] = [];

      for (let i = 0; i < tabCount; i += 1) {
        const target = selection.selected[i % selection.selected.length];
        const basePane =
          existingPanes[i] ??
          createPaneFromInput(target.originalInput, {
            id: `pane-loop-${i + 1}`,
          });

        if (current.campaign.clearStorageOnSwitch) {
          await clearPaneStorage(basePane.partition);
        }

        let nextWpId = basePane.activeWaypointId;
        let nextGeoOn = basePane.geoSpoofEnabled;
        if (randomWaypoints[i]) {
          nextWpId = randomWaypoints[i].id;
          nextGeoOn = true;
        } else if (current.vpnSettings.syncWaypointOnVpnSwitch && vpnLinkedWaypointId) {
          nextWpId = vpnLinkedWaypointId;
          nextGeoOn = true;
        }

        const nextProxyId = randomProxies[i] ? randomProxies[i].id : basePane.activeProxyId;

        const updatedPane: PaneConfig = {
          ...basePane,
          title: target.label,
          originalInput: target.originalInput,
          resolvedUrl: target.resolvedUrl,
          kind: target.kind,
          reloadNonce: (basePane.reloadNonce ?? 0) + 1,
          autoReload: {
            ...basePane.autoReload,
            enabled: false, // Driven by campaign batch timer
          },
          geoSpoofEnabled: nextGeoOn,
          activeWaypointId: nextWpId,
          activeProxyId: nextProxyId,
        };

        await syncPaneSession(updatedPane, current.waypoints, current.proxies);
        nextPanes.push(updatedPane);
      }

      const durationMs = Math.max(5, current.campaign.durationSec) * 1000;
      const nextSwitchAt = Date.now() + durationMs;

      setState((prev) => ({
        ...prev,
        panes: nextPanes,
        stagePaneId: nextPanes[0]?.id ?? null,
      }));

      setCampaignRemainingSec(Math.max(5, current.campaign.durationSec));
      setCampaignRuntime((prev) => {
        const baseCounts = isInitialStart ? {} : { ...prev.urlRunCounts };
        for (const item of selection.selected) {
          baseCounts[item.resolvedUrl] = (baseCounts[item.resolvedUrl] ?? 0) + 1;
        }
        return {
          running: true,
          cycleCount: selection.nextCycleCount,
          batchNumber: (isInitialStart ? 0 : prev.batchNumber) + 1,
          nextSwitchAt,
          currentBatchUrls: selection.selected.map((s) => s.resolvedUrl),
          visitedInCycle: selection.nextVisitedInCycle,
          urlRunCounts: baseCounts,
          lastVpnLabel: chosenVpnLabel,
        };
      });
    },
    [handleConnectVpn, syncPaneSession]
  );

  const runCampaignBatchRef = useRef(runCampaignBatch);
  runCampaignBatchRef.current = runCampaignBatch;

  useEffect(() => {
    if (!campaignRuntime.running || !campaignRuntime.nextSwitchAt) {
      return;
    }

    let switching = false;
    const timer = window.setInterval(() => {
      const targetAt = campaignRuntimeRef.current.nextSwitchAt;
      if (!targetAt || switching) return;
      const diffMs = targetAt - Date.now();
      if (diffMs <= 0) {
        switching = true;
        void runCampaignBatchRef.current(false).finally(() => {
          switching = false;
        });
      } else {
        setCampaignRemainingSec(Math.ceil(diffMs / 1000));
      }
    }, 500);

    return () => window.clearInterval(timer);
  }, [campaignRuntime.running, campaignRuntime.nextSwitchAt]);

  const handleStartCampaign = useCallback(() => {
    void runCampaignBatch(true);
  }, [runCampaignBatch]);

  const handleStopCampaign = useCallback(() => {
    setCampaignRuntime((prev) => ({
      ...prev,
      running: false,
      nextSwitchAt: null,
    }));
  }, []);

  const activeVpnProfile =
    state.vpnProfiles.find((p) => p.id === state.vpnSettings.activeProfileId) ?? null;

  const stagePane =
    state.panes.find((p) => p.id === state.stagePaneId) ?? state.panes[0] ?? null;
  const secondaryPanes = stagePane
    ? state.panes.filter((p) => p.id !== stagePane.id)
    : [];

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#090d16] text-slate-100">
      <TopBar
        paneCount={state.panes.length}
        layoutMode={state.layoutMode}
        gridPreset={state.gridPreset}
        globalPaused={state.globalPaused}
        externalIp={externalIp}
        ipLoading={ipLoading}
        activeVpnProfile={activeVpnProfile}
        campaignRunning={campaignRuntime.running}
        onAddPane={handleAddPane}
        onChangeLayoutMode={(mode) => setState((prev) => ({ ...prev, layoutMode: mode }))}
        onChangeGridPreset={(preset) => setState((prev) => ({ ...prev, gridPreset: preset }))}
        onReloadAll={() => setReloadSignal((s) => s + 1)}
        onToggleGlobalPause={() =>
          setState((prev) => ({ ...prev, globalPaused: !prev.globalPaused }))
        }
        onRotateAllLocations={handleRotateAllLocations}
        onOpenCampaignModal={() => setShowCampaignModal(true)}
        onOpenMapStudio={() => setShowMapModal(true)}
        onOpenVpnModal={() => setShowVpnModal(true)}
        onOpenShareModal={() => setShowShareModal(true)}
        onRefreshIp={() => void refreshIp()}
      />

      {/* Active URL Queue Loop Banner */}
      {campaignRuntime.running && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/30 bg-emerald-950/30 px-3 py-1.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              QUEUE LOOP AKTIF
            </span>
            <span className="text-slate-300">
              Siklus <strong className="font-mono text-white">#{campaignRuntime.cycleCount}</strong> • Batch{' '}
              <strong className="font-mono text-white">#{campaignRuntime.batchNumber}</strong>
            </span>
            <span className="inline-flex items-center gap-1 rounded bg-slate-900/90 px-2 py-0.5 font-mono text-cyan-300 ring-1 ring-slate-700">
              <Clock className="h-3 w-3" />
              {String(Math.floor(campaignRemainingSec / 60)).padStart(2, '0')}:
              {String(campaignRemainingSec % 60).padStart(2, '0')}
            </span>
            {campaignRuntime.lastVpnLabel && (
              <span className="inline-flex items-center gap-1 text-cyan-300">
                <Shield className="h-3 w-3" />
                VPN: {campaignRuntime.lastVpnLabel}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void runCampaignBatch(false)}
              className="inline-flex items-center gap-1 rounded bg-cyan-600/80 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-cyan-500 cursor-pointer"
            >
              <SkipForward className="h-3 w-3" />
              Next Batch
            </button>
            <button
              type="button"
              onClick={() => setShowCampaignModal(true)}
              className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              <ListVideo className="h-3 w-3" />
              Detail
            </button>
            <button
              type="button"
              onClick={handleStopCampaign}
              className="inline-flex items-center gap-1 rounded bg-rose-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-rose-500 cursor-pointer"
            >
              <Square className="h-3 w-3" />
              Stop
            </button>
          </div>
        </div>
      )}

      {/* Main Multiviewer Stage / Grid */}
      <main className="min-h-0 flex-1 p-2">
        {state.panes.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-[#0b1120] p-8 text-center">
            <p className="text-sm font-medium text-slate-300">
              Belum ada panel website yang dibuka.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Ketik URL di bar atas atau tambahkan panel cepat di bawah ini.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => handleAddPane('https://browserleaks.com/geo')}
                className="inline-flex items-center gap-1.5 rounded-md bg-cyan-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-cyan-500 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                BrowserLeaks Geo
              </button>
              <button
                type="button"
                onClick={() => handleAddPane('https://www.openstreetmap.org')}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                OpenStreetMap
              </button>
            </div>
          </div>
        ) : state.layoutMode === 'stage' && stagePane ? (
          <div ref={stageContainerRef} className="flex h-full w-full flex-col gap-0">
            {/* Spotlight Stage */}
            <div
              className="min-h-0 w-full"
              style={{
                height: secondaryPanes.length > 0 ? `${state.stageRatio * 100}%` : '100%',
              }}
            >
              <WebPane
                pane={stagePane}
                waypoints={state.waypoints}
                proxies={state.proxies}
                webviewPreloadUrl={webviewPreloadUrl}
                globalPaused={state.globalPaused}
                isStage={true}
                reloadSignal={reloadSignal}
                onUpdatePane={handleUpdatePane}
                onClosePane={handleClosePane}
                onPromoteToStage={handlePromoteToStage}
                onExecutePaneReload={handleExecutePaneReload}
              />
            </div>

            {secondaryPanes.length > 0 && (
              <>
                {/* Draggable Resizer */}
                <div
                  onMouseDown={() => setIsDraggingDivider(true)}
                  className="group flex h-2.5 shrink-0 cursor-row-resize items-center justify-center"
                  title="Tarik untuk mengubah ukuran Stage"
                >
                  <div className="h-1 w-16 rounded-full bg-slate-700 transition-colors group-hover:bg-cyan-400" />
                </div>

                {/* Secondary Panes Strip */}
                <div
                  className="grid min-h-0 flex-1 gap-2"
                  style={{
                    gridTemplateColumns: `repeat(${Math.min(4, secondaryPanes.length)}, minmax(0, 1fr))`,
                  }}
                >
                  {secondaryPanes.map((pane) => (
                    <WebPane
                      key={pane.id}
                      pane={pane}
                      waypoints={state.waypoints}
                      proxies={state.proxies}
                      webviewPreloadUrl={webviewPreloadUrl}
                      globalPaused={state.globalPaused}
                      isStage={false}
                      reloadSignal={reloadSignal}
                      onUpdatePane={handleUpdatePane}
                      onClosePane={handleClosePane}
                      onPromoteToStage={handlePromoteToStage}
                      onExecutePaneReload={handleExecutePaneReload}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        ) : (
          <div
            className={`grid h-full w-full gap-2 ${getGridClass(state.gridPreset, state.panes.length)}`}
          >
            {state.panes.map((pane) => (
              <WebPane
                key={pane.id}
                pane={pane}
                waypoints={state.waypoints}
                proxies={state.proxies}
                webviewPreloadUrl={webviewPreloadUrl}
                globalPaused={state.globalPaused}
                isStage={false}
                reloadSignal={reloadSignal}
                onUpdatePane={handleUpdatePane}
                onClosePane={handleClosePane}
                onPromoteToStage={handlePromoteToStage}
                onExecutePaneReload={handleExecutePaneReload}
              />
            ))}
          </div>
        )}
      </main>

      {/* Bottom Telemetry Bar */}
      <footer className="flex h-6 shrink-0 items-center justify-between border-t border-slate-800/90 bg-[#0b101b] px-3 text-[11px] text-slate-400 select-none">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <Activity className="h-3 w-3 text-emerald-400" />
            Runtime: <strong className="text-slate-200">{isElectronEnv() ? `Electron (${getPlatformName()})` : 'Browser Preview'}</strong>
          </span>
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3 w-3 text-emerald-400" />
            {state.waypoints.length} Map Points
          </span>
          <span className="inline-flex items-center gap-1">
            <Shield className="h-3 w-3 text-cyan-400" />
            {state.proxies.length} Proxies • VPN:{' '}
            <strong className="text-slate-200">
              {activeVpnProfile ? `${activeVpnProfile.label}${state.vpnSettings.dryRun ? ' (Dry-Run)' : ''}` : 'Off'}
            </strong>
          </span>
        </div>
        <div className="hidden sm:block text-slate-500">
          Klik badge lokasi hijau di header panel untuk langsung pindah titik map & reload
        </div>
      </footer>

      {/* Modals */}
      {showMapModal && (
        <MapStudioModal
          waypoints={state.waypoints}
          panes={state.panes}
          onAddWaypoint={(wp) =>
            setState((prev) => ({
              ...prev,
              waypoints: [...prev.waypoints, wp],
              panes: prev.panes.map((p) => ({
                ...p,
                waypointPoolIds: [...new Set([...p.waypointPoolIds, wp.id])],
              })),
            }))
          }
          onDeleteWaypoint={(id) =>
            setState((prev) => ({
              ...prev,
              waypoints: prev.waypoints.filter((w) => w.id !== id),
              panes: prev.panes.map((p) => ({
                ...p,
                activeWaypointId: p.activeWaypointId === id ? null : p.activeWaypointId,
                waypointPoolIds: p.waypointPoolIds.filter((wid) => wid !== id),
              })),
            }))
          }
          onAssignWaypointToPane={(paneId, wpId) =>
            setState((prev) => ({
              ...prev,
              panes: prev.panes.map((p) =>
                p.id === paneId ? { ...p, geoSpoofEnabled: true, activeWaypointId: wpId } : p
              ),
            }))
          }
          onAssignWaypointToAll={(wpId) =>
            setState((prev) => ({
              ...prev,
              panes: prev.panes.map((p) => ({
                ...p,
                geoSpoofEnabled: true,
                activeWaypointId: wpId,
              })),
            }))
          }
          onScatterPanesRoundRobin={() =>
            setState((prev) => {
              if (prev.waypoints.length === 0) return prev;
              return {
                ...prev,
                panes: prev.panes.map((p, idx) => ({
                  ...p,
                  geoSpoofEnabled: true,
                  activeWaypointId: prev.waypoints[idx % prev.waypoints.length].id,
                })),
              };
            })
          }
          onRotateAllNow={handleRotateAllLocations}
          onClose={() => setShowMapModal(false)}
        />
      )}

      {showVpnModal && (
        <VpnProxyModal
          proxies={state.proxies}
          panes={state.panes}
          waypoints={state.waypoints}
          vpnProfiles={state.vpnProfiles}
          vpnSettings={state.vpnSettings}
          vpnLogs={vpnLogs}
          externalIp={externalIp}
          ipLoading={ipLoading}
          onAddProxies={(nodes) =>
            setState((prev) => {
              const allIds = [...prev.proxies, ...nodes].map((n) => n.id);
              return {
                ...prev,
                proxies: [...prev.proxies, ...nodes],
                panes: prev.panes.map((p) => ({ ...p, proxyPoolIds: allIds })),
              };
            })
          }
          onDeleteProxy={(id) =>
            setState((prev) => ({
              ...prev,
              proxies: prev.proxies.filter((pr) => pr.id !== id),
              panes: prev.panes.map((p) => ({
                ...p,
                activeProxyId: p.activeProxyId === id ? null : p.activeProxyId,
                proxyPoolIds: p.proxyPoolIds.filter((pid) => pid !== id),
              })),
            }))
          }
          onClearAllProxies={() =>
            setState((prev) => ({
              ...prev,
              proxies: [],
              panes: prev.panes.map((p) => ({
                ...p,
                activeProxyId: null,
                proxyPoolIds: [],
              })),
            }))
          }
          onAssignProxyToPane={(paneId, proxyId) =>
            setState((prev) => ({
              ...prev,
              panes: prev.panes.map((p) =>
                p.id === paneId ? { ...p, activeProxyId: proxyId } : p
              ),
            }))
          }
          onAssignProxyPoolToAll={() =>
            setState((prev) => {
              if (prev.proxies.length === 0) return prev;
              const allIds = prev.proxies.map((pr) => pr.id);
              return {
                ...prev,
                panes: prev.panes.map((p, idx) => ({
                  ...p,
                  activeProxyId: prev.proxies[idx % prev.proxies.length].id,
                  proxyPoolIds: allIds,
                  autoReload: { ...p.autoReload, rotateProxyOnReload: true },
                })),
              };
            })
          }
          onUpdateVpnSettings={(updater) =>
            setState((prev) => ({ ...prev, vpnSettings: updater(prev.vpnSettings) }))
          }
          onAddVpnProfile={(profile) =>
            setState((prev) => ({
              ...prev,
              vpnProfiles: [...prev.vpnProfiles, profile],
            }))
          }
          onDeleteVpnProfile={(id) =>
            setState((prev) => ({
              ...prev,
              vpnProfiles: prev.vpnProfiles.filter((v) => v.id !== id),
              vpnSettings: {
                ...prev.vpnSettings,
                activeProfileId:
                  prev.vpnSettings.activeProfileId === id ? null : prev.vpnSettings.activeProfileId,
              },
            }))
          }
          onConnectVpn={handleConnectVpn}
          onDisconnectVpn={handleDisconnectVpn}
          onRefreshIp={() => void refreshIp()}
          onClose={() => setShowVpnModal(false)}
        />
      )}

      {showShareModal && (
        <ShareLayoutModal
          state={state}
          onImportLayout={(imported) =>
            setState((prev) => ({
              ...prev,
              layoutMode: imported.layoutMode,
              gridPreset: imported.gridPreset,
              stagePaneId: imported.stagePaneId,
              stageRatio: imported.stageRatio,
              panes: imported.panes,
              waypoints: imported.waypoints.length > 0 ? imported.waypoints : prev.waypoints,
              proxies:
                imported.proxies && imported.proxies.length > 0 ? imported.proxies : prev.proxies,
            }))
          }
          onClose={() => setShowShareModal(false)}
        />
      )}

      {showCampaignModal && (
        <CampaignModal
          config={state.campaign}
          runtime={campaignRuntime}
          remainingSec={campaignRemainingSec}
          vpnCount={state.vpnProfiles.length}
          proxyCount={state.proxies.length}
          waypointCount={state.waypoints.length}
          vpnDryRun={state.vpnSettings.dryRun}
          onUpdateConfig={(updater) =>
            setState((prev) => ({ ...prev, campaign: updater(prev.campaign) }))
          }
          onStart={handleStartCampaign}
          onStop={handleStopCampaign}
          onNextBatchNow={() => void runCampaignBatch(false)}
          onResetStats={() =>
            setCampaignRuntime((prev) => ({
              ...prev,
              cycleCount: 1,
              batchNumber: 0,
              visitedInCycle: [],
              urlRunCounts: {},
            }))
          }
          onClose={() => setShowCampaignModal(false)}
        />
      )}
    </div>
  );
}
