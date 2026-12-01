// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  HOME_CORE_BBOX,
  HOME_PACK_BBOX,
  countTiles,
  expandTileUrl,
  homePackTilePlan,
  lonToTileX,
  tileRangeForBBox,
} from './offline-pack-math.js';

describe('offline-pack-math', () => {
  it('maps lon to tile x at z0 as 0', () => {
    expect(lonToTileX(-180, 0)).toBe(0);
    expect(lonToTileX(0, 1)).toBe(1);
  });

  it('counts a positive number of home tiles', () => {
    const n = countTiles(HOME_PACK_BBOX, [12, 13]);
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(5000);
  });

  it('core bbox is inside home bbox', () => {
    expect(HOME_CORE_BBOX.west).toBeGreaterThanOrEqual(HOME_PACK_BBOX.west);
    expect(HOME_CORE_BBOX.east).toBeLessThanOrEqual(HOME_PACK_BBOX.east);
  });

  it('tile range is ordered', () => {
    const r = tileRangeForBBox(HOME_PACK_BBOX, 14);
    expect(r.x1).toBeGreaterThanOrEqual(r.x0);
    expect(r.y1).toBeGreaterThanOrEqual(r.y0);
  });

  it('homePackTilePlan includes wide + core scopes', () => {
    const plan = homePackTilePlan();
    expect(plan.some((t) => t.scope === 'wide')).toBe(true);
    expect(plan.some((t) => t.scope === 'core' && t.z >= 17)).toBe(true);
  });

  it('expands OSM-style URL', () => {
    const u = expandTileUrl('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', 12, 1100, 1500);
    expect(u).toContain('/12/1100/1500.png');
    expect(u).toContain('://a.');
  });
});
