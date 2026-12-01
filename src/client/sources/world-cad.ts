// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * WORLD CAD — all continents & countries triangulated via
 * parks · mountains · caves · lakes · buildings. OSINT eat-all.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';

const LOCAL = [
  '/data/reality/world-cad.geojson',
  '/footprint/data/reality/world-cad.geojson',
];

const KIND_COLOR: Readonly<Record<string, string>> = {
  continent: '#e74c3c',
  country: '#9b59b6',
  park: '#27ae60',
  mountain: '#e67e22',
  cave: '#8e44ad',
  lake: '#2980b9',
  building: '#f1c40f',
  city: '#f39c12',
  depression: '#2c3e50',
  'elevation-spot': '#95a5a6',
  focus: '#c0392b',
};

function ftM(ft: unknown): string {
  if (ft == null || ft === '') return '';
  const n = Number(ft);
  if (!Number.isFinite(n)) return String(ft);
  return `${n.toFixed(0)} ft (${(n * 0.3048).toFixed(0)} m)`;
}

export function registerWorldCadSource(): void {
  registerSource({
    id: dataSourceId('world-cad'),
    name: 'World CAD (continents·countries·nature)',
    category: 'Global',
    color: hexColorUnchecked('#e74c3c'),
    minZoom: 1,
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
      const mode = String(p['tri_mode'] ?? '');
      const cont = String(p['continent'] ?? '');
      const c =
        mode === 'continent-bridge'
          ? '#e74c3c'
          : mode.startsWith('country→')
            ? '#1abc9c'
            : mode === 'continent→country'
              ? '#9b59b6'
              : '#3498db';
      return {
        color: c,
        weight: mode === 'continent-bridge' ? 3 : mode === 'continent→country' ? 1.5 : 1.1,
        opacity: 0.7,
        dashArray: mode === 'continent-bridge' || mode.includes('→') ? '8 5' : undefined,
      };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const wk = String(p['world_kind'] ?? '');
      const c = KIND_COLOR[wk] ?? '#e74c3c';
      const r =
        wk === 'continent' ? 12 : wk === 'focus' ? 10 : wk === 'country' ? 6 : wk === 'mountain' || wk === 'cave' ? 5 : 4;
      return L.circleMarker(latlng, {
        radius: r,
        color: c,
        fillColor: c,
        fillOpacity: 0.85,
        weight: wk === 'continent' ? 2 : 1,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? 'world'))}</b>`;
      if (p['world_kind']) html += `<br>${escHtml(String(p['world_kind']))}`;
      if (p['continent']) html += `<br>continent ${escHtml(String(p['continent']))}`;
      if (p['country']) html += `<br>${escHtml(String(p['country']))}`;
      if (p['iso_a3']) html += `<br>ISO ${escHtml(String(p['iso_a3']))}`;
      if (p['height_ft'] != null) html += `<br>HEIGHT ${escHtml(ftM(p['height_ft']))}`;
      if (p['depth_ft'] != null) html += `<br>DEPTH ${escHtml(ftM(p['depth_ft']))}`;
      else if (p['elev_ft'] != null) html += `<br>elev ${escHtml(ftM(p['elev_ft']))}`;
      if (p['tri_mode']) {
        html += `<br>${escHtml(String(p['tri_mode']))}`;
        if (p['dist_km'] != null) html += `<br>${escHtml(String(p['dist_km']))} km`;
      }
      html += `<br><i>WORLD CAD · OSINT eat-all · triangulated</i>`;
      return html;
    },
  });
}
