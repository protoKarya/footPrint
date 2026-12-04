// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Shared compass — overlay 3 Pi-eyes · BACK vectors = peace/birdfoot · north.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';
import { loadFeaturesFromUrls } from './geojson-fetch.js';

const URLS = [
  '/data/reality/shared-compass-peace.geojson',
  '/footprint/data/reality/shared-compass-peace.geojson',
] as const;

export function registerSharedCompassSource(): void {
  registerSource({
    id: dataSourceId('shared-compass-peace'),
    name: 'Shared compass · peace/birdfoot',
    category: 'Local',
    color: hexColorUnchecked('#ffffff'),
    minZoom: 12,
    fetch: () => loadFeaturesFromUrls(URLS),
    style: (feat) => {
      const p = (feat?.properties ?? {}) as Record<string, unknown>;
      const kind = String(p['kind'] ?? '');
      const c = String(p['colorLock'] ?? '#f5f6fa');
      if (kind === 'eye-back-vector') {
        return { color: c, weight: p['stem'] ? 5 : 4, opacity: 0.95 };
      }
      if (kind === 'eye-face-vector') {
        return { color: c, weight: 2, opacity: 0.5, dashArray: '4 6' };
      }
      if (kind === 'peace-circle') {
        return { color: '#f5f6fa', weight: 1, opacity: 0.4, dashArray: '2 4' };
      }
      return { color: c, weight: 2, opacity: 0.85, fillOpacity: 0.7 };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const stem = p['cardinal'] === 'N' || String(p['label'] ?? '').includes('STEM');
      return L.circleMarker(latlng, {
        radius: stem ? 8 : 5,
        color: '#fff',
        fillColor: stem ? '#fff' : String(p['colorLock'] ?? '#ccc'),
        fillOpacity: 0.95,
        weight: 2,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? p['kind'] ?? 'compass'))}</b>`;
      if (p['rgb']) html += `<br>RGB ${escHtml(String(p['rgb']))}`;
      if (p['cardinal']) html += ` · ${escHtml(String(p['cardinal']))}`;
      if (p['bearing'] != null) html += ` @ ${escHtml(String(p['bearing']))}°`;
      if (p['law']) html += `<br><i>${escHtml(String(p['law']))}</i>`;
      html += `<br><i>BACK vectors = peace/birdfoot shared compass</i>`;
      return html;
    },
  });
}
