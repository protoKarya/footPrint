// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Global lithosphere → local CAD.
 * Plates + Bonin memory (+ live USGS when reachable) as Leaflet overlays.
 * Shared contract: /data/reality/lithosphere.json (vendored) or HUD /data/lithosphere.json
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';

const LOCAL_URLS = [
  '/data/reality/lithosphere.json',
  '/footprint/data/reality/lithosphere.json',
];
const HUD_URLS = [
  '/data/lithosphere.json',
  'https://hud.primals.eco/data/lithosphere.json',
  'http://192.168.4.244:8080/data/lithosphere.json',
  'http://192.168.4.245:8095/data/lithosphere.json',
];

interface LithoPlate {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly coords: readonly (readonly [number, number])[];
}

interface LithoQuake {
  readonly id?: string;
  readonly mag: number;
  readonly place: string;
  readonly lat: number;
  readonly lon: number;
  readonly depth_km?: number;
  readonly time?: string;
  readonly usgs?: string;
  readonly usgs_url?: string;
  readonly note?: string;
}

interface LithosphereDoc {
  readonly plates?: readonly LithoPlate[];
  readonly quakes?: {
    readonly memory?: readonly LithoQuake[];
    readonly live_feed?: string;
  };
  readonly type_colors?: Readonly<Record<string, string>>;
  readonly home?: { readonly lat: number; readonly lon: number; readonly label?: string };
}

async function loadLithosphere(): Promise<LithosphereDoc | null> {
  const urls = [...LOCAL_URLS, ...HUD_URLS];
  for (const url of urls) {
    try {
      const r = await fetch(url, { cache: 'no-store' });
      if (r.ok) return (await r.json()) as LithosphereDoc;
    } catch {
      /* try next */
    }
  }
  return null;
}

function plateColor(type: string, colors?: Readonly<Record<string, string>>): string {
  if (colors && colors[type]) return colors[type];
  if (type === 'subduction') return '#f85149';
  if (type === 'transform') return '#d29922';
  if (type === 'divergence') return '#3fb950';
  return '#58a6ff';
}

function lithoToFeatures(doc: LithosphereDoc): GeoJSON.Feature[] {
  const features: GeoJSON.Feature[] = [];
  const colors = doc.type_colors;

  for (const pl of doc.plates ?? []) {
    if (!pl.coords || pl.coords.length < 2) continue;
    features.push({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: pl.coords.map((c) => [c[0], c[1]]),
      },
      properties: {
        kind: 'plate',
        id: pl.id,
        name: pl.name,
        plateType: pl.type,
        color: plateColor(pl.type, colors),
        _source: 'lithosphere',
      },
    });
  }

  for (const q of doc.quakes?.memory ?? []) {
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [q.lon, q.lat] },
      properties: {
        kind: 'quake-memory',
        id: q.id ?? q.usgs ?? 'quake',
        name: `M${q.mag} ${q.place}`,
        mag: q.mag,
        depth_km: q.depth_km,
        time: q.time,
        usgs: q.usgs,
        usgs_url: q.usgs_url,
        note: q.note,
        color: '#f85149',
        _source: 'lithosphere',
      },
    });
  }

  if (doc.home) {
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [doc.home.lon, doc.home.lat] },
      properties: {
        kind: 'home',
        name: doc.home.label ?? 'HOME · BR',
        color: '#3fb950',
        _source: 'lithosphere',
      },
    });
  }

  return features;
}

export function registerLithosphereSource(): void {
  registerSource({
    id: dataSourceId('lithosphere-plates'),
    name: 'Lithosphere Plates',
    category: 'Global',
    color: hexColorUnchecked('#f85149'),
    minZoom: 0,
    fetch: async (_bounds: L.LatLngBounds): Promise<readonly GeoJSON.Feature[]> => {
      const doc = await loadLithosphere();
      if (!doc) return [];
      return lithoToFeatures(doc);
    },
    style: (feat) => {
      const p = ((feat && feat.properties) || {}) as {
        kind?: string;
        color?: string;
        plateType?: string;
      };
      if (p.kind === 'plate') {
        return {
          color: p.color ?? '#58a6ff',
          weight: p.plateType === 'subduction' ? 3 : 2,
          opacity: 0.85,
          fillOpacity: 0,
        };
      }
      return { color: p.color ?? '#f85149', weight: 1, opacity: 0.9, fillOpacity: 0.4 };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as { kind?: string; mag?: number; color?: string };
      const mag = typeof p.mag === 'number' ? p.mag : 4;
      const r = p.kind === 'home' ? 7 : 4 + mag * 0.6;
      return L.circleMarker(latlng, {
        radius: r,
        color: p.color ?? '#f85149',
        fillColor: p.color ?? '#f85149',
        fillOpacity: 0.65,
        weight: 1,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      if (p['kind'] === 'plate') {
        return `<b>${escHtml(String(p['name'] ?? 'Plate'))}</b><br>Type: ${escHtml(String(p['plateType'] ?? ''))}`;
      }
      if (p['kind'] === 'home') {
        return `<b>${escHtml(String(p['name'] ?? 'Home'))}</b><br>Local footPrint BR · global pin`;
      }
      let html = `<b>${escHtml(String(p['name'] ?? 'Quake'))}</b>`;
      if (p['depth_km'] != null) html += `<br>Depth: ${escHtml(String(p['depth_km']))} km`;
      if (p['time']) html += `<br>${escHtml(String(p['time']))}`;
      if (p['note']) html += `<br><i>${escHtml(String(p['note']))}</i>`;
      if (p['usgs_url']) {
        html += `<br><a href="${escHtml(String(p['usgs_url']))}" target="_blank" rel="noopener">USGS</a>`;
      }
      html += `<br><a href="/footprint/data/reality/bonin-2026-10-25.json" target="_blank">Bonin trace</a>`;
      return html;
    },
  });
}
