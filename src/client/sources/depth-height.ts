// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Depth + Height CAD — Grand Canyon · Bryce · Smokies · Rockies · Sandia · Carlsbad.
 * USGS EPQS rim/peak ASL vs river/valley/cavern relief.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';

const LOCAL = [
  '/data/reality/depth-height-cad.geojson',
  '/footprint/data/reality/depth-height-cad.geojson',
];

const KIND_COLOR: Readonly<Record<string, string>> = {
  'depth-height-hub': '#e67e22',
  'elev-sample': '#f39c12',
  'relief-axis': '#d35400',
};

function colorFor(props: Record<string, unknown>): string {
  return KIND_COLOR[String(props['kind'] ?? '')] ?? '#e67e22';
}

function ftM(ft: unknown): string {
  if (ft == null || ft === '') return '';
  const n = Number(ft);
  if (!Number.isFinite(n)) return String(ft);
  return `${n.toFixed(0)} ft (${(n * 0.3048).toFixed(0)} m)`;
}

export function registerDepthHeightSource(): void {
  registerSource({
    id: dataSourceId('depth-height'),
    name: 'Depth · Height (canyon·peak·cave)',
    category: 'Parks',
    color: hexColorUnchecked('#e67e22'),
    minZoom: 3,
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
      const c = colorFor(p);
      const kind = String(p['kind'] ?? '');
      return {
        color: c,
        weight: kind === 'relief-axis' ? 3 : 1.5,
        opacity: 0.9,
        dashArray: kind === 'relief-axis' ? '10 6' : undefined,
        fillOpacity: 0.7,
      };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const c = colorFor(p);
      const kind = String(p['kind'] ?? '');
      const r = kind === 'depth-height-hub' ? 10 : 5;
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
      let html = `<b>${escHtml(String(p['name'] ?? p['site_name'] ?? 'Depth·Height'))}</b>`;
      if (p['kind'] === 'depth-height-hub') {
        if (p['height_ft'] != null) html += `<br>HEIGHT ${escHtml(ftM(p['height_ft']))}`;
        if (p['depth_ft'] != null) html += `<br>DEPTH ${escHtml(ftM(p['depth_ft']))}`;
        if (p['relief_ft'] != null && p['cave_depth_ft'] == null)
          html += `<br>relief ${escHtml(ftM(p['relief_ft']))}`;
        if (p['high_role']) html += `<br>high: ${escHtml(String(p['high_role']))}`;
        if (p['low_role']) html += `<br>low: ${escHtml(String(p['low_role']))}`;
        if (p['note']) html += `<br><i>${escHtml(String(p['note']))}</i>`;
      } else if (p['kind'] === 'elev-sample') {
        if (p['elev_ft'] != null) html += `<br>${escHtml(ftM(p['elev_ft']))}`;
        if (p['role']) html += `<br>role ${escHtml(String(p['role']))}`;
      } else if (p['kind'] === 'relief-axis') {
        html += `<br>high ${escHtml(ftM(p['high_ft']))} → low ${escHtml(ftM(p['low_ft']))}`;
        if (p['relief_ft'] != null) html += `<br>Δ ${escHtml(ftM(p['relief_ft']))}`;
      }
      html += `<br><i>USGS EPQS · depth+height CAD</i>`;
      return html;
    },
  });
}
