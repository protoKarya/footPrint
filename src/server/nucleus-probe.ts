// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Multi-primal NUCLEUS dogfood — health.liveness across composition socks.
 * FootPrint is a protist; this plate proves which primals answer on eastGate.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createConnection } from 'node:net';
import { NeuralApiClient } from '../neural-api.js';

const PROBE_TIMEOUT_MS = 1_200;

/** Primals that speak clear JSON-RPC on UDS without riboCipher prefix. */
const CLEAR_JSONRPC = new Set([
  'nestgate',
  'songbird',
  'petaltongue',
  'loamspine',
  'rhizocrypt',
  'barracuda',
  'coralreef',
  'bingocube',
  'beardog',
  'skunkbat',
  'squirrel',
  'swarmvine',
]);

const COMPOSITION_PRIMALS = [
  'nestgate',
  'songbird',
  'petaltongue',
  'sweetgrass',
  'loamspine',
  'rhizocrypt',
  'barracuda',
  'coralreef',
  'bingocube',
  'beardog',
  'skunkbat',
  'squirrel',
  'toadstool',
  'swarmvine',
  'sourdough',
  'dromedary',
] as const;

export type PrimalProbeStatus = {
  readonly primal: string;
  readonly sock: boolean;
  readonly path: string;
  readonly alive: boolean;
  readonly detail: unknown;
};

export type NucleusProbeReport = {
  readonly biomeOsDir: string;
  readonly probedAt: string;
  readonly alive: number;
  readonly missing: number;
  readonly errors: number;
  readonly primals: PrimalProbeStatus[];
  readonly nestgateFootprint: unknown;
  readonly songbirdDrawbridge: unknown;
  readonly note: string;
};

function biomeOsDir(): string {
  const xdg = process.env['XDG_RUNTIME_DIR'];
  if (xdg) {
    const d = join(xdg, 'biomeos');
    if (existsSync(d)) return d;
  }
  return '/run/user/1000/biomeos';
}

function sockPath(dir: string, name: string): string {
  return join(dir, `${name}.sock`);
}

function clientFor(path: string, primal?: string): NeuralApiClient {
  const clear = primal != null && CLEAR_JSONRPC.has(primal);
  return new NeuralApiClient({
    transport: 'uds',
    socketPath: path,
    timeoutMs: PROBE_TIMEOUT_MS,
    riboCipher: !clear,
  });
}

function isAliveDetail(detail: unknown): boolean {
  return (
    detail != null &&
    typeof detail === 'object' &&
    (('status' in detail && (detail as { status?: string }).status === 'alive') ||
      ('alive' in detail && Boolean((detail as { alive?: boolean }).alive)))
  );
}

/** swarmVine G65: negotiate PROTOCOLS: jsonrpc then health.liveness. */
async function probeSwarmvineG65(path: string): Promise<PrimalProbeStatus> {
  return new Promise((resolve) => {
    const socket = createConnection(path);
    let buf = '';
    let phase: 'neg' | 'rpc' = 'neg';
    const timer = setTimeout(() => {
      socket.destroy();
      resolve({
        primal: 'swarmvine',
        sock: true,
        path,
        alive: false,
        detail: { error: 'G65 negotiate timeout' },
      });
    }, PROBE_TIMEOUT_MS);

    socket.on('connect', () => {
      socket.write('PROTOCOLS: jsonrpc\n');
    });
    socket.on('data', (chunk: Buffer) => {
      buf += chunk.toString('utf8');
      if (phase === 'neg') {
        if (!buf.includes('\n')) return;
        buf = '';
        phase = 'rpc';
        socket.write(
          `${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'health.liveness', params: {} })}\n`,
        );
        return;
      }
      const nl = buf.indexOf('\n');
      if (nl < 0) return;
      clearTimeout(timer);
      try {
        const msg = JSON.parse(buf.slice(0, nl)) as { result?: unknown; error?: unknown };
        const detail = msg.result ?? msg.error ?? msg;
        resolve({
          primal: 'swarmvine',
          sock: true,
          path,
          alive: isAliveDetail(detail) || msg.result != null,
          detail,
        });
      } catch (e) {
        resolve({
          primal: 'swarmvine',
          sock: true,
          path,
          alive: false,
          detail: { error: e instanceof Error ? e.message : String(e) },
        });
      }
      socket.destroy();
    });
    socket.on('error', (e: Error) => {
      clearTimeout(timer);
      resolve({
        primal: 'swarmvine',
        sock: true,
        path,
        alive: false,
        detail: { error: e.message },
      });
    });
  });
}

