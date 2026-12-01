// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Pure XYZ tile math for home-region offline packs (testable, no I/O).
 */

export type BBox = {
  readonly west: number;
  readonly south: number;
  readonly east: number;
  readonly north: number;
};

/** BR / Southgate×Samantha home geode (covers House 1 + House 2 spine). */
export const HOME_PACK_BBOX: BBox = {
  west: -84.555,
  south: 42.68,
  east: -84.53,
  north: 42.698,
};

/** Core tight box for z17–z18 (keeps pack size sane). */
export const HOME_CORE_BBOX: BBox = {
  west: -84.548,
  south: 42.6865,
  east: -84.538,
  north: 42.6915,
};

export const HOME_PACK_ZOOMS_WIDE = [12, 13, 14, 15, 16] as const;
export const HOME_PACK_ZOOMS_CORE = [17, 18] as const;

export function lonToTileX(lon: number, z: number): number {
  const n = 2 ** z;
  return Math.floor(((lon + 180) / 360) * n);
}

export function latToTileY(lat: number, z: number): number {
  const n = 2 ** z;
  const rad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
  return Math.floor(y);
}

export function tileRangeForBBox(bbox: BBox, z: number): { x0: number; x1: number; y0: number; y1: number } {
  const x0 = lonToTileX(bbox.west, z);
  const x1 = lonToTileX(bbox.east, z);
  const y0 = latToTileY(bbox.north, z); // north = smaller y
  const y1 = latToTileY(bbox.south, z);
  const max = 2 ** z - 1;
  return {
    x0: Math.max(0, Math.min(x0, x1)),
    x1: Math.min(max, Math.max(x0, x1)),
    y0: Math.max(0, Math.min(y0, y1)),
    y1: Math.min(max, Math.max(y0, y1)),
  };
}

export function countTiles(bbox: BBox, zooms: readonly number[]): number {
  let n = 0;
  for (const z of zooms) {
    const r = tileRangeForBBox(bbox, z);
    n += (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1);
  }
  return n;
}

export function listTileCoords(
  bbox: BBox,
  zooms: readonly number[],
): { z: number; x: number; y: number }[] {
  const out: { z: number; x: number; y: number }[] = [];
  for (const z of zooms) {
    const r = tileRangeForBBox(bbox, z);
    for (let x = r.x0; x <= r.x1; x++) {
      for (let y = r.y0; y <= r.y1; y++) {
        out.push({ z, x, y });
      }
    }
  }
  return out;
}

/** Full home pack job: wide zooms on geode + core zooms on tight BR box. */
export function homePackTilePlan(): { z: number; x: number; y: number; scope: 'wide' | 'core' }[] {
  const wide = listTileCoords(HOME_PACK_BBOX, HOME_PACK_ZOOMS_WIDE).map((t) => ({ ...t, scope: 'wide' as const }));
  const core = listTileCoords(HOME_CORE_BBOX, HOME_PACK_ZOOMS_CORE).map((t) => ({ ...t, scope: 'core' as const }));
  return [...wide, ...core];
}

export function expandTileUrl(template: string, z: number, x: number, y: number, subdomain = 'a'): string {
  return template
    .replace(/\{s\}/g, subdomain)
    .replace(/\{z\}/g, String(z))
    .replace(/\{x\}/g, String(x))
    .replace(/\{y\}/g, String(y));
}
