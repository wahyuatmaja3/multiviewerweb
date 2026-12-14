import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Crosshair,
  MapPin,
  Plus,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import type { MapWaypoint, PaneConfig } from '../core/types';

interface MapStudioModalProps {
  waypoints: MapWaypoint[];
  panes: PaneConfig[];
  onAddWaypoint: (wp: MapWaypoint) => void;
  onDeleteWaypoint: (id: string) => void;
  onAssignWaypointToPane: (paneId: string, waypointId: string) => void;
  onAssignWaypointToAll: (waypointId: string) => void;
  onScatterPanesRoundRobin: () => void;
  onRotateAllNow: () => void;
  onClose: () => void;
}

export function MapStudioModal({
  waypoints,
  panes,
  onAddWaypoint,
  onDeleteWaypoint,
  onAssignWaypointToPane,
  onAssignWaypointToAll,
  onScatterPanesRoundRobin,
  onRotateAllNow,
  onClose,
}: MapStudioModalProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const [selectedPaneId, setSelectedPaneId] = useState<string>(panes[0]?.id ?? '');
  const [draftName, setDraftName] = useState('');
  const [draftLat, setDraftLat] = useState('-6.2088');
  const [draftLng, setDraftLng] = useState('106.8456');
  const [draftTz, setDraftTz] = useState('Asia/Jakarta');
  const [draftAccuracy, setDraftAccuracy] = useState('25');

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [15, 30],
      zoom: 2,
      worldCopyJump: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    markersLayerRef.current = layerGroup;

    map.on('click', (e: L.LeafletMouseEvent) => {
      const lat = Number(e.latlng.lat.toFixed(5));
      const lng = Number(e.latlng.lng.toFixed(5));
      setDraftLat(String(lat));
      setDraftLng(String(lng));
      if (!draftName.trim()) {
        setDraftName(`Pin ${lat.toFixed(2)}, ${lng.toFixed(2)}`);
      }
    });

    // Ensure proper size calculation inside modal
    setTimeout(() => map.invalidateSize(), 120);

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Re-render markers whenever waypoints or active pane assignments change
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    const activeWpIds = new Set(
      panes.filter((p) => p.geoSpoofEnabled && p.activeWaypointId).map((p) => p.activeWaypointId!)
    );

    for (const wp of waypoints) {
      const isActive = activeWpIds.has(wp.id);
      const assignedPanes = panes
        .filter((p) => p.activeWaypointId === wp.id)
        .map((p) => p.title || p.id);

      const marker = L.circleMarker([wp.lat, wp.lng], {
        radius: isActive ? 9 : 6,
        color: isActive ? '#34d399' : '#38bdf8',
        weight: isActive ? 3 : 2,
        fillColor: wp.color || (isActive ? '#10b981' : '#0284c7'),
        fillOpacity: isActive ? 0.9 : 0.65,
      });

      const popupLines = [
        `<strong>${wp.name}</strong>`,
        `${wp.lat.toFixed(4)}, ${wp.lng.toFixed(4)}`,
        wp.timezone ? `TZ: ${wp.timezone}` : '',
        assignedPanes.length > 0 ? `Aktif di: ${assignedPanes.join(', ')}` : '',
      ].filter(Boolean);

      marker.bindPopup(popupLines.join('<br/>'));
      marker.on('click', () => {
        if (selectedPaneId) {
          onAssignWaypointToPane(selectedPaneId, wp.id);
        }
      });

      marker.addTo(layer);
    }
  }, [waypoints, panes, selectedPaneId, onAssignWaypointToPane]);

  const handleAddCustomWaypoint = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(draftLat);
    const lng = Number(draftLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return;
    }

    const newWp: MapWaypoint = {
      id: `wp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: draftName.trim() || `Point ${lat.toFixed(2)}, ${lng.toFixed(2)}`,
      lat,
      lng,
      accuracyMeters: Math.max(5, Number(draftAccuracy) || 25),
      timezone: draftTz.trim() || undefined,
      color: '#10b981',
    };

    onAddWaypoint(newWp);
    if (selectedPaneId) {
      onAssignWaypointToPane(selectedPaneId, newWp.id);
    }
    mapInstanceRef.current?.flyTo([lat, lng], 8, { duration: 0.7 });
    setDraftName('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-700 bg-[#0d1424] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Interactive Map & Geolocation Waypoints Studio
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onScatterPanesRoundRobin}
              className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-xs font-medium text-cyan-300 hover:bg-cyan-500/25 cursor-pointer"
              title="Sebar titik map berbeda ke setiap pane secara otomatis"
            >
              <Crosshair className="h-3.5 w-3.5" />
              Sebar Titik ke Semua Pane
            </button>
            <button
              type="button"
              onClick={onRotateAllNow}
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Hop Semua Pane Sekarang
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Map Canvas */}
          <div className="relative flex-1 bg-[#080c14]">
            <div ref={mapContainerRef} className="dark-map-tiles h-full w-full" />
            <div className="pointer-events-none absolute left-3 top-3 z-[400] rounded-md border border-slate-700/80 bg-slate-950/85 px-2.5 py-1.5 text-[11px] text-slate-300 shadow">
              Klik di mana saja pada peta untuk mengambil koordinat baru, atau klik pin untuk memindahkan pane terpilih.
            </div>
          </div>

          {/* Right Sidebar */}
          <aside className="flex w-full shrink-0 flex-col border-t border-slate-800 bg-[#0b1120] md:w-88 md:border-l md:border-t-0">
            {/* Target Pane Selector */}
            <div className="border-b border-slate-800 p-3 space-y-1.5 text-xs">
              <label className="block text-[11px] font-medium text-slate-400">
                Target Pane saat Klik Titik Map
              </label>
              <select
                value={selectedPaneId}
                onChange={(e) => setSelectedPaneId(e.target.value)}
                className="h-8 w-full rounded border border-slate-700 bg-slate-900 px-2 text-xs text-slate-100"
              >
                {panes.map((p, idx) => (
                  <option key={p.id} value={p.id}>
                    #{idx + 1} {p.title || p.resolvedUrl}
                  </option>
                ))}
              </select>
            </div>

            {/* Add Custom Pin Form */}
            <form onSubmit={handleAddCustomWaypoint} className="border-b border-slate-800 p-3 space-y-2 text-xs">
              <div className="font-medium text-slate-200">Tambah Titik Map Baru</div>
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Nama lokasi (mis. Bandung, ID)"
                className="h-7 w-full rounded border border-slate-700 bg-slate-950 px-2 text-xs text-slate-100"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={draftLat}
                  onChange={(e) => setDraftLat(e.target.value)}
                  placeholder="Latitude"
                  className="h-7 rounded border border-slate-700 bg-slate-950 px-2 font-mono text-xs text-slate-100"
                />
                <input
                  type="text"
                  value={draftLng}
                  onChange={(e) => setDraftLng(e.target.value)}
                  placeholder="Longitude"
                  className="h-7 rounded border border-slate-700 bg-slate-950 px-2 font-mono text-xs text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={draftTz}
                  onChange={(e) => setDraftTz(e.target.value)}
                  placeholder="Timezone (Asia/Jakarta)"
                  className="h-7 rounded border border-slate-700 bg-slate-950 px-2 text-xs text-slate-100"
                />
                <input
                  type="number"
                  min={1}
                  value={draftAccuracy}
                  onChange={(e) => setDraftAccuracy(e.target.value)}
                  placeholder="Akurasi (m)"
                  className="h-7 rounded border border-slate-700 bg-slate-950 px-2 text-xs text-slate-100"
                />
              </div>
              <button
                type="submit"
                className="inline-flex h-7 w-full items-center justify-center gap-1 rounded bg-emerald-600 font-medium text-white hover:bg-emerald-500 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Simpan & Terapkan ke Pane
              </button>
            </form>

            {/* Saved Waypoints List */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {waypoints.map((wp) => {
                const usedBy = panes.filter((p) => p.activeWaypointId === wp.id);
                return (
                  <div
                    key={wp.id}
                    className={`rounded-lg border p-2 text-xs transition-colors ${
                      usedBy.length > 0
                        ? 'border-emerald-500/40 bg-emerald-500/10'
                        : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          mapInstanceRef.current?.flyTo([wp.lat, wp.lng], 7, { duration: 0.6 });
                          if (selectedPaneId) onAssignWaypointToPane(selectedPaneId, wp.id);
                        }}
                        className="text-left flex-1 cursor-pointer"
                      >
                        <div className="font-medium text-slate-100">{wp.name}</div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {wp.lat.toFixed(4)}, {wp.lng.toFixed(4)}
                          {wp.timezone ? ` • ${wp.timezone}` : ''}
                        </div>
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onAssignWaypointToAll(wp.id)}
                          className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-cyan-300 hover:bg-slate-700 cursor-pointer"
                          title="Terapkan titik ini ke semua pane"
                        >
                          All
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteWaypoint(wp.id)}
                          className="rounded p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer"
                          title="Hapus waypoint"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    {usedBy.length > 0 && (
                      <div className="mt-1 text-[10px] text-emerald-300">
                        Aktif: {usedBy.map((p) => p.title || p.id).join(', ')}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
