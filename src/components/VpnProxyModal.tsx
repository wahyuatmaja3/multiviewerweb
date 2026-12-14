import { useState } from 'react';
import {
  Network,
  Play,
  Plus,
  Power,
  RefreshCw,
  Shield,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ExternalIpInfo,
  MapWaypoint,
  PaneConfig,
  ProxyNode,
  ProxyProtocol,
  VpnBackend,
  VpnOperationResult,
  VpnProfile,
  VpnSettings,
} from '../core/types';
import { parseBulkProxies } from '../core/rotator';

interface VpnProxyModalProps {
  proxies: ProxyNode[];
  panes: PaneConfig[];
  waypoints: MapWaypoint[];
  vpnProfiles: VpnProfile[];
  vpnSettings: VpnSettings;
  vpnLogs: VpnOperationResult[];
  externalIp: ExternalIpInfo | null;
  ipLoading: boolean;
  onAddProxies: (nodes: ProxyNode[]) => void;
  onDeleteProxy: (id: string) => void;
  onClearAllProxies: () => void;
  onAssignProxyToPane: (paneId: string, proxyId: string | null) => void;
  onAssignProxyPoolToAll: () => void;
  onUpdateVpnSettings: (updater: (prev: VpnSettings) => VpnSettings) => void;
  onAddVpnProfile: (profile: VpnProfile) => void;
  onDeleteVpnProfile: (id: string) => void;
  onConnectVpn: (profile: VpnProfile) => Promise<void>;
  onDisconnectVpn: () => Promise<void>;
  onRefreshIp: () => void;
  onClose: () => void;
}

