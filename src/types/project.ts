// SPDX-License-Identifier: AGPL-3.0-or-later
import type { SerializedLayers } from './layer.js';

/** Embedded Gaia paint-lock (optional on Southgate projects). */
export interface RealitySeedBlock {
  readonly cornerBR?: { readonly lat: number; readonly lon: number; readonly place?: string };
  readonly meters?: { readonly w: number; readonly h: number };
  readonly colorLock?: Readonly<
    Record<
      string,
      {
        readonly place: string;
        readonly role?: string;
        readonly lat: number;
        readonly lon: number;
        readonly osm_way?: number;
      }
    >
  >;
  readonly principle?: string;
}

export interface ProjectFile {
  readonly name: string;
  readonly savedAt: string;
  readonly layers: SerializedLayers;
  readonly realitySeed?: RealitySeedBlock;
  readonly canonical?: string;
  readonly notes?: string;
  readonly center?: readonly [number, number];
  readonly zoom?: number;
}

export interface SaveResponse {
  readonly saved: string;
  readonly nestgate?: unknown;
}

export interface DeleteResponse {
  readonly deleted: string;
}

export interface ErrorResponse {
  readonly error: string;
  readonly detail?: string;
}
