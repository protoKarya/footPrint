// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Michigan CAD plate — LP/UP/Lansing/MSU OSINT anchors + spine.
 * Control remains BR@4422; far knowns radiate from home truth.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';

const LOCAL = [
  '/data/reality/michigan-cad-anchors.geojson',
  '/footprint/data/reality/michigan-cad-anchors.geojson',
  '/data/michigan-cad-anchors.geojson',
];

const EXTRA = [
  '/data/reality/msu-campus-osint.geojson',
  '/footprint/data/reality/msu-campus-osint.geojson',
  '/data/reality/lansing-metro-osint.geojson',
  '/footprint/data/reality/lansing-metro-osint.geojson',
  '/data/reality/detroit-metro-osint.geojson',
  '/footprint/data/reality/detroit-metro-osint.geojson',
  '/data/reality/flint-metro-osint.geojson',
  '/footprint/data/reality/flint-metro-osint.geojson',
  '/data/reality/mackinaw-sault-osint.geojson',
  '/footprint/data/reality/mackinaw-sault-osint.geojson',
];

const KIND_COLOR: Readonly<Record<string, string>> = {
  home: '#e74c3c',
  region: '#f5c542',
  hinge: '#e91e63',
  spine: '#f0883e',
  city: '#58a6ff',
  campus: '#bc8cff',
  park: '#3fb950',
  'msu-osm': '#bc8cff',
  'lansing-osm': '#58a6ff',
};

function colorFor(props: Record<string, unknown>): string {
  const lock = String(props['colorLock'] ?? '');
  if (lock === 'red') return '#e74c3c';
  if (lock === 'blue') return '#3498db';
  if (lock === 'green') return '#2ecc71';
  const kind = String(props['kind'] ?? '');
  return KIND_COLOR[kind] ?? '#58a6ff';
}

async function loadUrls(urls: readonly string[]): Promise<GeoJSON.Feature[]> {
  const out: GeoJSON.Feature[] = [];
  for (const url of urls) {
    try {
      const r = await fetch(url, { cache: 'no-store' });
      if (!r.ok) continue;
      const d = (await r.json()) as GeoJSON.FeatureCollection;
      if (d.features?.length) out.push(...d.features);
    } catch {
      /* next */
    }
  }
  return out;
}

export function registerMichiganCadSource(): void {
  registerSource({
    id: dataSourceId('mi-cad'),
    name: 'MI CAD (LP·UP·MSU·Lansing)',
    category: 'Michigan',
    color: hexColorUnchecked('#f5c542'),
    minZoom: 5,
    fetch: async () => {
      const anchors = await loadUrls(LOCAL);
      const extra = await loadUrls(EXTRA);
      return [...anchors, ...extra];
    },
    style: (feat) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const c = colorFor(p);
      const kind = String(p['kind'] ?? '');
      const weight = kind === 'spine' ? 3 : kind === 'region' ? 2 : 1.5;
      return { color: c, weight, opacity: 0.9, fillOpacity: 0.55, dashArray: kind === 'spine' ? '8 4' : undefined };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const c = colorFor(p);
      const kind = String(p['kind'] ?? '');
      const r =
        kind === 'region' || kind === 'hinge' ? 10 : kind === 'campus' || kind === 'home' ? 8 : kind === 'city' ? 7 : 5;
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
      let html = `<b>${escHtml(String(p['name'] ?? p['id'] ?? 'MI CAD'))}</b>`;
      if (p['kind']) html += `<br>${escHtml(String(p['kind']))}`;
      if (p['region']) html += ` · ${escHtml(String(p['region']))}`;
      if (p['osm']) html += `<br>OSM ${escHtml(String(p['osm']))}`;
      html += `<br><i>OSINT CAD · BR@4422 is control</i>`;
      return html;
    },
  });
}
