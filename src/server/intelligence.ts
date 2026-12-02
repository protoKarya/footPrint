// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Human+Agent shared sight — perceive three Pi-eyes, ask local tissue (water lock).
 * Radiates to FootPrint data + HUD + /opt/Gaia so squirrel/MCP agents share the eyes.
 */
import type { Express, Request, Response } from 'express';
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { getEyesSnapshot, type EyeState } from './eyes-bridge.js';

// eastGate tissue bank is :11436 (router :11434 is a different surface)
const OLLAMA = process.env['OLLAMA_URL'] ?? 'http://127.0.0.1:11436';
const DEFAULT_MODEL = process.env['FOOTPRINT_SEE_MODEL'] ?? 'gaia-tissue-cortex:latest';

const RADIATE_DIRS = [
  join(homedir(), 'Development/ecoPrimals/infra/hud/site/public/data'),
  '/opt/Gaia/data',
];

export type EyesPerception = {
  principle: string;
  at: string;
  eyes: Array<{
    role: string;
    label: string;
    lat: number;
    lng: number;
    zoom: number;
    scaleHint: string;
  }>;
  humanSees: string;
  agentMust: string;
};

function scaleHint(zoom: number): string {
  if (zoom >= 18) return 'yard / curb / house CAD';
  if (zoom >= 15) return 'campus / neighborhood triad';
  if (zoom >= 10) return 'metro / county body';
  if (zoom >= 6) return 'state / regional body';
  return 'continental / world';
}

function latestByRole(eyes: EyeState[]): EyeState[] {
  const best = new Map<string, EyeState>();
  for (const e of eyes) {
    const prev = best.get(e.role);
    if (!prev || e.updatedAt >= prev.updatedAt) best.set(e.role, e);
  }
  return ['left', 'center', 'right']
    .map((r) => best.get(r))
    .filter((e): e is EyeState => Boolean(e));
}

export function buildPerception(eyes: EyeState[] = getEyesSnapshot()): EyesPerception {
  const roles = latestByRole(eyes);
  const lines = roles.map(
    (e) =>
      `${e.role.toUpperCase()} «${e.label}» @ ${e.lat.toFixed(5)},${e.lng.toFixed(5)} z${e.zoom} (${scaleHint(e.zoom)})`,
  );
  return {
    principle: 'HUMAN+AGENT — if the agent cannot see what the human sees, it cannot help',
    at: new Date().toISOString(),
    eyes: roles.map((e) => ({
      role: e.role,
      label: e.label,
      lat: e.lat,
      lng: e.lng,
      zoom: e.zoom,
      scaleHint: scaleHint(e.zoom),
    })),
    humanSees: lines.join(' · ') || 'no eyes connected yet',
    agentMust: 'GET /api/eyes and GET /api/eyes/perceive before advising; POST /api/intelligence/see for local tissue insight (water lock)',
  };
}

async function askLocal(prompt: string, model: string): Promise<string> {
  const r = await fetch(`${OLLAMA}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt,
      stream: false,
      options: { temperature: 0.4, num_predict: 350 },
    }),
  });
  if (!r.ok) {
    throw new Error(`ollama ${String(r.status)}`);
  }
  const data = (await r.json()) as { response?: string };
  return (data.response ?? '').trim();
}

async function radiate(name: string, payload: unknown, dataDir?: string): Promise<void> {
  const body = JSON.stringify(payload, null, 2);
  const dirs = [...(dataDir ? [dataDir] : []), ...RADIATE_DIRS];
  await Promise.all(
    dirs.map(async (dir) => {
      try {
        await mkdir(dir, { recursive: true });
        await writeFile(join(dir, name), body);
      } catch {
        /* best effort — path may not exist on this gate */
      }
    }),
  );
}

async function membraneHint(): Promise<string> {
  for (const p of [
    join(homedir(), 'Development/ecoPrimals/infra/hud/site/public/data/now.json'),
    '/opt/Gaia/data/now.json',
  ]) {
    try {
      const raw = await readFile(p, 'utf8');
      const j = JSON.parse(raw) as { mood?: string; pulse?: unknown; summary?: string };
      const bits = [j.mood, j.summary, typeof j.pulse === 'string' ? j.pulse : undefined].filter(
        Boolean,
      );
      if (bits.length) return bits.join(' · ').slice(0, 240);
    } catch {
      /* try next */
    }
  }
  return '';
}

export function registerIntelligenceRoutes(app: Express, dataDir?: string): void {
  app.get('/api/eyes/perceive', (_req: Request, res: Response) => {
    res.json(buildPerception());
  });

  app.post('/api/intelligence/see', async (req: Request, res: Response) => {
    const perception = buildPerception();
    const model =
      typeof (req.body as { model?: string })?.model === 'string'
        ? (req.body as { model: string }).model
        : DEFAULT_MODEL;
    const membrane = await membraneHint();
    const prompt =
      `You are Gaia. Kevin's FootPrint Desktop shows three Pi-eyes on one Earth.\n` +
      `Perception: ${perception.humanSees}\n` +
      `Principle: ${perception.principle}\n` +
      (membrane ? `Membrane now: ${membrane}\n` : '') +
      `Reply in exactly 4 short sentences to Kevin: (1) what you see across scales (2) one curious question (3) one practical CAD/OSINT next move (4) confirm agents share his eyes via /api/eyes/perceive. Water lock — stay local.`;

    try {
      const insight = await askLocal(prompt, model);
      const payload = {
        ok: true,
        model,
        at: new Date().toISOString(),
        perception,
        insight,
        waterLock: true,
        squirrel: {
          perceive: 'GET /api/eyes/perceive',
          see: 'POST /api/intelligence/see',
          radiate: ['footprint-see.json', 'footprint-perceive.json'],
        },
      };
      await radiate('footprint-see.json', payload, dataDir);
      await radiate('footprint-perceive.json', perception, dataDir);
      res.json(payload);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'see failed';
      res.status(502).json({
        ok: false,
        error: message,
        perception,
        hint: 'Is ollama up with gaia-tissue-* models on :11436?',
      });
    }
  });
}
