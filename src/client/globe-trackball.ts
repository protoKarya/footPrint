// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Desk-corner Earth globe — voxel localizer + trackball + triangulation web + sky look-up.
 *
 * Main Leaflet map = huge FOV on the surface (street tiles = living ground).
 * This globe = planet as trackball: drag rolls Earth, Alt-drag / SKY looks UP at stars,
 * FOV footprint + triangulation arcs stay locked to the map view.
 */
import type * as L from 'leaflet';
import { moonAltAz, sunAltAz } from './astro.js';
import './globe-trackball.css';

const SIZE = 148;
const HOME = { lat: 42.68860425, lon: -84.5432722 }; // BR lock
const MAX_ARCS = 420;

/** Coarse continent outlines (lon, lat) — enough to read as Earth. */
const LAND: readonly (readonly (readonly [number, number])[])[] = [
  [
    [-168, 65], [-140, 70], [-90, 72], [-60, 60], [-55, 45], [-80, 25], [-105, 20],
    [-110, 30], [-125, 35], [-130, 50], [-168, 65],
  ],
  [[-80, 10], [-35, 0], [-35, -30], [-70, -55], [-75, -20], [-80, 10]],
  [
    [-10, 60], [40, 70], [40, 40], [50, 15], [40, -35], [20, -35], [-15, 15],
    [-10, 35], [-10, 60],
  ],
  [[40, 70], [140, 70], [180, 65], [145, 40], [100, 5], [70, 20], [40, 40], [40, 70]],
  [[115, -15], [150, -10], [155, -35], [115, -35], [115, -15]],
  [[-180, -70], [0, -70], [180, -70], [180, -85], [-180, -85], [-180, -70]],
];

/** Bright-ish catalog stars as RA/Dec (deg) for local sky dome. */
const STARS: readonly { ra: number; dec: number; mag: number }[] = [
  { ra: 101.287, dec: -16.716, mag: 0.0 }, // Sirius
  { ra: 219.902, dec: -60.833, mag: 0.0 }, // Canopus
  { ra: 279.235, dec: 38.784, mag: 0.0 }, // Vega
  { ra: 78.634, dec: 45.998, mag: 0.1 }, // Capella
  { ra: 79.172, dec: 46.0, mag: 0.1 },
  { ra: 88.793, dec: 7.407, mag: 0.1 }, // Rigel
  { ra: 213.915, dec: 19.182, mag: 0.0 }, // Arcturus
  { ra: 297.696, dec: 8.868, mag: 0.8 }, // Altair
  { ra: 116.329, dec: 28.026, mag: 0.3 }, // Pollux
  { ra: 310.358, dec: 45.28, mag: 1.3 }, // Deneb
  { ra: 68.98, dec: 16.509, mag: 0.9 }, // Aldebaran
  { ra: 24.429, dec: 89.264, mag: 2.0 }, // Polaris
  { ra: 14.177, dec: -57.237, mag: 0.5 }, // Achernar
  { ra: 201.298, dec: -63.099, mag: 0.6 }, // Acrux
  { ra: 247.352, dec: -26.432, mag: 1.1 }, // Antares
  { ra: 152.093, dec: 11.967, mag: 1.4 }, // Regulus
  { ra: 186.65, dec: -63.1, mag: 1.3 },
  { ra: 95.988, dec: -52.696, mag: 0.5 }, // β Cen
  { ra: 37.955, dec: 89.264, mag: 2.0 },
  { ra: 344.413, dec: -29.622, mag: 1.2 }, // Fomalhaut
];

type Arc = { a: [number, number]; b: [number, number]; color: string; weight: number };
type Mode = 'earth' | 'sky';

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

function deg(r: number): number {
  return (r * 180) / Math.PI;
}
function rad(d: number): number {
  return (d * Math.PI) / 180;
}

