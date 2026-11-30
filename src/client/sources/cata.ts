// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * CATA transit — public OSM network/stops live (no key).
 * Official GTFS zip: open until a stable public URL is confirmed;
 * Transitland v2 needs an API key (human).
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { endpointKey, tryGetEndpoint } from '../../core/manifest.js';
import { proxyPost } from '../api.js';
import { escHtml } from '../html.js';

interface OverpassElement {
  readonly type: string;
  readonly id: number;
  readonly lat?: number;
  readonly lon?: number;
  readonly center?: { readonly lat: number; readonly lon: number };
  readonly tags?: Readonly<Record<string, string>>;
}

interface OverpassResponse {
  readonly elements?: readonly OverpassElement[];
}

const VENDOR = [
  '/data/reality/cata-osm.geojson',
  '/footprint/data/reality/cata-osm.geojson',
  '/data/cata-osm.geojson',
];

function toFeatures(elements: readonly OverpassElement[]): GeoJSON.Feature[] {
  const out: GeoJSON.Feature[] = [];
  for (const el of elements) {
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (lat == null || lon == null) continue;
    const tags = el.tags ?? {};
    out.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lon, lat] },
      properties: {
        id: `${el.type}/${el.id}`,
        name: tags['name'] ?? tags['ref'] ?? 'CATA stop',
        network: tags['network'] ?? 'CATA',
        highway: tags['highway'],
        route_ref: tags['route_ref'] ?? tags['ref'],
        _source: 'cata-osm',
      },
    });
  }
  return out;
}

async function liveOsm(bounds: L.LatLngBounds): Promise<readonly GeoJSON.Feature[]> {
  const overpass = tryGetEndpoint(endpointKey('overpass'));
  if (!overpass) return [];
  const s = bounds.getSouth();
  const w = bounds.getWest();
  const n = bounds.getNorth();
  const e = bounds.getEast();
  const q = `[out:json][timeout:40];(
  node["highway"="bus_stop"](${s},${w},${n},${e});
  node["public_transport"="platform"]["bus"="yes"](${s},${w},${n},${e});
  node["amenity"="bus_station"](${s},${w},${n},${e});
);out center 500;`;
  const data = await proxyPost<OverpassResponse>(overpass, q);
  return toFeatures(data.elements ?? []);
}

async function vendor(): Promise<readonly GeoJSON.Feature[]> {
  for (const url of VENDOR) {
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

export function registerCataSource(): void {
  registerSource({
    id: dataSourceId('cata-stops'),
    name: 'CATA Bus Stops (OSM live)',
    category: 'Transit',
    color: hexColorUnchecked('#3fb950'),
    minZoom: 12,
    fetch: async (bounds) => {
      try {
        const live = await liveOsm(bounds);
        if (live.length) return live;
      } catch {
        /* vendor */
      }
      return vendor();
    },
    style: () => ({ color: '#3fb950', weight: 1, opacity: 0.9, fillOpacity: 0.6 }),
    pointToLayer: (_f, latlng) =>
      L.circleMarker(latlng, {
        radius: 4,
        color: '#3fb950',
        fillColor: '#3fb950',
        fillOpacity: 0.75,
        weight: 1,
      }),
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      return `<b>${escHtml(String(p['name'] ?? 'Bus stop'))}</b><br>${escHtml(String(p['network'] ?? 'CATA'))}<br><i>OSM public · GTFS zip needs stable open URL</i>`;
    },
  });
}
