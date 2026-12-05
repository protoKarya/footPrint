// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Gate body pins — public house/surface-null coords (no login).
 * Precise per-NIC GPS survey still open; houses are the open truth today.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';
import { isOk } from '@protokarya/rustscript';
import { fetchFeatureCollection } from './geojson-fetch.js';

const LOCAL = [
  '/data/reality/gate-body.geojson',
  '/footprint/data/reality/gate-body.geojson',
  '/data/gate-body.geojson',
  '/data/reality/site-atlas.geojson',
  '/data/site-atlas.geojson',
];

function isGateFeature(f: GeoJSON.Feature): boolean {
  const layer = String((f.properties as Record<string, unknown> | null)?.['layer'] ?? '');
  const kind = String((f.properties as Record<string, unknown> | null)?.['kind'] ?? '');
  return layer === 'gate' || kind === 'gate' || layer === 'site-face';
}

export function registerGateBodySource(): void {
  registerSource({
    id: dataSourceId('gate-body'),
    name: 'Gate Body (houses)',
    category: 'Local',
    color: hexColorUnchecked('#58a6ff'),
    minZoom: 12,
    fetch: async () => {
      for (const url of LOCAL) {
        const res = await fetchFeatureCollection(url);
        if (!isOk(res)) continue;
        const feats = res.value.features.filter(isGateFeature);
        if (feats.length) return feats;
      }
      return [];
    },
    style: () => ({ color: '#58a6ff', weight: 1, fillOpacity: 0.6 }),
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const r = String(p['layer']) === 'site-face' ? 8 : 6;
      return L.circleMarker(latlng, {
        radius: r,
        color: '#58a6ff',
        fillColor: '#58a6ff',
        fillOpacity: 0.75,
        weight: 1,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? 'gate'))}</b>`;
      if (p['note']) html += `<br>${escHtml(String(p['note']))}`;
      html += `<br><i>public house coords · survey GPS optional</i>`;
      return html;
    },
  });
}
