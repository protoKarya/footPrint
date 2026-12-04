// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * LAN1 INNER full mesh (gates+IoT+radio) + OUTER bounce anchors triangulating IN.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';
import { loadFeaturesFromUrls } from './geojson-fetch.js';

const INNER_URLS = [
  '/data/reality/lan1-inner-full-tri.geojson',
  '/footprint/data/reality/lan1-inner-full-tri.geojson',
] as const;

const OUTER_URLS = [
  '/data/reality/outer-bounce-tri.geojson',
  '/footprint/data/reality/outer-bounce-tri.geojson',
] as const;

export function registerLan1InnerOuterSources(): void {
  registerSource({
    id: dataSourceId('lan1-inner-full'),
    name: 'LAN1 INNER · gates+IoT mesh',
    category: 'Local',
    color: hexColorUnchecked('#9b59b6'),
    minZoom: 14,
    fetch: () => loadFeaturesFromUrls(INNER_URLS),
    style: (feat) => {
      const p = (feat?.properties ?? {}) as Record<string, unknown>;
      const kind = String(p['kind'] ?? '');
      const c = String(p['colorLock'] ?? '#9b59b6');
      if (kind === 'lan1-inner-iot') {
        return { color: '#9b59b6', weight: 2, opacity: 0.85, dashArray: '4 3' };
      }
      if (kind === 'lan1-inner-mesh') {
        return { color: '#f5f6fa', weight: 1.5, opacity: 0.7 };
      }
      if (kind === 'lan1-inner-edge') {
        return { color: c || '#1abc9c', weight: 2, opacity: 0.9 };
      }
      return { color: c, weight: 2, opacity: 0.9, fillOpacity: 0.7 };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const c = String(p['colorLock'] ?? '#9b59b6');
      const power = String(p['power'] ?? 'inv');
      const nk = String(p['node_kind'] ?? '');
      let r = nk === 'iot' ? 5 : nk === 'radio' ? 6 : nk === 'infra' ? 7 : 8;
      if (p['rgb']) r += 1;
      return L.circleMarker(latlng, {
        radius: r,
        color: c,
        fillColor: power === 'on' ? c : '#7f8c8d',
        fillOpacity: power === 'on' ? 0.9 : 0.35,
        weight: power === 'on' ? 2 : 1,
        dashArray: power === 'on' ? undefined : '2 3',
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? p['id'] ?? ''))}</b>`;
      if (p['ip']) html += `<br>ip ${escHtml(String(p['ip']))}`;
      if (p['node_kind']) html += `<br>${escHtml(String(p['node_kind']))} · ${escHtml(String(p['role'] ?? ''))}`;
      if (p['power']) html += `<br>power ${escHtml(String(p['power']))}`;
      if (p['rtt_ms'] != null) html += `<br>rtt ${escHtml(String(p['rtt_ms']))} ms`;
      if (p['kind']?.toString().includes('edge') || p['kind']?.toString().includes('mesh')) {
        html += `<br>${escHtml(String(p['from']))} → ${escHtml(String(p['to']))}`;
      }
      html += `<br><i>INNER LAN1 triangulation</i>`;
      return html;
    },
  });

  registerSource({
    id: dataSourceId('outer-bounce-tri'),
    name: 'OUTER bounce · triangulate IN',
    category: 'Local',
    color: hexColorUnchecked('#f1c40f'),
    minZoom: 2,
    fetch: () => loadFeaturesFromUrls(OUTER_URLS),
    style: (feat) => {
      const p = (feat?.properties ?? {}) as Record<string, unknown>;
      const kind = String(p['kind'] ?? '');
      const c = String(p['colorLock'] ?? '#f1c40f');
      if (kind === 'outer-bounce-in') {
        return { color: '#f1c40f', weight: 1.5, opacity: 0.75, dashArray: '8 6' };
      }
      if (kind === 'outer-bounce-rgb') {
        return { color: c, weight: 1.2, opacity: 0.65, dashArray: '2 8' };
      }
      return { color: c, weight: 2, opacity: 0.9, fillOpacity: 0.8 };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const ring = String(p['ring'] ?? '');
      const r = ring === 'world' ? 7 : ring === 'state' ? 6 : 5;
      return L.circleMarker(latlng, {
        radius: r,
        color: '#f1c40f',
        fillColor: '#f39c12',
        fillOpacity: 0.9,
        weight: 2,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? p['id'] ?? p['kind'] ?? ''))}</b>`;
      if (p['ring']) html += `<br>ring ${escHtml(String(p['ring']))}`;
      if (p['from']) html += `<br>${escHtml(String(p['from']))} → ${escHtml(String(p['to'] ?? ''))}`;
      html += `<br><i>OUTER bounce triangulate IN</i>`;
      return html;
    },
  });
}
