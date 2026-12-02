// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * LAN ILLUMINATE — enumerate · light · triangulate ALL gates + IoT.
 * PRIVATE house plate. Alive = bright RGB lock · Down = dim dashed spokes · USB/SSID inventory.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';
import { loadFeaturesFromUrls } from './geojson-fetch.js';

const URLS = [
  '/data/reality/lan-illuminate.geojson',
  '/footprint/data/reality/lan-illuminate.geojson',
] as const;

const LOCK: Readonly<Record<string, string>> = {
  red: '#e74c3c',
  green: '#2ecc71',
  blue: '#3498db',
  magenta: '#e91e63',
  orange: '#f0883e',
  gold: '#f5c542',
  cyan: '#1abc9c',
  grey: '#95a5a6',
};

function lockColor(lock: string): string {
  return LOCK[lock] ?? '#58a6ff';
}

function isAlive(p: Record<string, unknown>): boolean | null {
  if (p['alive'] === true) return true;
  if (p['alive'] === false) return false;
  return null;
}

export function registerLanIlluminateSource(): void {
  registerSource({
    id: dataSourceId('lan-illuminate'),
    name: 'LAN Illuminate · gates+IoT',
    category: 'Local',
    color: hexColorUnchecked('#f5c542'),
    minZoom: 15,
    fetch: () => loadFeaturesFromUrls(URLS),
    style: (feat) => {
      const p = ((feat?.properties ?? {}) as Record<string, unknown>);
      const kind = String(p['kind'] ?? '');
      const c = lockColor(String(p['colorLock'] ?? ''));
      if (kind === 'lan-illuminate-face') {
        return { color: c, weight: 2, opacity: 0.7, fillColor: c, fillOpacity: 0.1 };
      }
      if (kind === 'lan-tri-edge') {
        return { color: '#1abc9c', weight: 2.5, opacity: 0.9 };
      }
      if (kind === 'lan-dark-spoke') {
        return { color: '#7f8c8d', weight: 1.5, opacity: 0.45, dashArray: '3 6' };
      }
      return { color: c, weight: 2, opacity: 0.85, fillOpacity: 0.5 };
    },
    pointToLayer: (feat, latlng) => {
      const p = ((feat?.properties ?? {}) as Record<string, unknown>);
      const c = lockColor(String(p['colorLock'] ?? ''));
      const alive = isAlive(p);
      const role = String(p['role'] ?? '');
      const nodeKind = String(p['node_kind'] ?? '');
      let r = 6;
      if (role === 'control' || nodeKind === 'br') r = 9;
      else if (nodeKind === 'gate') r = 8;
      else if (nodeKind === 'infra' || nodeKind === 'radio') r = 7;
      else if (nodeKind === 'iot') r = 5;
      const opacity = alive === false ? 0.35 : alive === null ? 0.55 : 0.95;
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
      const alive = isAlive(p);
      const status =
        alive === true ? '<b style="color:#2ecc71">ALIVE</b>' : alive === false ? '<b style="color:#e74c3c">DOWN</b>' : '<i>inventory</i>';
      let html = `<b>${escHtml(String(p['name'] ?? p['id'] ?? 'node'))}</b> · ${status}`;
      if (p['ip']) html += `<br>ip ${escHtml(String(p['ip']))}`;
      if (p['mac']) html += `<br>mac ${escHtml(String(p['mac']))}`;
      if (p['vendor']) html += `<br>vendor ${escHtml(String(p['vendor']))}`;
      if (p['role']) html += `<br>role ${escHtml(String(p['role']))}`;
      if (p['lobe']) html += `<br>lobe ${escHtml(String(p['lobe']))} · house ${escHtml(String(p['house'] ?? ''))}`;
      if (p['media']) html += `<br>media ${escHtml(String(p['media']))}`;
      if (p['hardware']) html += `<br>hw ${escHtml(String(p['hardware']))}`;
      const ping = p['ping'];
      if (ping && typeof ping === 'object') {
        const pg = ping as Record<string, unknown>;
        if (pg['avg_ms'] != null) html += `<br>rtt ${escHtml(String(pg['avg_ms']))} ms`;
      }
      if (p['rtt_a_ms'] != null) {
        html += `<br>rtt ${escHtml(String(p['rtt_a_ms']))} / ${escHtml(String(p['rtt_b_ms'] ?? ''))} ms`;
      }
      if (p['note']) html += `<br><i>${escHtml(String(p['note']))}</i>`;
      html += `<br><i>HARDWARE.md pin × wire/radio tri</i>`;
      return html;
    },
  });
}
