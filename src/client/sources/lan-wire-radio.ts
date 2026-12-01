// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * LAN1↔LAN2 wire·radio CAD — PRIVATE.
 * RADIO = straight (~50 ft). WIRE = meander wave (~80 m fiber).
 * Track · count · time every line. OSINT exits via privacy triad only.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';

const URLS = [
  '/data/reality/lan-wire-radio-cad.geojson',
  '/footprint/data/reality/lan-wire-radio-cad.geojson',
];

const CH_COLOR: Readonly<Record<string, string>> = {
  wire: '#3498db',
  radio: '#2ecc71',
  land: '#e67e22',
};

async function load(): Promise<GeoJSON.Feature[]> {
  for (const url of URLS) {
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
}

export function registerLanWireRadioSource(): void {
  registerSource({
    id: dataSourceId('lan-wire-radio'),
    name: 'LAN1↔LAN2 Wire·Radio CAD (private)',
    category: 'Local',
    color: hexColorUnchecked('#3498db'),
    minZoom: 15,
    fetch: load,
    style: (feat) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const kind = String(p['kind'] ?? '');
      const ch = String(p['channel'] ?? '');
      const c = CH_COLOR[ch] ?? '#95a5a6';
      const isFace = kind.includes('face');
      const isMeander = p['geometry_model'] === 'meander-wave';
      if (kind === 'lan-membrane') {
        return { color: '#e74c3c', weight: 2, opacity: 0.7, fillColor: '#e74c3c', fillOpacity: 0.04, dashArray: '12 6' };
      }
      if (kind === 'lan-predict-cm') {
        return { color: '#f1c40f', weight: 1.5, opacity: 0.95, fillColor: '#f1c40f', fillOpacity: 0.25 };
      }
      if (kind === 'lan-predict-raw') {
        return { color: '#95a5a6', weight: 1, opacity: 0.5, fillColor: '#bdc3c7', fillOpacity: 0.08, dashArray: '3 3' };
      }
      if (isFace) {
        return { color: c, weight: 1.5, opacity: 0.5, fillColor: c, fillOpacity: 0.08 };
      }
      return {
        color: c,
        weight: isMeander ? 3.5 : ch === 'wire' ? 2.5 : 2,
        opacity: 0.9,
        dashArray: ch === 'radio' ? '5 4' : ch === 'land' ? '10 4' : undefined,
      };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const kind = String(p['kind'] ?? '');
      if (kind === 'osint-self-anchor') {
        return L.circleMarker(latlng, {
          radius: 8,
          color: '#8e44ad',
          fillColor: '#9b59b6',
          fillOpacity: 0.85,
          weight: 2,
        });
      }
      const lock = String(p['colorLock'] ?? '');
      const c =
        lock === 'red' ? '#e74c3c' : lock === 'green' ? '#2ecc71' : lock === 'blue' ? '#3498db' : '#f39c12';
      return L.circleMarker(latlng, {
        radius: kind === 'lan-ear' ? 6 : 7,
        color: c,
        fillColor: c,
        fillOpacity: 0.95,
        weight: 2,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? 'lan line'))}</b>`;
      if (p['line_index'] != null) html += `<br>line #${escHtml(String(p['line_index']))}`;
      if (p['channel']) html += `<br>channel <b>${escHtml(String(p['channel']))}</b>`;
      if (p['geometry_model']) html += `<br>model ${escHtml(String(p['geometry_model']))}`;
      if (p['straight_ft'] != null) html += `<br>straight ${escHtml(String(p['straight_ft']))} ft`;
      if (p['physical_ft'] != null) html += `<br>path ${escHtml(String(p['physical_ft']))} ft`;
      else if (p['path_ft'] != null) html += `<br>path ${escHtml(String(p['path_ft']))} ft`;
      if (p['meander_ratio'] != null && Number(p['meander_ratio']) > 1.05) {
        html += `<br>meander ×${escHtml(String(p['meander_ratio']))}`;
      }
      if (p['time_ms_avg'] != null) html += `<br>time ${escHtml(String(p['time_ms_avg']))} ms avg`;
      if (p['signal'] != null) html += `<br>signal ${escHtml(String(p['signal']))}`;
      if (p['ping'] && typeof p['ping'] === 'object') {
        const ping = p['ping'] as Record<string, unknown>;
        if (ping['avg_ms'] != null) html += `<br>ping ${escHtml(String(ping['avg_ms']))} ms`;
      }
      if (p['radius_mi'] != null) html += `<br>radius ${escHtml(String(p['radius_mi']))} mi (${escHtml(String(p['radius_m']))} m)`;
      if (p['radius_cm'] != null && p['kind'] === 'lan-predict-cm') {
        html += `<br>cm-target ±${escHtml(String(p['radius_cm']))} cm`;
      }
      if (p['rtt_path_m_est'] != null) html += `<br>RTT→path ~${escHtml(String(p['rtt_path_m_est']))} m`;
      if (p['kind'] === 'osint-self-anchor') {
        html += `<br><i>OSINT self-anchor · LAN exits through triad</i>`;
      } else if (String(p['kind'] ?? '').startsWith('lan-predict')) {
        html += `<br><i>Gate prediction · calibrate wire against CAD for cm</i>`;
      } else {
        html += `<br><i>PRIVATE LAN CAD · radio=straight · wire=meander · ¼ mi zone</i>`;
      }
      return html;
    },
  });
}
