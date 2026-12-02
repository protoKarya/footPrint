// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * LAN ILLUMINATE — enumerate · light · triangulate ALL gates + IoT.
 * Presence: on | off (may sleep & return) | gone (retired pin) | inv.
 * RustDesk peers add a second internal-self channel on the GIS.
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

/** Prefer power on|off|gone|inv; fall back to legacy alive bool. */
function powerOf(p: Record<string, unknown>): 'on' | 'off' | 'gone' | 'inv' {
  const raw = p['power'];
  if (raw === 'on' || raw === 'off' || raw === 'gone' || raw === 'inv') return raw;
  if (p['alive'] === true) return 'on';
  if (p['alive'] === false) return 'off';
  return 'inv';
}

function powerBadge(power: string): string {
  if (power === 'on') return '<b style="color:#2ecc71">ON</b>';
  if (power === 'off') return '<b style="color:#f39c12">OFF</b> <i>(may sleep · can return)</i>';
  if (power === 'gone') return '<b style="color:#7f8c8d">GONE</b> <i>(retired pin)</i>';
  return '<i>inventory</i>';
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
      if (kind === 'rustdesk-tri-edge') {
        return { color: '#9b59b6', weight: 3, opacity: 0.95, dashArray: '6 4' };
      }
      if (kind === 'lan-tri-edge') {
        return { color: '#1abc9c', weight: 2.5, opacity: 0.9 };
      }
      if (kind === 'lan-gone-spoke') {
        return { color: '#2c3e50', weight: 1, opacity: 0.35, dashArray: '1 8' };
      }
      if (kind === 'lan-dark-spoke') {
        return { color: '#f39c12', weight: 1.5, opacity: 0.5, dashArray: '3 6' };
      }
      return { color: c, weight: 2, opacity: 0.85, fillOpacity: 0.5 };
    },
    pointToLayer: (feat, latlng) => {
      const p = ((feat?.properties ?? {}) as Record<string, unknown>);
      const c = lockColor(String(p['colorLock'] ?? ''));
      const power = powerOf(p);
      const role = String(p['role'] ?? '');
      const nodeKind = String(p['node_kind'] ?? '');
      const hasRd = Boolean(p['rustdesk']);
      let r = 6;
      if (role === 'control' || nodeKind === 'br') r = 9;
      else if (nodeKind === 'gate') r = 8;
      else if (nodeKind === 'infra' || nodeKind === 'radio') r = 7;
      else if (nodeKind === 'iot') r = 5;
      if (hasRd && power === 'on') r += 1;
      const opacity =
        power === 'on' ? 0.95 : power === 'off' ? 0.45 : power === 'gone' ? 0.25 : 0.55;
      const border =
        power === 'on' ? (hasRd ? '#9b59b6' : c) : power === 'off' ? '#f39c12' : '#7f8c8d';
      return L.circleMarker(latlng, {
        radius: r,
        color: border,
        fillColor: power === 'gone' ? '#7f8c8d' : c,
        fillOpacity: opacity,
        weight: power === 'on' ? 2.5 : 1,
        dashArray: power === 'on' ? undefined : power === 'gone' ? '1 4' : '2 3',
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      const power = powerOf(p);
      let html = `<b>${escHtml(String(p['name'] ?? p['id'] ?? 'node'))}</b> · ${powerBadge(power)}`;
      if (p['ip']) html += `<br>ip ${escHtml(String(p['ip']))}`;
      if (p['mac']) html += `<br>mac ${escHtml(String(p['mac']))}`;
      if (p['vendor']) html += `<br>vendor ${escHtml(String(p['vendor']))}`;
      if (p['role']) html += `<br>role ${escHtml(String(p['role']))}`;
      if (p['lobe']) html += `<br>lobe ${escHtml(String(p['lobe']))} · house ${escHtml(String(p['house'] ?? ''))}`;
      if (p['media']) html += `<br>media ${escHtml(String(p['media']))}`;
      if (p['hardware']) html += `<br>hw ${escHtml(String(p['hardware']))}`;
      const rd = p['rustdesk'];
      if (rd && typeof rd === 'object') {
        const rdo = rd as Record<string, unknown>;
        html += `<br><b style="color:#9b59b6">RustDesk</b> ${escHtml(String(rdo['rustdesk_id'] ?? ''))}`;
        if (rdo['display']) html += ` · ${escHtml(String(rdo['display']))}`;
      }
      if (p['rustdesk_from']) {
        html += `<br><b style="color:#9b59b6">RD path</b> ${escHtml(String(p['rustdesk_from']))} ↔ ${escHtml(String(p['rustdesk_to'] ?? ''))}`;
      }
      const ping = p['ping'];
      if (ping && typeof ping === 'object') {
        const pg = ping as Record<string, unknown>;
        if (pg['avg_ms'] != null) html += `<br>wire rtt ${escHtml(String(pg['avg_ms']))} ms`;
      }
      if (p['rtt_a_ms'] != null) {
        html += `<br>rtt ${escHtml(String(p['rtt_a_ms']))} / ${escHtml(String(p['rtt_b_ms'] ?? ''))} ms`;
      }
      if (p['note']) html += `<br><i>${escHtml(String(p['note']))}</i>`;
      html += `<br><i>on=live · off=may return · gone=retired · RD×wire tri</i>`;
      return html;
    },
  });
}
