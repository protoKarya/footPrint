// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Moving compass + axis poles + equator split + Antarctica hatch.
 */
import { destinationPoint, sunAltAz } from '../astro.js';
import { HOME } from './constants.js';
import { lonLatToVec, project, rad, toView } from './math.js';
import type { GlobePaintBag } from './paint-types.js';

export function createCompassPainters(g: GlobePaintBag) {
  function ctxOrNull(): CanvasRenderingContext2D | null {
    return g.ctx;
  }

function cardinalScreenAxes(
  lon0: number,
  lat0: number,
  cx: number,
  cy: number,
  r: number,
): { nx: number; ny: number; ex: number; ey: number; ok: boolean } {
  const origin = project(toView(lonLatToVec(lon0, lat0), lon0, lat0), cx, cy, r);
  const nGeo = destinationPoint(lat0, lon0, 0, 800);
  const eGeo = destinationPoint(lat0, lon0, 90, 800);
  const nP = project(toView(lonLatToVec(nGeo.lon, nGeo.lat), lon0, lat0), cx, cy, r);
  const eP = project(toView(lonLatToVec(eGeo.lon, eGeo.lat), lon0, lat0), cx, cy, r);
  let nx = nP.sx - origin.sx;
  let ny = nP.sy - origin.sy;
  let ex = eP.sx - origin.sx;
  let ey = eP.sy - origin.sy;
  const nLen = Math.hypot(nx, ny) || 1;
  const eLen = Math.hypot(ex, ey) || 1;
  nx /= nLen;
  ny /= nLen;
  ex /= eLen;
  ey /= eLen;
  // near poles destination math collapses — fall back to projected poles
  if (!nP.front || nLen < 0.5 || Math.abs(lat0) > 80) {
    const nPole = project(toView(lonLatToVec(0, 90), lon0, lat0), cx, cy, r);
    const sPole = project(toView(lonLatToVec(0, -90), lon0, lat0), cx, cy, r);
    if (nPole.front || sPole.front) {
      const ax = (nPole.front ? nPole.sx : origin.sx) - (sPole.front ? sPole.sx : origin.sx);
      const ay = (nPole.front ? nPole.sy : origin.sy) - (sPole.front ? sPole.sy : origin.sy);
      const aLen = Math.hypot(ax, ay) || 1;
      nx = ax / aLen;
      ny = ay / aLen;
      ex = -ny;
      ey = nx;
    }
  }
  return { nx, ny, ex, ey, ok: true };
}

/** Axis poles — JUST poles; pins ride the globe as it rotates. */
function drawAxisPoles(lon0: number, lat0: number, cx: number, cy: number, r: number): void {
  const ctx = g.ctx;
    if (!ctx) return;
  const { canvas, dust, skyYear, lookAlt, lookAz, whenMa, landPlate, arcs, pins } = g;
  const nPole = project(toView(lonLatToVec(0, 90), lon0, lat0), cx, cy, r);
  const sPole = project(toView(lonLatToVec(0, -90), lon0, lat0), cx, cy, r);
  const home = project(toView(lonLatToVec(HOME.lon, HOME.lat), lon0, lat0), cx, cy, r);

  if (nPole.front && sPole.front) {
    ctx.beginPath();
    ctx.moveTo(nPole.sx, nPole.sy);
    ctx.lineTo(sPole.sx, sPole.sy);
    ctx.strokeStyle = 'rgba(242,200,90,0.4)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (nPole.front && home.front) {
    ctx.beginPath();
    ctx.moveTo(home.sx, home.sy);
    ctx.lineTo(nPole.sx, nPole.sy);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // pole pin stick along axis (moves with rotation — not screen-fixed)
  const pin = (
    p: { sx: number; sy: number; front: boolean },
    other: { sx: number; sy: number; front: boolean },
    label: string,
    color: string,
  ): void => {
    if (!p.front) return;
    let dx = 0;
    let dy = -1;
    if (other.front) {
      dx = p.sx - other.sx;
      dy = p.sy - other.sy;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
    }
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.sx, p.sy);
    ctx.lineTo(p.sx + dx * 14, p.sy + dy * 14);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = 'bold 11px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, p.sx + dx * 22, p.sy + dy * 22);
  };

  pin(nPole, sPole, 'N', '#f2c85a');
  pin(sPole, nPole, 'S', '#a8d4ff');
}

/**
 * COMPASS rose — N/S track globe rotation; ☉ sits on the ring so E/W follows the sun.
 */
function drawMovingCompass(lon0: number, lat0: number, cx: number, cy: number, r: number): void {
  const ctx = g.ctx;
    if (!ctx) return;
  const { canvas, dust, skyYear, lookAlt, lookAz, whenMa, landPlate, arcs, pins } = g;
  const { nx, ny, ex, ey } = cardinalScreenAxes(lon0, lat0, cx, cy, r);
  const rr = r * 1.08;
  const sun = sunAltAz(HOME.lat, HOME.lon, new Date());

  // ring
  ctx.beginPath();
  ctx.arc(cx, cy, rr, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(242,200,90,0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const place = (ux: number, uy: number, label: string, color: string, bold = false): void => {
    const px = cx + ux * rr;
    const py = cy + uy * rr;
    ctx.beginPath();
    ctx.moveTo(cx + ux * (rr - 8), cy + uy * (rr - 8));
    ctx.lineTo(px, py);
    ctx.strokeStyle = color;
    ctx.lineWidth = bold ? 2.5 : 1.5;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = bold ? 'bold 12px ui-monospace, monospace' : '10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx + ux * (rr + 12), cy + uy * (rr + 12));
  };

  // N / S — geographic, moves with rotation
  place(nx, ny, 'N', '#f2c85a', true);
  place(-nx, -ny, 'S', '#a8d4ff', true);
  // E / W — from local east axis (sun finds them)
  place(ex, ey, 'E', 'rgba(230,180,100,0.85)');
  place(-ex, -ey, 'W', 'rgba(180,200,220,0.85)');

  // thick N needle through center (compass)
  ctx.beginPath();
  ctx.moveTo(cx - nx * rr * 0.55, cy - ny * rr * 0.55);
  ctx.lineTo(cx + nx * rr * 0.85, cy + ny * rr * 0.85);
  ctx.strokeStyle = 'rgba(242,200,90,0.75)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // arrow head at N
  const hx = cx + nx * rr * 0.85;
  const hy = cy + ny * rr * 0.85;
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.lineTo(hx - nx * 10 - ey * 5, hy - ny * 10 + ex * 5);
  ctx.lineTo(hx - nx * 10 + ey * 5, hy - ny * 10 - ex * 5);
  ctx.closePath();
  ctx.fillStyle = '#f2c85a';
  ctx.fill();

  // ☉ on compass ring at sun azimuth (from N toward E) → finds E/W
  const az = rad(sun.azDeg);
  const sunUx = nx * Math.cos(az) + ex * Math.sin(az);
  const sunUy = ny * Math.cos(az) + ey * Math.sin(az);
  const sx = cx + sunUx * rr;
  const sy = cy + sunUy * rr;
  ctx.beginPath();
  ctx.arc(sx, sy, sun.altDeg > 0 ? 6 : 4, 0, Math.PI * 2);
  ctx.fillStyle = sun.altDeg > 0 ? '#f5c542' : 'rgba(245,197,66,0.35)';
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = 'rgba(245,197,66,0.95)';
  ctx.font = '10px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('☉', sx + sunUx * 14, sy + sunUy * 14);

  ctx.textBaseline = 'alphabetic';
}

/** Equator = split plane (mirror hinge). */
function drawEquatorSplit(lon0: number, lat0: number, cx: number, cy: number, r: number): void {
  const ctx = g.ctx;
    if (!ctx) return;
  const { canvas, dust, skyYear, lookAlt, lookAz, whenMa, landPlate, arcs, pins } = g;
  ctx.beginPath();
  let started = false;
  for (let lon = -180; lon <= 180; lon += 3) {
    const p = project(toView(lonLatToVec(lon, 0), lon0, lat0), cx, cy, r);
    if (!p.front) {
      started = false;
      continue;
    }
    if (!started) {
      ctx.moveTo(p.sx, p.sy);
      started = true;
    } else ctx.lineTo(p.sx, p.sy);
  }
  ctx.strokeStyle = 'rgba(242,200,90,0.85)';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([]);
  ctx.stroke();
  // soft twin dash = mirror seam
  ctx.beginPath();
  started = false;
  for (let lon = -180; lon <= 180; lon += 3) {
    const p = project(toView(lonLatToVec(lon, 0), lon0, lat0), cx, cy, r * 1.01);
    if (!p.front) {
      started = false;
      continue;
    }
    if (!started) {
      ctx.moveTo(p.sx, p.sy);
      started = true;
    } else ctx.lineTo(p.sx, p.sy);
  }
  ctx.strokeStyle = 'rgba(168,212,255,0.35)';
  ctx.lineWidth = 1;
  ctx.setLineDash([6, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** Hatch pattern inside a projected ring (Antarctica ice patterning). */
function hatchRing(
  ring: readonly (readonly [number, number])[],
  lon0: number,
  lat0: number,
  cx: number,
  cy: number,
  r: number,
  color: string,
): void {
  if (!ctx || ring.length < 3) return;
  const pts: { sx: number; sy: number }[] = [];
  for (const [lon, lat] of ring) {
    const p = project(toView(lonLatToVec(lon, lat), lon0, lat0), cx, cy, r);
    if (p.front) pts.push({ sx: p.sx, sy: p.sy });
  }
  if (pts.length < 3) return;
  let minX = pts[0]!.sx;
  let maxX = minX;
  let minY = pts[0]!.sy;
  let maxY = minY;
  for (const p of pts) {
    if (p.sx < minX) minX = p.sx;
    if (p.sx > maxX) maxX = p.sx;
    if (p.sy < minY) minY = p.sy;
    if (p.sy > maxY) maxY = p.sy;
  }
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0]!.sx, pts[0]!.sy);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]!.sx, pts[i]!.sy);
  ctx.closePath();
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  const step = 5;
  for (let x = minX - (maxY - minY); x < maxX + (maxY - minY); x += step) {
    ctx.beginPath();
    ctx.moveTo(x, minY);
    ctx.lineTo(x + (maxY - minY), maxY);
    ctx.stroke();
  }
  ctx.restore();
}


  return { cardinalScreenAxes, drawAxisPoles, drawMovingCompass, drawEquatorSplit, hatchRing };
}
