// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Desk-corner Earth globe — trackball orchestration (≤1000 lines).
 * Paint/math/land/celestial/compass → ./globe/* · NUCLEUS dogfood via petalTongue.
 */
import type * as L from 'leaflet';
import { moonAltAz, moonPhase, sunAltAz } from './astro.js';
import { formatSkyYear, makeStarfield } from './globe/celestial.js';
import { HOME, MERCATOR_FLOOR, baseCornerSize, type Member, type Mode } from './globe/constants.js';
import {
  loadGlobeLand,
  loadGlobePlateSeams,
  loadTriWeb,
  mirrorRingAcrossEquator,
  ringMeanLat,
  type Arc,
  type GlobeLandPlate,
  type GlobePin,
  type PlateSeam,
} from './globe/land.js';
import {
  clampLat,
  deg,
  fovHalfDeg,
  lonLatToVec,
  project,
  rad,
  skyProject,
  slerpArc,
  toView,
  wrapLon,
} from './globe/math.js';
import { createGlobePainters, type GlobePaintBag } from './globe/paint.js';
import './globe-trackball.css';
import './member-boundary.css';

export function initGlobeTrackball(map: L.Map): void {
  const host = document.getElementById('globe-trackball');
  if (!(host instanceof HTMLElement)) return;

  let member: Member = 'mercator';
  let displaySize = baseCornerSize();
  let solarOutTicks = 0; // wheel-out accumulator while on globe → solar

  const canvas = document.createElement('canvas');
  function resizeCanvas(px: number): void {
    displaySize = px;
    canvas.width = px * 2;
    canvas.height = px * 2;
    canvas.style.width = `${px}px`;
    canvas.style.height = `${px}px`;
  }
  resizeCanvas(displaySize);
  canvas.setAttribute(
    'aria-label',
    'Member trackball — Mercator↔globe↔solar; Alt-drag / SKY for stars; FOV follows map',
  );
  canvas.tabIndex = 0;
  host.appendChild(canvas);

  const badge = document.createElement('button');
  badge.type = 'button';
  badge.className = 'globe-trackball-badge';
  badge.textContent = 'GLOBE · web';
  badge.title =
    'Click: EARTH ↔ SKY · WHEN slider → Pangaea · one outer JS globe · Ctrl+wheel: TIME sky';
  host.appendChild(badge);

  const hint = document.createElement('div');
  hint.className = 'globe-trackball-hint';
  hint.textContent = 'WHEN = Pangaea · one outer globe · TIME = sky';
  host.appendChild(hint);

  const whenRow = document.createElement('div');
  whenRow.className = 'globe-trackball-time globe-trackball-when';
  const whenLabel = document.createElement('label');
  whenLabel.htmlFor = 'globe-when-ma';
  whenLabel.textContent = 'WHEN';
  const whenSlider = document.createElement('input');
  whenSlider.type = 'range';
  whenSlider.id = 'globe-when-ma';
  whenSlider.min = '0';
  whenSlider.max = '250';
  whenSlider.step = '5';
  whenSlider.value = '0';
  whenSlider.title = 'Deep time Ma → 250 = Pangaea · plate tectonics morph';
  const whenVal = document.createElement('span');
  whenVal.className = 'globe-trackball-time-val';
  whenVal.textContent = 'NOW';
  whenRow.appendChild(whenLabel);
  whenRow.appendChild(whenSlider);
  whenRow.appendChild(whenVal);
  host.appendChild(whenRow);

  const timeRow = document.createElement('div');
  timeRow.className = 'globe-trackball-time';
  const timeLabel = document.createElement('label');
  timeLabel.htmlFor = 'globe-sky-time';
  timeLabel.textContent = 'TIME';
  const timeSlider = document.createElement('input');
  timeSlider.type = 'range';
  timeSlider.id = 'globe-sky-time';
  timeSlider.min = '-4000';
  timeSlider.max = '2100';
  timeSlider.step = '10';
  timeSlider.value = String(new Date().getFullYear());
  timeSlider.title = 'Sky / zodiac epoch (human history) · ctrl-wheel also';
  const timeVal = document.createElement('span');
  timeVal.className = 'globe-trackball-time-val';
  timeVal.textContent = formatSkyYear(Number(timeSlider.value));
  timeRow.appendChild(timeLabel);
  timeRow.appendChild(timeSlider);
  timeRow.appendChild(timeVal);
  host.appendChild(timeRow);

  let reality = document.getElementById('fp-reality-lock');
  if (!reality) {
    reality = document.createElement('div');
    reality.id = 'fp-reality-lock';
    document.body.appendChild(reality);
  }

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
  let pins: GlobePin[] = [];
  const dust = makeStarfield(180);
  let landPlate: GlobeLandPlate | null = null;
  let plateSeams: PlateSeam[] = [];
  /** WHEN in Ma — 0 = now (t null for maps), 250 = Pangaea */
  let whenMa = 0;
  /** Sky / zodiac epoch (calendar year) — TIME slider across human history */
  let skyYear = Number(timeSlider.value) || new Date().getFullYear();

  const paintBag: GlobePaintBag = {
    ctx,
    canvas,
    dust,
    skyYear,
    lookAlt,
    lookAz,
    whenMa,
    landPlate,
    arcs,
    pins,
    plateSeams,
  };
  const syncPaintBag = (): void => {
    paintBag.ctx = ctx;
    paintBag.skyYear = skyYear;
    paintBag.lookAlt = lookAlt;
    paintBag.lookAz = lookAz;
    paintBag.whenMa = whenMa;
    paintBag.landPlate = landPlate;
    paintBag.arcs = arcs;
    paintBag.pins = pins;
    paintBag.plateSeams = plateSeams;
  };
  const { drawSolar, drawEarth, drawSky } = createGlobePainters(paintBag);

  function syncTimeUi(): void {
    timeSlider.value = String(skyYear);
    timeVal.textContent = formatSkyYear(skyYear);
  }

  function syncWhenUi(): void {
    const pangeaMa = landPlate?.when_ma_pangea ?? 250;
    whenSlider.max = String(pangeaMa);
    whenSlider.value = String(whenMa);
    whenVal.textContent = whenMa < 1 ? 'NOW' : `${whenMa.toFixed(0)} Ma`;
  }

  function setWhenMa(next: number): void {
    const pangeaMa = landPlate?.when_ma_pangea ?? 250;
    whenMa = Math.max(0, Math.min(pangeaMa, next));
    syncWhenUi();
    badge.textContent =
      whenMa < 1
        ? `GLOBE · NOW · outer`
        : `GLOBE · WHEN ${whenMa.toFixed(0)} Ma · plates`;
    hint.textContent =
      whenMa >= pangeaMa - 1
        ? 'Pangaea assembled · WHEN back → NOW'
        : 'WHEN slider = plate tectonics → Pangaea';
    draw();
  }

  timeSlider.addEventListener('input', () => {
    skyYear = Number(timeSlider.value);
    syncTimeUi();
    draw();
  });

  whenSlider.addEventListener('input', () => {
    setWhenMa(Number(whenSlider.value));
  });

  void loadTriWeb().then((web) => {
    arcs = web.arcs;
    pins = web.pins;
    draw();
  });
  void loadGlobeLand().then((plate) => {
    landPlate = plate;
    syncWhenUi();
    draw();
  });
  void loadGlobePlateSeams().then((seams) => {
    plateSeams = seams;
    draw();
  });

  let weatherLine = '';
  async function refreshWeather(): Promise<void> {
    const urls = [
      '/data/reality/lansing-br-weather.json',
      '/footprint/data/reality/lansing-br-weather.json',
      '/data/lansing-br-weather.json',
      '/footprint/data/lansing-br-weather.json',
    ];
    for (const u of urls) {
      try {
        const r = await fetch(u, { cache: 'no-store' });
        if (!r.ok) continue;
        const j = (await r.json()) as {
          hud?: { line?: string };
          open_meteo?: {
            weather?: string;
            temp_c?: number;
            cloud_pct?: number;
            wind_kmh?: number;
            precip_mm?: number;
          };
        };
        if (j.hud?.line) {
          weatherLine = j.hud.line;
          updateRealityLock();
          return;
        }
        const m = j.open_meteo;
        if (m) {
          weatherLine =
            `wx ${m.weather ?? '?'} · ${m.temp_c ?? '?'}°C · cloud ${m.cloud_pct ?? '?'}%` +
            ` · wind ${m.wind_kmh ?? '?'} km/h · rain ${m.precip_mm ?? 0} mm`;
          updateRealityLock();
          return;
        }
      } catch {
        /* try next */
      }
    }
  }

  function updateRealityLock(): void {
    if (!(reality instanceof HTMLElement)) return;
    const now = new Date();
    const sun = sunAltAz(HOME.lat, HOME.lon, now);
    const moon = moonAltAz(HOME.lat, HOME.lon, now);
    const phase = moonPhase(now);
    reality.innerHTML =
      `<span class="member">${member}</span> · BR Lansing lock<br>` +
      `<span class="sun">☉ sun</span> alt ${sun.altDeg.toFixed(1)}° az ${sun.azDeg.toFixed(0)}° · ` +
      `<span class="moon">☾ moon</span> alt ${moon.altDeg.toFixed(1)}° az ${moon.azDeg.toFixed(0)}°<br>` +
      `<span class="phase">${phase.emoji} ${phase.name}</span> · illum ${(phase.fraction * 100).toFixed(0)}% · age ${phase.ageDays.toFixed(1)}d` +
      (weatherLine ? `<br><span class="wx">${weatherLine}</span>` : '') +
      `<br><span class="au">GOLDEN · AU · t=0 · ☉☾♂</span>`;
  }

  function stageSize(): number {
    if (member === 'mercator') return baseCornerSize();
    return Math.round(Math.min(window.innerWidth, window.innerHeight) * 0.62);
  }

  function applyMember(next: Member): void {
    if (member === next) {
      updateRealityLock();
      return;
    }
    member = next;
    document.body.classList.remove('fp-member-mercator', 'fp-member-globe', 'fp-member-solar');
    document.body.classList.add(`fp-member-${member}`);
    solarOutTicks = 0;
    resizeCanvas(stageSize());
    if (member === 'mercator') {
      mode = 'earth';
      lookAlt = 0;
      host.classList.remove('globe-sky');
      if (map.getZoom() < MERCATOR_FLOOR) {
        syncingFromGlobe = true;
        map.setZoom(MERCATOR_FLOOR, { animate: false });
        syncingFromGlobe = false;
      }
      badge.textContent = `GLOBE · corner`;
      hint.textContent = 'scroll-out → globe becomes FootPrint';
    } else if (member === 'globe') {
      mode = 'earth';
      lookAlt = 0;
      host.classList.remove('globe-sky');
      badge.textContent =
        whenMa < 1
          ? `GLOBE · NOW · outer`
          : `GLOBE · WHEN ${whenMa.toFixed(0)} Ma · plates`;
      hint.textContent = 'WHEN → Pangaea · one outer globe · TIME = sky';
      window.setTimeout(() => map.invalidateSize({ animate: false }), 80);
    } else {
      mode = 'earth';
      badge.textContent = 'SOLAR · AU · ☉ Earth ☾ Mars';
      hint.textContent = 'orbits true AU · bodies exaggerated · Lansing BR lock · in → Earth globe';
      window.setTimeout(() => map.invalidateSize({ animate: false }), 80);
    }
    updateRealityLock();
    draw();
  }

  function setMode(next: Mode): void {
    if (member === 'solar') return; // solar owns the stage
    mode = next;
    host.classList.toggle('globe-sky', mode === 'sky');
    badge.textContent =
      mode === 'sky'
        ? `SKY · TIME ${formatSkyYear(skyYear)} · N→Polaris`
        : member === 'globe'
          ? whenMa < 1
            ? `GLOBE · NOW · outer`
            : `GLOBE · WHEN ${whenMa.toFixed(0)} Ma · plates`
          : `GLOBE · corner${arcs.length || pins.length ? ` · ${arcs.length}a/${pins.length}p` : ''}`;
    hint.textContent =
      mode === 'sky'
        ? 'TIME = zodiac history · drag = spin · N = Polaris'
        : member === 'globe'
          ? 'WHEN → Pangaea · one outer globe · TIME = sky'
          : 'scroll-out → globe becomes FootPrint';
    if (mode === 'sky') {
      lookAlt = Math.max(lookAlt, 55);
    } else {
      lookAlt = 0;
    }
    updateRealityLock();
    draw();
  }

  function draw(): void {
    syncPaintBag();
    if (member === 'solar') {
      drawSolar();
      updateRealityLock();
      return;
    }
    const c = map.getCenter();
    if (mode === 'sky') drawSky(c.lat, c.lng);
    else drawEarth(c.lng, c.lat, map.getZoom());
    updateRealityLock();
  }

  function onMapChange(): void {
    if (syncingFromGlobe) return;
    // Mercator floor → globe becomes FootPrint (member invert)
    if (member === 'mercator' && map.getZoom() < MERCATOR_FLOOR) {
      applyMember('globe');
      return;
    }
    draw();
  }

  map.on('move', onMapChange);
  map.on('zoom', onMapChange);
  map.on('zoomend', onMapChange);
  map.on('moveend', onMapChange);

  // Map wheel at floor also crosses out even if zoom clamps
  map.getContainer().addEventListener(
    'wheel',
    (e) => {
      if (member !== 'mercator') return;
      if (e.deltaY > 0 && map.getZoom() <= MERCATOR_FLOOR) {
        e.preventDefault();
        applyMember('globe');
      }
    },
    { passive: false, capture: true },
  );

  badge.addEventListener('click', (e) => {
    e.preventDefault();
    if (member === 'solar') {
      applyMember('globe');
      return;
    }
    if (member === 'globe') {
      // click cycles sky ↔ earth while globe owns stage
      setMode(mode === 'sky' ? 'earth' : 'sky');
      return;
    }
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

    if (member === 'solar') {
      // spin the solar stage by nudging "day" via lookAz reuse
      lookAz = wrapLon(lookAz + dx * 0.6);
      drawSolar();
      return;
    }

    const altLook = e.altKey || mode === 'sky';

    if (altLook) {
      lookAz = wrapLon(lookAz + dx * 0.4);
      lookAlt = Math.max(0, Math.min(90, lookAlt - dy * 0.35));
      if (lookAlt > 35 && mode !== 'sky') setMode('sky');
      if (lookAlt < 12 && mode === 'sky' && !e.altKey) setMode('earth');
      draw();
      return;
    }

    const sens = member === 'globe' ? 0.55 : 0.35;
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

      // ── solar member ──
      if (member === 'solar') {
        if (e.deltaY < 0) applyMember('globe'); // scroll in → globe
        else drawSolar();
        return;
      }

      // ── globe member: Ctrl+wheel = TIME · Shift+wheel = WHEN (Pangaea) · out → solar ──
      if (member === 'globe') {
        if (e.ctrlKey || e.metaKey) {
          skyYear = Math.max(-4000, Math.min(2100, skyYear + (e.deltaY > 0 ? -50 : 50)));
          syncTimeUi();
          badge.textContent = `GLOBE · TIME ${formatSkyYear(skyYear)} · outer sky`;
          hint.textContent = 'TIME = zodiac / Polaris epoch · ctrl-wheel or slider';
          draw();
          return;
        }
        if (e.shiftKey) {
          setWhenMa(whenMa + (e.deltaY > 0 ? 10 : -10));
          return;
        }
        if (mode === 'sky' || e.altKey) {
          lookAlt = Math.max(0, Math.min(90, lookAlt + (e.deltaY > 0 ? -6 : 6)));
          if (lookAlt > 40) setMode('sky');
          else if (lookAlt < 10) setMode('earth');
          else draw();
          return;
        }
        if (e.deltaY > 0) {
          solarOutTicks += 1;
          if (solarOutTicks >= 2) applyMember('solar');
          else {
            hint.textContent = 'one more scroll-out → solar';
          }
          return;
        }
        // scroll in → Mercator becomes FootPrint again
        applyMember('mercator');
        syncingFromGlobe = true;
        map.setView([map.getCenter().lat, map.getCenter().lng], MERCATOR_FLOOR, { animate: false });
        syncingFromGlobe = false;
        window.setTimeout(() => map.invalidateSize({ animate: false }), 80);
        return;
      }

      // ── mercator member (corner globe) ──
      if (e.ctrlKey || e.metaKey) {
        skyYear = Math.max(-4000, Math.min(2100, skyYear + (e.deltaY > 0 ? -50 : 50)));
        syncTimeUi();
        draw();
        return;
      }
      if (e.shiftKey) {
        setWhenMa(whenMa + (e.deltaY > 0 ? 10 : -10));
        return;
      }
      if (mode === 'sky' || e.altKey) {
        lookAlt = Math.max(0, Math.min(90, lookAlt + (e.deltaY > 0 ? -6 : 6)));
        if (lookAlt > 40) setMode('sky');
        else if (lookAlt < 10) setMode('earth');
        else draw();
        return;
      }
      if (e.deltaY > 0 && map.getZoom() <= MERCATOR_FLOOR) {
        applyMember('globe');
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
    if (member === 'solar') {
      applyMember('globe');
      return;
    }
    if (mode === 'sky') {
      setMode('earth');
      return;
    }
    // home = Lansing BR reality
    applyMember('mercator');
    map.setView([HOME.lat, HOME.lon], Math.max(map.getZoom(), 14));
  });

  window.addEventListener('resize', () => {
    if (member === 'mercator') return;
    resizeCanvas(stageSize());
    draw();
  });

  // tick reality lock (~30s) so sun/moon/phase/weather stay live
  void refreshWeather();
  window.setInterval(() => {
    updateRealityLock();
    if (member === 'solar') drawSolar();
  }, 30_000);
  window.setInterval(() => {
    void refreshWeather();
  }, 15 * 60_000);

  document.body.classList.add('fp-member-mercator');
  applyMember(
    new URLSearchParams(location.search).get('earth') === '1' ||
      new URLSearchParams(location.search).get('view') === 'global'
      ? 'globe'
      : 'mercator',
  );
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
  mirrorRingAcrossEquator,
  ringMeanLat,
};
