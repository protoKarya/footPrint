// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Water Flow CAD — Great Lakes · Mississippi · Continental Divide ·
 * Colorado canyon→ocean · Seven Seas.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';

const LOCAL = [
  '/data/reality/water-flow-cad.geojson',
  '/footprint/data/reality/water-flow-cad.geojson',
];

const KIND_COLOR: Readonly<Record<string, string>> = {
  'water-flow-hub': '#1abc9c',
  'great-lake': '#2980b9',
  'flow-gate': '#3498db',
  'river-node': '#16a085',
  'continental-divide': '#8e44ad',
  'ocean-mouth': '#e74c3c',
  'seven-sea': '#2c3e50',
  'flow-axis': '#1abc9c',
  'divide-axis': '#9b59b6',
  'seas-ring': '#34495e',
};

function colorFor(props: Record<string, unknown>): string {
  return KIND_COLOR[String(props['kind'] ?? '')] ?? '#1abc9c';
}

export function registerWaterFlowSource(): void {
  registerSource({
    id: dataSourceId('water-flow'),
    name: 'Water Flow (lakes·rivers·divide·seas)',
    category: 'Global',
    color: hexColorUnchecked('#1abc9c'),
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
    style: (feat) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const c = colorFor(p);
      const kind = String(p['kind'] ?? '');
      const weight =
        kind === 'flow-axis' ? 3 : kind === 'divide-axis' ? 3.5 : kind === 'seas-ring' ? 2 : 1.5;
      return {
        color: c,
        weight,
        opacity: 0.9,
        dashArray: kind === 'divide-axis' || kind === 'seas-ring' ? '8 6' : undefined,
        fillOpacity: 0.7,
      };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const c = colorFor(p);
      const kind = String(p['kind'] ?? '');
      const r =
        kind === 'water-flow-hub'
          ? 11
          : kind === 'great-lake' || kind === 'seven-sea'
            ? 9
            : kind === 'continental-divide' || kind === 'ocean-mouth'
              ? 7
              : 5;
      return L.circleMarker(latlng, {
        radius: r,
        color: c,
        fillColor: c,
        fillOpacity: 0.85,
        weight: 1,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? 'Water Flow'))}</b>`;
      if (p['group']) html += `<br>${escHtml(String(p['group']))}`;
      if (p['river']) html += `<br>river ${escHtml(String(p['river']))}`;
      if (p['ocean']) html += `<br>→ ${escHtml(String(p['ocean']))}`;
      if (p['outflow']) html += `<br>${escHtml(String(p['outflow']))}`;
      if (p['note']) html += `<br><i>${escHtml(String(p['note']))}</i>`;
      if (p['principle']) html += `<br><i>${escHtml(String(p['principle']))}</i>`;
      html += `<br><i>WATER FLOW CAD · lakes · divide · canyon→ocean · 7 seas</i>`;
      return html;
    },
  });
}
