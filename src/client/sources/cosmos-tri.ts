// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Local cosmos triangulation — 4422/641 ears + BR rays to MSU / Rapa Nui / deep
 * anchors + sun/moon azimuth rays. Control = BR lock (MY POINT = REALITY).
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';

const LOCAL = [
  '/data/reality/local-cosmos-tri.geojson',
  '/footprint/data/reality/local-cosmos-tri.geojson',
  '/data/local-cosmos-tri.geojson',
  // public floating beacons if local house cosmos scrubbed from HUD
  '/data/reality/osint-tri-beacons.geojson',
  '/footprint/data/reality/osint-tri-beacons.geojson',
];

const COLOR_LOCK: Readonly<Record<string, string>> = {
  red: '#e74c3c',
  green: '#2ecc71',
  blue: '#3498db',
};

function colorFor(props: Record<string, unknown>): string {
  const kind = String(props['kind'] ?? '');
  const lock = String(props['colorLock'] ?? '');
  if (lock && COLOR_LOCK[lock]) return COLOR_LOCK[lock]!;
  if (kind === 'sun-ray') return '#f5c542';
  if (kind === 'moon-ray') return '#c0c8d4';
  if (kind === 'fiber' || kind === 'spine') return '#f0883e';
  if (kind === 'br') return '#e91e63';
  if (kind === 'bearing-ray') {
    if (props['emphasize']) return '#58a6ff';
    return '#9b59b6';
  }
  if (kind === 'far-anchor') {
    const layer = String(props['layer'] ?? '');
    if (layer === 'ancient') return '#f39c12';
    if (layer === 'metro' || layer === 'near' || layer === 'park') return '#1abc9c';
    return '#9b59b6';
  }
  if (kind === 'ear') return '#3fb950';
  return '#58a6ff';
}

export function registerCosmosTriSource(): void {
  registerSource({
    id: dataSourceId('cosmos-tri'),
    name: 'Cosmos Tri (ears·MSU·sky)',
    category: 'Local',
    color: hexColorUnchecked('#f5c542'),
    minZoom: 0,
    fetch: async () => {
      for (const url of LOCAL) {
        try {
          const r = await fetch(url, { cache: 'no-store' });
          if (!r.ok) continue;
          const d = (await r.json()) as GeoJSON.FeatureCollection;
          if (d.features?.length) return d.features;
        } catch {
          /* next */
        }
      }
      return [];
    },
    style: (feat) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const c = colorFor(p);
      const kind = String(p['kind'] ?? '');
      const weight = kind === 'bearing-ray' && p['emphasize'] ? 3 : kind.includes('ray') || kind === 'fiber' ? 2 : 1;
      return { color: c, weight, opacity: 0.85, fillOpacity: 0.55 };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const c = colorFor(p);
      const kind = String(p['kind'] ?? '');
      const r = kind === 'ear' ? 8 : kind === 'br' ? 7 : kind === 'far-anchor' ? 5 : 4;
      return L.circleMarker(latlng, {
        radius: r,
        color: c,
        fillColor: c,
        fillOpacity: 0.8,
        weight: 1,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? p['id'] ?? 'node'))}</b>`;
      if (p['address']) html += `<br>${escHtml(String(p['address']))}`;
      if (p['ip']) html += `<br>ip ${escHtml(String(p['ip']))}`;
      if (p['wire_rtt_avg_ms'] != null) html += `<br>wire ${escHtml(String(p['wire_rtt_avg_ms']))} ms`;
      if (p['bearing_deg'] != null) html += `<br>bearing ${escHtml(String(p['bearing_deg']))}°`;
      if (p['distance_km'] != null) html += `<br>${escHtml(String(p['distance_km']))} km`;
      if (p['az_deg'] != null) html += `<br>az ${escHtml(String(p['az_deg']))}° · alt ${escHtml(String(p['alt_deg'] ?? ''))}°`;
      if (p['note']) html += `<br><i>${escHtml(String(p['note']))}</i>`;
      return html;
    },
  });
}
