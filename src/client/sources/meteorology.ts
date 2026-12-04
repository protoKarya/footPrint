// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Meteorology unlock — Open-Meteo cloud cover, wind, temp at BR.
 * Draws eth-cloud dome (atmosphere + radio fog) once Street Ground is live.
 * Water-lock: fetch via /ext proxy only.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { endpointKey, getEndpoint } from '../../core/manifest.js';
import { destinationPoint } from '../astro.js';
import { proxyGet } from '../api.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';

/** BR lock — control for eth-cloud dome. */
const BR = { lat: 42.68860425, lon: -84.5432722 } as const;

type OpenMeteoCurrent = {
  readonly time?: string;
  readonly temperature_2m?: number;
  readonly cloud_cover?: number;
  readonly weather_code?: number;
  readonly wind_speed_10m?: number;
  readonly wind_direction_10m?: number;
  readonly relative_humidity_2m?: number;
  readonly precipitation?: number;
};

type OpenMeteoResponse = {
  readonly latitude?: number;
  readonly longitude?: number;
  readonly elevation?: number;
  readonly current?: OpenMeteoCurrent;
};

function weatherLabel(code: number | undefined): string {
  if (code == null) return 'unknown';
  if (code === 0) return 'clear';
  if (code <= 3) return 'partly cloudy';
  if (code <= 48) return 'fog / mist';
  if (code <= 67) return 'rain';
  if (code <= 77) return 'snow';
  if (code <= 82) return 'showers';
  if (code <= 99) return 'thunder';
  return `code ${String(code)}`;
}

function ringCoords(lat: number, lon: number, radiusKm: number, n = 48): number[][] {
  const ring: number[][] = [];
  for (let i = 0; i <= n; i++) {
    const bearing = (i / n) * 360;
    const p = destinationPoint(lat, lon, bearing, radiusKm);
    ring.push([p.lon, p.lat]);
  }
  return ring;
}

function buildMetFeatures(cur: OpenMeteoCurrent, elevM: number | undefined): GeoJSON.Feature[] {
  const cloud = Number(cur.cloud_cover ?? 0);
  const windDir = Number(cur.wind_direction_10m ?? 0);
  const windSpd = Number(cur.wind_speed_10m ?? 0);
  const temp = cur.temperature_2m;
  const features: GeoJSON.Feature[] = [];

  // Eth-cloud dome — opacity tracks cloud cover (atmosphere + radio fog)
  const domeR = 0.18 + (cloud / 100) * 0.22;
  features.push({
    type: 'Feature',
    geometry: {
      type: 'Polygon',
      coordinates: [ringCoords(BR.lat, BR.lon, domeR)],
    },
    properties: {
      id: 'eth-cloud-dome',
      name: 'Eth cloud · atmosphere dome',
      kind: 'eth-cloud',
      cloud_cover_pct: cloud,
      weather: weatherLabel(cur.weather_code),
      note: 'Meteorology unlocked from ground eyes — cloud + radio fog over RED·GREEN·BLUE',
      observed_at: cur.time ?? new Date().toISOString(),
    },
  });

  // Inner cloud disc (tighter when clearer)
  const cloudR = 0.06 + (cloud / 100) * 0.14;
  features.push({
    type: 'Feature',
    geometry: {
      type: 'Polygon',
      coordinates: [ringCoords(BR.lat, BR.lon, cloudR)],
    },
    properties: {
      id: 'cloud-cover-disc',
      name: `Cloud cover ${String(Math.round(cloud))}%`,
      kind: 'cloud-cover',
      cloud_cover_pct: cloud,
      weather_code: cur.weather_code,
      weather: weatherLabel(cur.weather_code),
    },
  });

  // Wind vector from BR
  const windKm = Math.max(0.08, Math.min(0.45, windSpd / 40));
  const windEnd = destinationPoint(BR.lat, BR.lon, windDir, windKm);
  features.push({
    type: 'Feature',
    geometry: {
      type: 'LineString',
      coordinates: [
        [BR.lon, BR.lat],
        [windEnd.lon, windEnd.lat],
      ],
    },
    properties: {
      id: 'wind-vector',
      name: `Wind ${windSpd.toFixed(1)} km/h`,
      kind: 'wind-ray',
      az_deg: windDir,
      wind_speed_kmh: windSpd,
      wind_direction_deg: windDir,
    },
  });

  features.push({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [BR.lon, BR.lat] },
    properties: {
      id: 'meteo-br',
      name: 'Meteorology @ BR',
      kind: 'meteo-station',
      temperature_c: temp,
      cloud_cover_pct: cloud,
      humidity_pct: cur.relative_humidity_2m,
      precipitation_mm: cur.precipitation,
      weather: weatherLabel(cur.weather_code),
      weather_code: cur.weather_code,
      wind_speed_kmh: windSpd,
      wind_direction_deg: windDir,
      elev_m: elevM,
      source: 'Open-Meteo',
      unlocked_by: 'street-ground',
      observed_at: cur.time ?? new Date().toISOString(),
    },
  });

  return features;
}

