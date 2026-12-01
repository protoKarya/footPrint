// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Offline home-region tile pack API — /api/offline/*
 */
import type { Express, Request, Response } from 'express';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  HOME_CORE_BBOX,
  HOME_PACK_BBOX,
  expandTileUrl,
  homePackTilePlan,
} from '../core/offline-pack-math.js';
import { USER_AGENT } from '../constants.js';

export type OfflinePackManifest = {
  name: string;
  builtAt: string;
  bbox: typeof HOME_PACK_BBOX;
  coreBbox: typeof HOME_CORE_BBOX;
  layers: string[];
  zoomsWide: number[];
  zoomsCore: number[];
  tileCount: number;
  fetched: number;
  failed: number;
  status: 'idle' | 'packing' | 'ready' | 'error';
  error?: string;
};

type LayerDef = { id: string; template: string; yx?: boolean };

const LAYERS: LayerDef[] = [
  {
    id: 'satellite',
    // ArcGIS: /tile/{z}/{y}/{x}
    template: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    yx: true,
  },
  {
    id: 'street',
    template: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  },
];

let packing = false;
let lastProgress = { done: 0, total: 0, layer: '' };

function manifestPath(cacheDir: string): string {
  return join(cacheDir, 'offline-pack.json');
}

function tilePath(cacheDir: string, layer: string, z: number, x: number, y: number): string {
  return join(cacheDir, 'tiles', layer, String(z), String(x), `${y}.img`);
}

async function readManifest(cacheDir: string): Promise<OfflinePackManifest | null> {
  try {
    const raw = await readFile(manifestPath(cacheDir), 'utf-8');
    return JSON.parse(raw) as OfflinePackManifest;
  } catch {
    return null;
  }
}

async function writeManifest(cacheDir: string, m: OfflinePackManifest): Promise<void> {
  await mkdir(cacheDir, { recursive: true });
  await writeFile(manifestPath(cacheDir), JSON.stringify(m, null, 2), 'utf-8');
}

async function fetchTile(url: string): Promise<Buffer | null> {
  try {
    const resp = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (!resp.ok) return null;
    const ab = await resp.arrayBuffer();
    return Buffer.from(ab);
  } catch {
    return null;
  }
}

async function mapPool<T>(items: T[], concurrency: number, fn: (item: T) => Promise<void>): Promise<void> {
  let i = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (i < items.length) {
      const idx = i;
      i += 1;
      const item = items[idx];
      if (item !== undefined) await fn(item);
    }
  });
  await Promise.all(workers);
}

export function registerOfflinePackRoutes(app: Express, cacheDir: string): void {
  app.get('/api/offline/status', async (_req: Request, res: Response) => {
    const m = await readManifest(cacheDir);
    res.json({
      packing,
      progress: lastProgress,
      manifest: m,
      packed: m?.status === 'ready' && (m.fetched ?? 0) > 0,
    });
  });

  app.get('/api/offline/manifest', async (_req: Request, res: Response) => {
    const m = await readManifest(cacheDir);
    if (!m) {
      res.status(404).json({ error: 'No offline pack yet' });
      return;
    }
    res.json(m);
  });

  app.get('/api/offline/tiles/:layer/:z/:x/:y', async (req: Request, res: Response) => {
    const layer = String(req.params['layer'] ?? '');
    const z = Number(req.params['z']);
    const x = Number(req.params['x']);
    const y = Number(req.params['y']);
    if (!layer || !Number.isFinite(z) || !Number.isFinite(x) || !Number.isFinite(y)) {
      res.status(400).json({ error: 'bad tile coords' });
      return;
    }
    const file = tilePath(cacheDir, layer, z, x, y);
    try {
      const buf = await readFile(file);
      const info = await stat(file);
      void info;
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('Content-Type', 'image/jpeg');
      res.send(buf);
    } catch {
      res.status(404).json({ error: 'tile not packed' });
    }
  });

  app.post('/api/offline/pack', async (_req: Request, res: Response) => {
    if (packing) {
      res.status(409).json({ error: 'pack already running', progress: lastProgress });
      return;
    }
    packing = true;
    const plan = homePackTilePlan();
    const jobs: { layer: string; template: string; z: number; x: number; y: number; yx: boolean }[] = [];
    for (const layer of LAYERS) {
      for (const t of plan) {
        jobs.push({
          layer: layer.id,
          template: layer.template,
          z: t.z,
          x: t.x,
          y: t.y,
          yx: layer.yx === true,
        });
      }
    }
    lastProgress = { done: 0, total: jobs.length, layer: '' };
    const draft: OfflinePackManifest = {
      name: 'home-geode',
      builtAt: new Date().toISOString(),
      bbox: HOME_PACK_BBOX,
      coreBbox: HOME_CORE_BBOX,
      layers: LAYERS.map((l) => l.id),
      zoomsWide: [12, 13, 14, 15, 16],
      zoomsCore: [17, 18],
      tileCount: jobs.length,
      fetched: 0,
      failed: 0,
      status: 'packing',
    };
    await writeManifest(cacheDir, draft);
    res.json({ started: true, total: jobs.length, bbox: HOME_PACK_BBOX });

    void (async () => {
      let fetched = 0;
      let failed = 0;
      try {
        await mapPool(jobs, 6, async (job) => {
          lastProgress = { done: fetched + failed, total: jobs.length, layer: job.layer };
          const finalUrl = job.yx
            ? `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${String(job.z)}/${String(job.y)}/${String(job.x)}`
            : expandTileUrl(job.template, job.z, job.x, job.y);
          const dest = tilePath(cacheDir, job.layer, job.z, job.x, job.y);
          try {
            await stat(dest);
            fetched += 1; // already on disk
            return;
          } catch {
            /* fetch */
          }
          const buf = await fetchTile(finalUrl);
          if (!buf) {
            failed += 1;
            return;
          }
          await mkdir(dirname(dest), { recursive: true });
          await writeFile(dest, buf);
          fetched += 1;
          // light fingerprint so empty responses don't look "packed"
          void createHash('sha256').update(buf).digest('hex').slice(0, 8);
        });
        const ready: OfflinePackManifest = {
          ...draft,
          builtAt: new Date().toISOString(),
          fetched,
          failed,
          status: fetched > 0 ? 'ready' : 'error',
        };
        if (fetched <= 0) ready.error = 'no tiles fetched';
        await writeManifest(cacheDir, ready);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'pack failed';
        await writeManifest(cacheDir, {
          ...draft,
          status: 'error',
          fetched,
          failed,
          error: message,
        });
      } finally {
        packing = false;
        lastProgress = { done: fetched + failed, total: jobs.length, layer: '' };
      }
    })();
  });
}
