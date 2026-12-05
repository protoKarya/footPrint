// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * CAS routes — nestGate Neural API first, HTTP NESTGATE_URL fallback.
 * Peel Express toward pure nestGate storage.store / footprint.*.
 */
import type { Express, Request, Response } from 'express';
import type { ErrorResponse } from '../types/project.js';
import { CAS_PATH, CAS_FAMILY } from '../constants.js';
import {
  createNeuralApiClient,
  isNeuralApiUnavailable,
  NeuralApiRpcError,
  type NeuralApiClient,
} from '../neural-api.js';

type CasRoute =
  | { readonly type: 'health' }
  | { readonly type: 'put'; readonly family: string; readonly data: unknown }
  | { readonly type: 'get'; readonly family: string; readonly hash: string }
  | { readonly type: 'list'; readonly family: string };

function parseCasRoute(req: Request): CasRoute | null {
  const subPath = req.path.replace(new RegExp(`^${CAS_PATH}/?`), '');

  if (subPath === 'health' && req.method === 'GET') {
    return { type: 'health' };
  }

  if (subPath === 'store' && req.method === 'PUT') {
    const family = req.get('X-CAS-Family') ?? CAS_FAMILY;
    return { type: 'put', family, data: req.body };
  }

  const fetchMatch = /^fetch\/([a-f0-9]{64})$/.exec(subPath);
  if (fetchMatch && req.method === 'GET') {
    const family = req.get('X-CAS-Family') ?? CAS_FAMILY;
    return { type: 'get', family, hash: fetchMatch[1] ?? '' };
  }

  const indexMatch = /^index\/(.+)$/.exec(subPath);
  if (indexMatch && req.method === 'GET') {
    return { type: 'list', family: decodeURIComponent(indexMatch[1] ?? '') };
  }

  const segments = subPath.split('/').filter((segment) => segment.length > 0);
  if (segments.length === 1 && req.method === 'GET') {
    return { type: 'list', family: decodeURIComponent(segments[0] ?? '') };
  }

  if (segments.length === 2) {
    const family = decodeURIComponent(segments[0] ?? '');
    const hashOrKey = decodeURIComponent(segments[1] ?? '');
    if (req.method === 'GET') {
      return { type: 'get', family, hash: hashOrKey };
    }
    if (req.method === 'PUT') {
      return { type: 'put', family, data: req.body };
    }
  }

  return null;
}

async function handleCasViaNeuralApi(
  neuralApi: NeuralApiClient,
  req: Request,
  res: Response,
): Promise<boolean> {
  const route = parseCasRoute(req);
  if (!route) return false;

  try {
    switch (route.type) {
      case 'health': {
        const result = await neuralApi.healthCheck();
        res.status(200).json(result ?? { status: 'ok' });
        return true;
      }
      case 'put': {
        const jsonData = JSON.stringify(route.data);
        const content_base64 = Buffer.from(jsonData, 'utf8').toString('base64');
        const result = await neuralApi.contentPut({
          family: route.family,
          content_base64,
        });
        res.status(200).json({
          hash: result.hash,
          size: result.size,
          stored: result.stored,
        });
        return true;
      }
      case 'get': {
        const result = await neuralApi.contentGet({
          family: route.family,
          hash: route.hash,
        });
        const decoded = Buffer.from(result.data, 'base64').toString('utf8');
        try {
          res.status(200).json(JSON.parse(decoded));
        } catch {
          res.status(200).send(decoded);
        }
        return true;
      }
      case 'list': {
        const result = await neuralApi.contentList({ family: route.family });
        res.status(200).json(result);
        return true;
      }
    }
  } catch (err: unknown) {
    if (isNeuralApiUnavailable(err)) return false;
    if (err instanceof NeuralApiRpcError) {
      res.status(502).json({ error: 'CAS Neural API error', detail: err.message } satisfies ErrorResponse);
      return true;
    }
    const message = err instanceof Error ? err.message : 'Unknown error';
    res.status(502).json({ error: 'CAS Neural API failed', detail: message } satisfies ErrorResponse);
    return true;
  }
}

async function handleCasViaHttp(nestgateUrl: string, req: Request, res: Response): Promise<void> {
  const casPath = req.path.replace(CAS_PATH, '/cas');
  const upstream = `${nestgateUrl}${casPath}`;

  const headers: Record<string, string> = { 'Content-Type': req.get('Content-Type') ?? 'application/json' };
  const casFamily = req.get('X-CAS-Family');
  const casName = req.get('X-CAS-Name');
  if (casFamily) headers['X-CAS-Family'] = casFamily;
  if (casName) headers['X-CAS-Name'] = casName;

  const fetchOpts: RequestInit = { method: req.method, headers };
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    fetchOpts.body = JSON.stringify(req.body);
  }

  const resp = await fetch(upstream, fetchOpts);
  const ct = resp.headers.get('content-type') ?? '';
  if (ct.includes('json')) {
    const data: unknown = await resp.json();
    res.status(resp.status).json(data);
  } else {
    const text = await resp.text();
    res.status(resp.status).type('text/plain').send(text);
  }
}

export function registerCasRoutes(app: Express, nestgateUrl = process.env['NESTGATE_URL'] ?? ''): NeuralApiClient {
  const neuralApi = createNeuralApiClient();

  // Specific dogfood routes BEFORE the CAS catch-all
  app.get(`${CAS_PATH}/footprint/ping`, async (_req: Request, res: Response) => {
    try {
      const live = await neuralApi.call<{ status?: string; primal?: string }>('health.liveness', {});
      let list: unknown = null;
      try {
        list = await neuralApi.call('footprint.list', {});
      } catch (e) {
        list = { error: e instanceof Error ? e.message : String(e) };
      }
      res.json({
        nestgate: live,
        footprint_list: list,
        note: 'nestGate alive — footprint.* is the NUCLEUS project surface',
      });
    } catch (err: unknown) {
      res.status(503).json({
        error: 'nestGate unreachable',
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  });

  app.get(`${CAS_PATH}/nucleus/dogfood`, async (_req: Request, res: Response) => {
    try {
      const { probeNucleusPrimals } = await import('./nucleus-probe.js');
      const report = await probeNucleusPrimals();
      res.json(report);
    } catch (err: unknown) {
      res.status(500).json({
        error: 'nucleus dogfood failed',
        detail: err instanceof Error ? err.message : String(err),
      } satisfies ErrorResponse);
    }
  });

  app.all(`${CAS_PATH}/{*path}`, async (req: Request, res: Response) => {
    const handledByNeural = await handleCasViaNeuralApi(neuralApi, req, res);
    if (handledByNeural) return;

    if (!nestgateUrl) {
      res.status(503).json({
        error: 'CAS not configured (Neural API unavailable and NESTGATE_URL not set)',
      } satisfies ErrorResponse);
      return;
    }

    try {
      await handleCasViaHttp(nestgateUrl, req, res);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      res.status(502).json({ error: 'CAS proxy failed', detail: message } satisfies ErrorResponse);
    }
  });

  return neuralApi;
}
