// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * FootPrint Express shell — thinned; CAS/projects/proxy live in server/*.
 * NUCLEUS target: petalTongue serves SPA · nestGate footprint.* · songBird drawbridge.
 */
import express from 'express';
import type { Request, Response } from 'express';
import type { Server } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import type { ErrorResponse } from './types/project.js';
import { parseCommandPayload } from './agent/protocol.js';
import {
  initAgentBridge,
  getShadowState,
  isBrowserConnected,
  sendCommand,
  sendAgentMessage,
  sendAgentAction,
  getUserMessages,
} from './agent/server-bridge.js';
import { initPetalBridge } from './petal-bridge.js';
import {
  JSON_BODY_LIMIT,
  SHUTDOWN_GRACE_MS,
  SERVER_PORT,
  AGENT_PATH,
  HEALTH_PATH,
  AGENT_BRIDGE_PATH,
  APP_VERSION,
} from './constants.js';
import { cspImgSrcHosts } from './core/manifest.js';
import { registerOfflinePackRoutes } from './server/offline-pack-routes.js';
import { initEyesBridge, registerEyesHttp } from './server/eyes-bridge.js';
import { registerIntelligenceRoutes } from './server/intelligence.js';
import { registerCasRoutes } from './server/cas-routes.js';
import { registerProjectRoutes } from './server/project-routes.js';
import { registerProxyRoutes } from './server/proxy-routes.js';
import { EXPRESS_PEEL, listPresentPrimalBins } from './primal-bins.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = join(__dirname, '..');
const CAS_HINT = '/api/cas';

export interface ServerOptions {
  readonly root?: string;
  readonly projectsDir?: string;
  readonly cacheDir?: string;
  readonly enableAgentBridge?: boolean;
}

