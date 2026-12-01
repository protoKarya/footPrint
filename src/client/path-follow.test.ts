// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { _pathFollowMath } from './path-follow.js';

describe('path-follow math', () => {
  it('extracts LineString coords', () => {
    const c = _pathFollowMath.lineCoords({
      type: 'LineString',
      coordinates: [
        [-84.5, 42.7],
        [-84.4, 42.8],
      ],
    });
    expect(c).toHaveLength(2);
    expect(c[1]![0]).toBe(-84.4);
  });

  it('densifies long hops', () => {
    const dense = _pathFollowMath.densify(
      [
        [0, 0],
        [1, 0],
      ],
      0.25,
    );
    expect(dense.length).toBeGreaterThan(3);
    expect(dense[0]).toEqual([0, 0]);
    expect(dense[dense.length - 1]).toEqual([1, 0]);
  });
});
