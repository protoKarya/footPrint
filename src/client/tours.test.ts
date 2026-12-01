// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { _tourMath } from './tours.js';

describe('tours', () => {
  it('tourToFeature builds a LineString', () => {
    const f = _tourMath.tourToFeature({
      id: 't1',
      name: 'demo',
      createdAt: '2026-01-01',
      points: [
        { lat: 42.68, lng: -84.54, zoom: 16, t: 1 },
        { lat: 42.69, lng: -84.53, zoom: 16, t: 2 },
      ],
    });
    expect(f.geometry.type).toBe('LineString');
    expect((f.geometry as GeoJSON.LineString).coordinates).toHaveLength(2);
  });

  it('densify lengthens long hops', () => {
    const d = _tourMath.densify(
      [
        [0, 0],
        [1, 0],
      ],
      0.25,
    );
    expect(d.length).toBeGreaterThan(3);
  });
});
