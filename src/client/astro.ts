// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Local sun / moon altitude & azimuth (degrees) from lat/lon + Date.
 * NOAA-style solar + compact Meeus lunar — no network.
 */

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

export type AltAz = {
  readonly altDeg: number;
  readonly azDeg: number;
};

function toRad(d: number): number {
  return d * DEG;
}

function toDeg(r: number): number {
  return r * RAD;
}

/** Julian Date (UTC). */
export function julianDate(dt: Date): number {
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

function gmstDeg(jd: number): number {
  const t = (jd - 2451545.0) / 36525.0;
  return (280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * t * t) % 360;
}

/** RA/Dec (degrees) → local alt/az at observer. */
export function altAzFromRaDec(
  latDeg: number,
  lonDeg: number,
  raDeg: number,
  decDeg: number,
  jd: number,
): AltAz {
  const lst = (gmstDeg(jd) + lonDeg) % 360;
  let ha = ((lst - raDeg + 540) % 360) - 180;
  const lat = toRad(latDeg);
  const dec = toRad(decDeg);
  const har = toRad(ha);
  const sinAlt = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(har);
  const alt = toDeg(Math.asin(Math.max(-1, Math.min(1, sinAlt))));
  const cosAz =
    (Math.sin(dec) - Math.sin(lat) * sinAlt) / (Math.cos(lat) * Math.cos(toRad(alt)) + 1e-12);
  let az = toDeg(Math.acos(Math.max(-1, Math.min(1, cosAz))));
  if (Math.sin(har) > 0) az = 360 - az;
  return { altDeg: alt, azDeg: ((az % 360) + 360) % 360 };
}

/** Solar altitude / azimuth at observer (degrees, az from north clockwise). */
export function sunAltAz(latDeg: number, lonDeg: number, dt: Date = new Date()): AltAz {
  const jd = julianDate(dt);
  const T = (jd - 2451545.0) / 36525.0;
  const L0 = (280.46646 + 36000.76983 * T + 0.0003032 * T * T) % 360;
  const M = (357.52911 + 35999.05029 * T - 0.0001537 * T * T) % 360;
  const Mr = toRad(M);
  const C =
    (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(Mr) +
    (0.019993 - 0.000101 * T) * Math.sin(2 * Mr) +
    0.000289 * Math.sin(3 * Mr);
  const trueLong = L0 + C;
  const omega = 125.04 - 1934.136 * T;
  const lam = trueLong - 0.00569 - 0.00478 * Math.sin(toRad(omega));
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(toRad(omega));
  const alpha = toDeg(
    Math.atan2(Math.cos(toRad(eps)) * Math.sin(toRad(lam)), Math.cos(toRad(lam))),
  );
  const delta = toDeg(Math.asin(Math.sin(toRad(eps)) * Math.sin(toRad(lam))));
  return altAzFromRaDec(latDeg, lonDeg, alpha, delta, jd);
}

/** Lunar altitude / azimuth (compact Meeus principal terms). */
export function moonAltAz(latDeg: number, lonDeg: number, dt: Date = new Date()): AltAz {
  const jd = julianDate(dt);
  const T = (jd - 2451545.0) / 36525.0;
  const Lp = (218.3164477 + 481267.88123421 * T) % 360;
  const D = (297.8501921 + 445267.1114034 * T) % 360;
  const M = (357.5291092 + 35999.0502909 * T) % 360;
  const Mp = (134.9633964 + 477198.8675055 * T) % 360;
  const F = (93.272095 + 483202.0175233 * T) % 360;
  const lonM =
    Lp +
    6.289 * Math.sin(toRad(Mp)) +
    1.274 * Math.sin(toRad(2 * D - Mp)) +
    0.658 * Math.sin(toRad(2 * D)) +
    0.214 * Math.sin(toRad(2 * Mp)) -
    0.186 * Math.sin(toRad(M));
  const latM =
    5.128 * Math.sin(toRad(F)) +
    0.28 * Math.sin(toRad(Mp + F)) +
    0.278 * Math.sin(toRad(Mp - F)) +
    0.173 * Math.sin(toRad(2 * D - F));
  const eps = 23.439291 - 0.0130042 * T;
  const alpha = toDeg(
    Math.atan2(
      Math.sin(toRad(lonM)) * Math.cos(toRad(eps)) - Math.tan(toRad(latM)) * Math.sin(toRad(eps)),
      Math.cos(toRad(lonM)),
    ),
  );
  const delta = toDeg(
    Math.asin(
      Math.sin(toRad(latM)) * Math.cos(toRad(eps)) +
        Math.cos(toRad(latM)) * Math.sin(toRad(eps)) * Math.sin(toRad(lonM)),
    ),
  );
  return altAzFromRaDec(latDeg, lonDeg, alpha, delta, jd);
}

/** Synodic month (days). */
const SYNODIC = 29.530588853;
/** Known new moon near J2000 (UTC). */
const NEW_MOON_JD = 2451550.09765;

export type MoonPhase = {
  readonly ageDays: number;
  readonly fraction: number; // 0=new … 1=full … (illuminated fraction)
  readonly name: string;
  readonly emoji: string;
};

/** Moon phase from Date — illumination + named phase (Meeus-ish age). */
export function moonPhase(dt: Date = new Date()): MoonPhase {
  const jd = julianDate(dt);
  let age = (jd - NEW_MOON_JD) % SYNODIC;
  if (age < 0) age += SYNODIC;
  const fraction = (1 - Math.cos((2 * Math.PI * age) / SYNODIC)) / 2;
  const t = age / SYNODIC;
  let name: string;
  let emoji: string;
  if (t < 0.03 || t >= 0.97) {
    name = 'new';
    emoji = '🌑';
  } else if (t < 0.22) {
    name = 'waxing crescent';
    emoji = '🌒';
  } else if (t < 0.28) {
    name = 'first quarter';
    emoji = '🌓';
  } else if (t < 0.47) {
    name = 'waxing gibbous';
    emoji = '🌔';
  } else if (t < 0.53) {
    name = 'full';
    emoji = '🌕';
  } else if (t < 0.72) {
    name = 'waning gibbous';
    emoji = '🌖';
  } else if (t < 0.78) {
    name = 'last quarter';
    emoji = '🌗';
  } else {
    name = 'waning crescent';
    emoji = '🌘';
  }
  return { ageDays: age, fraction, name, emoji };
}

/**
 * Approximate equatorial precession from J2000 for a calendar year (deg).
 * Enough for zodiac / Polaris GIS through human history (~1° / 72 yr).
 */
export function precessionDegFromJ2000(year: number): number {
  return (year - 2000) / 71.6;
}

/** Apply RA precession (simple) for catalog coords at epoch year. */
export function precessRaDec(
  raDeg: number,
  decDeg: number,
  year: number,
): { ra: number; dec: number } {
  const p = precessionDegFromJ2000(year);
  // first-order: Δα ≈ p · (cos ε + sin ε · sin α · tan δ) — use Δα ≈ p for GIS label work
  return { ra: ((raDeg + p) % 360 + 360) % 360, dec: decDeg };
}

/** Western tropical zodiac signs — ecliptic longitude centers at J2000 (deg). */
export const ZODIAC_SIGNS: readonly { name: string; glyph: string; lon0: number }[] = [
  { name: 'Aries', glyph: '♈', lon0: 15 },
  { name: 'Taurus', glyph: '♉', lon0: 45 },
  { name: 'Gemini', glyph: '♊', lon0: 75 },
  { name: 'Cancer', glyph: '♋', lon0: 105 },
  { name: 'Leo', glyph: '♌', lon0: 135 },
  { name: 'Virgo', glyph: '♍', lon0: 165 },
  { name: 'Libra', glyph: '♎', lon0: 195 },
  { name: 'Scorpio', glyph: '♏', lon0: 225 },
  { name: 'Sagittarius', glyph: '♐', lon0: 255 },
  { name: 'Capricorn', glyph: '♑', lon0: 285 },
  { name: 'Aquarius', glyph: '♒', lon0: 315 },
  { name: 'Pisces', glyph: '♓', lon0: 345 },
];

/** Destination point given start, bearing (deg), distance (km). WGS84 sphere. */
export function destinationPoint(
  latDeg: number,
  lonDeg: number,
  bearingDeg: number,
  distKm: number,
): { lat: number; lon: number } {
  const R = 6371.0088;
  const d = distKm / R;
  const br = toRad(bearingDeg);
  const p1 = toRad(latDeg);
  const l1 = toRad(lonDeg);
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(br));
  const l2 =
    l1 +
    Math.atan2(
      Math.sin(br) * Math.sin(d) * Math.cos(p1),
      Math.cos(d) - Math.sin(p1) * Math.sin(p2),
    );
  return { lat: toDeg(p2), lon: ((((toDeg(l2) + 540) % 360) - 180)) };
}
