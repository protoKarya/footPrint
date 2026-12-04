// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * RGB Pi-eyes INSIDE House 1 — R Polaris=SOUTH · G eastGate=EAST · B biomeGate=WEST.
 * Own directionality finds NORTH. CROSS rays → LAN2.
 */
import * as L from 'leaflet';
import { isDesktopShell } from './desktop-bridge.js';
import {
  GATE_EYE_SPOTS,
  HOUSE1_BR,
  LAN2_CROSS_TARGET,
  analyzeSharedCompass,
  cardinalBearingDeg,
  cardinalEndpoint,
  findNorthMarker,
  type Cardinal,
  type EyeRole,
} from '../shared/gate-eye-spots.js';
import { enableLanIlluminatePack } from './earth-chrome.js';
import { destinationPoint } from './astro.js';

type EyeState = {
  id: string;
  role: EyeRole;
  label: string;
  lat: number;
  lng: number;
  zoom: number;
  gate?: string;
};

const DEFAULTS = GATE_EYE_SPOTS;

const ROLE_COLOR: Record<EyeRole, string> = {
  left: DEFAULTS.left.color,
  center: DEFAULTS.center.color,
  right: DEFAULTS.right.color,
};

function parseRole(): EyeRole {
  const q = new URLSearchParams(location.search);
  const fromQ = q.get('eye');
  if (fromQ === 'left' || fromQ === 'center' || fromQ === 'right') return fromQ;
  if (isDesktopShell()) return 'center'; // we = eastGate GREEN
  return 'center';
}

function eyesHubBase(): string {
  const q = new URLSearchParams(location.search).get('eyesHub');
  if (q) return q.replace(/\/$/, '');
  if (location.port && location.port !== '3002' && location.hostname === '127.0.0.1') {
    return 'http://127.0.0.1:3002';
  }
  if (location.hostname === 'localhost' && location.port !== '3002') {
    return 'http://127.0.0.1:3002';
  }
  return '';
}

