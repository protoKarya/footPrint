// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Click a LineString → ride its path (living-Earth camera follow).
 */
import type * as L from 'leaflet';

export type PathFollowHandle = {
  readonly stop: () => void;
  readonly running: () => boolean;
};

type LonLat = readonly [number, number]; // [lon, lat]

let active: { cancel: boolean; timer: number | null } | null = null;

function densify(coords: LonLat[], maxStepDeg = 0.08): LonLat[] {
  if (coords.length < 2) return [...coords];
  const out: LonLat[] = [coords[0]!];
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1]!;
    const b = coords[i]!;
    const dlon = b[0] - a[0];
    const dlat = b[1] - a[1];
    const dist = Math.hypot(dlon, dlat);
    const n = Math.max(1, Math.ceil(dist / maxStepDeg));
    for (let s = 1; s <= n; s++) {
      const t = s / n;
      out.push([a[0] + dlon * t, a[1] + dlat * t]);
    }
  }
  return out;
}

function lineCoords(geom: GeoJSON.Geometry | null | undefined): LonLat[] {
  if (!geom) return [];
  if (geom.type === 'LineString') {
    return (geom.coordinates as number[][]).map((c) => [c[0]!, c[1]!] as LonLat);
  }
  if (geom.type === 'MultiLineString') {
    const out: LonLat[] = [];
    for (const part of geom.coordinates) {
      for (const c of part) out.push([c[0]!, c[1]!]);
    }
    return out;
  }
  return [];
}

/** Stop any in-flight follow. */
export function stopPathFollow(): void {
  if (!active) return;
  active.cancel = true;
  if (active.timer != null) window.clearTimeout(active.timer);
  active = null;
}

/**
 * Animate the map along a GeoJSON line (or MultiLine).
 * Returns a handle; calling stop() aborts mid-flight.
 */
export function followPath(
  map: L.Map,
  feature: GeoJSON.Feature,
  options?: { durationMs?: number; endZoom?: number; paddingZoom?: number },
): PathFollowHandle {
  stopPathFollow();
  const raw = lineCoords(feature.geometry);
  const pts = densify(raw);
  const state = { cancel: false, timer: null as number | null };
  active = state;

  if (pts.length < 2) {
    active = null;
    return { stop: stopPathFollow, running: () => false };
  }

  const duration = options?.durationMs ?? Math.min(28_000, Math.max(4_000, pts.length * 45));
  const stepMs = Math.max(16, duration / Math.max(1, pts.length - 1));
  const endZoom = options?.endZoom ?? Math.max(map.getZoom(), options?.paddingZoom ?? 12);
  let i = 0;

  const tick = (): void => {
    if (state.cancel || active !== state) return;
    const p = pts[i];
    if (!p) {
      active = null;
      return;
    }
    const z = i === 0 ? Math.min(map.getZoom(), endZoom) : i >= pts.length - 1 ? endZoom : map.getZoom();
    map.setView([p[1], p[0]], z, { animate: false });
    i += 1;
    if (i < pts.length) {
      state.timer = window.setTimeout(tick, stepMs);
    } else {
      active = null;
    }
  };
  tick();

  return {
    stop: stopPathFollow,
    running: () => active === state && !state.cancel,
  };
}

export const _pathFollowMath = { densify, lineCoords };