export function VpnProxyModal({
  proxies,
  panes,
  waypoints,
  vpnProfiles,
  vpnSettings,
  vpnLogs,
  externalIp,
  ipLoading,
  onAddProxies,
  onDeleteProxy,
  onClearAllProxies,
  onAssignProxyToPane,
  onAssignProxyPoolToAll,
  onUpdateVpnSettings,
  onAddVpnProfile,
  onDeleteVpnProfile,
  onConnectVpn,
  onDisconnectVpn,
  onRefreshIp,
  onClose,
}: VpnProxyModalProps) {
  const [tab, setTab] = useState<'proxy' | 'vpn'>('proxy');
  const [bulkText, setBulkText] = useState('');
  const [defaultProto, setDefaultProto] = useState<ProxyProtocol>('socks5');
  const [targetPaneId, setTargetPaneId] = useState(panes[0]?.id ?? '');
  const [confirmClearProxies, setConfirmClearProxies] = useState(false);

  // New VPN Profile Form
  const [vpnLabel, setVpnLabel] = useState('');
  const [vpnBackend, setVpnBackend] = useState<VpnBackend>(vpnSettings.backend);
  const [vpnTarget, setVpnTarget] = useState('');
  const [vpnWaypointId, setVpnWaypointId] = useState('');
  const [vpnCustomUp, setVpnCustomUp] = useState('');
  const [vpnCustomDown, setVpnCustomDown] = useState('');

  const handleImportBulkProxies = () => {
    const parsed = parseBulkProxies(bulkText, defaultProto);
    if (parsed.length > 0) {
      onAddProxies(parsed);
      setBulkText('');
    }
  };

  const handleAddVpn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vpnLabel.trim() || (!vpnTarget.trim() && vpnBackend !== 'custom')) return;
    onAddVpnProfile({
      id: `vpn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: vpnLabel.trim(),
      backend: vpnBackend,
      target: vpnTarget.trim() || 'custom',
      waypointId: vpnWaypointId || undefined,
      customUpCmd: vpnCustomUp.trim() || undefined,
      customDownCmd: vpnCustomDown.trim() || undefined,
    });
    setVpnLabel('');
    setVpnTarget('');
    setVpnCustomUp('');
    setVpnCustomDown('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex h-[86vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-700 bg-[#0d1424] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-3">
            <Shield className="h-4 w-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              VPN Rotator & Per-Pane Proxy Manager
            </h2>
            <div className="flex rounded-md border border-slate-700 bg-slate-900 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTab('proxy')}
                className={`rounded px-2.5 py-1 font-medium cursor-pointer ${
                  tab === 'proxy' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Per-Pane Proxy ({proxies.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('vpn')}
                className={`rounded px-2.5 py-1 font-medium cursor-pointer ${
                  tab === 'vpn' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Linux System VPN ({vpnProfiles.length})
              </button>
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

        {/* Content */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 text-xs">
          {tab === 'proxy' ? (
            <div className="grid gap-4 md:grid-cols-2">
              {/* Left: Bulk Import & Guide */}
              <div className="space-y-3">
                <div className="rounded-lg border border-slate-800 bg-[#080c14] p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-200">
                      Import Residential / ISP Proxy Pool (HTTP / SOCKS5)
                    </span>
                    <select
                      value={defaultProto}
                      onChange={(e) => setDefaultProto(e.target.value as ProxyProtocol)}
                      className="h-7 rounded border border-slate-700 bg-slate-900 px-2 text-xs text-slate-200"
                    >
                      <option value="http">Default: HTTP</option>
                      <option value="socks5">Default: SOCKS5</option>
                      <option value="https">Default: HTTPS</option>
                    </select>
                  </div>
                  <textarea
                    value={bulkText}
                    onChange={(e) => setBulkText(e.target.value)}
                    rows={6}
                    placeholder={
                      'Satu proxy residential per baris:\nhttp://user:pass@gate.provider.com:7777 # Residential US\nsocks5://user:pass@127.0.0.1:1080 # Node SG\n10.0.0.5:8080:user:pass'
                    }
                    className="w-full rounded border border-slate-700 bg-slate-950 p-2 font-mono text-[11px] text-slate-200 placeholder-slate-600 focus:border-cyan-500 focus:outline-none"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleImportBulkProxies}
                      disabled={!bulkText.trim()}
                      className="inline-flex h-8 items-center gap-1.5 rounded bg-cyan-600 px-3 font-medium text-white hover:bg-cyan-500 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Import ke Pool
                    </button>
                    <button
                      type="button"
                      onClick={onAssignProxyPoolToAll}
                      disabled={proxies.length === 0}
                      className="inline-flex h-8 items-center gap-1.5 rounded border border-emerald-500/40 bg-emerald-500/15 px-3 font-medium text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-40 cursor-pointer"
                    >
                      <Network className="h-3.5 w-3.5" />
                      Sebar & Aktifkan Rotasi Semua Pane
                    </button>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-3 text-[11px] text-slate-400 space-y-1">
                  <div className="font-semibold text-slate-300">Tips Multi-Lokasi VPN + Proxy di Linux:</div>
                  <p>
                    • Jalankan beberapa container VPN (misal <code className="text-cyan-300">gluetun</code> / WireGuard SOCKS5) di port berbeda (<code className="text-cyan-300">127.0.0.1:1081</code>, <code className="text-cyan-300">1082</code>, <code className="text-cyan-300">1083</code>) lalu masukkan ke sini.
                  </p>
                  <p>
                    • Setiap pane memakai Chromium session partition terpisah + WebRTC non-proxied UDP dimatikan agar IP asli tidak bocor.
                  </p>
                </div>
              </div>

              {/* Right: Proxy List & Pane Assignment */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#080c14] p-2.5">
                  <span className="text-slate-400">Terapkan ke Pane:</span>
                  <select
                    value={targetPaneId}
                    onChange={(e) => setTargetPaneId(e.target.value)}
                    className="h-7 flex-1 rounded border border-slate-700 bg-slate-900 px-2 text-xs text-slate-100"
                  >
                    {panes.map((p, idx) => (
                      <option key={p.id} value={p.id}>
                        #{idx + 1} {p.title || p.resolvedUrl}
                      </option>
                    ))}
                  </select>
                  {targetPaneId && (
                    <button
                      type="button"
                      onClick={() => onAssignProxyToPane(targetPaneId, null)}
                      className="rounded bg-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-700 cursor-pointer"
                    >
                      Set Direct
                    </button>
                  )}
                  {proxies.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!confirmClearProxies) {
                          setConfirmClearProxies(true);
                          setTimeout(() => setConfirmClearProxies(false), 3500);
                          return;
                        }
                        onClearAllProxies();
                        setConfirmClearProxies(false);
                      }}
                      className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium cursor-pointer ${
                        confirmClearProxies
                          ? 'bg-rose-600 text-white hover:bg-rose-500'
                          : 'border border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                      }`}
                      title="Hapus semua proxy dari pool"
                    >
                      <Trash2 className="h-3 w-3" />
                      {confirmClearProxies ? 'Klik lagi: Hapus Semua!' : `Delete All (${proxies.length})`}
                    </button>
                  )}
                </div>

                <div className="max-h-[380px] space-y-1.5 overflow-y-auto pr-1">
                  {proxies.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-800 p-6 text-center text-slate-500">
                      Belum ada proxy di pool. Tambahkan di sebelah kiri.
                    </div>
                  ) : (
                    proxies.map((proxy) => {
                      const usedBy = panes.filter((p) => p.activeProxyId === proxy.id);
                      return (
                        <div
                          key={proxy.id}
                          className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 ${
                            usedBy.length > 0
                              ? 'border-cyan-500/40 bg-cyan-500/10'
                              : 'border-slate-800 bg-slate-900/50'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-cyan-300">
                                {proxy.protocol}
                              </span>
                              <span className="truncate font-medium text-slate-100">{proxy.label}</span>
                            </div>
                            <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                              {proxy.host}:{proxy.port}
                              {proxy.username ? ` (auth: ${proxy.username})` : ''}
                            </div>
                            {usedBy.length > 0 && (
                              <div className="mt-0.5 text-[10px] text-cyan-300">
                                Aktif di: {usedBy.map((p) => p.title || p.id).join(', ')}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            {targetPaneId && (
                              <button
                                type="button"
                                onClick={() => onAssignProxyToPane(targetPaneId, proxy.id)}
                                className="rounded bg-cyan-600/80 px-2 py-1 text-[11px] font-medium text-white hover:bg-cyan-500 cursor-pointer"
                              >
                                Pakai
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteProxy(proxy.id)}
                              className="rounded p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {/* Left: Linux VPN Controls & Settings */}
              <div className="space-y-3">
                {/* Current IP Status */}
                <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#080c14] p-3">
                  <div>
                    <div className="text-[11px] text-slate-400">IP Publik Sistem Saat Ini</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100">
                      {externalIp?.ip || 'Belum dicek'}
                      {externalIp?.countryCode ? ` (${externalIp.city || ''} ${externalIp.countryCode})` : ''}
                    </div>
                    {externalIp?.isp && (
                      <div className="text-[11px] text-slate-400">ISP: {externalIp.isp}</div>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={onRefreshIp}
                      disabled={ipLoading}
                      className="inline-flex h-8 items-center gap-1 rounded bg-slate-800 px-2.5 text-slate-200 hover:bg-slate-700 cursor-pointer"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${ipLoading ? 'animate-spin' : ''}`} />
                      Cek IP
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDisconnectVpn()}
                      className="inline-flex h-8 items-center gap-1 rounded border border-rose-500/40 bg-rose-500/15 px-2.5 text-rose-300 hover:bg-rose-500/25 cursor-pointer"
                    >
                      <Power className="h-3.5 w-3.5" />
                      Disconnect
                    </button>
                  </div>
                </div>

                {/* VPN Settings */}
                <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-3 space-y-2.5">
                  <div className="font-semibold text-slate-200">Pengaturan Rotator VPN Linux</div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-slate-400">Default Backend CLI</label>
                      <select
                        value={vpnSettings.backend}
                        onChange={(e) =>
                          onUpdateVpnSettings((prev) => ({
                            ...prev,
                            backend: e.target.value as VpnBackend,
                          }))
                        }
                        className="mt-0.5 h-8 w-full rounded border border-slate-700 bg-slate-950 px-2 text-xs text-slate-100"
                      >
                        <option value="wireguard">WireGuard (wg-quick)</option>
                        <option value="nmcli">NetworkManager (nmcli)</option>
                        <option value="openvpn">OpenVPN (systemd)</option>
                        <option value="mullvad">Mullvad CLI</option>
                        <option value="nordvpn">NordVPN CLI</option>
                        <option value="custom">Custom Linux Script</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400">Interval Auto-Rotate (detik)</label>
                      <input
                        type="number"
                        min={15}
                        value={vpnSettings.autoRotateSec}
                        onChange={(e) =>
                          onUpdateVpnSettings((prev) => ({
                            ...prev,
                            autoRotateSec: Math.max(15, Number(e.target.value) || 120),
                          }))
                        }
                        className="mt-0.5 h-8 w-full rounded border border-slate-700 bg-slate-950 px-2 text-xs text-slate-100"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-slate-300">
                    <input
                      type="checkbox"
                      checked={vpnSettings.autoRotateEnabled}
                      onChange={(e) =>
                        onUpdateVpnSettings((prev) => ({ ...prev, autoRotateEnabled: e.target.checked }))
                      }
                      className="accent-cyan-500"
                    />
                    <span>Aktifkan rotasi VPN otomatis terjadwal</span>
                  </label>

                  <label className="flex items-center gap-2 text-slate-300">
                    <input
                      type="checkbox"
                      checked={vpnSettings.syncWaypointOnVpnSwitch}
                      onChange={(e) =>
                        onUpdateVpnSettings((prev) => ({
                          ...prev,
                          syncWaypointOnVpnSwitch: e.target.checked,
                        }))
                      }
                      className="accent-emerald-500"
                    />
                    <span>Otomatis sinkronkan titik map GPS saat VPN berpindah node</span>
                  </label>

                  <label className="flex items-center gap-2 text-amber-300">
                    <input
                      type="checkbox"
                      checked={vpnSettings.dryRun}
                      onChange={(e) =>
                        onUpdateVpnSettings((prev) => ({ ...prev, dryRun: e.target.checked }))
                      }
                      className="accent-amber-500"
                    />
                    <span>Mode Simulasi (Dry-Run — matikan untuk eksekusi nyata di Linux)</span>
                  </label>
                </div>

                {/* Add VPN Profile */}
                <form onSubmit={handleAddVpn} className="rounded-lg border border-slate-800 bg-[#080c14] p-3 space-y-2">
                  <div className="font-semibold text-slate-200">Tambah Profil Node VPN</div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={vpnLabel}
                      onChange={(e) => setVpnLabel(e.target.value)}
                      placeholder="Label (mis. Tokyo WG)"
                      className="h-7 rounded border border-slate-700 bg-slate-950 px-2 text-xs text-slate-100"
                    />
                    <select
                      value={vpnBackend}
                      onChange={(e) => setVpnBackend(e.target.value as VpnBackend)}
                      className="h-7 rounded border border-slate-700 bg-slate-950 px-2 text-xs text-slate-100"
                    >
                      <option value="wireguard">WireGuard</option>
                      <option value="nmcli">nmcli</option>
                      <option value="openvpn">OpenVPN</option>
                      <option value="mullvad">Mullvad</option>
                      <option value="nordvpn">NordVPN</option>
                      <option value="custom">Custom Script</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={vpnTarget}
                      onChange={(e) => setVpnTarget(e.target.value)}
                      placeholder="Target (wg-jp / jp tyo / Japan)"
                      className="h-7 rounded border border-slate-700 bg-slate-950 px-2 text-xs text-slate-100"
                    />
                    <select
                      value={vpnWaypointId}
                      onChange={(e) => setVpnWaypointId(e.target.value)}
                      className="h-7 rounded border border-slate-700 bg-slate-950 px-2 text-xs text-slate-100"
                    >
                      <option value="">Link Titik Map (Opsional)</option>
                      {waypoints.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  {vpnBackend === 'custom' && (
                    <div className="space-y-1.5">
                      <input
                        type="text"
                        value={vpnCustomUp}
                        onChange={(e) => setVpnCustomUp(e.target.value)}
                        placeholder="Command Connect (mis. sudo wg-quick up wg-jp)"
                        className="h-7 w-full rounded border border-slate-700 bg-slate-950 px-2 font-mono text-[11px] text-slate-100"
                      />
                      <input
                        type="text"
                        value={vpnCustomDown}
                        onChange={(e) => setVpnCustomDown(e.target.value)}
                        placeholder="Command Disconnect (opsional)"
                        className="h-7 w-full rounded border border-slate-700 bg-slate-950 px-2 font-mono text-[11px] text-slate-100"
                      />
                    </div>
                  )}
                  <button
                    type="submit"
                    className="inline-flex h-7 w-full items-center justify-center gap-1 rounded bg-cyan-600 font-medium text-white hover:bg-cyan-500 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Node VPN
                  </button>
                </form>
              </div>

              {/* Right: VPN Profiles & Execution Log */}
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-200">Daftar Node VPN</div>
                  {vpnProfiles.map((profile) => {
                    const isActive = vpnSettings.activeProfileId === profile.id;
                    const linkedWp = waypoints.find((w) => w.id === profile.waypointId);
                    return (
                      <div
                        key={profile.id}
                        className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 ${
                          isActive
                            ? 'border-cyan-500/60 bg-cyan-500/15'
                            : 'border-slate-800 bg-slate-900/50'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                              {profile.backend}
                            </span>
                            <span className="font-medium text-slate-100">{profile.label}</span>
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                            target: {profile.target}
                            {linkedWp ? ` • Map: ${linkedWp.name}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void onConnectVpn(profile)}
                            className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-500 cursor-pointer"
                          >
                            <Play className="h-3 w-3" />
                            {isActive ? 'Reconnect' : 'Connect'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteVpnProfile(profile.id)}
                            className="rounded p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Command Execution Log */}
                <div className="rounded-lg border border-slate-800 bg-[#080c14] p-2.5">
                  <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-slate-300">
                    <Terminal className="h-3.5 w-3.5 text-cyan-400" />
                    Log Eksekusi VPN
                  </div>
                  <div className="max-h-48 space-y-1.5 overflow-y-auto font-mono text-[11px]">
                    {vpnLogs.length === 0 ? (
                      <div className="text-slate-600">Belum ada aktivitas VPN.</div>
                    ) : (
                      vpnLogs.map((log, i) => (
                        <div
                          key={`${log.timestamp}-${i}`}
                          className={`rounded border p-1.5 ${
                            log.ok
                              ? 'border-slate-800 bg-slate-900/60 text-slate-300'
                              : 'border-rose-500/30 bg-rose-950/30 text-rose-300'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] text-slate-500">
                            <span>{new Date(log.timestamp).toLocaleTimeString()}</span>
                            <span>{log.dryRun ? 'DRY-RUN' : log.ok ? 'OK' : 'ERROR'}</span>
                          </div>
                          <div className="text-cyan-300">$ {log.command}</div>
                          {log.stdout && <div className="text-slate-300">{log.stdout}</div>}
                          {log.stderr && <div className="text-rose-400">{log.stderr}</div>}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
