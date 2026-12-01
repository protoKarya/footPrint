// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * UNESCO World Heritage CAD — all inscribed sites with HEIGHT/DEPTH (elevation).
 * Official WHC 2025 list + Open-Meteo / SRTM elevation. Folds into the BODY.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';

const LOCAL = [
  '/data/reality/unesco-heritage-cad.geojson',
  '/footprint/data/reality/unesco-heritage-cad.geojson',
];

const CAT_COLOR: Readonly<Record<string, string>> = {
  Cultural: '#c0392b',
  Natural: '#27ae60',
  Mixed: '#8e44ad',
  C: '#c0392b',
  N: '#27ae60',
  C_N: '#8e44ad',
};

function ftM(ft: unknown): string {
  if (ft == null || ft === '') return '';
  const n = Number(ft);
  if (!Number.isFinite(n)) return String(ft);
  return `${n.toFixed(0)} ft (${(n * 0.3048).toFixed(0)} m)`;
}

export function registerUnescoHeritageSource(): void {
  registerSource({
    id: dataSourceId('unesco-heritage'),
    name: 'UNESCO World Heritage',
    category: 'Global',
    color: hexColorUnchecked('#c0392b'),
    minZoom: 2,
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
    style: () => ({ color: '#c0392b', weight: 1, fillOpacity: 0.75 }),
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const cat = String(p['category'] ?? p['category_short'] ?? '');
      const c = CAT_COLOR[cat] ?? '#c0392b';
      const danger = Boolean(p['danger']);
      return L.circleMarker(latlng, {
        radius: danger ? 7 : 5,
        color: danger ? '#e74c3c' : c,
        fillColor: c,
        fillOpacity: 0.85,
        weight: danger ? 2 : 1,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? 'UNESCO'))}</b>`;
      html += `<br>${escHtml(String(p['category'] ?? ''))} · ${escHtml(String(p['country'] ?? ''))}`;
      if (p['unesco_id']) html += `<br>WHC #${escHtml(String(p['unesco_id']))}`;
      if (p['date_inscribed']) html += `<br>inscribed ${escHtml(String(p['date_inscribed']))}`;
      if (p['criteria']) html += `<br>criteria ${escHtml(String(p['criteria']))}`;
      if (p['height_ft'] != null) html += `<br>HEIGHT ${escHtml(ftM(p['height_ft']))}`;
      if (p['depth_ft'] != null) html += `<br>DEPTH ${escHtml(ftM(p['depth_ft']))} (below sea)`;
      else if (p['elev_ft'] != null) html += `<br>elev ${escHtml(ftM(p['elev_ft']))}`;
      if (p['danger']) html += `<br><b>IN DANGER</b> ${escHtml(String(p['danger_list'] ?? ''))}`;
      html += `<br><i>UNESCO World Heritage · HEIGHT+DEPTH on the BODY</i>`;
      return html;
    },
  });
}
