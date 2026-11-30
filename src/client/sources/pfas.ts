// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * EGLE / MPART Michigan PFAS Sites — PUBLIC ArcGIS FeatureServer, no API key.
 */
import * as L from 'leaflet';
import type { ArcGISFeatureResponse } from '../../types/arcgis.js';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { endpointKey, tryGetEndpoint } from '../../core/manifest.js';
import { proxyGet } from '../api.js';
import { escHtml } from '../html.js';

const VENDOR = [
  '/data/reality/mi-pfas-sites.geojson',
  '/footprint/data/reality/mi-pfas-sites.geojson',
  '/data/mi-pfas-sites.geojson',
];

async function loadVendor(): Promise<readonly GeoJSON.Feature[]> {
  for (const url of VENDOR) {
    try {
      const r = await fetch(url, { cache: 'no-store' });
      if (!r.ok) continue;
      const d = (await r.json()) as ArcGISFeatureResponse;
      if (d.features?.length) return d.features;
    } catch {
      /* next */
    }
  }
  return [];
}

async function livePfas(bounds: L.LatLngBounds): Promise<readonly GeoJSON.Feature[]> {
  const base = tryGetEndpoint(endpointKey('mi-pfas'));
  if (!base) return [];
  const bbox = [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()].join(',');
  const params = new URLSearchParams({
    geometry: bbox,
    geometryType: 'esriGeometryEnvelope',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: '*',
    f: 'geojson',
    outSR: '4326',
    returnGeometry: 'true',
  });
  // PUBLIC view layer 1 = SitesAoisMerge
  const url = `${base}/1/query?${params.toString()}`;
  const data = await proxyGet<ArcGISFeatureResponse>(url);
  return data.features ?? [];
}

export function registerPfasSource(): void {
  registerSource({
    id: dataSourceId('mi-pfas'),
    name: 'EGLE PFAS Sites',
    category: 'Michigan',
    color: hexColorUnchecked('#f85149'),
    minZoom: 7,
    fetch: async (bounds) => {
      try {
        const live = await livePfas(bounds);
        if (live.length) return live;
      } catch {
        /* vendor */
      }
      return loadVendor();
    },
    style: () => ({ color: '#f85149', weight: 1, opacity: 0.9, fillOpacity: 0.5 }),
    pointToLayer: (feat, latlng) =>
      L.circleMarker(latlng, {
        radius: 6,
        color: '#f85149',
        fillColor: '#f85149',
        fillOpacity: 0.7,
        weight: 1,
      }),
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['Name'] ?? p['SiteOrAoi'] ?? 'PFAS site'))}</b>`;
      if (p['Type']) html += `<br>${escHtml(String(p['Type']))}`;
      if (p['City'] || p['County']) {
        html += `<br>${escHtml(String(p['City'] ?? ''))} · ${escHtml(String(p['County'] ?? ''))}`;
      }
      if (p['WebpageSite']) {
        html += `<br><a href="${escHtml(String(p['WebpageSite']))}" target="_blank" rel="noopener">EGLE page</a>`;
      }
      html += `<br><i>MPART / EGLE public open data</i>`;
      return html;
    },
  });
}
