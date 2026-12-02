// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Street / ground-angle eyes — curb·alley·fence viewpoints that cast live
 * sun/moon rays for triangulation. Opens Mapillary + Google Street View.
 * Unlock path for meteorology (cloud / eth-cloud).
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { sunAltAz, moonAltAz, destinationPoint } from '../astro.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';
import { loadFeaturesFromUrls } from './geojson-fetch.js';

const URLS = [
  '/data/reality/street-ground-home.geojson',
  '/footprint/data/reality/street-ground-home.geojson',
] as const;

const RAY_KM = 2.4;

const LOCK: Readonly<Record<string, string>> = {
  red: '#e74c3c',
  green: '#2ecc71',
  blue: '#3498db',
  magenta: '#e91e63',
  orange: '#f0883e',
  gold: '#f5c542',
  cyan: '#1abc9c',
};

function colorFor(p: Record<string, unknown>): string {
  const lock = String(p['colorLock'] ?? '');
  if (LOCK[lock]) return LOCK[lock]!;
  const kind = String(p['kind'] ?? '');
  if (kind === 'sun-ray') return '#f5c542';
  if (kind === 'moon-ray') return '#c0c8d4';
  if (kind === 'heading-ray') return '#58a6ff';
  return '#f0883e';
}

function mapillaryUrl(lat: number, lon: number, heading: number): string {
  return `https://www.mapillary.com/app/?lat=${lat.toFixed(6)}&lng=${lon.toFixed(6)}&z=17&angle=${Math.round(heading)}`;
}

function googlePanoUrl(lat: number, lon: number, heading: number, pitch: number): string {
  return (
    `https://www.google.com/maps/@?api=1&map_action=pano` +
    `&viewpoint=${lat.toFixed(6)},${lon.toFixed(6)}` +
    `&heading=${Math.round(heading)}&pitch=${Math.round(pitch)}&fov=80`
  );
}

function enrichGroundEyes(seed: readonly GeoJSON.Feature[]): GeoJSON.Feature[] {
  const now = new Date();
  const out: GeoJSON.Feature[] = [];

  for (const feat of seed) {
    if (feat.geometry?.type !== 'Point') {
      out.push(feat);
      continue;
    }
    const [lon, lat] = feat.geometry.coordinates as [number, number];
    const p = { ...(feat.properties ?? {}) } as Record<string, unknown>;
    const heading = Number(p['heading_deg'] ?? 0);
    const pitch = Number(p['pitch_deg'] ?? 10);
    const sun = sunAltAz(lat, lon, now);
    const moon = moonAltAz(lat, lon, now);

    p['sun_alt_deg'] = Math.round(sun.altDeg * 10) / 10;
    p['sun_az_deg'] = Math.round(sun.azDeg * 10) / 10;
    p['moon_alt_deg'] = Math.round(moon.altDeg * 10) / 10;
    p['moon_az_deg'] = Math.round(moon.azDeg * 10) / 10;
    p['mapillary_url'] = mapillaryUrl(lat, lon, heading);
    p['streetview_url'] = googlePanoUrl(lat, lon, heading, pitch);
    p['observed_at'] = now.toISOString();
    p['ground_angle'] = true;

    out.push({
      type: 'Feature',
      geometry: feat.geometry,
      properties: p,
    });

    // Camera heading ray (ground FOV center)
    const headEnd = destinationPoint(lat, lon, heading, 0.12);
    out.push({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [
          [lon, lat],
          [headEnd.lon, headEnd.lat],
        ],
      },
      properties: {
        id: `${String(p['id'])}-heading`,
        name: `${String(p['name'] ?? 'eye')} · look`,
        kind: 'heading-ray',
        colorLock: p['colorLock'],
        bearing_deg: heading,
        parent: p['id'],
      },
    });

    if (sun.altDeg > -6) {
      const sunEnd = destinationPoint(lat, lon, sun.azDeg, RAY_KM);
      out.push({
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [
            [lon, lat],
            [sunEnd.lon, sunEnd.lat],
          ],
        },
        properties: {
          id: `${String(p['id'])}-sun`,
          name: `${String(p['name'] ?? 'eye')} · sun`,
          kind: 'sun-ray',
          az_deg: Math.round(sun.azDeg * 10) / 10,
          alt_deg: Math.round(sun.altDeg * 10) / 10,
          parent: p['id'],
        },
      });
    }

    if (moon.altDeg > -6) {
      const moonEnd = destinationPoint(lat, lon, moon.azDeg, RAY_KM);
      out.push({
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [
            [lon, lat],
            [moonEnd.lon, moonEnd.lat],
          ],
        },
        properties: {
          id: `${String(p['id'])}-moon`,
          name: `${String(p['name'] ?? 'eye')} · moon`,
          kind: 'moon-ray',
          az_deg: Math.round(moon.azDeg * 10) / 10,
          alt_deg: Math.round(moon.altDeg * 10) / 10,
          parent: p['id'],
        },
      });
    }
  }

  return out;
}

