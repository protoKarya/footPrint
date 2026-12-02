// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Three Pi-eyes on one Earth body — WebSocket presence + FOV sync hub.
 * Roles: left (desktop/home) · center (browser/CAD) · right (HUD/far)
 */
import { WebSocketServer, WebSocket } from 'ws';
import type { Server as HttpServer } from 'node:http';
import type { Express, Request, Response } from 'express';

export type EyeRole = 'left' | 'center' | 'right';

export type EyeState = {
  id: string;
  role: EyeRole;
  label: string;
  lat: number;
  lng: number;
  zoom: number;
  updatedAt: string;
};

const eyes = new Map<string, EyeState>();
const sockets = new Map<WebSocket, string>();

const DEFAULT_SPOTS: Record<EyeRole, { lat: number; lng: number; zoom: number; label: string }> = {
  left: { lat: 42.68860425, lng: -84.5432722, zoom: 21, label: 'LEFT · Home BR' },
  center: { lat: 42.731, lng: -84.483, zoom: 15, label: 'CENTER · MSU triad' },
  right: { lat: 42.5, lng: -84.0, zoom: 8, label: 'RIGHT · Michigan body' },
};

export function defaultSpot(role: EyeRole): (typeof DEFAULT_SPOTS)[EyeRole] {
  return DEFAULT_SPOTS[role];
}

function broadcast(except?: WebSocket): void {
  const payload = JSON.stringify({ type: 'eyes', eyes: [...eyes.values()] });
  for (const [ws] of sockets) {
    if (ws === except) continue;
    if (ws.readyState === WebSocket.OPEN) ws.send(payload);
  }
}

export function getEyesSnapshot(): EyeState[] {
  return [...eyes.values()];
}

export function registerEyesHttp(app: Express): void {
  app.get('/api/eyes', (_req: Request, res: Response) => {
    res.json({
      eyes: getEyesSnapshot(),
      defaults: DEFAULT_SPOTS,
      hub: true,
    });
  });
}

export function initEyesBridge(server: HttpServer): void {
  // noServer + manual upgrade — avoid fighting agent/petal upgrade handlers
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false });
  server.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`).pathname;
    if (pathname !== '/ws/eyes') return;
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });
  wss.on('connection', (ws) => {
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as {
          type?: string;
          id?: string;
          role?: EyeRole;
          lat?: number;
          lng?: number;
          zoom?: number;
          label?: string;
        };
        if (msg.type === 'hello' && msg.id && msg.role) {
          const spot = DEFAULT_SPOTS[msg.role];
          const state: EyeState = {
            id: msg.id,
            role: msg.role,
            label: msg.label ?? spot.label,
            lat: typeof msg.lat === 'number' ? msg.lat : spot.lat,
            lng: typeof msg.lng === 'number' ? msg.lng : spot.lng,
            zoom: typeof msg.zoom === 'number' ? msg.zoom : spot.zoom,
            updatedAt: new Date().toISOString(),
          };
          sockets.set(ws, msg.id);
          eyes.set(msg.id, state);
          ws.send(JSON.stringify({ type: 'eyes', eyes: getEyesSnapshot() }));
          broadcast(ws);
          return;
        }
        if (msg.type === 'view' && msg.id) {
          const prev = eyes.get(msg.id);
          if (!prev) return;
          const next: EyeState = {
            ...prev,
            lat: typeof msg.lat === 'number' ? msg.lat : prev.lat,
            lng: typeof msg.lng === 'number' ? msg.lng : prev.lng,
            zoom: typeof msg.zoom === 'number' ? msg.zoom : prev.zoom,
            updatedAt: new Date().toISOString(),
          };
          eyes.set(msg.id, next);
          broadcast(ws);
        }
      } catch {
        /* ignore bad frames */
      }
    });
    ws.on('close', () => {
      const id = sockets.get(ws);
      sockets.delete(ws);
      if (id) {
        eyes.delete(id);
        broadcast();
      }
    });
  });
}
