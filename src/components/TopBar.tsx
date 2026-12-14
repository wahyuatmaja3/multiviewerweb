import { useState } from 'react';
import {
  Globe,
  Grid,
  LayoutPanelTop,
  ListVideo,
  MapPin,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Share2,
  Shield,
  Shuffle,
} from 'lucide-react';
import type {
  ExternalIpInfo,
  GridPreset,
  LayoutMode,
  VpnProfile,
} from '../core/types';

interface TopBarProps {
  paneCount: number;
  layoutMode: LayoutMode;
  gridPreset: GridPreset;
  globalPaused: boolean;
  externalIp: ExternalIpInfo | null;
  ipLoading: boolean;
  activeVpnProfile: VpnProfile | null;
  campaignRunning: boolean;
  onAddPane: (rawInput: string) => void;
  onChangeLayoutMode: (mode: LayoutMode) => void;
  onChangeGridPreset: (preset: GridPreset) => void;
  onReloadAll: () => void;
  onToggleGlobalPause: () => void;
  onRotateAllLocations: () => void;
  onOpenCampaignModal: () => void;
  onOpenMapStudio: () => void;
  onOpenVpnModal: () => void;
  onOpenShareModal: () => void;
  onRefreshIp: () => void;
}

const QUICK_PRESETS = [
  { label: 'Geo Spoof Test (browserleaks.com/geo)', url: 'https://browserleaks.com/geo' },
  { label: 'OpenStreetMap Live', url: 'https://www.openstreetmap.org' },
  { label: 'IPLeak Check (ipleak.net)', url: 'https://ipleak.net' },
  { label: 'WhatIsMyIPAddress', url: 'https://whatismyipaddress.com' },
  { label: 'Google Maps', url: 'https://www.google.com/maps' },
];