export function registerStreetGroundSource(): void {
  registerSource({
    id: dataSourceId('street-ground'),
    name: 'Street Ground Eyes',
    category: 'Local',
    color: hexColorUnchecked('#f0883e'),
    minZoom: 14,
    fetch: async () => {
      const seed = await loadFeaturesFromUrls(URLS);
      if (!seed.length) return [];
      return enrichGroundEyes(seed);
    },
    style: (feat) => {
      const p = ((feat?.properties ?? {}) as Record<string, unknown>);
      const kind = String(p['kind'] ?? '');
      const c = colorFor(p);
      if (kind === 'sun-ray') return { color: c, weight: 2, opacity: 0.85 };
      if (kind === 'moon-ray') return { color: c, weight: 2, opacity: 0.75, dashArray: '4 3' };
      if (kind === 'heading-ray') return { color: c, weight: 3, opacity: 0.95 };
      return { color: c, weight: 2, opacity: 0.85, fillOpacity: 0.55 };
    },
    pointToLayer: (feat, latlng) => {
      const p = ((feat?.properties ?? {}) as Record<string, unknown>);
      const c = colorFor(p);
      return L.circleMarker(latlng, {
        radius: 7,
        color: c,
        fillColor: c,
        fillOpacity: 0.9,
        weight: 2,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? p['id'] ?? 'ground eye'))}</b>`;
      const kind = String(p['kind'] ?? '');
      if (kind === 'street-eye') {
        if (p['heading_deg'] != null) {
          html += `<br>look ${escHtml(String(p['heading_deg']))}° · pitch ${escHtml(String(p['pitch_deg'] ?? ''))}°`;
        }
        if (p['sun_az_deg'] != null) {
          html += `<br>sun az ${escHtml(String(p['sun_az_deg']))}° · alt ${escHtml(String(p['sun_alt_deg']))}°`;
        }
        if (p['moon_az_deg'] != null) {
          html += `<br>moon az ${escHtml(String(p['moon_az_deg']))}° · alt ${escHtml(String(p['moon_alt_deg']))}°`;
        }
        if (p['note']) html += `<br><i>${escHtml(String(p['note']))}</i>`;
        if (p['streetview_url']) {
          html += `<br><a href="${escHtml(String(p['streetview_url']))}" target="_blank" rel="noopener">Google Street View</a>`;
        }
        if (p['mapillary_url']) {
          html += `<br><a href="${escHtml(String(p['mapillary_url']))}" target="_blank" rel="noopener">Mapillary</a>`;
        }
        html += `<br><i>ground angle · unlocks meteorology</i>`;
      } else {
        if (p['az_deg'] != null) html += `<br>az ${escHtml(String(p['az_deg']))}° · alt ${escHtml(String(p['alt_deg'] ?? ''))}°`;
        if (p['bearing_deg'] != null) html += `<br>bearing ${escHtml(String(p['bearing_deg']))}°`;
      }
      return html;
    },
  });
}
