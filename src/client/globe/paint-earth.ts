// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Earth member paint — outer sky · equator split · land · compass hooks.
 */
import { precessRaDec, precessionDegFromJ2000, ZODIAC_SIGNS } from '../astro.js';
import { eclipticToRaDec, formatSkyYear, STARS } from './celestial.js';
import { createCompassPainters } from './compass.js';
import { HOME } from './constants.js';
import {
  LAND_FALLBACK,
  isAntarcticaMeta,
  mirrorRingAcrossEquator,
  morphLandRing,
  ringMeanLat,
} from './land.js';
import {
  clampLat,
  fovHalfDeg,
  lonLatToVec,
  project,
  rad,
  slerpArc,
  toView,
  wrapLon,
} from './math.js';
import type { GlobePaintBag } from './paint-types.js';

export function drawOuterCelestialField(g: GlobePaintBag, 
  lon0: number,
  lat0: number,
  cx: number,
  cy: number,
  rOuter: number,
  rEarth: number,
): void {
  const ctx = g.ctx;
  if (!ctx) return;
  const { canvas, dust, skyYear, lookAlt, lookAz, whenMa, landPlate, arcs, pins } = g;
  const prec = precessionDegFromJ2000(skyYear);

  ctx.beginPath();
  ctx.arc(cx, cy, rOuter + 8, 0, Math.PI * 2);
  const night = ctx.createRadialGradient(cx, cy, rEarth * 0.9, cx, cy, rOuter + 8);
  night.addColorStop(0, 'rgba(6,10,22,0.15)');
  night.addColorStop(0.45, '#0a1020');
  night.addColorStop(1, '#02040a');
  ctx.fillStyle = night;
  ctx.fill();

  for (const d of dust) {
    const ang = d.x * Math.PI * 2;
    const rr = rEarth + 4 + d.y * (rOuter - rEarth + 10);
    const px = cx + Math.cos(ang) * rr;
    const py = cy + Math.sin(ang) * rr;
    const dist = Math.hypot(px - cx, py - cy);
    if (dist < rEarth * 0.98) continue;
    ctx.fillStyle = `rgba(220,230,255,${0.12 + d.s * 0.12})`;
    ctx.fillRect(px, py, d.s, d.s);
  }

  // Zodiac ecliptic belt (outer GIS ring) — signs shift with TIME / precession
  ctx.strokeStyle = 'rgba(242,200,90,0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  let zStarted = false;
  for (let λ = 0; λ <= 360; λ += 4) {
    const { ra, dec } = eclipticToRaDec(λ - prec);
    const p = project(toView(lonLatToVec(wrapLon(ra - 180), dec), lon0, lat0), cx, cy, rOuter);
    if (!p.front || Math.hypot(p.sx - cx, p.sy - cy) < rEarth * 0.96) {
      zStarted = false;
      continue;
    }
    if (!zStarted) {
      ctx.moveTo(p.sx, p.sy);
      zStarted = true;
    } else ctx.lineTo(p.sx, p.sy);
  }
  ctx.stroke();

  ctx.font = '11px ui-monospace, monospace';
  ctx.textAlign = 'center';
  for (const sign of ZODIAC_SIGNS) {
    const { ra, dec } = eclipticToRaDec(sign.lon0 - prec);
    const p = project(toView(lonLatToVec(wrapLon(ra - 180), dec), lon0, lat0), cx, cy, rOuter);
    if (!p.front || Math.hypot(p.sx - cx, p.sy - cy) < rEarth * 0.98) continue;
    ctx.fillStyle = 'rgba(242,200,90,0.85)';
    ctx.fillText(`${sign.glyph}`, p.sx, p.sy);
  }

  for (const star of STARS) {
    const pr = precessRaDec(star.ra, star.dec, skyYear);
    const p = project(
      toView(lonLatToVec(wrapLon(pr.ra - 180), pr.dec), lon0, lat0),
      cx,
      cy,
      rOuter,
    );
    if (!p.front) continue;
    if (Math.hypot(p.sx - cx, p.sy - cy) < rEarth * 0.97) continue;
    const size = Math.max(1.1, 3.8 - star.mag);
    const isPolaris = star.name === 'Polaris';
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, isPolaris ? size + 1.5 : size, 0, Math.PI * 2);
    ctx.fillStyle = isPolaris ? '#f2c85a' : 'rgba(255,248,220,0.92)';
    ctx.fill();
    if (isPolaris) {
      ctx.fillStyle = 'rgba(242,200,90,0.95)';
      ctx.font = '10px ui-monospace, monospace';
      ctx.fillText('★ POLARIS', p.sx, p.sy - 8);
    }
  }
}

