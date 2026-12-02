// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * LAN1 MOUNTAINS — molehills → mountains · valleys · volcanoes · pits.
 * Wire 2D + radio 2D + oblique OUTER(main) / INNER(basement) + elevation Δz.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';
import { loadFeaturesFromUrls } from './geojson-fetch.js';

const URLS = [
  '/data/reality/lan1-mountains.geojson',
  '/footprint/data/reality/lan1-mountains.geojson',
] as const;

const LAND: Readonly<Record<string, string>> = {
  volcano: '#e74c3c',
  mountain: '#c0392b',
  ridge: '#f5c542',
  valley: '#2980b9',
  caldera: '#8e44ad',
  fumarole: '#e67e22',
  flank: '#1abc9c',
  pit: '#7f8c8d',
  'relief-axis': '#d35400',
};

function landColor(landform: string, lock: string): string {
  if (LAND[landform]) return LAND[landform];
  if (lock === 'red') return '#e74c3c';
  if (lock === 'gold') return '#f5c542';
  if (lock === 'orange') return '#e67e22';
  if (lock === 'cyan') return '#1abc9c';
  if (lock === 'green') return '#2ecc71';
  if (lock === 'blue') return '#3498db';
  return '#95a5a6';
}

export function registerLan1MountainsSource(): void {
  registerSource({
    id: dataSourceId('lan1-mountains'),
    name: 'LAN1 Mountains · valleys·volcanoes·pits',
    category: 'Local',
    color: hexColorUnchecked('#c0392b'),
    minZoom: 15,
    fetch: () => loadFeaturesFromUrls(URLS),
    style: (feat) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const kind = String(p['kind'] ?? '');
      const land = String(p['landform'] ?? '');
      const ch = String(p['channel'] ?? '');
      const c = landColor(land, String(p['colorLock'] ?? ''));
      if (kind === 'lan1-landform-face') {
        return {
          color: c,
          weight: 2,
          opacity: 0.75,
          fillColor: c,
          fillOpacity: land === 'mountain' ? 0.14 : 0.1,
        };
      }
      if (kind === 'lan1-elevation-axis') {
        return { color: '#d35400', weight: 3, opacity: 0.95, dashArray: '8 5' };
      }
      if (kind === 'lan1-oblique-outer') {
        return { color: '#c0392b', weight: 4, opacity: 0.95 };
      }
      if (kind === 'lan1-oblique-inner') {
        return { color: '#2980b9', weight: 3.5, opacity: 0.9, dashArray: '2 0' };
      }
      if (kind === 'lan1-radio-2d' || ch === 'radio') {
        return { color: '#f1c40f', weight: 2, opacity: 0.85, dashArray: '5 4' };
      }
      if (kind === 'lan1-radio-ring') {
        return { color: '#f1c40f', weight: 1, opacity: 0.45, fillColor: '#f1c40f', fillOpacity: 0.05, dashArray: '3 3' };
      }
      if (kind === 'lan1-wire-2d') {
        return { color: ch === 'outer-wire' ? '#e67e22' : '#1abc9c', weight: 2, opacity: 0.8 };
      }
      return { color: c, weight: 2, opacity: 0.85 };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const land = String(p['landform'] ?? '');
      const c = landColor(land, String(p['colorLock'] ?? ''));
      const alive = p['alive'];
      let r = 6;
      if (land === 'volcano') r = 11;
      else if (land === 'mountain') r = 10;
      else if (land === 'caldera') r = 8;
      else if (land === 'ridge') r = 7;
      else if (String(p['node_kind'] ?? '') === 'gate') r = 8;
      const opacity = alive === false ? 0.3 : alive === null ? 0.5 : 0.95;
      return L.circleMarker(latlng, {
        radius: r,
        color: alive === false ? '#7f8c8d' : c,
        fillColor: c,
        fillOpacity: opacity,
        weight: alive === true ? 2.5 : 1,
        dashArray: alive === false ? '2 3' : undefined,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? p['id'] ?? 'lan1'))}</b>`;
      if (p['landform']) html += `<br>landform <b>${escHtml(String(p['landform']))}</b>`;
      if (p['floor'] != null) html += `<br>floor ${escHtml(String(p['floor']))} · z ${escHtml(String(p['z_m'] ?? '?'))} m`;
      if (p['ip']) html += `<br>ip ${escHtml(String(p['ip']))}`;
      if (p['alive'] === true) html += `<br><b style="color:#2ecc71">ALIVE</b>`;
      else if (p['alive'] === false) html += `<br><b style="color:#e74c3c">DOWN</b>`;
      else if (p['alive'] === null) html += `<br><i>inventory</i>`;
      const ping = p['ping'];
      if (ping && typeof ping === 'object' && (ping as { avg_ms?: number }).avg_ms != null) {
        html += `<br>rtt ${escHtml(String((ping as { avg_ms: number }).avg_ms))} ms`;
      }
      if (p['rtt_path_m_est'] != null) html += `<br>wire-weight ~${escHtml(String(p['rtt_path_m_est']))} m`;
      if (p['dist_m_est'] != null) html += `<br>radio ~${escHtml(String(p['dist_m_est']))} m`;
      if (p['signal'] != null) html += `<br>RSSI ${escHtml(String(p['signal']))}`;
      if (p['delta_z_m'] != null) {
        html += `<br>Δz ${escHtml(String(p['delta_z_m']))} m · slant ${escHtml(String(p['slant_m'] ?? ''))} m`;
      }
      if (p['note']) html += `<br><i>${escHtml(String(p['note']))}</i>`;
      html += `<br><i>molehills → mountains · outer/inner oblique</i>`;
      return html;
    },
  });
}
