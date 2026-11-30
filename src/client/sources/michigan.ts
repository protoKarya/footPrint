// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Michigan Geographic Framework + OpenData hydro — public ArcGIS, no API key.
 * Live query via proxy; vendored Lansing snapshots as fallback.
 */
import * as L from 'leaflet';
import type { ArcGISFeatureResponse, MichiganRoadProperties } from '../../types/arcgis.js';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { endpointKey, tryGetEndpoint } from '../../core/manifest.js';
import { MI_ROADS_LAYER } from '../../constants.js';
import { proxyGet } from '../api.js';
import { escHtml } from '../html.js';

const FW_LAYERS = {
  counties: 0,
  railroads: 9,
  schoolDistricts: 10,
  intermediateSchoolDistricts: 21,
  roads: MI_ROADS_LAYER,
} as const;

const HYDRO_LAYERS = {
  lines: 2,
  polys: 17,
  lakes: 23,
} as const;

const VENDOR: Readonly<Record<string, readonly string[]>> = {
  counties: ['/data/reality/mi-counties.geojson', '/footprint/data/reality/mi-counties.geojson', '/data/mi-counties.geojson'],
  rail: ['/data/reality/mi-rail-lansing.geojson', '/footprint/data/reality/mi-rail-lansing.geojson', '/data/mi-rail-lansing.geojson'],
  schools: [
    '/data/reality/mi-school-districts-lansing.geojson',
    '/footprint/data/reality/mi-school-districts-lansing.geojson',
    '/data/mi-school-districts-lansing.geojson',
  ],
  'hydro-lines': [
    '/data/reality/mi-hydro-lines-lansing.geojson',
    '/footprint/data/reality/mi-hydro-lines-lansing.geojson',
    '/data/mi-hydro-lines-lansing.geojson',
  ],
  'hydro-polys': [
    '/data/reality/mi-hydro-polys-lansing.geojson',
    '/footprint/data/reality/mi-hydro-polys-lansing.geojson',
    '/data/mi-hydro-polys-lansing.geojson',
  ],
  lakes: ['/data/reality/mi-lakes-lansing.geojson', '/footprint/data/reality/mi-lakes-lansing.geojson', '/data/mi-lakes-lansing.geojson'],
};

function bboxParam(bounds: L.LatLngBounds): string {
  return [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()].join(',');
}

async function liveFramework(
  layer: number,
  bounds: L.LatLngBounds,
  outFields: string,
): Promise<readonly GeoJSON.Feature[]> {
  const base = tryGetEndpoint(endpointKey('mi-framework'));
  if (!base) return [];
  const params = new URLSearchParams({
    geometry: bboxParam(bounds),
    geometryType: 'esriGeometryEnvelope',
    spatialRel: 'esriSpatialRelIntersects',
    outFields,
    f: 'geojson',
    outSR: '4326',
    returnGeometry: 'true',
  });
  const url = `${base}/${String(layer)}/query?${params.toString()}`;
  const data = await proxyGet<ArcGISFeatureResponse>(url);
  return data.features ?? [];
}

async function liveHydro(
  layer: number,
  bounds: L.LatLngBounds,
): Promise<readonly GeoJSON.Feature[]> {
  const base = tryGetEndpoint(endpointKey('mi-hydro'));
  if (!base) return [];
  const params = new URLSearchParams({
    geometry: bboxParam(bounds),
    geometryType: 'esriGeometryEnvelope',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: '*',
    f: 'geojson',
    outSR: '4326',
    returnGeometry: 'true',
  });
  const url = `${base}/${String(layer)}/query?${params.toString()}`;
  const data = await proxyGet<ArcGISFeatureResponse>(url);
  return data.features ?? [];
}

