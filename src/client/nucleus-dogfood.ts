// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Dogfood NUCLEUS — probe petalTongue + nestGate + composition plate.
 * FootPrint is a protist; petalTongue is the render primal.
 */
import { CAS_PATH } from '../constants.js';
import { HOME } from './globe/constants.js';
import { isPetalTongueConnected, rpcCall, rpcNotify } from './petal-tongue.js';

export type NucleusDogfoodReport = {
  petalConnected: boolean;
  petalAlive: boolean | null;
  scenePushed: boolean;
  casOk: boolean | null;
  nestgateFootprint: unknown;
  nucleusPlate: unknown;
  capabilities: string[] | null;
  note: string;
  serveHint: string;
};

/** Compass / pole / sun scene — NUCLEUS grammar for petalTongue. */
export function footprintCompassScene(skyYear = new Date().getFullYear()) {
  return {
    id: 'footprint-compass',
    kind: 'compass',
    title: 'FootPrint · N/S poles · ☉ finds E/W',
    epochYear: skyYear,
    observer: { lat: HOME.lat, lon: HOME.lon, name: 'Lansing BR' },
    nodes: [
      { id: 'pole-n', role: 'pole', cardinal: 'N', lat: 90, lon: 0 },
      { id: 'pole-s', role: 'pole', cardinal: 'S', lat: -90, lon: 0 },
      { id: 'polaris', role: 'star', name: 'Polaris', raDeg: 37.9546, decDeg: 89.2642 },
      { id: 'sun', role: 'sun', symbol: '☉' },
      { id: 'home', role: 'observer', lat: HOME.lat, lon: HOME.lon },
      { id: 'equator', role: 'split', name: 'equator mirror hinge' },
    ],
    edges: [
      { from: 'pole-n', to: 'pole-s', kind: 'axis' },
      { from: 'home', to: 'pole-n', kind: 'bearing', label: 'NORTH' },
      { from: 'sun', to: 'home', kind: 'azimuth', label: 'find E/W' },
    ],
    law: 'N/S are JUST poles · equator splits · compass rides globe rotation · ☉ → E/W',
  };
}

/** Best-effort live check + scene push — never throws into the map boot path. */
export async function probeNucleusRender(
  skyYear = new Date().getFullYear(),
): Promise<NucleusDogfoodReport> {
  const serveHint =
    'petaltongue web --bind 127.0.0.1:8096 --docroot protists/footPrint/dist/client --spa';
  const petalConnected = isPetalTongueConnected();
  let casOk: boolean | null = null;
  let nestgateFootprint: unknown = null;
  let nucleusPlate: unknown = null;
  try {
    const ch = await fetch(`${CAS_PATH}/health`, { cache: 'no-store' });
    casOk = ch.ok;
  } catch {
    casOk = false;
  }
  try {
    const fp = await fetch(`${CAS_PATH}/footprint/ping`, { cache: 'no-store' });
    if (fp.ok) nestgateFootprint = await fp.json();
  } catch {
    nestgateFootprint = null;
  }
  try {
    const plate = await fetch(`${CAS_PATH}/nucleus/dogfood`, { cache: 'no-store' });
    if (plate.ok) nucleusPlate = await plate.json();
  } catch {
    nucleusPlate = null;
  }

  const plateNote =
    nucleusPlate && typeof nucleusPlate === 'object' && 'note' in nucleusPlate
      ? String((nucleusPlate as { note?: string }).note ?? '')
      : '';

  if (!petalConnected) {
    return {
      petalConnected: false,
      petalAlive: null,
      scenePushed: false,
      casOk,
      nestgateFootprint,
      nucleusPlate,
      capabilities: null,
      note: [
        casOk ? 'CAS↑' : 'CAS↓',
        nestgateFootprint ? 'footprint.ping↑' : 'footprint.ping↓',
        plateNote || 'plate?',
        'petalTongue WS down',
      ].join(' · '),
      serveHint,
    };
  }
  try {
    const live = await rpcCall<{ status?: string }>('health.liveness');
    const caps = await rpcCall<{ capabilities?: string[] }>('capabilities.list').catch(() => null);
    const scene = footprintCompassScene(skyYear);
    let scenePushed = false;
    try {
      await rpcCall('visualization.render.scene', { scene, format: 'json' });
      scenePushed = true;
    } catch {
      rpcNotify('visualization.render.scene', { scene, format: 'json' });
      scenePushed = true;
    }
    return {
      petalConnected: true,
      petalAlive: (live?.status ?? '') === 'alive' || live != null,
      scenePushed,
      casOk,
      nestgateFootprint,
      nucleusPlate,
      capabilities: caps?.capabilities ?? null,
      note: [
        scenePushed ? 'petalTongue scene↑' : 'petalTongue',
        casOk ? 'CAS↑' : 'CAS↓',
        nestgateFootprint ? 'nestGate footprint.ping↑' : 'footprint.ping↓',
        plateNote || 'plate?',
      ].join(' · '),
      serveHint,
    };
  } catch (e) {
    return {
      petalConnected: true,
      petalAlive: false,
      scenePushed: false,
      casOk,
      nestgateFootprint,
      nucleusPlate,
      capabilities: null,
      note: `petalTongue RPC failed: ${e instanceof Error ? e.message : String(e)}`,
      serveHint,
    };
  }
}
