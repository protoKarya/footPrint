// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Floating OSINT triangulation beacons — public mesh (no house seed).
 * Cross-anchored rings: metro · hydro · park · relief · far · ancient…
 * Houses link ONLY through Kendon·Hawk·MSU privacy triad
 * (private house-beacon-rays + house-inner-tri — local only).
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';

const PUBLIC = [
  '/data/reality/osint-tri-beacons.geojson',
  '/footprint/data/reality/osint-tri-beacons.geojson',
];

const HOUSE_RAYS = [
  '/data/reality/house-beacon-rays.geojson',
  '/footprint/data/reality/house-beacon-rays.geojson',
];

const RING_COLOR: Readonly<Record<string, string>> = {
  metro: '#1abc9c',
  near: '#2ecc71',
  campus: '#16a085',
  city: '#f1c40f',
  hydro: '#3498db',
  ocean: '#2c3e50',
  divide: '#9b59b6',
  park: '#27ae60',
  relief: '#e67e22',
  far: '#e74c3c',
  ancient: '#f39c12',
  heritage: '#c0392b',
  region: '#95a5a6',
  hinge: '#bdc3c7',
};

const LOCK_COLOR: Readonly<Record<string, string>> = {
  red: '#e74c3c',
  green: '#2ecc71',
  blue: '#3498db',
  magenta: '#e91e63',
};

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

export function registerOsintTriSources(): void {
  registerSource({
    id: dataSourceId('osint-tri'),
    name: 'OSINT Tri Beacons (floating)',
    category: 'Global',
    color: hexColorUnchecked('#1abc9c'),
    minZoom: 2,
    fetch: () => loadUrls(PUBLIC),
    style: (feat) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const ring = String(p['ring_from'] ?? p['ring'] ?? '');
      const c = RING_COLOR[ring] ?? '#1abc9c';
      const mode = String(p['tri_mode'] ?? '');
      return {
        color: c,
        weight: mode === 'cross-ring' ? 2.2 : 1.4,
        opacity: 0.75,
        dashArray: mode === 'cross-ring' ? '7 5' : undefined,
      };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const ring = String(p['ring'] ?? '');
      const c = RING_COLOR[ring] ?? '#1abc9c';
      const r = ring === 'far' || ring === 'ancient' ? 9 : ring === 'relief' || ring === 'divide' ? 8 : 6;
      return L.circleMarker(latlng, {
        radius: r,
        color: c,
        fillColor: c,
        fillOpacity: 0.9,
        weight: 2,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? 'beacon'))}</b>`;
      if (p['kind'] === 'osint-beacon') {
        html += `<br>ring <b>${escHtml(String(p['ring'] ?? ''))}</b>`;
        if (p['source']) html += `<br>src ${escHtml(String(p['source']))}`;
        html += `<br><i>floating OSINT beacon · home scrubbed</i>`;
      } else {
        html += `<br>${escHtml(String(p['tri_mode'] ?? 'tri'))}`;
        if (p['ring_from'])
          html += `<br>${escHtml(String(p['ring_from']))} ↔ ${escHtml(String(p['ring_to'] ?? ''))}`;
        if (p['dist_km'] != null) html += `<br>${escHtml(String(p['dist_km']))} km`;
        if (p['bearing_deg'] != null) html += `<br>bearing ${escHtml(String(p['bearing_deg']))}°`;
      }
      return html;
    },
  });

  // Local-only house → beacon rays (404 on public HUD is fine)
  registerSource({
    id: dataSourceId('house-beacon-rays'),
    name: 'House → Privacy Triad (private)',
    category: 'Local',
    color: hexColorUnchecked('#e91e63'),
    minZoom: 12,
    fetch: () => loadUrls(HOUSE_RAYS),
    style: (feat) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const lock = String(p['colorLock'] ?? '');
      const c = LOCK_COLOR[lock] ?? '#e91e63';
      return {
        color: c,
        weight: p['emphasize'] ? 2.5 : 1.5,
        opacity: 0.85,
        dashArray: p['emphasize'] ? undefined : '4 6',
      };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const lock = String(p['colorLock'] ?? '');
      const c = LOCK_COLOR[lock] ?? '#e91e63';
      return L.circleMarker(latlng, {
        radius: 8,
        color: c,
        fillColor: c,
        fillOpacity: 0.95,
        weight: 2,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? 'house link'))}</b>`;
      if (p['to_beacon']) html += `<br>→ beacon ${escHtml(String(p['to_beacon']))}`;
      if (p['to_ring']) html += `<br>ring ${escHtml(String(p['to_ring']))}`;
      if (p['dist_km'] != null) html += `<br>${escHtml(String(p['dist_km']))} km`;
      if (p['bearing_deg'] != null) html += `<br>bearing ${escHtml(String(p['bearing_deg']))}°`;
      if (p['to_id']) html += `<br>→ ${escHtml(String(p['to_id']))}`;
      html += `<br><i>PRIVATE house→Kendon·Hawk·MSU only · tether cut · not published UP</i>`;
      return html;
    },
  });
}