export function TopBar({
  paneCount,
  layoutMode,
  gridPreset,
  globalPaused,
  externalIp,
  ipLoading,
  activeVpnProfile,
  campaignRunning,
  onAddPane,
  onChangeLayoutMode,
  onChangeGridPreset,
  onReloadAll,
  onToggleGlobalPause,
  onRotateAllLocations,
  onOpenCampaignModal,
  onOpenMapStudio,
  onOpenVpnModal,
  onOpenShareModal,
  onRefreshIp,
}: TopBarProps) {
  const [urlInput, setUrlInput] = useState('');
  const [showPresets, setShowPresets] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    onAddPane(urlInput);
    setUrlInput('');
  };

  return (
    <header className="flex flex-wrap items-center gap-2 border-b border-slate-800/90 bg-[#0d1320] px-3 py-2 select-none">
      {/* Brand */}
      <div className="flex items-center gap-2 pr-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/30">
          <Globe className="h-4 w-4" />
        </div>
        <div className="leading-tight">
          <div className="text-xs font-bold tracking-wide text-slate-100">GEOPULSE</div>
          <div className="text-[10px] font-medium text-slate-400">
            Multiviewer • {paneCount} {paneCount === 1 ? 'pane' : 'panes'}
          </div>
        </div>
      </div>

      {/* Smart URL Input */}
      <form onSubmit={handleSubmit} className="relative flex min-w-[260px] flex-1 max-w-md items-center gap-1">
        <div className="relative flex-1">
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="URL, yt:id, tw:channel, @tiktok, atau domain..."
            className="h-8 w-full rounded-md border border-slate-700/80 bg-[#080c14] pl-2.5 pr-16 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setShowPresets((s) => !s)}
            className="absolute right-1 top-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-700"
            title="Quick URL Presets"
          >
            Presets
          </button>
          {showPresets && (
            <div className="absolute left-0 top-9 z-50 w-72 rounded-lg border border-slate-700 bg-[#0f172a] p-1 shadow-xl">
              {QUICK_PRESETS.map((p) => (
                <button
                  key={p.url}
                  type="button"
                  onClick={() => {
                    onAddPane(p.url);
                    setShowPresets(false);
                  }}
                  className="flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-xs text-slate-200 hover:bg-slate-800"
                >
                  <span>{p.label}</span>
                  <Plus className="h-3 w-3 text-cyan-400" />
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          type="submit"
          className="inline-flex h-8 items-center gap-1 rounded-md bg-cyan-600 px-2.5 text-xs font-medium text-white hover:bg-cyan-500 active:bg-cyan-700 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </button>
      </form>

      {/* Layout Mode & Grid Preset */}
      <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#080c14] p-0.5">
        <button
          type="button"
          onClick={() => onChangeLayoutMode('grid')}
          className={`inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium cursor-pointer ${
            layoutMode === 'grid'
              ? 'bg-slate-700 text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
          title="Grid Mode"
        >
          <Grid className="h-3.5 w-3.5" />
          Grid
        </button>
        <button
          type="button"
          onClick={() => onChangeLayoutMode('stage')}
          className={`inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium cursor-pointer ${
            layoutMode === 'stage'
              ? 'bg-slate-700 text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
          title="Stage Spotlight Mode"
        >
          <LayoutPanelTop className="h-3.5 w-3.5" />
          Stage
        </button>
        {layoutMode === 'grid' && (
          <select
            value={gridPreset}
            onChange={(e) => onChangeGridPreset(e.target.value as GridPreset)}
            className="h-7 rounded bg-transparent px-1.5 text-xs text-slate-300 focus:outline-none cursor-pointer"
            title="Grid Columns Preset"
          >
            <option value="auto" className="bg-slate-900">Auto</option>
            <option value="1x1" className="bg-slate-900">1 Col</option>
            <option value="2x1" className="bg-slate-900">2x1</option>
            <option value="2x2" className="bg-slate-900">2x2</option>
            <option value="3x2" className="bg-slate-900">3x2</option>
            <option value="3x3" className="bg-slate-900">3x3</option>
            <option value="4x3" className="bg-slate-900">4x3</option>
          </select>
        )}
      </div>

      {/* Global Actions */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onReloadAll}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-800/80 px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
          title="Reload all panes now"
        >
          <RefreshCw className="h-3.5 w-3.5 text-cyan-400" />
          <span className="hidden sm:inline">Reload All</span>
        </button>

        <button
          type="button"
          onClick={onToggleGlobalPause}
          className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium cursor-pointer ${
            globalPaused
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
              : 'border-slate-700/80 bg-slate-800/80 text-slate-200 hover:bg-slate-700'
          }`}
          title={globalPaused ? 'Resume all auto-reload timers' : 'Pause all auto-reload timers'}
        >
          {globalPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          <span className="hidden md:inline">{globalPaused ? 'Paused' : 'Auto'}</span>
        </button>

        <button
          type="button"
          onClick={onRotateAllLocations}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
          title="Hop all panes to next map point (and reload)"
        >
          <Shuffle className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Hop Map</span>
        </button>

        <button
          type="button"
          onClick={onOpenCampaignModal}
          className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium cursor-pointer ${
            campaignRunning
              ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
              : 'border-slate-700/80 bg-slate-800/80 text-slate-200 hover:bg-slate-700'
          }`}
          title="URL Queue & Auto-Loop Runner (rotasi batch N URL di X tab)"
        >
          <ListVideo className="h-3.5 w-3.5 text-cyan-400" />
          <span>Queue Loop</span>
          {campaignRunning && (
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenMapStudio}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-800/80 px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
          title="Open Interactive Map & Waypoint Studio"
        >
          <MapPin className="h-3.5 w-3.5 text-emerald-400" />
          <span>Map</span>
        </button>

        <button
          type="button"
          onClick={onOpenVpnModal}
          className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium cursor-pointer ${
            activeVpnProfile
              ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25'
              : 'border-slate-700/80 bg-slate-800/80 text-slate-200 hover:bg-slate-700'
          }`}
          title="VPN & Per-Pane Proxy Manager"
        >
          <Shield className="h-3.5 w-3.5 text-cyan-400" />
          <span>VPN / Proxy</span>
        </button>

        <button
          type="button"
          onClick={onOpenShareModal}
          className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-700/80 bg-slate-800/80 px-2 text-xs text-slate-300 hover:bg-slate-700 cursor-pointer"
          title="Export / Import Shareable Layout"
        >
          <Share2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Live IP Pill */}
      <button
        type="button"
        onClick={onRefreshIp}
        className="ml-auto flex h-8 items-center gap-2 rounded-md border border-slate-800 bg-[#080c14] px-2.5 text-xs hover:border-slate-700 cursor-pointer"
        title="Click to refresh external IP lookup"
      >
        <span
          className={`h-2 w-2 rounded-full ${
            ipLoading
              ? 'animate-pulse bg-amber-400'
              : activeVpnProfile
                ? 'bg-cyan-400'
                : 'bg-emerald-400'
          }`}
        />
        <span className="font-mono text-[11px] text-slate-200">
          {ipLoading ? 'Checking IP...' : externalIp?.ip || 'Check IP'}
        </span>
        {externalIp?.countryCode && (
          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300">
            {externalIp.city ? `${externalIp.city}, ` : ''}
            {externalIp.countryCode}
          </span>
        )}
      </button>
    </header>
  );
}