export async function createApp(options: ServerOptions = {}): Promise<express.Application> {
  const root = options.root ?? DEFAULT_ROOT;
  const projectsDir = options.projectsDir ?? process.env['FOOTPRINT_PROJECTS_DIR'] ?? join(root, 'projects');
  const cacheDir = options.cacheDir ?? process.env['FOOTPRINT_CACHE_DIR'] ?? join(root, 'cache');

  const app = express();

  app.use(express.json({ limit: JSON_BODY_LIMIT }));
  app.use(express.text({ limit: JSON_BODY_LIMIT, type: 'text/plain' }));

  const skipCsp = process.env['SKIP_CSP'] === '1';
  app.use((_req: Request, res: Response, next: () => void) => {
    if (!skipCsp) {
      const imgSrc = ["'self'", 'data:', 'blob:', ...cspImgSrcHosts()].join(' ');
      res.setHeader(
        'Content-Security-Policy',
        [
          "default-src 'self'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline'",
          `img-src ${imgSrc}`,
          "connect-src 'self' ws: wss:",
          "font-src 'self'",
          "frame-src 'none'",
          "object-src 'none'",
          "frame-ancestors 'none'",
        ].join('; '),
      );
      res.setHeader('X-Frame-Options', 'DENY');
    } else {
      // Desktop: Electron may load file:// OR same-origin /earth-shell.
      // CSP '*' does NOT match file: — must list file: explicitly.
      res.setHeader(
        'Content-Security-Policy',
        "frame-ancestors 'self' file: null http://127.0.0.1:* http://localhost:* http://192.168.4.248:* *",
      );
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  const clientDir = join(root, 'dist', 'client');
  const publicDir = join(root, 'public');
  const desktopDir = join(root, 'desktop');

  // Same-origin Earth shell for the EXE (avoids file:// → iframe ERR_BLOCKED_BY_RESPONSE)
  const sendDesktopShell = async (name: string, res: Response): Promise<void> => {
    const path = join(desktopDir, name);
    if (!existsSync(path)) {
      res.status(404).type('text/plain').send(`missing ${name}`);
      return;
    }
    const html = await readFile(path, 'utf8');
    res.type('html').send(html);
  };
  app.get('/earth-shell', (_req, res) => {
    void sendDesktopShell('shell.html', res);
  });
  app.get('/earth-shell-tri', (_req, res) => {
    void sendDesktopShell('shell-tri.html', res);
  });

  app.use('/footprint', express.static(clientDir));
  app.use('/footprint', express.static(publicDir));
  app.use(express.static(publicDir));
  app.use(express.static(clientDir));

  await mkdir(projectsDir, { recursive: true });
  await mkdir(cacheDir, { recursive: true });

  const neuralApi = registerCasRoutes(app);
  registerProjectRoutes(app, projectsDir, neuralApi);
  registerProxyRoutes(app, cacheDir);

  app.get(`${AGENT_PATH}/status`, (_req: Request, res: Response) => {
    const state = getShadowState();
    res.json({
      connected: isBrowserConnected(),
      entityCount: state.length,
      timestamp: Date.now(),
    });
  });

  app.get(`${AGENT_PATH}/state`, (_req: Request, res: Response) => {
    res.json({
      entities: getShadowState(),
      connected: isBrowserConnected(),
      timestamp: Date.now(),
    });
  });

  app.post(`${AGENT_PATH}/command`, async (req: Request, res: Response) => {
    const payload = parseCommandPayload(req.body);
    if (!payload) {
      res
        .status(400)
        .json({ error: 'Invalid command payload — must include a known "action" field' } satisfies ErrorResponse);
      return;
    }

    const result = await sendCommand(payload);
    const eid =
      payload.action === 'remove-entity' || payload.action === 'update-component' || payload.action === 'move-geometry'
        ? payload.entityId
        : undefined;
    sendAgentAction(`Executed ${payload.action}`, eid);
    if (result.ok) {
      res.json(result);
    } else {
      res.status(result.error === 'No browser connected' ? 503 : 500).json(result);
    }
  });

  app.get(`${AGENT_PATH}/messages`, (req: Request, res: Response) => {
    const flush = req.query['flush'] !== 'false';
    res.json({ messages: getUserMessages(flush) });
  });

  app.post(`${AGENT_PATH}/messages`, (req: Request, res: Response) => {
    const body: unknown = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.status(400).json({ error: 'Missing "text" field' });
      return;
    }
    const text = (body as Record<string, unknown>)['text'];
    if (typeof text !== 'string' || text.length === 0) {
      res.status(400).json({ error: 'Missing "text" field' });
      return;
    }

    const delivered = sendAgentMessage(text);
    res.json({ delivered, timestamp: Date.now() });
  });

  app.get(HEALTH_PATH, (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      version: APP_VERSION,
      uptime: Math.floor(process.uptime()),
      agentConnected: isBrowserConnected(),
      timestamp: Date.now(),
      nucleus: {
        composition: 'footprint_composition',
        cas: `${CAS_HINT}/health`,
        footprintPing: `${CAS_HINT}/footprint/ping`,
        nucleusDogfood: `${CAS_HINT}/nucleus/dogfood`,
        petalSpa: 'http://127.0.0.1:8096/',
        expressPeel: EXPRESS_PEEL,
        primalBinsPresent: listPresentPrimalBins(),
        law: 'JS→TS/RustScript evidence · truth is .rs UniBin plasmidBin',
      },
    });
  });

  registerOfflinePackRoutes(app, cacheDir);
  registerEyesHttp(app);
  registerIntelligenceRoutes(app, join(root, 'data'));

  app.get('{*path}', (_req: Request, res: Response) => {
    res.sendFile(join(root, 'dist', 'client', 'index.html'), (err) => {
      if (err) res.sendFile(join(root, 'index.html'));
    });
  });

  return app;
}

export interface StartServerOptions extends ServerOptions {
  readonly port?: number;
}

export async function startServer(options: StartServerOptions = {}): Promise<Server> {
  const app = await createApp(options);
  const port = options.port ?? (Number(process.env['PORT']) || SERVER_PORT);
  const server = app.listen(port);

  if (options.enableAgentBridge !== false) {
    initAgentBridge(server);
  }
  initPetalBridge(server);
  initEyesBridge(server);

  console.log(`FootPrint server running at http://localhost:${String(port)}`);
  console.log(`  Agent WebSocket: ws://localhost:${String(port)}${AGENT_BRIDGE_PATH}`);
  console.log(`  Eyes WebSocket:  ws://localhost:${String(port)}/ws/eyes`);
  console.log(`  Agent REST API:  http://localhost:${String(port)}${AGENT_PATH}/`);
  console.log(`  Health check:    http://localhost:${String(port)}${HEALTH_PATH}`);
  console.log(`  nestGate CAS:    http://localhost:${String(port)}${CAS_HINT}/footprint/ping`);

  return server;
}

function isMainModule(): boolean {
  if (!process.argv[1]) return false;
  return import.meta.url === pathToFileURL(process.argv[1]).href;
}

if (isMainModule()) {
  const server = await startServer();

  function shutdown(): void {
    console.log('Shutting down…');
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => {
      process.exit(1);
    }, SHUTDOWN_GRACE_MS);
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