export function drawEarth(g: GlobePaintBag, lon0: number, lat0: number, zoom: number): void {
  const compass = createCompassPainters(g);
  const { drawAxisPoles, drawMovingCompass, drawEquatorSplit, hatchRing } = compass;
  const ctx = g.ctx;
  if (!ctx) return;
  const { canvas, dust, skyYear, lookAlt, lookAz, whenMa, landPlate, arcs, pins } = g;
  const W = canvas.width;
  const H = canvas.height;
  const cx = W / 2;
  const cy = H / 2;
  const rOuter = W * 0.48;
  const r = W * 0.36;

  ctx.clearRect(0, 0, W, H);

  // OUTER field first — night sky surrounds Earth (zodiac GIS / Polaris)
  drawOuterCelestialField(g, lon0, lat0, cx, cy, rOuter, r);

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

  // Equator = SPLIT — mirror hinge N ↔ S
  drawEquatorSplit(lon0, lat0, cx, cy, r);

  // ── Land masses: eaten maps (now) → morph to Pangaea (any WHEN) ──
  // N rings mirror across equator to pattern Antarctica / South Pole
  const pangeaMa = landPlate?.when_ma_pangea ?? 250;
  const whenA = Math.max(0, Math.min(1, whenMa / pangeaMa));
  const drawRing = (
    ring: readonly (readonly [number, number])[],
    fill: string,
    stroke: string,
    alpha: number,
  ): void => {
    if (alpha <= 0.02) return;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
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
    ctx.globalAlpha = 1;
  };

  const antarcticRings: [number, number][][] = [];
  const northernForMirror: [number, number][][] = [];

  if (landPlate?.now_rings?.length) {
    const nowAlpha = 1 - whenA * 0.85;
    for (let i = 0; i < landPlate.now_rings.length; i++) {
      const raw = landPlate.now_rings[i]!;
      const meta = landPlate.now_meta[i];
      const ring = morphLandRing(raw, meta, whenMa, pangeaMa, landPlate.blocks ?? {});
      if (isAntarcticaMeta(meta) || ringMeanLat(ring) < -55) {
        antarcticRings.push(ring);
        continue; // draw after mirror underlay
      }
      drawRing(ring, 'rgba(72,130,72,0.62)', 'rgba(170,210,150,0.4)', nowAlpha);
      // northern mass → mirror south across equator (patterns Antarctica)
      if (ringMeanLat(ring) > 8) northernForMirror.push(ring);
    }

    // Mirror N → S (equator split) as ice ghost under South / Antarctica
    for (const ring of northernForMirror) {
      const mir = mirrorRingAcrossEquator(ring);
      drawRing(mir, 'rgba(180,210,230,0.22)', 'rgba(168,212,255,0.35)', nowAlpha * 0.85);
    }

    // Antarctica patterned out (real coast + hatch + mirror ghost)
    for (const ring of antarcticRings) {
      drawRing(ring, 'rgba(220,235,245,0.72)', 'rgba(200,220,240,0.55)', nowAlpha);
      hatchRing(ring, lon0, lat0, cx, cy, r, 'rgba(140,175,210,0.35)');
    }

    if (whenA > 0.12 && landPlate.pangea_rings?.length) {
      for (const ring of landPlate.pangea_rings) {
        drawRing(ring, 'rgba(180,140,70,0.55)', 'rgba(242,200,90,0.45)', whenA);
        if (ringMeanLat(ring) > 8) {
          drawRing(
            mirrorRingAcrossEquator(ring),
            'rgba(200,170,120,0.28)',
            'rgba(242,200,90,0.3)',
            whenA * 0.7,
          );
        }
      }
    }
  } else {
    for (const ring of LAND_FALLBACK) {
      const mean = ringMeanLat(ring);
      if (mean < -55) {
        drawRing(ring, 'rgba(220,235,245,0.72)', 'rgba(200,220,240,0.55)', 1);
        hatchRing(ring, lon0, lat0, cx, cy, r, 'rgba(140,175,210,0.35)');
      } else {
        drawRing(ring, 'rgba(90,140,90,0.55)', 'rgba(160,200,140,0.35)', 1);
        if (mean > 8) {
          drawRing(
            mirrorRingAcrossEquator(ring),
            'rgba(180,210,230,0.22)',
            'rgba(168,212,255,0.35)',
            0.85,
          );
        }
      }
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

  drawAxisPoles(lon0, lat0, cx, cy, r);
  drawMovingCompass(lon0, lat0, cx, cy, r);

  // Eurasia / deep-time pins wrapped onto the sphere (same coords as Mercator panes)
  for (const pin of pins) {
    const q = project(toView(lonLatToVec(pin.lon, pin.lat), lon0, lat0), cx, cy, r);
    if (!q.front) continue;
    ctx.beginPath();
    ctx.arc(q.sx, q.sy, pin.r * 2, 0, Math.PI * 2);
    ctx.fillStyle = pin.color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(230,225,215,0.85)';
  ctx.font = '14px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    `z${zoom.toFixed(0)} · Δ${half.toFixed(1)}° · TIME ${formatSkyYear(skyYear)}` +
      ` · WHEN ${whenMa.toFixed(0)} Ma` +
      (landPlate ? ` · land ${landPlate.now_rings.length}` : ''),
    cx,
    cy + rOuter + 22,
  );
}