export function registerMeteorologySource(): void {
  registerSource({
    id: dataSourceId('meteorology'),
    name: 'Meteorology · Eth Cloud',
    category: 'Local',
    color: hexColorUnchecked('#7fdbff'),
    minZoom: 3, // show eth-cloud from globe floor up through house
    fetch: async () => {
      try {
        const base = getEndpoint(endpointKey('open-meteo'));
        const url =
          `${base}?latitude=${BR.lat}&longitude=${BR.lon}` +
          `&current=temperature_2m,relative_humidity_2m,precipitation,cloud_cover,weather_code,wind_speed_10m,wind_direction_10m` +
          `&timezone=auto`;
        const data = await proxyGet<OpenMeteoResponse>(url);
        if (!data.current) return [];
        return buildMetFeatures(data.current, data.elevation);
      } catch (e: unknown) {
        console.warn('meteorology fetch failed', e);
        return [];
      }
    },
    style: (feat) => {
      const p = ((feat?.properties ?? {}) as Record<string, unknown>);
      const kind = String(p['kind'] ?? '');
      const cloud = Number(p['cloud_cover_pct'] ?? 40);
      if (kind === 'eth-cloud') {
        return {
          color: '#7fdbff',
          weight: 1.5,
          opacity: 0.55,
          fillColor: '#5dade2',
          fillOpacity: 0.08 + (cloud / 100) * 0.22,
          dashArray: '6 4',
        };
      }
      if (kind === 'cloud-cover') {
        return {
          color: '#ecf0f1',
          weight: 1,
          opacity: 0.7,
          fillColor: '#bdc3c7',
          fillOpacity: 0.12 + (cloud / 100) * 0.35,
        };
      }
      if (kind === 'wind-ray') {
        return { color: '#3498db', weight: 3, opacity: 0.9 };
      }
      return { color: '#7fdbff', weight: 2, opacity: 0.85, fillOpacity: 0.4 };
    },
    pointToLayer: (_feat, latlng) =>
      L.circleMarker(latlng, {
        radius: 8,
        color: '#7fdbff',
        fillColor: '#2980b9',
        fillOpacity: 0.9,
        weight: 2,
      }),
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? 'meteo'))}</b>`;
      if (p['weather']) html += `<br>${escHtml(String(p['weather']))}`;
      if (p['cloud_cover_pct'] != null) html += `<br>cloud ${escHtml(String(p['cloud_cover_pct']))}%`;
      if (p['temperature_c'] != null) html += `<br>temp ${escHtml(String(p['temperature_c']))} °C`;
      if (p['humidity_pct'] != null) html += `<br>humidity ${escHtml(String(p['humidity_pct']))}%`;
      if (p['wind_speed_kmh'] != null) {
        html += `<br>wind ${escHtml(String(p['wind_speed_kmh']))} km/h @ ${escHtml(String(p['wind_direction_deg'] ?? ''))}°`;
      }
      if (p['precipitation_mm'] != null) html += `<br>precip ${escHtml(String(p['precipitation_mm']))} mm`;
      if (p['elev_m'] != null) html += `<br>elev ${escHtml(String(p['elev_m']))} m`;
      if (p['note']) html += `<br><i>${escHtml(String(p['note']))}</i>`;
      html += `<br><i>Open-Meteo · unlocked by street-ground</i>`;
      return html;
    },
  });
}
