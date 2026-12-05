// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect } from 'vitest';
import {
  AU_KM,
  AU_GOLDEN,
  earthKmToAu,
  haversineAu,
  kmToAu,
  latLonToEcefAu,
  triangulateBeaconAu,
} from './au-golden.js';

const BR_LAT = 42.68860425;
const BR_LON = -84.5432722;

describe('AU golden rule', () => {
  it('declares AU as golden rule with time null 0 and was/is/now pins', () => {
    expect(AU_GOLDEN.rule).toBe('AU');
    expect(AU_GOLDEN.time_pins).toEqual(['was', 'is', 'now']);
    expect(AU_GOLDEN.celestial_out).toContain('sagittarius');
    expect(AU_GOLDEN.time_null).toBe(0);
  });

  it('converts km ↔ AU exactly by IAU metre', () => {
    expect(kmToAu(AU_KM)).toBeCloseTo(1, 12);
    expect(earthKmToAu(1)).toBeCloseTo(1 / AU_KM, 15);
  });

  it('BR→Capitol surface distance is tiny AU but nonzero', () => {
    // Michigan Capitol ~5–6 km from BR
    const au = haversineAu(BR_LAT, BR_LON, 42.733606, -84.555458);
    expect(au).toBeGreaterThan(0);
    expect(au).toBeLessThan(1e-6);
    expect(au * AU_KM).toBeGreaterThan(4);
    expect(au * AU_KM).toBeLessThan(8);
  });

  it('triangulates BR to sun≈1 AU, moon≈0.0026 AU, mars>0.3 AU', () => {
    const tri = triangulateBeaconAu(BR_LAT, BR_LON, 264, BR_LAT, BR_LON, new Date(Date.UTC(2026, 11, 4, 15, 0, 0)));
    expect(tri.t).toBe(0);
    expect(tri.d_sun_au).toBeGreaterThan(0.98);
    expect(tri.d_sun_au).toBeLessThan(1.02);
    expect(tri.d_moon_au).toBeGreaterThan(0.002);
    expect(tri.d_moon_au).toBeLessThan(0.0035);
    expect(tri.d_mars_au).toBeGreaterThan(0.3);
    expect(tri.d_mars_au).toBeLessThan(3.0);
    expect(tri.d_br_au).toBe(0);
  });

  it('ECEF AU magnitude ≈ Earth radius in AU', () => {
    const p = latLonToEcefAu(0, 0, 0);
    const r = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z);
    expect(r).toBeCloseTo(6378.137 / AU_KM, 5);
  });
});
