// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Full-website CAD layer — hud / kevin / nestgate / detroit faces +
 * Kevin ME trail + HUD globe pins + gate body, vendored as site-atlas.geojson.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';

const LOCAL_URLS = [
  '/data/reality/site-atlas.geojson',
  '/footprint/data/reality/site-atlas.geojson',
];
const HUD_URLS = [
  '/data/site-atlas.geojson',
  'http://192.168.4.244:8080/data/site-atlas.geojson',
  'http://192.168.4.245:8095/data/site-atlas.geojson',
  'https://hud.primals.eco/data/site-atlas.geojson',
];

const LAYER_COLORS: Readonly<Record<string, string>> = {
  'site-face': '#c9a84c',
  'kevin-me': '#3fb950',
  gate: '#58a6ff',
  'page-cluster': '#bc8cff',
  'hud-pin': '#f0883e',
};

interface AtlasDoc {
  readonly type: 'FeatureCollection';
  readonly features?: readonly GeoJSON.Feature[];
  readonly stats?: Readonly<Record<string, number>>;
}

async function loadAtlas(): Promise<AtlasDoc | null> {
  for (const url of [...LOCAL_URLS, ...HUD_URLS]) {
    try {
      const r = await fetch(url, { cache: 'no-store' });
      if (r.ok) return (await r.json()) as AtlasDoc;
    } catch {
      /* try next */
    }
  }
  return null;
}

function colorFor(props: Record<string, unknown> | null | undefined): string {
  const layer = String(props?.['layer'] ?? '');
  return LAYER_COLORS[layer] ?? '#d29922';
}

export function registerWebsiteAtlasSource(): void {
  registerSource({
    id: dataSourceId('website-atlas'),
    name: 'Website Atlas (hud·kevin·nest)',
    category: 'Global',
    color: hexColorUnchecked('#c9a84c'),
    minZoom: 0,
    fetch: async (_bounds: L.LatLngBounds): Promise<readonly GeoJSON.Feature[]> => {
      const doc = await loadAtlas();
      if (!doc?.features) return [];
      return doc.features.map((f) => {
        const props = { ...(f.properties ?? {}), _source: 'website-atlas' };
        return { ...f, properties: props };
      });
    },
    style: (feat) => {
      const c = colorFor((feat && feat.properties) as Record<string, unknown>);
      return { color: c, weight: 1, opacity: 0.9, fillOpacity: 0.45 };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const layer = String(p['layer'] ?? '');
      const r = layer === 'site-face' ? 9 : layer === 'kevin-me' ? 7 : layer === 'gate' ? 6 : 4;
      const c = colorFor(p);
      return L.circleMarker(latlng, {
        radius: r,
        color: c,
        fillColor: c,
        fillOpacity: 0.7,
        weight: 1,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? p['id'] ?? 'pin'))}</b>`;
      if (p['layer']) html += `<br><i>${escHtml(String(p['layer']))}</i>`;
      if (p['site']) html += `<br>site: ${escHtml(String(p['site']))}`;
      if (p['kind']) html += `<br>kind: ${escHtml(String(p['kind']))}`;
      if (p['note']) html += `<br>${escHtml(String(p['note']))}`;
      if (p['href']) {
        const href = String(p['href']);
        html += `<br><a href="${escHtml(href)}" target="_blank" rel="noopener">${escHtml(href)}</a>`;
      }
      return html;
    },
  });
}
