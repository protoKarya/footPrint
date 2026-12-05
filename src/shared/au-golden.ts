// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * AU GOLDEN RULE — every distance speaks Astronomical Units.
 *
 * Time t = 0 is the null/origin epoch (observation "now").
 * 4th dimension = time offset from that null (days), so 3D+t = 4D.
 * Geo beacons triangulate to ☉ Sun · ☾ Moon · ♂ Mars in AU.
 */

/** IAU 2012 exact: metres in one astronomical unit */
export const AU_M = 149_597_870_700;
export const AU_KM = AU_M / 1000;

/** Mean Earth–Moon (AU) · mean Mars–Sun (AU) */
export const AU_MOON_MEAN = 0.002_569_555_29;
export const AU_MARS_MEAN = 1.523_679;
export const AU_EARTH_SUN = 1.0;

/** WGS84 */
const R_EQ_M = 6_378_137;
const F = 1 / 298.257223563;

export type Au3 = { readonly x: number; readonly y: number; readonly z: number };
export type Au4 = Au3 & { readonly t: number }; // t days from null epoch

export function mToAu(m: number): number {
  return m / AU_M;
}
export function kmToAu(km: number): number {
  return km / AU_KM;
}
export function auToKm(au: number): number {
  return au * AU_KM;
}
export function auToM(au: number): number {
  return au * AU_M;
}

/** Great-circle km → AU (Earth surface golden rule). */
export function earthKmToAu(km: number): number {
  return kmToAu(km);
}

/** Haversine km between two lat/lon. */
export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const r = 6371.0088;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function haversineAu(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  return kmToAu(haversineKm(lat1, lon1, lat2, lon2));
}

/** Geodetic → ECEF in AU (golden rule body frame). */
export function latLonToEcefAu(
  latDeg: number,
  lonDeg: number,
  elevM = 0,
): Au3 {
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const e2 = F * (2 - F);
  const N = R_EQ_M / Math.sqrt(1 - e2 * sinLat * sinLat);
  const x = (N + elevM) * cosLat * Math.cos(lon);
  const y = (N + elevM) * cosLat * Math.sin(lon);
  const z = (N * (1 - e2) + elevM) * sinLat;
  return { x: mToAu(x), y: mToAu(y), z: mToAu(z) };
}

export function distAu3(a: Au3, b: Au3): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** 4D distance — spatial AU + time days (weighted). timeWeightAuPerDay scales t. */
export function distAu4(
  a: Au4,
  b: Au4,
  timeWeightAuPerDay = 0,
): number {
  const s = distAu3(a, b);
  const dt = (a.t - b.t) * timeWeightAuPerDay;
  return Math.sqrt(s * s + dt * dt);
}

function julianDate(dt: Date): number {
  const y0 = dt.getUTCFullYear();
  const m0 = dt.getUTCMonth() + 1;
  const day =
    dt.getUTCDate() +
    (dt.getUTCHours() + dt.getUTCMinutes() / 60 + dt.getUTCSeconds() / 3600) / 24;
  let y = y0;
  let m = m0;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + B - 1524.5;
}

/** Heliocentric ecliptic XY of Earth/Mars (AU), Z≈0 — t=0 epoch = dt. */
export function heliocentricEarthMars(dt: Date = new Date()): {
  earth: Au3;
  mars: Au3;
  moonGeocentric: Au3;
  sunFromEarth: Au3;
} {
  const jd = julianDate(dt);
  const T = (jd - 2451545.0) / 36525.0;
  // Earth mean longitude / anomaly (deg)
  const L = (280.46646 + 36000.76983 * T) % 360;
  const M = (((357.52911 + 35999.05029 * T) % 360) + 360) % 360;
  const Mr = (M * Math.PI) / 180;
  const C =
    (1.914602 - 0.004817 * T) * Math.sin(Mr) +
    0.019993 * Math.sin(2 * Mr);
  const trueL = ((L + C) * Math.PI) / 180;
  const earth: Au3 = {
    x: Math.cos(trueL),
    y: Math.sin(trueL),
    z: 0,
  };
  // Mars mean (coarse)
  const Lm = (((19.373 + 19140.0326 * T) % 360) + 360) % 360; // ~deg
  const Mm = (((19.373 + 19141.695 * T) % 360) + 360) % 360;
  const mmr = (Mm * Math.PI) / 180;
  const Cm = 10.691 * Math.sin(mmr) + 0.623 * Math.sin(2 * mmr);
  const trueLm = ((Lm + Cm) * Math.PI) / 180;
  const mars: Au3 = {
    x: AU_MARS_MEAN * Math.cos(trueLm),
    y: AU_MARS_MEAN * Math.sin(trueLm),
    z: 0,
  };
  // Moon geocentric ecliptic (AU) — principal term
  const Lp = (((218.3164477 + 481267.88123421 * T) % 360) + 360) % 360;
  const Mp = (((134.9633964 + 477198.8675055 * T) % 360) + 360) % 360;
  const D = (((297.8501921 + 445267.1114034 * T) % 360) + 360) % 360;
  const lonM =
    Lp +
    6.289 * Math.sin((Mp * Math.PI) / 180) +
    1.274 * Math.sin(((2 * D - Mp) * Math.PI) / 180);
  const distAu =
    AU_MOON_MEAN *
    (1 -
      0.0549 * Math.cos((Mp * Math.PI) / 180) -
      0.01 * Math.cos(((2 * D - Mp) * Math.PI) / 180));
  const lr = (lonM * Math.PI) / 180;
  const moonGeocentric: Au3 = {
    x: distAu * Math.cos(lr),
    y: distAu * Math.sin(lr),
    z: 0,
  };
  const sunFromEarth: Au3 = { x: -earth.x, y: -earth.y, z: -earth.z };
  return { earth, mars, moonGeocentric, sunFromEarth };
}

