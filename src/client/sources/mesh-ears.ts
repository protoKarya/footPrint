// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Wire + radio triangulation of mesh ears (Flint APs) and LAN nodes.
 * Flat 192.168.4 LAN — H1/H2 split is geographic (RTT + RSSI), not subnets.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';

const LOCAL = [
  '/data/reality/lan-wire-radio-tri.geojson',
  '/footprint/data/reality/lan-wire-radio-tri.geojson',
  '/data/lan-wire-radio-tri.geojson',
  '/data/gut/mesh-ears-wire-radio.geojson',
];

function colorFor(props: Record<string, unknown>): string {
  const kind = String(props['kind'] ?? '');
  const lock = String(props['colorLock'] ?? '');
  if (lock === 'red') return '#e74c3c';
  if (lock === 'green') return '#2ecc71';
  if (lock === 'blue') return '#3498db';
  const house = String(props['house_guess'] ?? props['house'] ?? '');
  if (kind === 'ear' || kind === 'bssid') {
    if (house === '641' || house === 'H2') return '#3498db';
    if (house === '4422' || house === 'H1') return '#e74c3c';
    return '#3fb950';
  }
  if (kind === 'spine' || kind === 'fiber') return '#f0883e';
  if (kind === 'br') return '#e91e63';
  if (props['wire_ok'] === false) return '#6e7681';
  return '#58a6ff';
}

export function registerMeshEarsSource(): void {
  registerSource({
    id: dataSourceId('mesh-ears'),
    name: 'Mesh Ears (wire·radio)',
    category: 'Local',
    color: hexColorUnchecked('#3fb950'),
    minZoom: 12,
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
      return { color: c, weight: p['kind'] === 'fiber' ? 3 : 1, fillOpacity: 0.55 };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const c = colorFor(p);
      const kind = String(p['kind'] ?? '');
      const r = kind === 'ear' ? 8 : kind === 'bssid' ? 5 : 6;
      return L.circleMarker(latlng, {
        radius: r,
        color: c,
        fillColor: c,
        fillOpacity: 0.75,
        weight: 1,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? p['id'] ?? 'node'))}</b>`;
      if (p['ip']) html += `<br>ip ${escHtml(String(p['ip']))}`;
      if (p['wire_rtt_avg_ms'] != null) html += `<br>wire ${escHtml(String(p['wire_rtt_avg_ms']))} ms`;
      if (p['house_guess']) html += `<br>house ${escHtml(String(p['house_guess']))}`;
      if (p['ssid']) html += `<br>${escHtml(String(p['ssid']))} · sig ${escHtml(String(p['signal'] ?? ''))}`;
      if (p['bssid']) html += `<br>${escHtml(String(p['bssid']))}`;
      if (p['note']) html += `<br><i>${escHtml(String(p['note']))}</i>`;
      return html;
    },
  });
}
