import { useMemo } from 'react';
import {
  CheckCircle2,
  Clock,
  ListVideo,
  MapPin,
  Play,
  RefreshCw,
  Shield,
  Shuffle,
  SkipForward,
  Square,
  X,
} from 'lucide-react';
import type {
  CampaignConfig,
  CampaignRuntimeState,
  UrlSelectionMode,
} from '../core/types';
import { parseCampaignUrls } from '../core/campaign';

interface CampaignModalProps {
  config: CampaignConfig;
  runtime: CampaignRuntimeState;
  remainingSec: number;
  vpnCount: number;
  proxyCount: number;
  waypointCount: number;
  vpnDryRun: boolean;
  onUpdateConfig: (updater: (prev: CampaignConfig) => CampaignConfig) => void;
  onStart: () => void;
  onStop: () => void;
  onNextBatchNow: () => void;
  onResetStats: () => void;
  onClose: () => void;
}

const DURATION_PRESETS = [
  { label: '30d', sec: 30 },
  { label: '1m', sec: 60 },
  { label: '2m', sec: 120 },
  { label: '5m', sec: 300 },
  { label: '10m', sec: 600 },
];

export function CampaignModal({
  config,
  runtime,
  remainingSec,
  vpnCount,
  proxyCount,
  waypointCount,
  vpnDryRun,
  onUpdateConfig,
  onStart,
  onStop,
  onNextBatchNow,
  onResetStats,
  onClose,
}: CampaignModalProps) {
  const parsedPool = useMemo(() => parseCampaignUrls(config.rawUrlsText), [config.rawUrlsText]);

  const currentSet = new Set(runtime.currentBatchUrls);
  const visitedSet = new Set(runtime.visitedInCycle);

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-700 bg-[#0d1424] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <ListVideo className="h-4 w-4 text-cyan-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                URL Queue & Auto-Loop Runner
              </h2>
              <p className="text-[11px] text-slate-400">
                Putar N URL secara bergantian di X tab selama durasi tertentu, dengan rotasi VPN & lokasi map acak
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-4 text-xs md:grid-cols-2">
          {/* Left: Configuration */}
          <div className="space-y-3">
            <div className="rounded-lg border border-slate-800 bg-[#080c14] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-semibold text-slate-200">
                  Daftar Target URL (1 per baris)
                </label>
                <span className="rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-[11px] text-cyan-300">
                  {parsedPool.length} URL valid
                </span>
              </div>
              <textarea
                value={config.rawUrlsText}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({ ...prev, rawUrlsText: e.target.value }))
                }
                rows={8}
                placeholder={
                  'Masukkan daftar URL (misal 10 URL):\nhttps://example.com/1\nhttps://example.com/2\nyt:dQw4w9WgXcQ\ntw:channelname'
                }
                className="w-full rounded-md border border-slate-700 bg-slate-950 p-2 font-mono text-[11px] text-slate-200 placeholder-slate-600 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            {/* Batch Parameters */}
            <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-3 space-y-3">
              <div className="font-semibold text-slate-200">Pengaturan Tab, Durasi & Mode</div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400">
                    Jumlah Tab Aktif Bersamaan
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={config.tabCount}
                    onChange={(e) =>
                      onUpdateConfig((prev) => ({
                        ...prev,
                        tabCount: Math.max(1, Math.min(12, Number(e.target.value) || 1)),
                      }))
                    }
                    className="mt-1 h-8 w-full rounded border border-slate-700 bg-slate-950 px-2 font-mono text-xs text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400">
                    Durasi per Batch (detik)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={86400}
                    value={config.durationSec}
                    onChange={(e) =>
                      onUpdateConfig((prev) => ({
                        ...prev,
                        durationSec: Math.max(5, Number(e.target.value) || 120),
                      }))
                    }
                    className="mt-1 h-8 w-full rounded border border-slate-700 bg-slate-950 px-2 font-mono text-xs text-slate-100"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-400 mr-1">Preset Durasi:</span>
                {DURATION_PRESETS.map((p) => (
                  <button
                    key={p.sec}
                    type="button"
                    onClick={() =>
                      onUpdateConfig((prev) => ({ ...prev, durationSec: p.sec }))
                    }
                    className={`rounded px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                      config.durationSec === p.sec
                        ? 'bg-cyan-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-[11px] text-slate-400">Mode Pemilihan URL</label>
                <select
                  value={config.selectionMode}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({
                      ...prev,
                      selectionMode: e.target.value as UrlSelectionMode,
                    }))
                  }
                  className="mt-1 h-8 w-full rounded border border-slate-700 bg-slate-950 px-2 text-xs text-slate-100"
                >
                  <option value="shuffle-cycle">
                    Acak Merata (Semua URL dibuka dulu secara acak baru ulang siklus)
                  </option>
                  <option value="pure-random">
                    Acak Bebas (Pilih URL acak tiap pergantian batch)
                  </option>
                  <option value="sequential">
                    Berurutan (Dari atas ke bawah, lalu looping)
                  </option>
                </select>
              </div>
            </div>

            {/* VPN / Proxy / Map Randomization */}
            <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-3 space-y-2">
              <div className="font-semibold text-slate-200">
                Rotasi VPN, Proxy & Lokasi Map tiap Ganti Batch
              </div>

              <label className="flex items-center justify-between gap-2 text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Ganti Node VPN Linux secara acak ({vpnCount} profil)</span>
                </span>
                <input
                  type="checkbox"
                  checked={config.randomVpnOnSwitch}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({ ...prev, randomVpnOnSwitch: e.target.checked }))
                  }
                  className="accent-cyan-500"
                />
              </label>
              {config.randomVpnOnSwitch && vpnDryRun && (
                <p className="text-[11px] text-amber-300">
                  Catatan: VPN masih dalam Mode Simulasi (Dry-Run). Matikan Dry-Run di menu VPN/Proxy jika ingin mengeksekusi VPN Linux nyata.
                </p>
              )}

              <label className="flex items-center justify-between gap-2 text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Acak titik map GPS berbeda tiap tab ({waypointCount} titik)</span>
                </span>
                <input
                  type="checkbox"
                  checked={config.randomGeoPerTab}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({ ...prev, randomGeoPerTab: e.target.checked }))
                  }
                  className="accent-emerald-500"
                />
              </label>

              <label className="flex items-center justify-between gap-2 text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Shuffle className="h-3.5 w-3.5 text-cyan-300" />
                  <span>Acak proxy berbeda tiap tab ({proxyCount} proxy)</span>
                </span>
                <input
                  type="checkbox"
                  checked={config.randomProxyPerTab}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({ ...prev, randomProxyPerTab: e.target.checked }))
                  }
                  className="accent-cyan-500"
                />
              </label>

              <label className="flex items-center justify-between gap-2 text-slate-300">
                <span>Bersihkan cookie & cache tiap pindah URL</span>
                <input
                  type="checkbox"
                  checked={config.clearStorageOnSwitch}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({ ...prev, clearStorageOnSwitch: e.target.checked }))
                  }
                  className="accent-cyan-500"
                />
              </label>
            </div>
          </div>

          {/* Right: Controls & Live Progress */}
          <div className="flex flex-col space-y-3">
            {/* Control Card */}
            <div className="rounded-lg border border-slate-800 bg-[#080c14] p-3 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      runtime.running ? 'animate-pulse bg-emerald-400' : 'bg-slate-600'
                    }`}
                  />
                  <span className="font-semibold text-slate-100">
                    {runtime.running ? 'LOOP SEDANG BERJALAN' : 'SIAP DIJALANKAN'}
                  </span>
                </div>
                {runtime.running && (
                  <div className="inline-flex items-center gap-1 rounded bg-slate-900 px-2 py-0.5 font-mono text-cyan-300">
                    <Clock className="h-3 w-3" />
                    {formatCountdown(remainingSec)}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded border border-slate-800 bg-slate-900/60 p-2">
                  <div className="text-[10px] text-slate-400">Siklus</div>
                  <div className="font-mono text-sm font-semibold text-slate-100">
                    #{runtime.cycleCount}
                  </div>
                </div>
                <div className="rounded border border-slate-800 bg-slate-900/60 p-2">
                  <div className="text-[10px] text-slate-400">Batch</div>
                  <div className="font-mono text-sm font-semibold text-slate-100">
                    #{runtime.batchNumber}
                  </div>
                </div>
                <div className="rounded border border-slate-800 bg-slate-900/60 p-2">
                  <div className="text-[10px] text-slate-400">VPN Batch Ini</div>
                  <div className="truncate font-mono text-xs font-semibold text-cyan-300 pt-0.5">
                    {runtime.lastVpnLabel || 'Default'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {!runtime.running ? (
                  <button
                    type="button"
                    onClick={() => {
                      onStart();
                      onClose();
                    }}
                    disabled={parsedPool.length === 0}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3 font-semibold text-white hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
                  >
                    <Play className="h-4 w-4" />
                    Mulai Loop ({config.tabCount} Tab • {config.durationSec}d)
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={onStop}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md bg-rose-600 px-3 font-semibold text-white hover:bg-rose-500 cursor-pointer"
                    >
                      <Square className="h-3.5 w-3.5" />
                      Stop Loop
                    </button>
                    <button
                      type="button"
                      onClick={onNextBatchNow}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-3 font-medium text-cyan-300 hover:bg-cyan-500/25 cursor-pointer"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                      Ganti Batch Sekarang
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={onResetStats}
                  className="inline-flex h-9 items-center justify-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 text-slate-300 hover:bg-slate-700 cursor-pointer"
                  title="Reset hitungan siklus & riwayat"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* URL Status Table */}
            <div className="flex min-h-0 flex-1 flex-col rounded-lg border border-slate-800 bg-[#080c14] p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-semibold text-slate-200">Status Antrean URL</span>
                <span className="text-[11px] text-slate-400">
                  {visitedSet.size}/{parsedPool.length} selesai di siklus ini
                </span>
              </div>
              <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
                {parsedPool.length === 0 ? (
                  <div className="py-8 text-center text-slate-500">
                    Masukkan minimal 1 URL di kolom sebelah kiri.
                  </div>
                ) : (
                  parsedPool.map((item, idx) => {
                    const isPlaying = currentSet.has(item.resolvedUrl);
                    const isVisited = visitedSet.has(item.resolvedUrl);
                    const count = runtime.urlRunCounts[item.resolvedUrl] ?? 0;

                    return (
                      <div
                        key={item.resolvedUrl}
                        className={`flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 ${
                          isPlaying
                            ? 'border-emerald-500/50 bg-emerald-500/10'
                            : 'border-slate-800 bg-slate-900/40'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] text-slate-500">
                              #{idx + 1}
                            </span>
                            <span className="truncate font-medium text-slate-200">
                              {item.originalInput}
                            </span>
                          </div>
                          <div className="truncate font-mono text-[10px] text-slate-500">
                            {item.resolvedUrl}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                            ×{count}
                          </span>
                          {isPlaying ? (
                            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                              AKTIF
                            </span>
                          ) : isVisited ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400" />
                          ) : (
                            <span className="text-[10px] text-slate-500">Antre</span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
