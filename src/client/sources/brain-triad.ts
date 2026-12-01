// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * THREE BRAINS LAN — PRIVATE.
 * FOREBRAIN (LAN1) · MIDBRAIN (garage milkGate) · HINDBRAIN (LAN2).
 * Mixed copper+fiber spine vs radio ATT↔flint hops. Never publish house seed.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';

const URLS = [
  '/data/reality/brain-triad-lan.geojson',
  '/footprint/data/reality/brain-triad-lan.geojson',
];

const BRAIN_COLOR: Readonly<Record<string, string>> = {
  forebrain: '#e74c3c',
  midbrain: '#2ecc71',
  hindbrain: '#3498db',
};

async function load(): Promise<GeoJSON.Feature[]> {
  for (const url of URLS) {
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
}

export function registerBrainTriadSource(): void {
  registerSource({
    id: dataSourceId('brain-triad-lan'),
    name: 'Three Brains LAN (private)',
    category: 'Local',
    color: hexColorUnchecked('#2ecc71'),
    minZoom: 15,
    fetch: load,
    style: (feat) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const kind = String(p['kind'] ?? '');
      const brain = String(p['brain'] ?? '');
      const ch = String(p['channel'] ?? '');
      const c =
        BRAIN_COLOR[brain] ??
        (ch === 'radio' ? '#f1c40f' : ch === 'wire' ? '#1abc9c' : '#2ecc71');
      if (kind === 'brain-face') {
        return { color: '#2ecc71', weight: 2, opacity: 0.6, fillColor: '#2ecc71', fillOpacity: 0.1 };
      }
      if (kind === 'spine-radio') {
        return { color: '#f1c40f', weight: 2, opacity: 0.85, dashArray: '6 4' };
      }
      if (kind === 'spine-wire') {
        return { color: '#1abc9c', weight: 3.5, opacity: 0.95 };
      }
      return { color: c, weight: 2, opacity: 0.9 };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const brain = String(p['brain'] ?? '');
      const kind = String(p['kind'] ?? '');
      const c = BRAIN_COLOR[brain] ?? (kind === 'brain-lock' ? '#e91e63' : '#2ecc71');
      const r = kind === 'brain-lobe' ? 10 : kind === 'brain-lock' ? 7 : 6;
      return L.circleMarker(latlng, {
        radius: r,
        color: c,
        fillColor: c,
        fillOpacity: 0.85,
        weight: 2,
      });
    },
    popup: (feat) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const name = escHtml(String(p['name'] ?? p['id'] ?? 'brain'));
      const note = p['note'] ? `<div>${escHtml(String(p['note']))}</div>` : '';
      const ip = p['ip'] ? `<div>ip ${escHtml(String(p['ip']))}</div>` : '';
      const mission = p['mission'] ? `<div>${escHtml(String(p['mission']))}</div>` : '';
      const status = p['status'] ? `<div>status ${escHtml(String(p['status']))}</div>` : '';
      return `<strong>${name}</strong>${ip}${mission}${status}${note}<div class="muted">PRIVATE · three brains</div>`;
    },
  });
}
