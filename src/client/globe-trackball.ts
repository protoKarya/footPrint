// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Desk-corner Earth globe — voxel localizer + trackball.
 *
 * Main Leaflet map = huge FOV on the surface.
 * This globe = the whole planet as a trackball: drag rolls Earth,
 * FOV footprint + home pin stay locked to the map view.
 */
import type * as L from 'leaflet';
import './globe-trackball.css';

const SIZE = 148;
const HOME = { lat: 42.68860425, lon: -84.5432722 }; // BR lock

/** Coarse continent outlines (lon, lat) — enough to read as Earth. */
const LAND: readonly (readonly (readonly [number, number])[])[] = [
  // North America
  [
    [-168, 65], [-140, 70], [-90, 72], [-60, 60], [-55, 45], [-80, 25], [-105, 20],
    [-110, 30], [-125, 35], [-130, 50], [-168, 65],
  ],
  // South America
  [
    [-80, 10], [-35, 0], [-35, -30], [-70, -55], [-75, -20], [-80, 10],
  ],
  // Europe + Africa
  [
    [-10, 60], [40, 70], [40, 40], [50, 15], [40, -35], [20, -35], [-15, 15],
    [-10, 35], [-10, 60],
  ],
  // Asia
  [
    [40, 70], [140, 70], [180, 65], [145, 40], [100, 5], [70, 20], [40, 40], [40, 70],
  ],
  // Australia
  [
    [115, -15], [150, -10], [155, -35], [115, -35], [115, -15],
  ],
  // Antarctica (bottom cap hint)
  [
    [-180, -70], [0, -70], [180, -70], [180, -85], [-180, -85], [-180, -70],
  ],
];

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
  // yaw -lon0 around Z
  let x = v.x * Math.cos(λ) - v.y * Math.sin(λ);
  let y = v.x * Math.sin(λ) + v.y * Math.cos(λ);
  let z = v.z;
  // pitch -lat0 around Y
  const x2 = x * Math.cos(φ) - z * Math.sin(φ);
  const z2 = x * Math.sin(φ) + z * Math.cos(φ);
  return { x: x2, y, z: z2 };
}

function project(v: Vec3, cx: number, cy: number, r: number): { sx: number; sy: number; front: boolean } {
  // camera looks down +X; screen: Y→right, Z→up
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

/** Approximate ground FOV half-angle from Leaflet zoom (rough). */
function fovHalfDeg(zoom: number): number {
  // z0 ~ 180° world, each zoom halves → half-width ≈ 180/2^z degrees of lon at equator
  return Math.max(0.15, 180 / Math.pow(2, zoom));
}

export function initGlobeTrackball(map: L.Map): void {
  const host = document.getElementById('globe-trackball');
  if (!(host instanceof HTMLElement)) return;

  const canvas = document.createElement('canvas');
  canvas.width = SIZE * 2;
  canvas.height = SIZE * 2;
  canvas.style.width = `${SIZE}px`;
  canvas.style.height = `${SIZE}px`;
  canvas.setAttribute('aria-label', 'Earth globe trackball — drag to roll the world; FOV follows the map');
  canvas.tabIndex = 0;
  host.appendChild(canvas);

  const badge = document.createElement('div');
  badge.className = 'globe-trackball-badge';
  badge.textContent = 'GLOBE · trackball';
  host.appendChild(badge);

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let syncingFromGlobe = false;

  function draw(): void {
    if (!ctx) return;
    const c = map.getCenter();
    const zoom = map.getZoom();
    const lon0 = c.lng;
    const lat0 = c.lat;
    const W = canvas.width;
    const H = canvas.height;
    const cx = W / 2;
    const cy = H / 2;
    const r = W * 0.42;

    ctx.clearRect(0, 0, W, H);

    // soft desk well
    ctx.beginPath();
    ctx.arc(cx, cy, r + 10, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(8,10,14,0.85)';
    ctx.fill();

    // sphere body
    const grad = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    grad.addColorStop(0, '#3a6ea5');
    grad.addColorStop(0.55, '#1a3a5c');
    grad.addColorStop(1, '#0a1520');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // latitude / longitude grid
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

    // land masses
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

    // limb
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(220,230,255,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // FOV voxel / footprint on the sphere (map view as localizer cell)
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

    // view center crosshair (voxel lock)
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

    // home BR pin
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

    // zoom / voxel scale readout
    ctx.fillStyle = 'rgba(230,225,215,0.85)';
    ctx.font = '20px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`z${zoom.toFixed(0)} · Δ${half.toFixed(1)}°`, cx, cy + r + 28);
  }

  function onMapChange(): void {
    if (syncingFromGlobe) return;
    draw();
  }

  map.on('move', onMapChange);
  map.on('zoom', onMapChange);
  map.on('zoomend', onMapChange);
  map.on('moveend', onMapChange);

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
    // trackball: drag Earth under the finger (inverse of camera pan feel)
    const sens = 0.35; // deg per pixel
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

  // wheel on globe = zoom (trackball depth)
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      const z = map.getZoom() + (e.deltaY > 0 ? -1 : 1);
      map.setZoom(Math.max(1, Math.min(20, z)), { animate: false });
      draw();
    },
    { passive: false },
  );

  // double-click → snap home
  canvas.addEventListener('dblclick', (e) => {
    e.preventDefault();
    map.setView([HOME.lat, HOME.lon], Math.max(map.getZoom(), 14));
  });

  draw();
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
};
