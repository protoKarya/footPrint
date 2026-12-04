// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Reality seed overlays — colorLock + BR + deep anchors from public/data/reality/.
 * Live sun/moon azimuth rays from BR. Shown when Southgate (or realitySeed) is open.
 */
import * as L from 'leaflet';
import type { ProjectFile } from '../types/project.js';
import { destinationPoint, moonAltAz, sunAltAz } from './astro.js';

const REALITY_BASE = `${(import.meta as ImportMeta & { env: { BASE_URL: string } }).env.BASE_URL}data/reality`;
const SKY_RAY_KM = 5;
const SKY_REFRESH_MS = 60_000;

type ColorPin = {
  place: string;
  role?: string;
  lat: number;
  lon: number;
  osm_way?: number;
};

type RealitySeed = {
  cornerBR?: { lat: number; lon: number; place?: string };
  meters?: { w: number; h: number };
  colorLock?: Record<string, ColorPin>;
  principle?: string;
};

type DeepAnchor = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  era?: string;
  role?: string;
  layer?: string;
};

type DeepAnchorsFile = {
  local_park_anchor?: DeepAnchor;
  deep_anchors?: DeepAnchor[];
};

const COLOR: Record<string, string> = {
  red: '#e74c3c',
  blue: '#3498db',
  green: '#2ecc71',
  br: '#e91e63',
  far: '#9b59b6',
  ancient: '#f39c12',
  sumer: '#f39c12',
  asia: '#c0392b',
  crescent: '#e67e22',
  desert: '#d4a574',
  heritage: '#c0392b',
  park: '#1abc9c',
};

let group: L.LayerGroup | null = null;
let skyGroup: L.LayerGroup | null = null;
let skyTimer: ReturnType<typeof setInterval> | null = null;
let skyBr: { lat: number; lon: number } | null = null;

function isSouthgate(fileName: string, project: ProjectFile): boolean {
  const n = fileName.replace(/\.json$/, '').toLowerCase();
  if (n.includes('southgate')) return true;
  const pname = (project.name || '').toLowerCase();
  return pname.includes('southgate') || Boolean(project.realitySeed);
}

function clearSkyTimer(): void {
  if (skyTimer) {
    clearInterval(skyTimer);
    skyTimer = null;
  }
  skyBr = null;
}

export function clearRealityOverlays(): void {
  clearSkyTimer();
  if (skyGroup) {
    skyGroup.clearLayers();
    skyGroup.remove();
    skyGroup = null;
  }
  if (group) {
    group.clearLayers();
    group.remove();
    group = null;
  }
}

function paintSkyRays(map: L.Map, br: { lat: number; lon: number }): void {
  if (!skyGroup) {
    skyGroup = L.layerGroup().addTo(map);
  } else {
    skyGroup.clearLayers();
  }
  const now = new Date();
  const sun = sunAltAz(br.lat, br.lon, now);
  const moon = moonAltAz(br.lat, br.lon, now);
  const bodies: Array<{ name: string; alt: number; az: number; color: string }> = [
    { name: 'Sun', alt: sun.altDeg, az: sun.azDeg, color: '#f5c542' },
    { name: 'Moon', alt: moon.altDeg, az: moon.azDeg, color: '#c0c8d4' },
  ];
  for (const b of bodies) {
    const tip = destinationPoint(br.lat, br.lon, b.az, SKY_RAY_KM);
    L.polyline(
      [
        [br.lat, br.lon],
        [tip.lat, tip.lon],
      ],
      { color: b.color, weight: 3, opacity: 0.9, dashArray: b.alt < 0 ? '6 8' : undefined },
    )
      .bindPopup(
        `<b>${escapeHtml(b.name)} (live)</b><br>az ${b.az.toFixed(1)}° · alt ${b.alt.toFixed(1)}°` +
          `<br>${escapeHtml(now.toISOString())}` +
          (b.alt < 0 ? '<br><i>below horizon</i>' : ''),
      )
      .addTo(skyGroup);
    L.circleMarker([tip.lat, tip.lon], {
      radius: 5,
      color: b.color,
      fillColor: b.color,
      fillOpacity: 0.85,
      weight: 1,
    })
      .bindPopup(`<b>${escapeHtml(b.name)} tip</b><br>az ${b.az.toFixed(1)}°`)
      .addTo(skyGroup);
  }
}

