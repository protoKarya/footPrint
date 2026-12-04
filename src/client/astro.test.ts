// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect } from 'vitest';
import { destinationPoint, julianDate, moonAltAz, moonPhase, sunAltAz } from './astro.js';

/** BR lock — 4422 Southgate RED/GREEN cluster */
const BR_LAT = 42.6886042;
const BR_LON = -84.5432722;

describe('astro', () => {
  it('julianDate is near J2000 for 2000-01-01.5', () => {
    const jd = julianDate(new Date(Date.UTC(2000, 0, 1, 12, 0, 0)));
    expect(jd).toBeCloseTo(2451545.0, 2);
  });

  it('sun is above horizon near local solar noon in June at BR', () => {
    // ~17:00 UTC ≈ noon EDT in summer
    const noon = new Date(Date.UTC(2026, 5, 21, 17, 0, 0));
    const { altDeg, azDeg } = sunAltAz(BR_LAT, BR_LON, noon);
    expect(altDeg).toBeGreaterThan(50);
    expect(azDeg).toBeGreaterThan(140);
    expect(azDeg).toBeLessThan(220);
  });

  it('sun is below horizon near local midnight at BR', () => {
    const midnight = new Date(Date.UTC(2026, 5, 22, 5, 0, 0)); // ~01:00 EDT
    const { altDeg } = sunAltAz(BR_LAT, BR_LON, midnight);
    expect(altDeg).toBeLessThan(0);
  });

  it('moonAltAz returns finite degrees', () => {
    const { altDeg, azDeg } = moonAltAz(BR_LAT, BR_LON, new Date(Date.UTC(2026, 10, 30, 22, 0, 0)));
    expect(Number.isFinite(altDeg)).toBe(true);
    expect(Number.isFinite(azDeg)).toBe(true);
    expect(azDeg).toBeGreaterThanOrEqual(0);
    expect(azDeg).toBeLessThan(360);
  });

  it('moonPhase at BR lock returns named phase + fraction', () => {
    const p = moonPhase(new Date(Date.UTC(2026, 11, 4, 15, 0, 0)));
    expect(p.fraction).toBeGreaterThanOrEqual(0);
    expect(p.fraction).toBeLessThanOrEqual(1);
    expect(p.ageDays).toBeGreaterThanOrEqual(0);
    expect(p.ageDays).toBeLessThan(30);
    expect(p.name.length).toBeGreaterThan(2);
    expect(p.emoji.length).toBeGreaterThan(0);
  });

  it('destinationPoint east ~111 km moves lon ~1° at equator', () => {
    const p = destinationPoint(0, 0, 90, 111.195);
    expect(p.lat).toBeCloseTo(0, 1);
    expect(p.lon).toBeCloseTo(1, 1);
  });
});