async function probeOne(dir: string, name: string): Promise<PrimalProbeStatus> {
  const path = sockPath(dir, name);
  if (!existsSync(path)) {
    return { primal: name, sock: false, path, alive: false, detail: null };
  }
  if (name === 'swarmvine') {
    return probeSwarmvineG65(path);
  }
  const client = clientFor(path, name);
  try {
    const detail = await client.call('health.liveness', {});
    return {
      primal: name,
      sock: true,
      path,
      alive: isAliveDetail(detail) || detail != null,
      detail,
    };
  } catch (e) {
    return {
      primal: name,
      sock: true,
      path,
      alive: false,
      detail: { error: e instanceof Error ? e.message : String(e) },
    };
  }
}

async function probeFootprint(dir: string): Promise<unknown> {
  const path = sockPath(dir, 'nestgate');
  if (!existsSync(path)) return { error: 'nestgate.sock missing' };
  try {
    return await clientFor(path, 'nestgate').call('footprint.list', {});
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

/** songBird drawbridge sniff — capabilities + plain-HTTP get (HTTPS TLS still peeling). */
async function probeDrawbridge(dir: string): Promise<unknown> {
  const path = sockPath(dir, 'songbird');
  if (!existsSync(path)) return { error: 'songbird.sock missing' };
  const client = clientFor(path, 'songbird');
  try {
    const live = await client.call<{ status?: string }>('health.liveness', {});
    let caps: unknown = null;
    try {
      caps = await client.call('capabilities.list', {});
    } catch (e) {
      caps = { error: e instanceof Error ? e.message : String(e) };
    }
    let httpGet: unknown = null;
    try {
      httpGet = await client.call('http.get', { url: 'http://127.0.0.1:8080/' });
    } catch (e) {
      httpGet = { error: e instanceof Error ? e.message : String(e) };
    }
    let httpsGet: unknown = null;
    try {
      httpsGet = await client.call('http.get', { url: 'https://example.com/' });
    } catch (e) {
      httpsGet = { error: e instanceof Error ? e.message : String(e) };
    }
    const httpsOk =
      httpsGet != null &&
      typeof httpsGet === 'object' &&
      !('error' in (httpsGet as object) && (httpsGet as { error?: unknown }).error);
    return {
      live,
      caps,
      httpGet,
      httpsGet: httpsOk ? { ok: true } : httpsGet,
      note: httpsOk
        ? 'drawbridge http.get OK · HTTPS OK · Express /ext prefers songBird'
        : 'drawbridge HTTP OK · HTTPS peeling · Express fallback',
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

export async function probeNucleusPrimals(): Promise<NucleusProbeReport> {
  const dir = biomeOsDir();
  const primals = await Promise.all(COMPOSITION_PRIMALS.map((name) => probeOne(dir, name)));
  const [nestgateFootprint, songbirdDrawbridge] = await Promise.all([
    probeFootprint(dir),
    probeDrawbridge(dir),
  ]);
  const alive = primals.filter((p) => p.alive).length;
  const missing = primals.filter((p) => !p.sock).length;
  const errors = primals.filter((p) => p.sock && !p.alive).length;
  return {
    biomeOsDir: dir,
    probedAt: new Date().toISOString(),
    alive,
    missing,
    errors,
    primals,
    nestgateFootprint,
    songbirdDrawbridge,
    note: `${String(alive)} alive · ${String(missing)} no-sock · ${String(errors)} sock-error`,
  };
}

export { COMPOSITION_PRIMALS, biomeOsDir };