export type CelestialTriAu = {
  readonly d_sun_au: number;
  readonly d_moon_au: number;
  readonly d_mars_au: number;
  readonly d_br_au: number;
  readonly ecef_au: Au3;
  readonly t: number; // 0 = null epoch
};

/**
 * Triangulate a geo beacon to ☉ · ☾ · ♂ in AU.
 * t = 0 → null/origin epoch (dt).
 */
export function triangulateBeaconAu(
  lat: number,
  lon: number,
  elevM: number,
  brLat: number,
  brLon: number,
  dt: Date = new Date(),
): CelestialTriAu {
  const ecef = latLonToEcefAu(lat, lon, elevM);
  const helio = heliocentricEarthMars(dt);
  // Beacon ≈ Earth heliocentric + ECEF (AU). ECEF origin = Earth center.
  const beaconHelio: Au3 = {
    x: helio.earth.x + ecef.x,
    y: helio.earth.y + ecef.y,
    z: helio.earth.z + ecef.z,
  };
  const sun: Au3 = { x: 0, y: 0, z: 0 };
  const moonHelio: Au3 = {
    x: helio.earth.x + helio.moonGeocentric.x,
    y: helio.earth.y + helio.moonGeocentric.y,
    z: helio.earth.z + helio.moonGeocentric.z,
  };
  return {
    d_sun_au: distAu3(beaconHelio, sun),
    d_moon_au: distAu3(beaconHelio, moonHelio),
    d_mars_au: distAu3(beaconHelio, helio.mars),
    d_br_au: haversineAu(lat, lon, brLat, brLon),
    ecef_au: ecef,
    t: 0,
  };
}

/** Feature vector for KNN: ECEF AU + celestial ranges + t */
export function knnFeatureAu(tri: CelestialTriAu): number[] {
  return [
    tri.ecef_au.x,
    tri.ecef_au.y,
    tri.ecef_au.z,
    tri.d_sun_au,
    tri.d_moon_au,
    tri.d_mars_au,
    tri.t,
  ];
}

export function knnDistFeature(a: number[], b: number[]): number {
  let s = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const d = a[i]! - b[i]!;
    s += d * d;
  }
  return Math.sqrt(s);
}

/** WAS · IS · NOW — 4th-dim buckets from t_days (observation null = NOW). */
export type TimePin = 'was' | 'is' | 'now';

export function timePinFromDays(tDays: number): TimePin {
  if (Math.abs(tDays) < 1) return 'now';
  if (Math.abs(tDays) < 365.25 * 5) return 'is';
  return 'was';
}

/** Days from observation NOW (null epoch). */
export function daysFromNow(dt: Date, now: Date = new Date()): number {
  return (dt.getTime() - now.getTime()) / 86_400_000;
}

export const AU_GOLDEN = {
  rule: 'AU',
  time_null: 0,
  dims: '3D spatial AU + 4th = time from null epoch (was/is/now)',
  bodies: ['sun', 'moon', 'mars', 'earth'],
  time_pins: ['was', 'is', 'now'] as const,
  celestial_out: ['sagittarius', 'virgo', 'aquarius'] as const,
} as const;