function lonLatToVec(lon: number, lat: number): Vec3 {
  const φ = rad(lat);
  const λ = rad(lon);
  return {
    x: Math.cos(φ) * Math.cos(λ),
    y: Math.cos(φ) * Math.sin(λ),
    z: Math.sin(φ),
  };
}

/** Rotate world so (lon0,lat0) faces +X (toward camera in ortho). */
function toView(v: Vec3, lon0: number, lat0: number): Vec3 {
  const λ = rad(-lon0);
  const φ = rad(-lat0);
  let x = v.x * Math.cos(λ) - v.y * Math.sin(λ);
  let y = v.x * Math.sin(λ) + v.y * Math.cos(λ);
  let z = v.z;
  const x2 = x * Math.cos(φ) - z * Math.sin(φ);
  const z2 = x * Math.sin(φ) + z * Math.cos(φ);
  return { x: x2, y, z: z2 };
}

function project(v: Vec3, cx: number, cy: number, r: number): { sx: number; sy: number; front: boolean } {
  return {
    sx: cx + v.y * r,
    sy: cy - v.z * r,
    front: v.x > -0.02,
  };
}

function clampLat(lat: number): number {
  return Math.max(-85, Math.min(85, lat));
}

function wrapLon(lon: number): number {
  let x = lon;
  while (x > 180) x -= 360;
  while (x < -180) x += 360;
  return x;
}

function fovHalfDeg(zoom: number): number {
  return Math.max(0.15, 180 / Math.pow(2, zoom));
}

function slerpArc(a: [number, number], b: [number, number], steps = 18): [number, number][] {
  const va = lonLatToVec(a[0], a[1]);
  const vb = lonLatToVec(b[0], b[1]);
  let dot = va.x * vb.x + va.y * vb.y + va.z * vb.z;
  dot = Math.max(-1, Math.min(1, dot));
  const omega = Math.acos(dot);
  if (omega < 1e-4) return [a, b];
  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const s0 = Math.sin((1 - t) * omega) / Math.sin(omega);
    const s1 = Math.sin(t * omega) / Math.sin(omega);
    const x = va.x * s0 + vb.x * s1;
    const y = va.y * s0 + vb.y * s1;
    const z = va.z * s0 + vb.z * s1;
    const lat = deg(Math.asin(Math.max(-1, Math.min(1, z))));
    const lon = deg(Math.atan2(y, x));
    out.push([lon, lat]);
  }
  return out;
}

function ringColor(ring: string): string {
  const m: Record<string, string> = {
    metro: '#1abc9c',
    near: '#2ecc71',
    campus: '#16a085',
    city: '#f1c40f',
    hydro: '#3498db',
    ocean: '#5dade2',
    divide: '#9b59b6',
    park: '#27ae60',
    relief: '#e67e22',
    far: '#e74c3c',
    ancient: '#f39c12',
    heritage: '#c0392b',
    mercator: '#f2c85a',
    fiber: '#2ecc71',
    bearing: '#e8b450',
  };
  return m[ring] ?? 'rgba(120,200,255,0.55)';
}

