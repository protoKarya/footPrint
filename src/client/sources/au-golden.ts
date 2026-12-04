// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * AU GOLDEN RULE layer — geo beacons triangulated to ☉ ☾ ♂ + KNN in AU·t=0.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';
import { auToKm } from '../../shared/au-golden.js';

const LOCAL = [
  '/data/reality/au-golden-tri.geojson',
  '/footprint/data/reality/au-golden-tri.geojson',
];

export function registerAuGoldenSource(): void {
  registerSource({
    id: dataSourceId('au-golden'),
    name: 'AU Golden · ☉☾♂ KNN',
    category: 'Global',
    color: hexColorUnchecked('#f2c85a'),
    minZoom: 2,
    fetch: async () => {
      for (const url of LOCAL) {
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
    },
    style: (feat) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const kind = String(p['kind'] ?? '');
      if (kind === 'knn-au') {
        const rank = Number(p['knn_rank'] ?? 3);
        return {
          color: '#f2c85a',
          weight: Math.max(1, 2.8 - rank * 0.3),
          opacity: 0.55,
          dashArray: '4 3',
        };
      }
      return { color: '#f2c85a', weight: 1, opacity: 0.8, fillOpacity: 0.5 };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const dSun = Number(p['d_sun_au'] ?? 1);
      const r = 4 + Math.min(4, Math.abs(dSun - 1) * 200);
      return L.circleMarker(latlng, {
        radius: r,
        color: '#f2c85a',
        fillColor: '#e67e22',
        fillOpacity: 0.85,
        weight: 1.5,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      const kind = String(p['kind'] ?? '');
      let html = `<b>${escHtml(String(p['name'] ?? p['from_name'] ?? 'AU'))}</b>`;
      html += `<br><b>GOLDEN RULE · AU</b> · t=${escHtml(String(p['t'] ?? 0))}`;
      if (kind === 'au-beacon') {
        html += `<br>☉ ${escHtml(String(p['d_sun_au']))} AU`;
        html += `<br>☾ ${escHtml(String(p['d_moon_au']))} AU`;
        html += `<br>♂ ${escHtml(String(p['d_mars_au']))} AU`;
        if (p['d_br_au'] != null) {
          const km = auToKm(Number(p['d_br_au']));
          html += `<br>→ BR ${escHtml(String(p['d_br_au']))} AU (${km.toFixed(3)} km)`;
        }
      } else {
        html += `<br>KNN #${escHtml(String(p['knn_rank'] ?? ''))}`;
        html += `<br>${escHtml(String(p['from_name'] ?? ''))} → ${escHtml(String(p['to_name'] ?? ''))}`;
        html += `<br>feature Δ ${escHtml(String(p['dist_au_feature'] ?? ''))} AU-space`;
      }
      return html;
    },
  });
}
