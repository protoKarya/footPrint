// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Globe / sky projection math (pure).
 */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export function deg(r: number): number {
  return (r * 180) / Math.PI;
}
export function rad(d: number): number {
  return (d * Math.PI) / 180;
}

export function lonLatToVec(lon: number, lat: number): Vec3 {
  const φ = rad(lat);
  const λ = rad(lon);
  return {
    x: Math.cos(φ) * Math.cos(λ),
    y: Math.cos(φ) * Math.sin(λ),
    z: Math.sin(φ),
  };
}

/** Rotate world so (lon0,lat0) faces +X (toward camera in ortho). */
export function toView(v: Vec3, lon0: number, lat0: number): Vec3 {
  const λ = rad(-lon0);
  const φ = rad(-lat0);
  let x = v.x * Math.cos(λ) - v.y * Math.sin(λ);
  let y = v.x * Math.sin(λ) + v.y * Math.cos(λ);
  let z = v.z;
  const x2 = x * Math.cos(φ) - z * Math.sin(φ);
  const z2 = x * Math.sin(φ) + z * Math.cos(φ);
  return { x: x2, y, z: z2 };
}

export function project(v: Vec3, cx: number, cy: number, r: number): { sx: number; sy: number; front: boolean } {
  return {
    sx: cx + v.y * r,
    sy: cy - v.z * r,
    front: v.x > -0.02,
  };
}

export function clampLat(lat: number): number {
  return Math.max(-85, Math.min(85, lat));
}

export function wrapLon(lon: number): number {
  let x = lon;
  while (x > 180) x -= 360;
  while (x < -180) x += 360;
  return x;
}

export function fovHalfDeg(zoom: number): number {
  return Math.max(0.15, 180 / Math.pow(2, zoom));
}

export function slerpArc(a: [number, number], b: [number, number], steps = 18): [number, number][] {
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

/** Project alt/az to screen for local sky dome. */
export function skyProject(
  altDeg: number,
  azDeg: number,
  lookAlt: number,
  lookAz: number,
  cx: number,
  cy: number,
  r: number,
): { sx: number; sy: number; front: boolean } | null {
  if (altDeg < -5) return null;
  const alt = Math.max(0, altDeg);
  const azRel = rad(azDeg - lookAz);
  const rho = ((90 - alt) / 90) * r * (1 - lookAlt / 180);
  const sx = cx + Math.sin(azRel) * rho;
  const sy = cy - Math.cos(azRel) * rho * Math.cos(rad(lookAlt));
  return { sx, sy, front: altDeg > -2 };
}
