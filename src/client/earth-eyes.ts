// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Three Pi-eyes on one Earth — join hub, open at role spot, paint peer FOVs.
 * left=desktop home · center=browser MSU · right=HUD Michigan body
 */
import * as L from 'leaflet';
import { isDesktopShell } from './desktop-bridge.js';

export type EyeRole = 'left' | 'center' | 'right';

type EyeState = {
  id: string;
  role: EyeRole;
  label: string;
  lat: number;
  lng: number;
  zoom: number;
};

const ROLE_COLOR: Record<EyeRole, string> = {
  left: '#e74c3c',
  center: '#f2c85a',
  right: '#3498db',
};

const DEFAULTS: Record<EyeRole, { lat: number; lng: number; zoom: number; label: string }> = {
  left: { lat: 42.68860425, lng: -84.5432722, zoom: 21, label: 'LEFT · Home BR' },
  center: { lat: 42.731, lng: -84.483, zoom: 15, label: 'CENTER · MSU triad' },
  right: { lat: 42.5, lng: -84.0, zoom: 8, label: 'RIGHT · Michigan body' },
};

function parseRole(): EyeRole {
  const q = new URLSearchParams(location.search);
  const fromQ = q.get('eye');
  if (fromQ === 'left' || fromQ === 'center' || fromQ === 'right') return fromQ;
  if (isDesktopShell()) return 'left';
  return 'center';
}

function eyesHubBase(): string {
  const q = new URLSearchParams(location.search).get('eyesHub');
  if (q) return q.replace(/\/$/, '');
  // Desktop may be on ephemeral port — always prefer organism :3002 for shared eyes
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
  return `eye-${role}-${Math.random().toString(36).slice(2, 8)}`;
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

  // Open THIS eye at its own spot (unless URL hash already set a known location)
  const keepView = new URLSearchParams(location.search).get('keepView') === '1';
  const applySpot = (): void => {
    if (keepView || location.hash) return;
    map.setView([spot.lat, spot.lng], spot.zoom, { animate: false });
  };
  applySpot();
  // Re-assert after project auto-load / desktop session restore may fit BR
  window.setTimeout(applySpot, 1100);
  badge(role, spot.label);

  let ws: WebSocket | null = null;
  let sendTimer: number | null = null;

  const paintPeers = (list: EyeState[]): void => {
    const seen = new Set<string>();
    for (const e of list) {
      if (e.id === id) continue;
      seen.add(e.id);
      let m = markers.get(e.id);
      if (!m) {
        m = L.circleMarker([e.lat, e.lng], {
          radius: 8,
          color: ROLE_COLOR[e.role] ?? '#fff',
          fillColor: ROLE_COLOR[e.role] ?? '#fff',
          fillOpacity: 0.85,
          weight: 2,
        }).bindPopup(`<b>${e.label}</b><br>eye ${e.role}<br>z${e.zoom}`);
        m.addTo(group);
        markers.set(e.id, m);
      } else {
        m.setLatLng([e.lat, e.lng]);
      }
    }
    for (const [mid, m] of markers) {
      if (!seen.has(mid)) {
        group.removeLayer(m);
        markers.delete(mid);
      }
    }
  };

  const publish = (): void => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const c = map.getCenter();
    ws.send(
      JSON.stringify({
        type: 'view',
        id,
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
}

export const _earthEyesDefaults = DEFAULTS;
