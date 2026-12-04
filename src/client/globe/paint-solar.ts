// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Solar-system member paint (AU stage · Lansing BR lock).
 */
import { moonAltAz, moonPhase, sunAltAz } from '../astro.js';
import { HOME } from './constants.js';
import { rad } from './math.js';
import type { GlobePaintBag } from './paint-types.js';

export function drawSolar(g: GlobePaintBag): void {
  const ctx = g.ctx;
  if (!ctx) return;
  const { canvas, dust, skyYear, lookAlt, lookAz, whenMa, landPlate, arcs, pins } = g;
  const W = canvas.width;
  const H = canvas.height;
  const cx = W / 2;
  const cy = H / 2 - 12;
  const R = Math.min(W, H) * 0.44;
  ctx.clearRect(0, 0, W, H);

  // Real heliocentric distances (AU). Mars sets the outer ring.
  // Bodies are size-exaggerated (true radii would be invisible on AU scale).
  const AU_MARS = 1.523679; // mean Mars–Sun
  const AU_EARTH = 1.0;
  const AU_MOON = 0.002569555; // mean Moon–Earth / 1 AU
  const pxPerAu = (R * 0.9) / AU_MARS; // Mars orbit fills stage
  const foreshort = 0.88; // mild ellipse for screen

  // deep space
  const spaceGrad = ctx.createRadialGradient(cx, cy, R * 0.05, cx, cy, R * 1.4);
  spaceGrad.addColorStop(0, '#1a1208');
  spaceGrad.addColorStop(0.4, '#080c14');
  spaceGrad.addColorStop(1, '#02040a');
  ctx.fillStyle = spaceGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 1.4, 0, Math.PI * 2);
  ctx.fill();

  for (const s of dust) {
    ctx.fillStyle = `rgba(220,230,255,${0.2 + s.s * 0.12})`;
    ctx.fillRect(cx - R * 1.2 + s.x * R * 2.4, cy - R * 1.2 + s.y * R * 2.4, s.s * 0.8, s.s * 0.8);
  }

  const now = new Date();
  const phase = moonPhase(now);
  const sunLocal = sunAltAz(HOME.lat, HOME.lon, now);
  const moonLocal = moonAltAz(HOME.lat, HOME.lon, now);
  const doy =
    (Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) -
      Date.UTC(now.getUTCFullYear(), 0, 0)) /
    86400000;
  // Heliocentric longitudes (coarse mean motion) + drag spin
  const earthAng = rad((doy / 365.256) * 360 + lookAz);
  const marsAng = rad((doy / 686.98) * 360 + 49.5 + lookAz * 0.55);

  function orbitXY(au: number, ang: number): { x: number; y: number } {
    const rr = au * pxPerAu;
    return { x: cx + Math.cos(ang) * rr, y: cy + Math.sin(ang) * rr * foreshort };
  }

  function strokeOrbit(au: number, color: string, label: string): void {
    const rr = au * pxPerAu;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rr, rr * foreshort, 0, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = `${Math.max(10, Math.round(R * 0.035))}px ui-monospace, monospace`;
    ctx.textAlign = 'left';
    ctx.fillText(label, cx + rr * 0.72, cy - rr * foreshort * 0.72 - 4);
  }

  // Orbits — real AU
  strokeOrbit(AU_EARTH, 'rgba(46,204,113,0.45)', 'Earth 1.00 AU');
  strokeOrbit(AU_MARS, 'rgba(231,76,60,0.45)', `Mars ${AU_MARS.toFixed(2)} AU`);

  // ── Sun (☉) — radius exaggerated; true R☉/1AU ≈ 0.00465 ──
  const sunR = Math.max(10, pxPerAu * 0.045); // ~10× true for visibility
  const sg = ctx.createRadialGradient(cx, cy, 0, cx, cy, sunR * 2.4);
  sg.addColorStop(0, '#fff8d0');
  sg.addColorStop(0.35, '#f5c542');
  sg.addColorStop(1, 'rgba(245,197,66,0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(cx, cy, sunR * 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5c542';
  ctx.beginPath();
  ctx.arc(cx, cy, sunR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff8e0';
  ctx.font = `${Math.round(R * 0.055)}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText('☉ Sun', cx, cy - sunR - 8);

  // ── Earth (planet, NOT the globe) ──
  const earth = orbitXY(AU_EARTH, earthAng);
  const eR = Math.max(5, pxPerAu * 0.018);
  ctx.fillStyle = '#2a6db0';
  ctx.beginPath();
  ctx.arc(earth.x, earth.y, eR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2ecc71';
  ctx.beginPath();
  ctx.arc(earth.x - eR * 0.25, earth.y - eR * 0.15, eR * 0.5, 0, Math.PI * 2);
  ctx.fill();
  // night hemisphere faces away from sun (center)
  const away = Math.atan2(earth.y - cy, earth.x - cx);
  ctx.fillStyle = 'rgba(5,8,14,0.55)';
  ctx.beginPath();
  ctx.arc(earth.x, earth.y, eR, away - Math.PI / 2, away + Math.PI / 2);
  ctx.fill();
  ctx.fillStyle = '#e8e0d4';
  ctx.font = `${Math.round(R * 0.04)}px ui-monospace, monospace`;
  ctx.fillText('Earth', earth.x, earth.y + eR + 14);
  ctx.fillStyle = 'rgba(180,200,180,0.75)';
  ctx.font = `${Math.round(R * 0.032)}px ui-monospace, monospace`;
  ctx.fillText('BR Lansing', earth.x, earth.y + eR + 28);

  // ── Moon at TRUE Earth–Moon distance on AU scale (tiny ring) ──
  const moonAng = rad(moonLocal.azDeg + phase.ageDays * (360 / 27.3));
  const moonOrbitPx = AU_MOON * pxPerAu; // ~real; usually < 3px
  const moonVisOrbit = Math.max(moonOrbitPx, eR + 6); // min readable if scale collapses
  const mx = earth.x + Math.cos(moonAng) * moonVisOrbit;
  const my = earth.y + Math.sin(moonAng) * moonVisOrbit * foreshort;
  ctx.strokeStyle = 'rgba(192,200,212,0.4)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(earth.x, earth.y, moonVisOrbit, moonVisOrbit * foreshort, 0, 0, Math.PI * 2);
  ctx.stroke();
  const mR = Math.max(2.5, eR * 0.27);
  ctx.fillStyle = '#c0c8d4';
  ctx.beginPath();
  ctx.arc(mx, my, mR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(8,10,16,0.85)';
  ctx.beginPath();
  ctx.arc(mx + (0.5 - phase.fraction) * mR * 2, my, mR, 0, Math.PI * 2);
  ctx.fill();

  // ── Mars at 1.524 AU ──
  const mars = orbitXY(AU_MARS, marsAng);
  const marsR = Math.max(4, eR * 0.53); // true R♂/R⊕ ≈ 0.53
  ctx.fillStyle = '#c0392b';
  ctx.beginPath();
  ctx.arc(mars.x, mars.y, marsR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e74c3c';
  ctx.beginPath();
  ctx.arc(mars.x + marsR * 0.15, mars.y - marsR * 0.1, marsR * 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5b7b1';
  ctx.font = `${Math.round(R * 0.04)}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText('Mars', mars.x, mars.y + marsR + 14);

  // ── Earth–Moon inset (true 60.3 R⊕) — AU scale hides ☾ ──
  const insetCx = cx - R * 0.72;
  const insetCy = cy + R * 0.78;
  const insetE = 10;
  const insetMoonOrbit = insetE * 60.3 * 0.085; // compact true-ratio sketch (~5.1× R for fit)
  ctx.fillStyle = 'rgba(8,12,20,0.75)';
  ctx.strokeStyle = 'rgba(127,219,255,0.45)';
  ctx.lineWidth = 1;
  ctx.fillRect(insetCx - 58, insetCy - 36, 116, 72);
  ctx.strokeRect(insetCx - 58, insetCy - 36, 116, 72);
  ctx.fillStyle = '#2a6db0';
  ctx.beginPath();
  ctx.arc(insetCx - 18, insetCy, insetE, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(192,200,212,0.5)';
  ctx.beginPath();
  ctx.arc(insetCx - 18, insetCy, insetMoonOrbit, 0, Math.PI * 2);
  ctx.stroke();
  const imx = insetCx - 18 + Math.cos(moonAng) * insetMoonOrbit;
  const imy = insetCy + Math.sin(moonAng) * insetMoonOrbit;
  ctx.fillStyle = '#c0c8d4';
  ctx.beginPath();
  ctx.arc(imx, imy, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7fdbff';
  ctx.font = `${Math.max(9, Math.round(R * 0.03))}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText('☾ 384e3 km', insetCx + 28, insetCy - 8);
  ctx.fillText('60.3 R⊕ true', insetCx + 28, insetCy + 8);
  ctx.fillText(`${phase.emoji} ${(phase.fraction * 100).toFixed(0)}%`, insetCx + 28, insetCy + 24);

  // Scale + Lansing lock
  ctx.fillStyle = 'rgba(242,200,90,0.9)';
  ctx.font = `${Math.round(R * 0.038)}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(
    `SOLAR · AU true · 1 AU = ${pxPerAu.toFixed(0)}px · bodies exaggerated`,
    cx,
    cy + R * 1.12,
  );
  ctx.fillStyle = 'rgba(230,225,215,0.85)';
  ctx.fillText(
    `Lansing BR lock · ☉ alt ${sunLocal.altDeg.toFixed(0)}° · ☾ alt ${moonLocal.altDeg.toFixed(0)}° · ${phase.name}`,
    cx,
    cy + R * 1.24,
  );
}

/** Outer celestial field — stars + zodiac around the Earth limb (not inside). */
