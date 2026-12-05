// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Earth WAS · IS · NOW — moon/eclipse triangulation fold + comet floaters (AU).
 * Pins (Stonehenge · Skellig · Moai · Tiwanaku · BR) × phases × eclipses × Halley jitter.
 */
import * as L from 'leaflet';
import { dataSourceId, hexColorUnchecked } from '../../types/brands.js';
import { registerSource } from '../datasources.js';
import { escHtml } from '../html.js';
import { loadFeaturesFromUrls } from './geojson-fetch.js';

const LOCAL = [
  '/data/reality/earth-was-is-now.geojson',
  '/footprint/data/reality/earth-was-is-now.geojson',
  '/data/earth-was-is-now.geojson',
];

const PIN_COLOR: Readonly<Record<string, string>> = {
  now: '#f5c542',
  is: '#58a6ff',
  was: '#bc8cff',
};

function colorFor(props: Record<string, unknown>): string {
  const kind = String(props['kind'] ?? '');
  const pin = String(props['time_pin'] ?? '');
  if (kind === 'celestial-out') return '#e67e22';
  if (kind === 'earth-pin') return '#c9a84c';
  if (kind.startsWith('moon')) return '#c0c8d4';
  if (kind === 'eclipse-solar') return '#f0883e';
  if (kind === 'eclipse-lunar') return '#9b59b6';
  if (kind.includes('floater') || props['floater']) return '#7ee787';
  if (kind === 'tri-pin-edge') return '#c9a84c';
  if (kind === 'tri-moon-phase' || kind === 'tri-moon-anchor') return '#c0c8d4';
  if (kind === 'tri-eclipse-solar') return '#f0883e';
  if (kind === 'tri-eclipse-lunar') return '#9b59b6';
  if (kind === 'tri-floater-ray') return '#3fb950';
  return PIN_COLOR[pin] ?? '#58a6ff';
}

export function registerEarthWasIsNowSource(): void {
  registerSource({
    id: dataSourceId('earth-was-is-now'),
    name: 'Earth WAS·IS·NOW (☾·eclipses·Halley)',
    category: 'Global',
    color: hexColorUnchecked('#f5c542'),
    minZoom: 0,
    fetch: async () => loadFeaturesFromUrls(LOCAL),
    style: (feat) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const c = colorFor(p);
      const kind = String(p['kind'] ?? '');
      const isTri = kind.startsWith('tri-');
      return {
        color: c,
        weight: kind === 'tri-pin-edge' ? 2.4 : isTri ? 1.4 : kind === 'earth-pin' || kind === 'celestial-out' ? 2 : 1,
        opacity: isTri ? 0.75 : 0.9,
        fillOpacity: 0.65,
        dashArray: kind.includes('floater')
          ? '4 6'
          : kind === 'tri-moon-phase' || kind === 'tri-moon-anchor'
            ? '6 4'
            : kind.startsWith('tri-eclipse')
              ? '8 5'
              : undefined,
      };
    },
    pointToLayer: (feat, latlng) => {
      const p = (feat.properties ?? {}) as Record<string, unknown>;
      const c = colorFor(p);
      const kind = String(p['kind'] ?? '');
      const r =
        kind === 'celestial-out'
          ? 10
          : kind === 'earth-pin'
            ? 8
            : kind.includes('floater')
              ? 7
              : kind.startsWith('moon-phase')
                ? 6
                : 4;
      return L.circleMarker(latlng, {
        radius: r,
        color: c,
        fillColor: c,
        fillOpacity: 0.8,
        weight: 1.5,
      });
    },
    popupContent: (f) => {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      let html = `<b>${escHtml(String(p['name'] ?? 'pin'))}</b>`;
      if (p['time_pin']) html += `<br><b>${escHtml(String(p['time_pin']).toUpperCase())}</b>`;
      if (p['t_days'] != null) html += ` · t=${escHtml(String(p['t_days']))} d`;
      if (p['phase']) {
        html += `<br>${escHtml(String(p['phase_emoji'] ?? ''))} ${escHtml(String(p['phase']))}`;
        if (p['illumination'] != null) html += ` · illum ${escHtml(String(p['illumination']))}`;
      }
      if (p['eclipse_type']) html += `<br>type ${escHtml(String(p['eclipse_type']))}`;
      if (p['designation']) html += `<br>floater ${escHtml(String(p['designation']))}`;
      if (p['delta_au'] != null) html += `<br>Δ ${escHtml(String(p['delta_au']))} AU · r ${escHtml(String(p['r_au'] ?? ''))} AU`;
      if (p['q_au'] != null) html += `<br>q ${escHtml(String(p['q_au']))} AU`;
      if (p['distance_au'] != null) {
        html += `<br>seg ${escHtml(String(p['distance_au']))} AU (${escHtml(String(p['distance_km']))} km)`;
      }
      if (p['when_utc']) html += `<br>${escHtml(String(p['when_utc']))}`;
      if (p['nearest_pin']) {
        html += `<br>→ ${escHtml(String(p['nearest_pin']))} ${escHtml(String(p['nearest_pin_km']))} km`;
        html += ` · ${escHtml(String(p['nearest_pin_au']))} AU`;
      }
      const cel = p['celestial'] as
        | Record<string, { name?: string; au?: number; ly?: number; glyph?: string }>
        | undefined;
      if (cel) {
        html += `<br><b>GOLDEN RULE · OUT</b>`;
        for (const v of Object.values(cel)) {
          html += `<br>${escHtml(String(v.glyph ?? ''))} ${escHtml(String(v.name ?? ''))}: ${escHtml(String(v.au))} AU (${escHtml(String(v.ly))} ly)`;
        }
      }
      if (p['fold']) html += `<br>fold ${escHtml(String(p['fold']))}`;
      if (p['note']) html += `<br><i>${escHtml(String(p['note']))}</i>`;
      if (p['source']) html += `<br><small>${escHtml(String(p['source']))}</small>`;
      return html;
    },
  });
}
