// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * REDOX ingest — KenshiReborn Mercator gates + Kenshi symbolic atlas.
 * Network as 3D world ↔ footPrint CAD. HUD: kenshi-reborn.html
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';

async function load(urls: readonly string[]): Promise<GeoJSON.Feature[]> {
  for (const url of urls) {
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

export function registerMercatorKenshiSources(): void {
  registerSource({
    id: dataSourceId('mercator-cad'),
    name: 'Mercator Gates (KenshiReborn ORC)',
    category: 'Local',
    color: hexColorUnchecked('#f39c12'),
    minZoom: 12,
    fetch: () =>
      load(['/data/reality/mercator-cad.geojson', '/footprint/data/reality/mercator-cad.geojson']),
    style: (feat) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const media = String(p['media'] ?? '');
      const kind = String(p['kind'] ?? '');
      if (kind === 'mercator-zone') {
        return { color: '#f39c12', weight: 1, opacity: 0.5, fillColor: '#e67e22', fillOpacity: 0.06, dashArray: '6 4' };
      }
      const c = media === 'fiber' ? '#3498db' : media === 'radio' ? '#2ecc71' : media === 'wan' ? '#9b59b6' : '#95a5a6';
      return {
        color: c,
        weight: media === 'fiber' ? 3 : 2,
        opacity: 0.85,
        dashArray: media === 'radio' ? '5 4' : undefined,
      };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const alive = p['alive'] !== false;
      const c = alive ? '#f39c12' : '#7f8c8d';
      return L.circleMarker(latlng, {
        radius: alive ? 8 : 5,
        color: c,
        fillColor: c,
        fillOpacity: alive ? 0.9 : 0.4,
        weight: 2,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? 'mercator'))}</b>`;
      if (p['role']) html += `<br>${escHtml(String(p['role']))}`;
      if (p['ip']) html += `<br>${escHtml(String(p['ip']))}`;
      if (p['shape']) html += `<br>shape ${escHtml(String(p['shape']))}`;
      if (p['alive'] != null) html += `<br>${p['alive'] ? 'ALIVE' : 'DOWN'}`;
      if (p['media']) html += `<br>${escHtml(String(p['media']))}`;
      if (p['game_x'] != null) {
        html += `<br>game (${escHtml(String(p['game_x']))}, ${escHtml(String(p['game_y']))}, ${escHtml(String(p['game_z']))})`;
      }
      html += `<br><i>Mercator · KenshiReborn ORC · Wave 245</i>`;
      return html;
    },
  });

  registerSource({
    id: dataSourceId('kenshi-atlas'),
    name: 'Kenshi Atlas (symbolic cities)',
    category: 'Global',
    color: hexColorUnchecked('#f2d48a'),
    minZoom: 2,
    fetch: () =>
      load(['/data/reality/kenshi-atlas.geojson', '/footprint/data/reality/kenshi-atlas.geojson']),
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const sky = p['kind'] === 'kenshi-sky';
      const major = p['city_kind'] === 'major';
      return L.circleMarker(latlng, {
        radius: sky ? 6 : major ? 5 : 3,
        color: sky ? '#fff4c2' : '#f2d48a',
        fillColor: sky ? '#ffe08a' : '#c9a227',
        fillOpacity: 0.85,
        weight: 1,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? 'kenshi'))}</b>`;
      if (p['faction']) html += `<br>${escHtml(String(p['faction']))}`;
      if (p['region']) html += `<br>${escHtml(String(p['region']))}`;
      html += `<br><i>Symbolic atlas — not real Earth · labels only</i>`;
      return html;
    },
  });
}
