// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Artificial boundaries CAD — nations · US states · US counties · ZIP codes.
 * OSINT polys (Natural Earth / Census) + ZIP centroids (polygons too large).
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';

const NATIONS = [
  '/data/reality/admin-nations.geojson',
  '/footprint/data/reality/admin-nations.geojson',
];
const STATES = [
  '/data/reality/admin-us-states.geojson',
  '/footprint/data/reality/admin-us-states.geojson',
];
const COUNTIES = [
  '/data/reality/admin-us-counties.geojson',
  '/footprint/data/reality/admin-us-counties.geojson',
];
const ZIPS = [
  '/data/reality/admin-zip-codes.geojson',
  '/footprint/data/reality/admin-zip-codes.geojson',
];

async function loadUrls(urls: readonly string[]): Promise<GeoJSON.Feature[]> {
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

function polyStyle(color: string, weight: number) {
  return () => ({
    color,
    weight,
    opacity: 0.85,
    fillColor: color,
    fillOpacity: 0.06,
  });
}

function circle(color: string, radius: number) {
  return (_feat: GeoJSON.Feature, latlng: L.LatLng) =>
    L.circleMarker(latlng, {
      radius,
      color,
      fillColor: color,
      fillOpacity: 0.7,
      weight: 1,
    });
}

function adminPopup(f: GeoJSON.Feature, subtitle: string): string {
  const p = (f.properties ?? {}) as Record<string, unknown>;
  let html = `<b>${escHtml(String(p['name'] ?? 'Boundary'))}</b>`;
  html += `<br>${escHtml(subtitle)}`;
  if (p['iso_a3']) html += `<br>ISO ${escHtml(String(p['iso_a3']))}`;
  if (p['continent']) html += `<br>${escHtml(String(p['continent']))}`;
  if (p['fips']) html += `<br>FIPS ${escHtml(String(p['fips']))}`;
  if (p['statefp']) html += `<br>state ${escHtml(String(p['statefp']))}`;
  if (p['zcta']) html += `<br>ZCTA ${escHtml(String(p['zcta']))}`;
  if (p['label']) html += `<br>${escHtml(String(p['label']))}`;
  if (p['artificial']) html += `<br><i>artificial boundary</i>`;
  if (p['source']) html += `<br><i>${escHtml(String(p['source']))}</i>`;
  return html;
}

export function registerAdminBoundarySources(): void {
  registerSource({
    id: dataSourceId('admin-nations'),
    name: 'Nations (world)',
    category: 'Admin',
    color: hexColorUnchecked('#7f8c8d'),
    minZoom: 1,
    fetch: () => loadUrls(NATIONS),
    style: polyStyle('#7f8c8d', 1.2),
    popupContent: (f) => adminPopup(f, 'Nation · Natural Earth 110m'),
  });

  registerSource({
    id: dataSourceId('admin-us-states'),
    name: 'US States',
    category: 'Admin',
    color: hexColorUnchecked('#8e44ad'),
    minZoom: 2,
    fetch: () => loadUrls(STATES),
    style: polyStyle('#8e44ad', 1.5),
    popupContent: (f) => adminPopup(f, 'US State · artificial boundary'),
  });

  registerSource({
    id: dataSourceId('admin-us-counties'),
    name: 'US Counties',
    category: 'Admin',
    color: hexColorUnchecked('#2980b9'),
    minZoom: 4,
    fetch: () => loadUrls(COUNTIES),
    style: polyStyle('#2980b9', 0.8),
    popupContent: (f) => adminPopup(f, 'US County · Census FIPS'),
  });

  registerSource({
    id: dataSourceId('admin-zip-codes'),
    name: 'ZIP Codes (MI · metro)',
    category: 'Admin',
    color: hexColorUnchecked('#16a085'),
    minZoom: 5,
    fetch: () => loadUrls(ZIPS),
    style: () => ({ color: '#16a085', weight: 1, fillOpacity: 0.7 }),
    pointToLayer: circle('#16a085', 4),
    popupContent: (f) => adminPopup(f, 'ZIP / ZCTA centroid'),
  });
}
