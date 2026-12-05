// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * External GIS proxy + cache — songBird drawbridge preferred when alive.
 */
import type { Express, Request, Response } from 'express';
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile, unlink, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { CacheClearResponse } from '../types/api.js';
import type { ErrorResponse } from '../types/project.js';
import {
  ALLOWED_HOSTS,
  CACHE_TTLS,
  USER_AGENT,
  PROXY_PATH,
  CACHE_PATH,
  CACHE_KEY_HASH_LENGTH,
} from '../constants.js';
import { NeuralApiClient, resolvePrimalSocket } from '../neural-api.js';

function cacheKey(url: string, body: string): string {
  return createHash('sha256')
    .update(url + body)
    .digest('hex')
    .slice(0, CACHE_KEY_HASH_LENGTH);
}

function ttlForUrl(url: string): number {
  if (url.includes('overpass')) return CACHE_TTLS.overpass;
  if (url.includes('fema.gov')) return CACHE_TTLS.fema;
  if (url.includes('epqs.nationalmap.gov')) return CACHE_TTLS.elevation;
  if (url.includes('sdmdataaccess')) return CACHE_TTLS.soils;
  return CACHE_TTLS.default;
}

function isHostAllowed(targetUrl: string): boolean {
  try {
    const parsed = new URL(targetUrl);
    return ALLOWED_HOSTS.some((h) => parsed.hostname.endsWith(h));
  } catch {
    return false;
  }
}

/**
 * songBird http.* body — prefers JSON object (native dechunk + Value).
 * String fallback is plain JSON.parse only (no Express dechunk belt).
 */
function parseSongbirdBody(raw: unknown): unknown | null {
  if (raw == null || typeof raw !== 'object') return null;
  const body = (raw as { body?: unknown }).body;
  if (body != null && typeof body === 'object') return body;
  if (typeof body !== 'string') return null;
  const trimmed = body.trim();
  if (!(trimmed.startsWith('{') || trimmed.startsWith('['))) return null;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return null;
  }
}

/** Try songBird http.* drawbridge; null = fall through to Express fetch. */
async function viaSongbird(
  method: 'http.get' | 'http.post',
  url: string,
  body?: string,
): Promise<unknown | null> {
  const sock = resolvePrimalSocket('songbird');
  if (!sock) return null;
  const client = new NeuralApiClient({
    transport: 'uds',
    socketPath: sock,
    riboCipher: false,
    timeoutMs: 20_000,
  });
  try {
    const params: Record<string, unknown> = { url };
    if (body !== undefined) params['body'] = body;
    const result = await client.call(method, params);
    return parseSongbirdBody(result);
  } catch {
    return null;
  }
}

export function registerProxyRoutes(app: Express, cacheDir: string): void {
  async function getCached(key: string, ttl: number): Promise<unknown> {
    try {
      const filePath = join(cacheDir, `${key}.json`);
      const info = await stat(filePath);
      if (Date.now() - info.mtimeMs > ttl) return null;
      const data = await readFile(filePath, 'utf-8');
      return JSON.parse(data) as unknown;
    } catch {
      return null;
    }
  }

  async function setCache(key: string, data: unknown): Promise<void> {
    const filePath = join(cacheDir, `${key}.json`);
    await writeFile(filePath, JSON.stringify(data), 'utf-8');
  }

  async function handleProxyGet(req: Request, res: Response): Promise<void> {
    const targetUrl = req.query['url'];
    if (typeof targetUrl !== 'string' || targetUrl === '') {
      res.status(400).json({ error: 'Missing url parameter' } satisfies ErrorResponse);
      return;
    }
    if (!isHostAllowed(targetUrl)) {
      res.status(403).json({ error: 'Host not allowed' } satisfies ErrorResponse);
      return;
    }
    try {
      const key = cacheKey(targetUrl, '');
      const ttl = ttlForUrl(targetUrl);
      const cached = await getCached(key, ttl);
      if (cached !== null) {
        res.set('X-Cache', 'HIT');
        res.json(cached);
        return;
      }
      const bridged = await viaSongbird('http.get', targetUrl);
      if (bridged !== null && typeof bridged === 'object') {
        await setCache(key, bridged);
        res.set('X-Cache', 'MISS');
        res.set('X-Drawbridge', 'songbird');
        res.json(bridged);
        return;
      }
      const resp = await fetch(targetUrl, { headers: { 'User-Agent': USER_AGENT } });
      if (!resp.ok) {
        res
          .status(resp.status)
          .json({ error: `Upstream ${String(resp.status)}: ${resp.statusText}` } satisfies ErrorResponse);
        return;
      }
      const ct = resp.headers.get('content-type') ?? '';
      if (!ct.includes('json') && !ct.includes('geojson')) {
        res.status(502).json({ error: `Upstream returned non-JSON content-type: ${ct}` } satisfies ErrorResponse);
        return;
      }
      const data: unknown = await resp.json();
      await setCache(key, data);
      res.set('X-Cache', 'MISS');
      res.set('X-Drawbridge', 'express');
      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      res.status(502).json({ error: 'Proxy request failed', detail: message } satisfies ErrorResponse);
    }
  }

  async function handleProxyPost(req: Request, res: Response): Promise<void> {
    const targetUrl = req.query['url'];
    if (typeof targetUrl !== 'string' || targetUrl === '') {
      res.status(400).json({ error: 'Missing url parameter' } satisfies ErrorResponse);
      return;
    }
    if (!isHostAllowed(targetUrl)) {
      res.status(403).json({ error: 'Host not allowed' } satisfies ErrorResponse);
      return;
    }
    try {
      const body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
      const key = cacheKey(targetUrl, body);
      const ttl = ttlForUrl(targetUrl);
      const cached = await getCached(key, ttl);
      if (cached !== null) {
        res.set('X-Cache', 'HIT');
        res.json(cached);
        return;
      }
      const bridged = await viaSongbird('http.post', targetUrl, body);
      if (bridged !== null && typeof bridged === 'object') {
        await setCache(key, bridged);
        res.set('X-Cache', 'MISS');
        res.set('X-Drawbridge', 'songbird');
        res.json(bridged);
        return;
      }
      const resp = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': USER_AGENT,
        },
        body,
      });
      if (!resp.ok) {
        res
          .status(resp.status)
          .json({ error: `Upstream ${String(resp.status)}: ${resp.statusText}` } satisfies ErrorResponse);
        return;
      }
      const ct = resp.headers.get('content-type') ?? '';
      if (!ct.includes('json') && !ct.includes('geojson')) {
        res.status(502).json({ error: `Upstream returned non-JSON content-type: ${ct}` } satisfies ErrorResponse);
        return;
      }
      const data: unknown = await resp.json();
      await setCache(key, data);
      res.set('X-Cache', 'MISS');
      res.set('X-Drawbridge', 'express');
      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      res.status(502).json({ error: 'Proxy request failed', detail: message } satisfies ErrorResponse);
    }
  }

  app.get(PROXY_PATH, handleProxyGet);
  app.post(PROXY_PATH, handleProxyPost);

  app.delete(CACHE_PATH, async (_req: Request, res: Response) => {
    try {
      const files = await readdir(cacheDir);
      await Promise.all(files.map((f) => unlink(join(cacheDir, f))));
      res.json({ cleared: files.length } satisfies CacheClearResponse);
    } catch {
      res.status(500).json({ error: 'Failed to clear cache' } satisfies ErrorResponse);
    }
  });
}