function wsUrl(): string {
  const hub = eyesHubBase();
  if (hub) {
    const u = new URL(hub);
    const proto = u.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${u.host}/ws/eyes`;
  }
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}/ws/eyes`;
}

function eyeId(role: EyeRole): string {
  return `eye-${DEFAULTS[role].rgb}-${role}`;
}

function badge(role: EyeRole, label: string): void {
  let el = document.getElementById('fp-eye-badge');
  if (!el) {
    el = document.createElement('div');
    el.id = 'fp-eye-badge';
    el.style.cssText =
      'position:fixed;top:48px;left:50%;transform:translateX(-50%);z-index:1150;' +
      'background:rgba(8,12,18,0.9);color:#f2e8d5;border:1px solid ' +
      ROLE_COLOR[role] +
      ';padding:4px 12px;font:11px ui-monospace,monospace;letter-spacing:0.06em;';
    document.body.appendChild(el);
  }
  el.textContent = `PI-EYE · ${label}`;
  el.style.borderColor = ROLE_COLOR[role];
}

export function initEarthEyes(map: L.Map): void {
  const role = parseRole();
  const spot = DEFAULTS[role];
  const id = eyeId(role);
  const group = L.layerGroup().addTo(map);
  const markers = new Map<string, L.CircleMarker>();
  let innerTri: L.Polyline | null = null;
  const crossRays = new Map<string, L.Polyline>();
  let lan2Mark: L.CircleMarker | null = null;

  const q = new URLSearchParams(location.search);
  const keepView = q.get('keepView') === '1';
  const globalEarth = q.get('earth') === '1' || q.get('view') === 'global';
  if (globalEarth) {
    document.body.classList.add('fp-earth-global');
  }
  const applySpot = (): void => {
    if (globalEarth || keepView || location.hash) return;
    map.setView([spot.lat, spot.lng], spot.zoom, { animate: false });
  };
  applySpot();
  window.setTimeout(applySpot, 1100);
  badge(role, globalEarth ? 'EARTH · rgb→1' : spot.label);

  // Rotate THIS pane so the eye's cardinal faces UP — three different orientations.
  // MAP NORTH stays geographic; HUD rose tracks it (not canted mesh).
  // Global Earth = no cant — Google-Earth-style north-up planet.
  const applyOrientation = (): void => {
    const el = map.getContainer();
    el.style.transformOrigin = 'center center';
    if (globalEarth) {
      el.style.transform = '';
      el.dataset['eyeOrientation'] = 'N';
      el.dataset['viewRotationDeg'] = '0';
    } else {
      el.style.transform = `rotate(${String(spot.viewRotationDeg)}deg)`;
      el.dataset['eyeOrientation'] = spot.cardinal;
      el.dataset['viewRotationDeg'] = String(spot.viewRotationDeg);
    }
    map.invalidateSize({ animate: false });
  };
  applyOrientation();
  window.setTimeout(applyOrientation, 1200);

  // Fixed screen HUD — MAP NORTH needle (points to geographic north on the rotated map)
  let rose = document.getElementById('fp-map-north-rose');
  if (!rose) {
    rose = document.createElement('div');
    rose.id = 'fp-map-north-rose';
    rose.style.cssText =
      'position:fixed;top:86px;right:14px;z-index:1200;width:56px;height:56px;' +
      'border-radius:50%;background:rgba(8,12,18,0.88);border:1px solid #f5f6fa;' +
      'display:flex;align-items:center;justify-content:center;' +
      'font:10px ui-monospace,monospace;color:#f5f6fa;';
    document.body.appendChild(rose);
  }
  rose.innerHTML =
    `<div style="transform:rotate(${String(spot.viewRotationDeg)}deg);text-align:center;line-height:1.1">` +
    `<div style="color:#fff;font-weight:700">N</div>` +
    `<div style="font-size:9px;opacity:0.85">MAP</div>` +
    `<div style="margin-top:2px;width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-bottom:12px solid #fff;margin-left:auto;margin-right:auto"></div>` +
    `</div>`;
  rose.title = `MAP NORTH · pane rotated ${String(spot.viewRotationDeg)}° so ${spot.cardinal} faces up`;

  const pane = new URLSearchParams(location.search).get('pane') === '1';
  if (pane || isDesktopShell()) {
    window.setTimeout(() => {
      void enableLanIlluminatePack();
    }, 400);
  }

  // ── SHARED COMPASS: overlay 3 eyes → BACK vectors = peace/birdfoot → north ──
  const compass = analyzeSharedCompass();
  L.circleMarker([HOUSE1_BR.lat, HOUSE1_BR.lng], {
    radius: 6,
    color: '#f5f6fa',
    fillColor: '#f5f6fa',
    fillOpacity: 0.55,
    weight: 2,
  })
    .bindPopup(
      `<b>SHARED COMPASS · peace/birdfoot</b><br>${HOUSE1_BR.name}` +
        `<br>face ∠ R↔G ${String(compass.faceAnglesDeg.rg)}° · G↔B ${String(compass.faceAnglesDeg.gb)}° · B↔R ${String(compass.faceAnglesDeg.br)}°` +
        `<br>rotateToNorth ${String(compass.rotateToNorthDeg)}° (0 = already MAP N)`,
    )
    .addTo(group);

  // Peace ring
  const ringPts: L.LatLngExpression[] = [];
  for (let i = 0; i <= 48; i++) {
    const tip = destinationPoint(HOUSE1_BR.lat, HOUSE1_BR.lng, (i / 48) * 360, 0.01);
    ringPts.push([tip.lat, tip.lon]);
  }
  L.polyline(ringPts, { color: '#f5f6fa', weight: 1, opacity: 0.45, dashArray: '2 4' })
    .bindPopup('peace circle · shared compass')
    .addTo(group);

  const peaceMeters = 0.01; // 10 m
  for (const ray of compass.rays) {
    // FACE = outward look (dashed, thinner)
    const faceTip = destinationPoint(HOUSE1_BR.lat, HOUSE1_BR.lng, ray.faceBearingDeg, peaceMeters);
    L.polyline(
      [
        [HOUSE1_BR.lat, HOUSE1_BR.lng],
        [faceTip.lat, faceTip.lon],
      ],
      { color: ray.color, weight: 2, opacity: 0.55, dashArray: '4 6' },
    )
      .bindPopup(
        `<b>FACE ${ray.rgb}</b> · ${ray.gate}<br>${ray.face} @ ${String(ray.faceBearingDeg)}° · pane rot ${String(ray.viewRotationDeg)}°`,
      )
      .addTo(group);

    // BACK = peace/birdfoot toe (solid, bold) — R→N stem, G→W + B→E arms
    const backTip = destinationPoint(HOUSE1_BR.lat, HOUSE1_BR.lng, ray.backBearingDeg, peaceMeters);
    const isStem = ray.back === 'N';
    L.polyline(
      [
        [HOUSE1_BR.lat, HOUSE1_BR.lng],
        [backTip.lat, backTip.lon],
      ],
      { color: ray.color, weight: isStem ? 5 : 4, opacity: 0.98 },
    )
      .bindPopup(
        `<b>BACK ${ray.rgb} · ${isStem ? 'STEM ↑ NORTH' : 'ARM'}</b><br>${ray.gate}` +
          `<br>face ${ray.face} → back ${ray.back} @ ${String(ray.backBearingDeg)}°` +
          `<br>peace/birdfoot shared compass`,
      )
      .addTo(group);
    L.circleMarker([backTip.lat, backTip.lon], {
      radius: isStem ? 8 : 6,
      color: ray.color,
      fillColor: isStem ? '#ffffff' : ray.color,
      fillOpacity: 1,
      weight: 2,
    })
      .bindPopup(isStem ? 'N · peace stem' : `BACK ${ray.back}`)
      .addTo(group);
  }

  // Seat face arrows (still, from each eye seat)
  for (const eye of Object.values(DEFAULTS)) {
    const tip = destinationPoint(eye.lat, eye.lng, cardinalBearingDeg(eye.cardinal), 0.005);
    L.polyline(
      [
        [eye.lat, eye.lng],
        [tip.lat, tip.lon],
      ],
      { color: eye.color, weight: 3, opacity: 0.85 },
    )
      .bindPopup(
        `<b>${eye.rgb} seat</b> · owns ${eye.cardinal}<br>overlay backs → peace/birdfoot @ north`,
      )
      .addTo(group);
    void cardinalEndpoint;
  }
  void findNorthMarker;

  // LAN2 CROSS target — always painted so House1 eyes can find House2
  lan2Mark = L.circleMarker([LAN2_CROSS_TARGET.lat, LAN2_CROSS_TARGET.lng], {
    radius: 10,
    color: '#ffffff',
    fillColor: '#9b59b6',
    fillOpacity: 0.85,
    weight: 2,
  })
    .bindPopup(
      `<b>${LAN2_CROSS_TARGET.name}</b><br>CROSS target from RGB triad<br>House1 → find LAN2`,
    )
    .addTo(group);

  let ws: WebSocket | null = null;
  let sendTimer: number | null = null;

  const originsForCross = (list: EyeState[]): { key: string; lat: number; lng: number; color: string }[] => {
    const out: { key: string; lat: number; lng: number; color: string }[] = [
      { key: id, lat: spot.lat, lng: spot.lng, color: spot.color },
    ];
    for (const e of list) {
      if (e.id === id) continue;
      out.push({
        key: e.id,
        lat: e.lat,
        lng: e.lng,
        color: ROLE_COLOR[e.role] ?? '#fff',
      });
    }
    return out;
  };

  const paintCrossToLan2 = (list: EyeState[]): void => {
    const origins = originsForCross(list);
    const seen = new Set<string>();
    for (const o of origins) {
      seen.add(o.key);
      const latlngs: L.LatLngExpression[] = [
        [o.lat, o.lng],
        [LAN2_CROSS_TARGET.lat, LAN2_CROSS_TARGET.lng],
      ];
      let ray = crossRays.get(o.key);
      if (!ray) {
        ray = L.polyline(latlngs, {
          color: o.color,
          weight: 2,
          opacity: 0.85,
          dashArray: '2 6',
        }).bindPopup(`CROSS ${o.key} → LAN2`);
        ray.addTo(group);
        crossRays.set(o.key, ray);
      } else {
        ray.setLatLngs(latlngs);
        ray.setStyle({ color: o.color });
      }
    }
    for (const [key, ray] of crossRays) {
      if (!seen.has(key)) {
        group.removeLayer(ray);
        crossRays.delete(key);
      }
    }
  };

  const paintInnerTri = (list: EyeState[]): void => {
    const pts: L.LatLngExpression[] = [[spot.lat, spot.lng]];
    for (const e of list) {
      if (e.id === id) continue;
      pts.push([e.lat, e.lng]);
    }
    if (pts.length < 2) {
      if (innerTri) {
        group.removeLayer(innerTri);
        innerTri = null;
      }
      return;
    }
    if (pts.length >= 3) pts.push(pts[0]!);
    if (!innerTri) {
      innerTri = L.polyline(pts, {
        color: '#f5f6fa',
        weight: 2.5,
        opacity: 0.95,
        dashArray: '6 4',
      }).bindPopup('INNER RGB · INSIDE house · R=S Polaris · G=E east · B=W biome → find N');
      innerTri.addTo(group);
    } else {
      innerTri.setLatLngs(pts);
    }
  };

  const paintPeers = (list: EyeState[]): void => {
    const seen = new Set<string>();
    for (const e of list) {
      if (e.id === id) continue;
      seen.add(e.id);
      let m = markers.get(e.id);
      const col = ROLE_COLOR[e.role] ?? '#fff';
      const popup = `<b>${e.label}</b><br>RGB eye ${e.role}${e.gate ? `<br>${e.gate}` : ''}<br>z${e.zoom}`;
      if (!m) {
        m = L.circleMarker([e.lat, e.lng], {
          radius: 8,
          color: col,
          fillColor: col,
          fillOpacity: 0.85,
          weight: 2,
        }).bindPopup(popup);
        m.addTo(group);
        markers.set(e.id, m);
      } else {
        m.setLatLng([e.lat, e.lng]);
        m.setStyle({ color: col, fillColor: col });
        m.setPopupContent(popup);
      }
    }
    for (const [mid, m] of markers) {
      if (!seen.has(mid)) {
        group.removeLayer(m);
        markers.delete(mid);
      }
    }
    paintInnerTri(list);
    paintCrossToLan2(list);
  };

  // self CROSS ray even before peers connect
  paintCrossToLan2([]);

  const publish = (): void => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const c = map.getCenter();
    ws.send(
      JSON.stringify({
        type: 'view',
        id,
        gate: spot.gate,
        rgb: spot.rgb,
        lat: c.lat,
        lng: c.lng,
        zoom: map.getZoom(),
      }),
    );
  };

  const connect = (): void => {
    try {
      ws = new WebSocket(wsUrl());
    } catch {
      return;
    }
    ws.addEventListener('open', () => {
      const c = map.getCenter();
      ws?.send(
        JSON.stringify({
          type: 'hello',
          id,
          role,
          gate: spot.gate,
          rgb: spot.rgb,
          label: spot.label,
          lat: c.lat,
          lng: c.lng,
          zoom: map.getZoom(),
        }),
      );
    });
    ws.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as { type?: string; eyes?: EyeState[] };
        if (msg.type === 'eyes' && Array.isArray(msg.eyes)) paintPeers(msg.eyes);
      } catch {
        /* ignore */
      }
    });
    ws.addEventListener('close', () => {
      window.setTimeout(connect, 2000);
    });
  };

  map.on('moveend', () => {
    if (sendTimer != null) window.clearTimeout(sendTimer);
    sendTimer = window.setTimeout(publish, 200);
  });
  map.on('zoomend', () => {
    if (sendTimer != null) window.clearTimeout(sendTimer);
    sendTimer = window.setTimeout(publish, 200);
  });

  connect();
  void lan2Mark;
}

export const _earthEyesDefaults = DEFAULTS;
