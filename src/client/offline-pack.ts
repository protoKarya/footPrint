// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Client: pack home geode tiles + swap basemap to local pack when offline/packed.
 */
import * as L from 'leaflet';

type OfflineStatus = {
  packing: boolean;
  packed: boolean;
  progress: { done: number; total: number; layer: string };
  manifest: { fetched?: number; failed?: number; status?: string; builtAt?: string } | null;
};

let mapRef: L.Map | null = null;
let packedLayers: { satellite: L.TileLayer; street: L.TileLayer } | null = null;
let pollTimer: number | null = null;

async function fetchStatus(): Promise<OfflineStatus> {
  const r = await fetch('/api/offline/status', { cache: 'no-store' });
  if (!r.ok) return { packing: false, packed: false, progress: { done: 0, total: 0, layer: '' }, manifest: null };
  return (await r.json()) as OfflineStatus;
}

function toast(msg: string): void {
  let el = document.getElementById('fp-earth-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'fp-earth-toast';
    el.className = 'earth-toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  window.setTimeout(() => el?.classList.remove('show'), 2800);
}

function updatePackButton(st: OfflineStatus): void {
  const btn = document.getElementById('btn-pack');
  if (!btn) return;
  if (st.packing) {
    const p = st.progress;
    const pct = p.total > 0 ? Math.round((100 * p.done) / p.total) : 0;
    btn.textContent = `Pack ${String(pct)}%`;
    btn.classList.add('active');
  } else if (st.packed) {
    btn.textContent = 'Packed';
    btn.classList.add('active');
  } else {
    btn.textContent = 'Pack';
    btn.classList.remove('active');
  }
}

function updateNetForPack(st: OfflineStatus): void {
  const el = document.getElementById('status-net');
  if (!el) return;
  if (!navigator.onLine && st.packed) {
    el.textContent = 'OFFLINE · PACKED';
    el.classList.add('net-offline');
    el.classList.remove('net-online');
  } else if (st.packed && navigator.onLine) {
    // keep ONLINE · UNLEASHED but hint pack ready via title
    el.title = `offline pack ready · ${String(st.manifest?.fetched ?? 0)} tiles · ${st.manifest?.builtAt ?? ''}`;
  }
}

function ensurePackedTileLayers(): { satellite: L.TileLayer; street: L.TileLayer } {
  if (packedLayers) return packedLayers;
  packedLayers = {
    satellite: L.tileLayer('/api/offline/tiles/satellite/{z}/{x}/{y}', {
      maxZoom: 24,
      maxNativeZoom: 18,
      attribution: 'Offline pack · Esri imagery',
    }),
    street: L.tileLayer('/api/offline/tiles/street/{z}/{x}/{y}', {
      maxZoom: 24,
      maxNativeZoom: 18,
      attribution: 'Offline pack · OSM',
    }),
  };
  return packedLayers;
}

/** When offline + packed, prefer local tile URLs via layer control swap hint. */
export function applyOfflineBasemapIfNeeded(map: L.Map, packed: boolean): void {
  if (!packed || navigator.onLine) return;
  const layers = ensurePackedTileLayers();
  map.eachLayer((layer) => {
    if (layer instanceof L.TileLayer) map.removeLayer(layer);
  });
  layers.satellite.addTo(map);
  toast('basemap → offline pack');
}

export async function startHomePack(): Promise<void> {
  const r = await fetch('/api/offline/pack', { method: 'POST' });
  if (r.status === 409) {
    toast('pack already running');
    return;
  }
  if (!r.ok) {
    toast('pack failed to start');
    return;
  }
  const body = (await r.json()) as { total?: number };
  toast(`packing home geode · ${String(body.total ?? '?')} tiles`);
  startPolling();
}

function startPolling(): void {
  if (pollTimer != null) return;
  pollTimer = window.setInterval(() => {
    void refreshOfflineStatus();
  }, 1200);
}

export async function refreshOfflineStatus(): Promise<OfflineStatus> {
  const st = await fetchStatus();
  updatePackButton(st);
  updateNetForPack(st);
  if (!st.packing && pollTimer != null) {
    window.clearInterval(pollTimer);
    pollTimer = null;
    if (st.packed) toast(`pack ready · ${String(st.manifest?.fetched ?? 0)} tiles`);
  }
  if (mapRef) applyOfflineBasemapIfNeeded(mapRef, st.packed);
  return st;
}

export function initOfflinePack(map: L.Map): void {
  mapRef = map;
  document.getElementById('btn-pack')?.addEventListener('click', () => {
    void startHomePack();
  });
  void refreshOfflineStatus().then((st) => {
    if (st.packing) startPolling();
  });
  window.addEventListener('offline', () => {
    void refreshOfflineStatus();
  });
}
