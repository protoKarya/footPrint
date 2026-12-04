// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Globe paint factory — solar / earth / sky.
 */
import { drawEarth } from './paint-earth.js';
import { drawSky } from './paint-sky.js';
import { drawSolar } from './paint-solar.js';
import type { GlobePaintBag } from './paint-types.js';

export type { GlobePaintBag } from './paint-types.js';

export function createGlobePainters(g: GlobePaintBag) {
  return {
    drawSolar: () => drawSolar(g),
    drawEarth: (lon0: number, lat0: number, zoom: number) => drawEarth(g, lon0, lat0, zoom),
    drawSky: (lat0: number, lon0: number) => drawSky(g, lat0, lon0),
  };
}