export async function applyRealityOverlays(map: L.Map, project: ProjectFile, fileName: string): Promise<void> {
  clearRealityOverlays();
  if (!isSouthgate(fileName, project)) return;

  group = L.layerGroup().addTo(map);

  let seed: RealitySeed | null = null;
  try {
    const r = await fetch(`${REALITY_BASE}/gis-reality-seed.json`, { cache: 'no-store' });
    if (r.ok) seed = (await r.json()) as RealitySeed;
  } catch {
    seed = null;
  }

  // Prefer project-embedded realitySeed (Kevin re-anchor) when present
  const embedded = project.realitySeed;
  if (embedded?.cornerBR) {
    const next: RealitySeed = { ...(seed ?? {}), cornerBR: embedded.cornerBR };
    if (embedded.meters) next.meters = embedded.meters;
    else if (seed?.meters) next.meters = seed.meters;
    if (embedded.colorLock) next.colorLock = embedded.colorLock as Record<string, ColorPin>;
    else if (seed?.colorLock) next.colorLock = seed.colorLock;
    if (embedded.principle) next.principle = embedded.principle;
    else if (seed?.principle) next.principle = seed.principle;
    seed = next;
  }

  if (!seed) return;

  const lock = seed.colorLock ?? {};
  for (const [key, pin] of Object.entries(lock)) {
    if (typeof pin.lat !== 'number' || typeof pin.lon !== 'number') continue;
    const color = COLOR[key] ?? '#ffffff';
    L.circleMarker([pin.lat, pin.lon], {
      radius: 8,
      color,
      fillColor: color,
      fillOpacity: 0.85,
      weight: 2,
    })
      .bindPopup(
        `<b>${escapeHtml(pin.place)}</b> · ${key.toUpperCase()}<br>${escapeHtml(pin.role ?? '')}` +
          (pin.osm_way ? `<br>OSM ${pin.osm_way}` : ''),
      )
      .addTo(group);
  }

  const br = seed.cornerBR;
  if (br && typeof br.lat === 'number' && typeof br.lon === 'number') {
    L.marker([br.lat, br.lon], {
      title: br.place ?? 'BR lock',
    })
      .bindPopup(
        `<b>BR LOCK</b><br>${escapeHtml(br.place ?? 'NW curb')}<br>` +
          `${br.lat.toFixed(7)}, ${br.lon.toFixed(7)}` +
          (seed.meters ? `<br>meters ${seed.meters.w}×${seed.meters.h}` : ''),
      )
      .addTo(group);

    // Fit local seed (houses + BR), not deep anchors
    const pts: L.LatLngExpression[] = [[br.lat, br.lon]];
    for (const pin of Object.values(lock)) {
      if (typeof pin.lat === 'number' && typeof pin.lon === 'number') pts.push([pin.lat, pin.lon]);
    }
    if (pts.length >= 2) {
      map.fitBounds(L.latLngBounds(pts), { padding: [48, 48], maxZoom: 22 });
    } else {
      map.setView([br.lat, br.lon], 18);
    }
  }

  // Deep anchors — markers only (world scale); do not refit map
  try {
    const r = await fetch(`${REALITY_BASE}/gis-deep-anchors.json`, { cache: 'no-store' });
    if (r.ok) {
      const deep = (await r.json()) as DeepAnchorsFile;
      const anchors = [...(deep.deep_anchors ?? [])];
      if (deep.local_park_anchor) anchors.unshift(deep.local_park_anchor);
      for (const a of anchors) {
        if (typeof a.lat !== 'number' || typeof a.lon !== 'number') continue;
        const color = COLOR[a.layer ?? 'far'] ?? COLOR['far'];
        L.circleMarker([a.lat, a.lon], {
          radius: 5,
          color,
          fillColor: color,
          fillOpacity: 0.7,
          weight: 1,
        })
          .bindPopup(
            `<b>${escapeHtml(a.name)}</b><br>${escapeHtml(a.era ?? '')}<br>${escapeHtml(a.role ?? '')}`,
          )
          .addTo(group);
      }
    }
  } catch {
    // optional plate
  }

  // Live sun / moon azimuth rays from BR
  if (br && typeof br.lat === 'number' && typeof br.lon === 'number') {
    skyBr = { lat: br.lat, lon: br.lon };
    paintSkyRays(map, skyBr);
    clearSkyTimer();
    skyTimer = setInterval(() => {
      if (skyBr) paintSkyRays(map, skyBr);
    }, SKY_REFRESH_MS);
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