async function vendorFallback(key: keyof typeof VENDOR): Promise<readonly GeoJSON.Feature[]> {
  for (const url of VENDOR[key]) {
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

async function frameworkOrVendor(
  layer: number,
  bounds: L.LatLngBounds,
  outFields: string,
  vendorKey: keyof typeof VENDOR,
): Promise<readonly GeoJSON.Feature[]> {
  try {
    const live = await liveFramework(layer, bounds, outFields);
    if (live.length) return live;
  } catch {
    /* fall through */
  }
  return vendorFallback(vendorKey);
}

async function hydroOrVendor(
  layer: number,
  bounds: L.LatLngBounds,
  vendorKey: keyof typeof VENDOR,
): Promise<readonly GeoJSON.Feature[]> {
  try {
    const live = await liveHydro(layer, bounds);
    if (live.length) return live;
  } catch {
    /* fall through */
  }
  return vendorFallback(vendorKey);
}

function nameOf(f: GeoJSON.Feature): string {
  const p = (f.properties ?? {}) as Record<string, unknown>;
  return String(p['NAME'] ?? p['LABEL'] ?? p['NME'] ?? p['name'] ?? 'Feature');
}

export function registerMichiganSources(): void {
  registerSource({
    id: dataSourceId('mi-roads'),
    name: 'Road Centerlines',
    category: 'Michigan',
    color: hexColorUnchecked('#78909C'),
    minZoom: 15,
    fetch: async (bounds) => {
      try {
        return await liveFramework(FW_LAYERS.roads, bounds, 'NME,LABEL');
      } catch {
        return [];
      }
    },
    style: () => ({ color: '#78909C', weight: 1.5, opacity: 0.5, dashArray: '4 3' }),
    popupContent: (f) => {
      const p = (f.properties ?? {}) as MichiganRoadProperties;
      return `<b>${escHtml(String(p.NME ?? p.LABEL ?? 'Road'))}</b><br><i>MI Geographic Framework</i>`;
    },
  });

  registerSource({
    id: dataSourceId('mi-counties'),
    name: 'MI Counties',
    category: 'Michigan',
    color: hexColorUnchecked('#58a6ff'),
    minZoom: 6,
    fetch: (bounds) => frameworkOrVendor(FW_LAYERS.counties, bounds, 'NAME,LABEL,FIPSCODE,TYPE', 'counties'),
    style: () => ({ color: '#58a6ff', weight: 2, opacity: 0.8, fillOpacity: 0.04 }),
    popupContent: (f) =>
      `<b>${escHtml(nameOf(f))}</b><br><i>MI County · public Framework</i>`,
  });

  registerSource({
    id: dataSourceId('mi-rail'),
    name: 'Railroads',
    category: 'Michigan',
    color: hexColorUnchecked('#d29922'),
    minZoom: 10,
    fetch: (bounds) => frameworkOrVendor(FW_LAYERS.railroads, bounds, 'NAME,NAME2,FCC,LENGTH', 'rail'),
    style: () => ({ color: '#d29922', weight: 2.5, opacity: 0.85, dashArray: '6 4' }),
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      return `<b>${escHtml(nameOf(f))}</b><br>FCC: ${escHtml(String(p['FCC'] ?? ''))}<br><i>MI Framework rail</i>`;
    },
  });

  registerSource({
    id: dataSourceId('mi-schools'),
    name: 'School Districts',
    category: 'Michigan',
    color: hexColorUnchecked('#bc8cff'),
    minZoom: 9,
    fetch: (bounds) =>
      frameworkOrVendor(FW_LAYERS.schoolDistricts, bounds, 'NAME,LABEL,TYPE,DCODE,ISD', 'schools'),
    style: () => ({ color: '#bc8cff', weight: 1.5, opacity: 0.75, fillOpacity: 0.08 }),
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      return `<b>${escHtml(nameOf(f))}</b><br>ISD: ${escHtml(String(p['ISD'] ?? ''))}<br><i>MI school districts</i>`;
    },
  });

  registerSource({
    id: dataSourceId('mi-hydro-lines'),
    name: 'Hydrography Lines',
    category: 'Michigan',
    color: hexColorUnchecked('#39d3f5'),
    minZoom: 11,
    fetch: (bounds) => hydroOrVendor(HYDRO_LAYERS.lines, bounds, 'hydro-lines'),
    style: () => ({ color: '#39d3f5', weight: 1.5, opacity: 0.7 }),
    popupContent: (f) => `<b>${escHtml(nameOf(f))}</b><br><i>MI OpenData hydro lines</i>`,
  });

  registerSource({
    id: dataSourceId('mi-hydro-polys'),
    name: 'Hydrography Polygons',
    category: 'Michigan',
    color: hexColorUnchecked('#1f6feb'),
    minZoom: 11,
    fetch: (bounds) => hydroOrVendor(HYDRO_LAYERS.polys, bounds, 'hydro-polys'),
    style: () => ({ color: '#1f6feb', weight: 1, opacity: 0.7, fillColor: '#1f6feb', fillOpacity: 0.2 }),
    popupContent: (f) => `<b>${escHtml(nameOf(f))}</b><br><i>MI OpenData hydro polys</i>`,
  });

  registerSource({
    id: dataSourceId('mi-lakes'),
    name: 'Inland Lakes',
    category: 'Michigan',
    color: hexColorUnchecked('#0588c7'),
    minZoom: 10,
    fetch: (bounds) => hydroOrVendor(HYDRO_LAYERS.lakes, bounds, 'lakes'),
    style: () => ({ color: '#0588c7', weight: 1, opacity: 0.8, fillColor: '#0588c7', fillOpacity: 0.35 }),
    popupContent: (f) => `<b>${escHtml(nameOf(f))}</b><br><i>MI lake polygons</i>`,
  });
}
