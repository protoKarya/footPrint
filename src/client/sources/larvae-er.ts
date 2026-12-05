// SPDX-License-Identifier: AGPL-3.0-or-later
/** LARVAE amalgam — ER pins for LAN / WAN / OSINT absorb on the globe. */
import * as L from 'leaflet';
import { isOk } from '@protokarya/rustscript';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';
import { fetchJsonFirst } from './json-fetch.js';

const URLS = [
  '/data/reality/larvae-er.geojson',
  '/footprint/data/reality/larvae-er.geojson',
];

async function load(): Promise<GeoJSON.Feature[]> {
  const res = await fetchJsonFirst<GeoJSON.FeatureCollection>(URLS);
  if (isOk(res) && res.value.features?.length) return res.value.features;
  return [];
}

export function registerLarvaeErSources(): void {
  registerSource({
    id: dataSourceId('larvae-er'),
    name: 'LARVAE ER (amalgam)',
    category: 'Global',
    color: hexColorUnchecked('#7dba8a'),
    minZoom: 2,
    fetch: load,
    style: () => ({
      color: '#7dba8a',
      weight: 2,
      opacity: 0.95,
      fillColor: '#c4a35a',
      fillOpacity: 0.55,
    }),
    pointToLayer: (_feat, latlng) =>
      L.circleMarker(latlng, {
        radius: 9,
        color: '#7dba8a',
        fillColor: '#c4a35a',
        fillOpacity: 0.85,
        weight: 2,
      }),
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      const paths = (p['paths'] ?? {}) as Record<string, string>;
      let html = `<b>${escHtml(String(p['name'] ?? 'LARVAE'))}</b>`;
      html += `<br>${escHtml(String(p['role'] ?? ''))}`;
      if (p['law']) html += `<br><i>${escHtml(String(p['law']))}</i>`;
      for (const [k, v] of Object.entries(paths)) {
        html += `<br><b>${escHtml(k)}</b>: <a href="${escHtml(v)}" target="_blank" rel="noopener">${escHtml(v)}</a>`;
      }
      return html;
    },
  });
}
