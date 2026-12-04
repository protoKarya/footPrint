// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Body 3D KNN grid — all CAD hubs cross-measured in 3D, then neighbors by
 * distance OR type (park ↔ river ↔ mountain ↔ canyon ↔ divide ↔ lake ↔ ocean).
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';

const LOCAL = [
  '/data/reality/body-knn-cad.geojson',
  '/footprint/data/reality/body-knn-cad.geojson',
];

const TYPE_COLOR: Readonly<Record<string, string>> = {
  park: '#2ecc71',
  mountain: '#e67e22',
  canyon: '#d35400',
  river: '#1abc9c',
  lake: '#2980b9',
  divide: '#9b59b6',
  ocean: '#2c3e50',
  city: '#f1c40f',
  heritage: '#c0392b',
};

const EDGE_COLOR: Readonly<Record<string, string>> = {
  'knn-distance': '#3498db',
  'knn-type': '#9b59b6',
  'cross-type': '#e74c3c',
};

function nodeColor(props: Record<string, unknown>): string {
  return TYPE_COLOR[String(props['body_type'] ?? '')] ?? '#1abc9c';
}

export function registerBodyKnnSource(): void {
  registerSource({
    id: dataSourceId('body-knn'),
    name: 'Body KNN 3D (dist·type)',
    category: 'Global',
    color: hexColorUnchecked('#9b59b6'),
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
      const c = EDGE_COLOR[kind] ?? '#9b59b6';
      const rank = Number(p['knn_rank'] ?? 3);
      const weight = kind === 'cross-type' ? 2.5 : kind === 'knn-type' ? 1.8 : Math.max(1, 3.2 - rank * 0.35);
      return {
        color: c,
        weight,
        opacity: kind === 'knn-distance' ? 0.55 : 0.75,
        dashArray: kind === 'knn-type' ? '6 4' : kind === 'cross-type' ? '10 5' : undefined,
      };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const c = nodeColor(p);
      const t = String(p['body_type'] ?? '');
      const r = t === 'mountain' || t === 'canyon' || t === 'divide' ? 8 : t === 'ocean' || t === 'lake' ? 7 : 5;
      return L.circleMarker(latlng, {
        radius: r,
        color: c,
        fillColor: c,
        fillOpacity: 0.85,
        weight: 1,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      const kind = String(p['kind'] ?? '');
      let html = `<b>${escHtml(String(p['name'] ?? 'body'))}</b>`;
      if (kind === 'body-node') {
        html += `<br>type <b>${escHtml(String(p['body_type'] ?? ''))}</b>`;
        if (p['z_ft'] != null) html += `<br>z ${escHtml(String(p['z_ft']))} ft`;
        if (p['source']) html += `<br>src ${escHtml(String(p['source']))}`;
      } else {
        html += `<br>neighbor <b>${escHtml(String(p['neighbor_mode'] ?? kind))}</b>`;
        if (p['type_relation']) html += `<br>${escHtml(String(p['type_relation']))}`;
        if (p['from_type'] && p['to_type'])
          html += `<br>${escHtml(String(p['from_type']))} → ${escHtml(String(p['to_type']))}`;
        if (p['dist_3d_km'] != null) {
          const km = Number(p['dist_3d_km']);
          const au = km / 149_597_870.7;
          html += `<br>3D ${escHtml(String(p['dist_3d_km']))} km · <b>${au.toExponential(3)} AU</b>`;
        }
        if (p['dist_horiz_km'] != null) {
          const km = Number(p['dist_horiz_km']);
          const au = km / 149_597_870.7;
          html += `<br>horiz ${escHtml(String(p['dist_horiz_km']))} km · ${au.toExponential(3)} AU`;
        }
        if (p['dz_ft'] != null) html += `<br>Δz ${escHtml(String(p['dz_ft']))} ft`;
        if (p['bearing_deg'] != null) html += `<br>bearing ${escHtml(String(p['bearing_deg']))}°`;
        if (p['knn_rank'] != null) html += `<br>knn #${escHtml(String(p['knn_rank']))}`;
      }
      html += `<br><i>BODY · full 3D measure → KNN by distance | type</i>`;
      return html;
    },
  });
}
