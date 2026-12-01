// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Parks CAD — US National Parks · Michigan State Parks · Lansing city parks.
 * Vendored OSINT centroids; BR@4422 remains control.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';

const US_NPS = [
  '/data/reality/us-national-parks.geojson',
  '/footprint/data/reality/us-national-parks.geojson',
];
const MI_STATE = [
  '/data/reality/mi-state-parks.geojson',
  '/footprint/data/reality/mi-state-parks.geojson',
];
const LANSING = [
  '/data/reality/lansing-city-parks.geojson',
  '/footprint/data/reality/lansing-city-parks.geojson',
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

function parkPopup(f: GeoJSON.Feature, subtitle: string): string {
  const p = (f.properties ?? {}) as Record<string, unknown>;
  let html = `<b>${escHtml(String(p['name'] ?? 'Park'))}</b>`;
  html += `<br>${escHtml(subtitle)}`;
  if (p['operator']) html += `<br>${escHtml(String(p['operator']))}`;
  if (p['osm']) html += `<br>OSM ${escHtml(String(p['osm']))}`;
  return html;
}

function circle(color: string, radius: number) {
  return (feat: GeoJSON.Feature, latlng: L.LatLng) =>
    L.circleMarker(latlng, {
      radius,
      color,
      fillColor: color,
      fillOpacity: 0.75,
      weight: 1,
    });
}

export function registerParksSources(): void {
  registerSource({
    id: dataSourceId('us-national-parks'),
    name: 'US National Parks',
    category: 'Parks',
    color: hexColorUnchecked('#2ecc71'),
    minZoom: 3,
    fetch: () => loadUrls(US_NPS),
    style: () => ({ color: '#2ecc71', weight: 1, fillOpacity: 0.7 }),
    pointToLayer: circle('#2ecc71', 7),
    popupContent: (f) => parkPopup(f, 'US National Park · OSINT'),
  });

  registerSource({
    id: dataSourceId('mi-state-parks'),
    name: 'MI State Parks',
    category: 'Parks',
    color: hexColorUnchecked('#27ae60'),
    minZoom: 5,
    fetch: () => loadUrls(MI_STATE),
    style: () => ({ color: '#27ae60', weight: 1, fillOpacity: 0.7 }),
    pointToLayer: circle('#27ae60', 6),
    popupContent: (f) => parkPopup(f, 'Michigan State Park / Recreation Area'),
  });

  registerSource({
    id: dataSourceId('lansing-city-parks'),
    name: 'Lansing City Parks',
    category: 'Parks',
    color: hexColorUnchecked('#1abc9c'),
    minZoom: 10,
    fetch: () => loadUrls(LANSING),
    style: () => ({ color: '#1abc9c', weight: 1, fillOpacity: 0.7 }),
    pointToLayer: circle('#1abc9c', 5),
    popupContent: (f) => parkPopup(f, 'Lansing metro city park'),
  });
}