async function loadTriWeb(): Promise<Arc[]> {
  const urls = [
    '/data/reality/mercator-cad.geojson',
    '/footprint/data/reality/mercator-cad.geojson',
    '/data/reality/osint-tri-beacons.geojson',
    '/footprint/data/reality/osint-tri-beacons.geojson',
    '/data/reality/local-cosmos-tri.geojson',
    '/footprint/data/reality/local-cosmos-tri.geojson',
  ];
  const arcs: Arc[] = [];
  const seen = new Set<string>();

  for (const url of urls) {
    try {
      const r = await fetch(url, { cache: 'no-store' });
      if (!r.ok) continue;
      const d = (await r.json()) as GeoJSON.FeatureCollection;
      for (const f of d.features ?? []) {
        if (arcs.length >= MAX_ARCS) break;
        const g = f.geometry;
        if (!g || (g.type !== 'LineString' && g.type !== 'MultiLineString')) continue;
        const p = (f.properties ?? {}) as Record<string, unknown>;
        const mode = String(p['tri_mode'] ?? p['kind'] ?? '');
        // Prefer cross-ring / mercator / cosmos rays; thin knn sample
        const prefer =
          mode.includes('cross') ||
          mode.includes('mercator') ||
          mode.includes('bearing') ||
          mode.includes('fiber') ||
          mode.includes('conn') ||
          String(p['ring_from'] ?? '') === 'far' ||
          String(p['ring_from'] ?? '') === 'ancient' ||
          String(p['ring_from'] ?? '') === 'ocean';
        if (!prefer && mode === 'knn' && Math.random() > 0.04) continue;
        const parts: number[][][] =
          g.type === 'LineString' ? [g.coordinates as number[][]] : (g.coordinates as number[][][]);
        for (const part of parts) {
          if (part.length < 2) continue;
          const a = part[0]!;
          const b = part[part.length - 1]!;
          const key = `${a[0]!.toFixed(3)},${a[1]!.toFixed(3)}→${b[0]!.toFixed(3)},${b[1]!.toFixed(3)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const ring = String(p['ring_from'] ?? p['ring'] ?? (mode.includes('mercator') ? 'mercator' : 'hydro'));
          arcs.push({
            a: [a[0]!, a[1]!],
            b: [b[0]!, b[1]!],
            color: ringColor(ring),
            weight: prefer ? 1.8 : 1.0,
          });
          if (arcs.length >= MAX_ARCS) break;
        }
      }
    } catch {
      /* next plate */
    }
  }
  return arcs;
}

/** Project RA/Dec to screen for local sky (az/alt → disk). */
function skyProject(
  altDeg: number,
  azDeg: number,
  lookAlt: number,
  lookAz: number,
  cx: number,
  cy: number,
  r: number,
): { sx: number; sy: number; front: boolean } | null {
  // Simple horizon disc: alt 0 = rim, alt 90 = center; rotate by lookAz, tilt by lookAlt
  if (altDeg < -5) return null;
  const alt = Math.max(0, altDeg);
  const azRel = rad(azDeg - lookAz);
  const rho = ((90 - alt) / 90) * r * (1 - lookAlt / 180);
  const sx = cx + Math.sin(azRel) * rho;
  const sy = cy - Math.cos(azRel) * rho * Math.cos(rad(lookAlt));
  return { sx, sy, front: altDeg > -2 };
}

function makeStarfield(n: number, seed = 42): { x: number; y: number; s: number }[] {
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

export function initGlobeTrackball(map: L.Map): void {
  const host = document.getElementById('globe-trackball');
  if (!(host instanceof HTMLElement)) return;

  const canvas = document.createElement('canvas');
  canvas.width = SIZE * 2;
  canvas.height = SIZE * 2;
  canvas.style.width = `${SIZE}px`;
  canvas.style.height = `${SIZE}px`;
  canvas.setAttribute(
    'aria-label',
    'Earth globe trackball — drag to roll; Alt-drag or SKY to look up at stars; FOV follows the map',
  );
  canvas.tabIndex = 0;
  host.appendChild(canvas);

  const badge = document.createElement('button');
  badge.type = 'button';
  badge.className = 'globe-trackball-badge';
  badge.textContent = 'GLOBE · web';
  badge.title = 'Click to toggle EARTH ↔ SKY (look UP at stars)';
  host.appendChild(badge);

  const hint = document.createElement('div');
  hint.className = 'globe-trackball-hint';
  hint.textContent = 'alt-drag ↑ stars';
  host.appendChild(hint);

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let syncingFromGlobe = false;
  let mode: Mode = 'earth';
  let lookAlt = 0; // 0 = horizon/earth, 90 = zenith
  let lookAz = 0;
  let arcs: Arc[] = [];
  const dust = makeStarfield(180);

  void loadTriWeb().then((a) => {
    arcs = a;
    draw();
  });

  function setMode(next: Mode): void {
    mode = next;
    host.classList.toggle('globe-sky', mode === 'sky');
    badge.textContent = mode === 'sky' ? 'SKY · look↑' : `GLOBE · web${arcs.length ? ` · ${arcs.length}` : ''}`;
    hint.textContent = mode === 'sky' ? 'drag = spin sky · click badge = earth' : 'alt-drag ↑ stars';
    if (mode === 'sky') {
      lookAlt = Math.max(lookAlt, 55);
    } else {
      lookAlt = 0;
    }
    draw();
  }

  function drawEarth(lon0: number, lat0: number, zoom: number): void {
    if (!ctx) return;
    const W = canvas.width;
    const H = canvas.height;
    const cx = W / 2;
    const cy = H / 2;
    const r = W * 0.42;

    ctx.clearRect(0, 0, W, H);

    ctx.beginPath();
    ctx.arc(cx, cy, r + 10, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(8,10,14,0.85)';
    ctx.fill();

    // space dust behind limb
    for (const d of dust) {
      const ang = d.x * Math.PI * 2;
      const rr = r + 6 + d.y * 18;
      ctx.fillStyle = `rgba(220,230,255,${0.15 + d.s * 0.1})`;
      ctx.fillRect(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, d.s, d.s);
    }

    const grad = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    grad.addColorStop(0, '#3a6ea5');
    grad.addColorStop(0.55, '#1a3a5c');
    grad.addColorStop(1, '#0a1520');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(180,210,255,0.18)';
    ctx.lineWidth = 1.2;
    for (let lat = -60; lat <= 60; lat += 30) {
      ctx.beginPath();
      let started = false;
      for (let lon = -180; lon <= 180; lon += 6) {
        const p = project(toView(lonLatToVec(lon, lat), lon0, lat0), cx, cy, r);
        if (!p.front) {
          started = false;
          continue;
        }
        if (!started) {
          ctx.moveTo(p.sx, p.sy);
          started = true;
        } else ctx.lineTo(p.sx, p.sy);
      }
      ctx.stroke();
    }
    for (let lon = -180; lon < 180; lon += 30) {
      ctx.beginPath();
      let started = false;
      for (let lat = -90; lat <= 90; lat += 4) {
        const p = project(toView(lonLatToVec(lon, lat), lon0, lat0), cx, cy, r);
        if (!p.front) {
          started = false;
          continue;
        }
        if (!started) {
          ctx.moveTo(p.sx, p.sy);
          started = true;
        } else ctx.lineTo(p.sx, p.sy);
      }
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(90,140,90,0.55)';
    ctx.strokeStyle = 'rgba(160,200,140,0.35)';
    ctx.lineWidth = 1;
    for (const ring of LAND) {
      let started = false;
      ctx.beginPath();
      for (const [lon, lat] of ring) {
        const p = project(toView(lonLatToVec(lon, lat), lon0, lat0), cx, cy, r);
        if (!p.front) {
          started = false;
          continue;
        }
        if (!started) {
          ctx.moveTo(p.sx, p.sy);
          started = true;
        } else ctx.lineTo(p.sx, p.sy);
      }
      if (started) {
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // triangulation web
    for (const arc of arcs) {
      const pts = slerpArc(arc.a, arc.b, 14);
      ctx.beginPath();
      let started = false;
      for (const [lon, lat] of pts) {
        const p = project(toView(lonLatToVec(lon, lat), lon0, lat0), cx, cy, r);
        if (!p.front) {
          started = false;
          continue;
        }
        if (!started) {
          ctx.moveTo(p.sx, p.sy);
          started = true;
        } else ctx.lineTo(p.sx, p.sy);
      }
      if (started) {
        ctx.strokeStyle = arc.color;
        ctx.globalAlpha = 0.72;
        ctx.lineWidth = arc.weight;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(220,230,255,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const half = fovHalfDeg(zoom);
    const fovRing: { sx: number; sy: number }[] = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const dlat = half * Math.sin(a) * 0.55;
      const dlon = (half * Math.cos(a)) / Math.max(0.2, Math.cos(rad(lat0)));
      const p = project(toView(lonLatToVec(lon0 + dlon, clampLat(lat0 + dlat)), lon0, lat0), cx, cy, r);
      if (p.front) fovRing.push({ sx: p.sx, sy: p.sy });
    }
    if (fovRing.length > 2) {
      ctx.beginPath();
      ctx.moveTo(fovRing[0]!.sx, fovRing[0]!.sy);
      for (let i = 1; i < fovRing.length; i++) ctx.lineTo(fovRing[i]!.sx, fovRing[i]!.sy);
      ctx.closePath();
      ctx.fillStyle = 'rgba(232, 180, 80, 0.28)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(242, 200, 90, 0.95)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    ctx.strokeStyle = '#f2c85a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy);
    ctx.lineTo(cx + 8, cy);
    ctx.moveTo(cx, cy - 8);
    ctx.lineTo(cx, cy + 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#f2c85a';
    ctx.fill();

    const home = project(toView(lonLatToVec(HOME.lon, HOME.lat), lon0, lat0), cx, cy, r);
    if (home.front) {
      ctx.beginPath();
      ctx.arc(home.sx, home.sy, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#e74c3c';
      ctx.fill();
      ctx.strokeStyle = '#2ecc71';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(230,225,215,0.85)';
    ctx.font = '18px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`z${zoom.toFixed(0)} · Δ${half.toFixed(1)}° · ${arcs.length} arcs`, cx, cy + r + 28);
  }

  function drawSky(lat0: number, lon0: number): void {
    if (!ctx) return;
    const W = canvas.width;
    const H = canvas.height;
    const cx = W / 2;
    const cy = H / 2;
    const r = W * 0.42;
    const now = new Date();

    ctx.clearRect(0, 0, W, H);
    const night = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r + 12);
    night.addColorStop(0, '#1a2744');
    night.addColorStop(0.7, '#080c18');
    night.addColorStop(1, '#02040a');
    ctx.beginPath();
    ctx.arc(cx, cy, r + 10, 0, Math.PI * 2);
    ctx.fillStyle = night;
    ctx.fill();

    // milky dust
    for (const d of dust) {
      const p = skyProject(d.y * 88, d.x * 360, lookAlt, lookAz, cx, cy, r);
      if (!p || !p.front) continue;
      ctx.fillStyle = `rgba(230,235,255,${0.25 + d.s * 0.2})`;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, d.s * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // catalog stars via sunAltAz-like RA/Dec → use local sidereal approx through sun helper? use moon/sun only + fixed offsets
    // Project stars: treat RA/Dec as lon/lat on celestial, convert with toView facing look direction ≈ zenith
    for (const star of STARS) {
      // Approximate: celestial sphere as lon=RA, lat=Dec, rotate so zenith (observer) faces camera
      // Zenith at (lon0, lat0) in geographic ≈ local sky; use RA as lon offset by LST≈lon0 for rough night feel
      const p = project(toView(lonLatToVec(star.ra - lon0 * 0.0, star.dec), lookAz, 90 - lookAlt), cx, cy, r * 0.92);
      // Better local alt/az from RA/Dec would need full astro — use geographic trick: project as if stars fixed on sphere
      const q = project(toView(lonLatToVec(wrapLon(star.ra - 180), star.dec), lon0, lat0), cx, cy, r);
      // Blend: when looking up, prefer dome projection via fake alt = dec relative
      const altGuess = star.dec; // crude
      const azGuess = star.ra;
      const dome = skyProject(Math.max(5, 50 + altGuess * 0.4), azGuess, lookAlt, lookAz, cx, cy, r);
      const use = dome ?? (q.front ? q : p.front ? p : null);
      if (!use) continue;
      const size = Math.max(1.2, 4.2 - star.mag);
      ctx.beginPath();
      ctx.arc(use.sx, use.sy, size, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,248,220,0.95)';
      ctx.fill();
    }

    const sun = sunAltAz(lat0, lon0, now);
    const moon = moonAltAz(lat0, lon0, now);
    for (const body of [
      { name: '☉', alt: sun.altDeg, az: sun.azDeg, color: '#f5c542', r: 7 },
      { name: '☾', alt: moon.altDeg, az: moon.azDeg, color: '#c0c8d4', r: 5 },
    ]) {
      const p = skyProject(body.alt, body.az, lookAlt, lookAz, cx, cy, r);
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, body.r, 0, Math.PI * 2);
      ctx.fillStyle = body.color;
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '16px ui-monospace, monospace';
      ctx.fillText(body.name, p.sx + 10, p.sy - 6);
    }

    // horizon ring
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(120,160,220,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = 'rgba(230,225,215,0.9)';
    ctx.font = '18px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`SKY alt ${lookAlt.toFixed(0)}° · az ${((lookAz % 360) + 360) % 360 | 0}°`, cx, cy + r + 28);
  }

  function draw(): void {
    const c = map.getCenter();
    if (mode === 'sky') drawSky(c.lat, c.lng);
    else drawEarth(c.lng, c.lat, map.getZoom());
  }

  function onMapChange(): void {
    if (syncingFromGlobe) return;
    draw();
  }

  map.on('move', onMapChange);
  map.on('zoom', onMapChange);
  map.on('zoomend', onMapChange);
  map.on('moveend', onMapChange);

  badge.addEventListener('click', (e) => {
    e.preventDefault();
    setMode(mode === 'sky' ? 'earth' : 'sky');
  });

  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    host.classList.add('globe-dragging');
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    const altLook = e.altKey || mode === 'sky';

    if (altLook) {
      lookAz = wrapLon(lookAz + dx * 0.4);
      lookAlt = Math.max(0, Math.min(90, lookAlt - dy * 0.35));
      if (lookAlt > 35 && mode !== 'sky') setMode('sky');
      if (lookAlt < 12 && mode === 'sky' && !e.altKey) setMode('earth');
      draw();
      return;
    }

    const sens = 0.35;
    const c = map.getCenter();
    const lon = wrapLon(c.lng - dx * sens);
    const lat = clampLat(c.lat + dy * sens);
    syncingFromGlobe = true;
    map.setView([lat, lon], map.getZoom(), { animate: false });
    syncingFromGlobe = false;
    draw();
  });

  const endDrag = (e: PointerEvent): void => {
    if (!dragging) return;
    dragging = false;
    host.classList.remove('globe-dragging');
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (mode === 'sky' || e.altKey) {
        lookAlt = Math.max(0, Math.min(90, lookAlt + (e.deltaY > 0 ? -6 : 6)));
        if (lookAlt > 40) setMode('sky');
        else if (lookAlt < 10) setMode('earth');
        else draw();
        return;
      }
      const z = map.getZoom() + (e.deltaY > 0 ? -1 : 1);
      map.setZoom(Math.max(1, Math.min(20, z)), { animate: false });
      draw();
    },
    { passive: false },
  );

  canvas.addEventListener('dblclick', (e) => {
    e.preventDefault();
    if (mode === 'sky') {
      setMode('earth');
      return;
    }
    map.setView([HOME.lat, HOME.lon], Math.max(map.getZoom(), 14));
  });

  setMode('earth');
}

/** Pure helpers exported for tests */
export const _globeMath = {
  lonLatToVec,
  toView,
  project,
  fovHalfDeg,
  clampLat,
  wrapLon,
  deg,
  rad,
  slerpArc,
  skyProject,
};
