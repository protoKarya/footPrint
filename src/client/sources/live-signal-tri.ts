// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * LIVE wire RTT + radio RSSI triangulation — PRIVATE.
 * RED House1/LAN1 · GREEN garage milkGate+Flint7 · BLUE House2/LAN2.
 * RustScript: branded ids, Result-shaped plate load (no throw).
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';
import { loadFeaturesFromUrls } from './geojson-fetch.js';

const URLS = [
  '/data/reality/live-signal-tri.geojson',
  '/footprint/data/reality/live-signal-tri.geojson',
] as const;

function lockColor(lock: string, channel: string): string {
  if (lock.startsWith('#') && lock.length >= 7) return lock.slice(0, 7);
  if (lock === 'red' || lock.includes('e74c3c')) return '#e74c3c';
  if (lock === 'green' || lock.includes('2ecc71')) return '#2ecc71';
  if (lock === 'blue' || lock.includes('3498db')) return '#3498db';
  if (channel === 'wire') return '#1abc9c';
  if (channel === 'radio') return '#f1c40f';
  return '#e91e63';
}

function pingAlive(p: Record<string, unknown>): boolean {
  if (p['alive'] === false) return false;
  const ping = p['ping'];
  if (ping && typeof ping === 'object' && (ping as { alive?: boolean }).alive === false) {
    return false;
  }
  return true;
}

export function registerLiveSignalTriSource(): void {
  registerSource({
    id: dataSourceId('live-signal-tri'),
    name: 'LIVE Wire·Radio Tri (private)',
    category: 'Local',
    color: hexColorUnchecked('#f1c40f'),
    minZoom: 16,
    fetch: () => loadFeaturesFromUrls(URLS),
    style: (feat) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const kind = String(p['kind'] ?? '');
      const ch = String(p['channel'] ?? '');
      const alive = pingAlive(p);
      const c = lockColor(String(p['colorLock'] ?? ''), ch);
      if (kind === 'live-face') {
        return { color: '#2ecc71', weight: 2.5, opacity: 0.85, fillColor: '#2ecc71', fillOpacity: 0.12 };
      }
      if (ch === 'radio') {
        return { color: '#f1c40f', weight: 2.5, opacity: 0.9, dashArray: '6 4' };
      }
      return {
        color: alive ? '#1abc9c' : '#7f8c8d',
        weight: alive ? 4 : 2,
        opacity: alive ? 0.95 : 0.45,
        dashArray: alive ? undefined : '2 6',
      };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const c = lockColor(String(p['colorLock'] ?? ''), '');
      const role = String(p['role'] ?? '');
      const r = role.startsWith('HOUSE') || role === 'GARAGE' ? 11 : role === 'control' ? 8 : 6;
      return L.circleMarker(latlng, {
        radius: r,
        color: c,
        fillColor: c,
        fillOpacity: 0.9,
        weight: 2,
      });
    },
    popupContent: (feat) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      let html = `<strong>${escHtml(String(p['name'] ?? 'live'))}</strong>`;
      if (p['channel']) html += `<div>channel <b>${escHtml(String(p['channel']))}</b></div>`;
      if (p['media']) html += `<div>media ${escHtml(String(p['media']))}</div>`;
      if (p['live_at']) html += `<div>live ${escHtml(String(p['live_at']))}</div>`;
      if (p['ping'] && typeof p['ping'] === 'object') {
        const ping = p['ping'] as Record<string, unknown>;
        if (ping['avg_ms'] != null) html += `<div>ping ${escHtml(String(ping['avg_ms']))} ms</div>`;
        if (ping['alive'] === false) html += `<div><b>DOWN</b> ${escHtml(String(ping['note'] ?? ''))}</div>`;
        else if (ping['note']) html += `<div>${escHtml(String(ping['note']))}</div>`;
      }
      if (Array.isArray(p['aps'])) {
        for (const ap of p['aps'] as Array<Record<string, unknown>>) {
          html += `<div>radio ${escHtml(String(ap['ssid']))} ${escHtml(String(ap['signal']))}%</div>`;
        }
      }
      html += `<div class="muted">PRIVATE · RED H1 · GREEN garage · BLUE H2</div>`;
      return html;
    },
  });
}
