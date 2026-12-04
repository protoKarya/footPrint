// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Poles + equator split — N/S are JUST poles · mirror N→S patterns Antarctica.
 * Outer celestial field + TIME/zodiac live on the globe trackball.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';
import { loadFeaturesFromUrls } from './geojson-fetch.js';

const URLS = [
  '/data/reality/north-polaris-unlock.geojson',
  '/footprint/data/reality/north-polaris-unlock.geojson',
] as const;

export function registerNorthPolarisSource(): void {
  registerSource({
    id: dataSourceId('north-polaris-unlock'),
    name: 'Poles · equator split · Polaris',
    category: 'Local',
    color: hexColorUnchecked('#f2c85a'),
    minZoom: 1,
    fetch: () => loadFeaturesFromUrls(URLS),
    style: (feat) => {
      const p = (feat?.properties ?? {}) as Record<string, unknown>;
      const kind = String(p['kind'] ?? '');
      const c = String(p['colorLock'] ?? '#f2c85a');
      if (kind === 'north-stem' || kind === 'axis') {
        return { color: c, weight: 4, opacity: 0.9 };
      }
      if (kind === 'equator-split') {
        return { color: c, weight: 3, opacity: 0.9, dashArray: '8 4' };
      }
      return { color: c, weight: 2, opacity: 0.85, fillOpacity: 0.75 };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const kind = String(p['kind'] ?? '');
      const pole = kind === 'north-pole' || kind === 'south-pole';
      const star = kind === 'polaris-aim';
      const ice = kind === 'antarctica-pattern';
      return L.circleMarker(latlng, {
        radius: pole ? 9 : star || ice ? 7 : 5,
        color: '#fff',
        fillColor: String(p['colorLock'] ?? '#f2c85a'),
        fillOpacity: 0.95,
        weight: pole || star ? 2.5 : 1.5,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? p['kind'] ?? 'pole'))}</b>`;
      if (p['cardinal']) html += `<br>cardinal ${escHtml(String(p['cardinal']))}`;
      if (p['raDeg'] != null) html += `<br>RA ${escHtml(String(p['raDeg']))}° · Dec ${escHtml(String(p['decDeg']))}°`;
      if (p['law']) html += `<br><i>${escHtml(String(p['law']))}</i>`;
      html += `<br><i>Equator split · N→S mirror · Antarctica patterned</i>`;
      return html;
    },
  });
}
