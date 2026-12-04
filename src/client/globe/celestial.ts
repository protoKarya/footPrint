// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Catalog stars + ecliptic helpers for outer celestial field / sky mode.
 */
import { deg, rad } from './math.js';

/** Bright catalog stars — RA/Dec deg J2000. Polaris = north star. */
export const STARS: readonly { ra: number; dec: number; mag: number; name?: string }[] = [
  { ra: 101.287, dec: -16.716, mag: 0.0, name: 'Sirius' },
  { ra: 219.902, dec: -60.833, mag: 0.0, name: 'Canopus' },
  { ra: 279.235, dec: 38.784, mag: 0.0, name: 'Vega' },
  { ra: 78.634, dec: 45.998, mag: 0.1, name: 'Capella' },
  { ra: 88.793, dec: 7.407, mag: 0.1, name: 'Rigel' },
  { ra: 213.915, dec: 19.182, mag: 0.0, name: 'Arcturus' },
  { ra: 297.696, dec: 8.868, mag: 0.8, name: 'Altair' },
  { ra: 116.329, dec: 28.026, mag: 0.3, name: 'Pollux' },
  { ra: 310.358, dec: 45.28, mag: 1.3, name: 'Deneb' },
  { ra: 68.98, dec: 16.509, mag: 0.9, name: 'Aldebaran' },
  { ra: 37.9546, dec: 89.2642, mag: 2.0, name: 'Polaris' },
  { ra: 14.177, dec: -57.237, mag: 0.5, name: 'Achernar' },
  { ra: 201.298, dec: -63.099, mag: 0.6, name: 'Acrux' },
  { ra: 247.352, dec: -26.432, mag: 1.1, name: 'Antares' },
  { ra: 152.093, dec: 11.967, mag: 1.4, name: 'Regulus' },
  { ra: 95.988, dec: -52.696, mag: 0.5, name: 'Hadar' },
  { ra: 344.413, dec: -29.622, mag: 1.2, name: 'Fomalhaut' },
];

/** Ecliptic λ → approximate RA/Dec (deg) at mean obliquity. */
export function eclipticToRaDec(lonDeg: number, latDeg = 0): { ra: number; dec: number } {
  const eps = rad(23.439291);
  const β = rad(latDeg);
  const λ = rad(lonDeg);
  const ra = Math.atan2(Math.sin(λ) * Math.cos(eps) - Math.tan(β) * Math.sin(eps), Math.cos(λ));
  const dec = Math.asin(
    Math.sin(β) * Math.cos(eps) + Math.cos(β) * Math.sin(eps) * Math.sin(λ),
  );
  return { ra: ((deg(ra) % 360) + 360) % 360, dec: deg(dec) };
}

export function makeStarfield(n: number, seed = 42): { x: number; y: number; s: number }[] {
  let s = seed;
  const rnd = (): number => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  const out: { x: number; y: number; s: number }[] = [];
  for (let i = 0; i < n; i++) {
    out.push({ x: rnd(), y: rnd(), s: 0.6 + rnd() * 2.2 });
  }
  return out;
}

/** Calendar year label for TIME slider (−4000…2100). */
export function formatSkyYear(y: number): string {
  if (y < 0) return `${Math.abs(y)} BCE`;
  if (y === 0) return '1 BCE';
  return `${y} CE`;
}
