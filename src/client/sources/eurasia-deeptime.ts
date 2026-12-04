// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Eurasia deep-time — Great Wall · Sumer/cuneiform · Fertile Crescent · Desert Fathers.
 * Flat Mercator panes wrap onto one globe; pins are great-circle (spherical L²) from BR.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';
import { loadFeaturesFromUrls } from './geojson-fetch.js';

const URLS = [
  '/data/reality/eurasia-deeptime.geojson',
  '/footprint/data/reality/eurasia-deeptime.geojson',
] as const;

const RING_COLOR: Readonly<Record<string, string>> = {
  asia: '#c0392b',
  sumer: '#f39c12',
  crescent: '#e67e22',
  desert: '#d4a574',
  ancient: '#f1c40f',
  home: '#e74c3c',
};

function colorFor(p: Record<string, unknown>): string {
  const ring = String(p['ring'] ?? p['ring_from'] ?? '');
  const kind = String(p['kind'] ?? '');
  if (kind === 'sun-dance') return '#f5c542';
  if (kind === 'globe-wrap' || kind === 'fertile-crescent') return RING_COLOR[ring] ?? '#e67e22';
  if (kind === 'cuneiform-edge') return '#f39c12';
  return RING_COLOR[ring] ?? '#c0392b';
}

export function registerEurasiaDeeptimeSource(): void {
  registerSource({
    id: dataSourceId('eurasia-deeptime'),
    name: 'Eurasia deep-time (Wall · Sumer · Crescent · Desert)',
    category: 'Global',
    color: hexColorUnchecked('#c0392b'),
    minZoom: 1,
    fetch: () => loadFeaturesFromUrls(URLS),
    style: (feat) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const kind = String(p['kind'] ?? '');
      const c = colorFor(p);
      return {
        color: c,
        weight: kind === 'sun-dance' || kind === 'fertile-crescent' ? 3 : kind === 'globe-wrap' ? 2.2 : 1.6,
        opacity: 0.88,
        dashArray: kind === 'sun-dance' ? '10 6' : kind === 'globe-wrap' ? '7 5' : undefined,
      };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const kind = String(p['kind'] ?? '');
      const c = colorFor(p);
      const r =
        kind === 'wall' || kind === 'cuneiform'
          ? 9
          : kind === 'desert-father' || kind === 'fertile'
            ? 8
            : kind === 'home'
              ? 7
              : 6;
      return L.circleMarker(latlng, {
        radius: r,
        color: c,
        fillColor: c,
        fillOpacity: 0.92,
        weight: 2,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? 'eurasia'))}</b>`;
      if (p['kind']) html += `<br>${escHtml(String(p['kind']))}`;
      if (p['era']) html += `<br>${escHtml(String(p['era']))}`;
      if (p['role']) html += `<br>${escHtml(String(p['role']))}`;
      if (p['dist_km_from_br'] != null) {
        html += `<br>${escHtml(String(p['dist_km_from_br']))} km from BR`;
      } else if (p['dist_km'] != null) {
        html += `<br>${escHtml(String(p['dist_km']))} km`;
      }
      if (p['bearing_deg_from_br'] != null || p['bearing_deg'] != null) {
        html += ` · ${escHtml(String(p['bearing_deg_from_br'] ?? p['bearing_deg']))}°`;
      }
      html += `<br><i>Mercators wrap → one globe · spherical L²</i>`;
      return html;
    },
  });
}
