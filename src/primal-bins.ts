// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Peel map — Express/TS shell → Rust primal bins (plasmidBin).
 * RustScript evidence: branded ids + Result discovery; runtime truth is .rs UniBin.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Result } from '@protokarya/rustscript';
import { Ok, Err } from '@protokarya/rustscript';

export type PrimalBinName =
  | 'nestgate'
  | 'songbird'
  | 'petaltongue'
  | 'petaltongue-spa'
  | 'sweetgrass'
  | 'loamspine'
  | 'rhizocrypt'
  | 'barracuda'
  | 'coralreef'
  | 'bingocube'
  | 'beardog'
  | 'skunkbat'
  | 'squirrel'
  | 'toadstool'
  | 'swarmvine'
  | 'sourdough'
  | 'biomeos';

/** Express / protist surface → absorbing Rust primal. */
export const EXPRESS_PEEL: Readonly<Record<string, PrimalBinName>> = {
  '/api/cas': 'nestgate',
  '/api/projects': 'nestgate',
  '/ext': 'songbird',
  spa: 'petaltongue',
  render: 'petaltongue',
  provenance: 'sweetgrass',
  gossip: 'swarmvine',
  crypto: 'beardog',
  agents: 'squirrel',
} as const;

const DEFAULT_PLASMID =
  process.env['ECOPRIMALS_ROOT'] != null
    ? join(process.env['ECOPRIMALS_ROOT'], 'infra/plasmidBin/primals/x86_64-unknown-linux-musl')
    : join(
        process.env['HOME'] ?? '/home/eastgate',
        'Development/ecoPrimals/infra/plasmidBin/primals/x86_64-unknown-linux-musl',
      );

export function plasmidBinDir(): string {
  return process.env['MEMBRANE_TARGET_DIR'] ?? DEFAULT_PLASMID;
}

/** Resolve a compiled UniBin path — Err if missing (honest, no panic). */
export function resolvePrimalBin(name: PrimalBinName): Result<string, string> {
  const path = join(plasmidBinDir(), name);
  if (existsSync(path)) return Ok(path);
  return Err(`primal bin missing: ${path}`);
}

export function listPresentPrimalBins(): readonly PrimalBinName[] {
  const names: PrimalBinName[] = [
    'nestgate',
    'songbird',
    'petaltongue',
    'petaltongue-spa',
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
    'biomeos',
  ];
  return names.filter((n) => existsSync(join(plasmidBinDir(), n)));
}
