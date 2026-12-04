// SPDX-License-Identifier: AGPL-3.0-or-later
/** Globe trackball modules — math · land · celestial · compass · paint. */
export { HOME, MERCATOR_FLOOR, baseCornerSize } from './constants.js';
export type { Member, Mode } from './constants.js';
export * from './math.js';
export {
  LAND_FALLBACK,
  loadGlobeLand,
  loadTriWeb,
  mirrorRingAcrossEquator,
  morphLandRing,
  ringMeanLat,
} from './land.js';
export { STARS, eclipticToRaDec, formatSkyYear, makeStarfield } from './celestial.js';
export { createGlobePainters } from './paint.js';
export type { GlobePaintBag } from './paint-types.js';
