// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Lansing Privacy Firewall — Kendon · Hawk Island · MSU (PUBLIC).
 * World CAD attaches HERE. Houses never appear on this plate.
 * Private house→triad rays + house-inner wire/radio/land stay local.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';

const TRIAD = [
  '/data/reality/lansing-privacy-triad.geojson',
  '/footprint/data/reality/lansing-privacy-triad.geojson',
];

const INNER = [
  '/data/reality/house-inner-tri.geojson',
  '/footprint/data/reality/house-inner-tri.geojson',
];

async function loadUrls(urls: readonly string[]): Promise<GeoJSON.Feature[]> {
  for (const url of urls) {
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

export function registerPrivacyTriadSources(): void {
  registerSource({
    id: dataSourceId('lansing-privacy-triad'),
    name: 'Lansing Privacy Triad (Kendon·Hawk·MSU)',
    category: 'Local',
    color: hexColorUnchecked('#8e44ad'),
    minZoom: 10,
    fetch: () => loadUrls(TRIAD),
    style: (feat) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const kind = String(p['kind'] ?? '');
      if (kind === 'privacy-triad-membrane') {
        return { color: '#8e44ad', weight: 2, opacity: 0.55, fillColor: '#9b59b6', fillOpacity: 0.12 };
      }
      if (kind === 'privacy-triad-city-ray') {
        return { color: '#9b59b6', weight: 1.2, opacity: 0.55, dashArray: '6 4' };
      }
      return { color: '#8e44ad', weight: 2.4, opacity: 0.85 };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const kind = String(p['kind'] ?? '');
      const isCity = kind === 'privacy-triad-city';
      return L.circleMarker(latlng, {
        radius: isCity ? 7 : 10,
        color: '#8e44ad',
        fillColor: isCity ? '#f1c40f' : '#9b59b6',
        fillOpacity: 0.9,
        weight: 2,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? 'privacy triad'))}</b>`;
      if (p['role']) html += `<br>${escHtml(String(p['role']))}`;
      if (p['dist_m'] != null) html += `<br>${escHtml(String(p['dist_m']))} m`;
      else if (p['dist_km'] != null) html += `<br>${escHtml(String(p['dist_km']))} km`;
      html += `<br><i>PUBLIC privacy firewall · houses point THROUGH here</i>`;
      return html;
    },
  });

  // Local-only: house inner distances over wire · radio · land
  registerSource({
    id: dataSourceId('house-inner-tri'),
    name: 'House Inner Tri (wire·radio·land PRIVATE)',
    category: 'Local',
    color: hexColorUnchecked('#e74c3c'),
    minZoom: 15,
    fetch: () => loadUrls(INNER),
    style: (feat) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const ch = String(p['channel'] ?? '');
      const c = ch === 'wire' ? '#3498db' : ch === 'radio' ? '#2ecc71' : '#e67e22';
      return {
        color: c,
        weight: ch === 'wire' ? 3 : 2,
        opacity: 0.9,
        dashArray: ch === 'radio' ? '4 4' : ch === 'land' ? '8 4' : undefined,
      };
    },
    pointToLayer: (_feat, latlng) =>
      L.circleMarker(latlng, {
        radius: 7,
        color: '#e74c3c',
        fillColor: '#c0392b',
        fillOpacity: 0.95,
        weight: 2,
      }),
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? 'house inner'))}</b>`;
      if (p['channel']) html += `<br>channel <b>${escHtml(String(p['channel']))}</b>`;
      if (p['media']) html += `<br>${escHtml(String(p['media']))}`;
      if (p['dist_m'] != null) html += `<br>${escHtml(String(p['dist_m']))} m`;
      if (p['dist_m_physical'] != null) html += `<br>physical ${escHtml(String(p['dist_m_physical']))} m`;
      if (p['wire_ms_avg'] != null) html += `<br>wire ${escHtml(String(p['wire_ms_avg']))} ms`;
      html += `<br><i>PRIVATE · never published · exit via Kendon·Hawk·MSU</i>`;
      return html;
    },
  });
}
