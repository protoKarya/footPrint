// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Arc, GlobeLandPlate, GlobePin, PlateSeam } from './land.js';

export type GlobePaintBag = {
  ctx: CanvasRenderingContext2D | null;
  canvas: HTMLCanvasElement;
  dust: { x: number; y: number; s: number }[];
  skyYear: number;
  lookAlt: number;
  lookAz: number;
  whenMa: number;
  landPlate: GlobeLandPlate | null;
  arcs: Arc[];
  pins: GlobePin[];
  /** Lithosphere plate seams on the single outer globe */
  plateSeams: PlateSeam[];
};
