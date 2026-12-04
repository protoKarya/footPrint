// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Globe trackball constants — BR lock + member floors.
 */
export type Member = 'mercator' | 'globe' | 'solar';
export type Mode = 'earth' | 'sky';

/** Zoom at/below which Mercator yields the stage to the globe. */
export const MERCATOR_FLOOR = 3;
export const HOME = { lat: 42.68860425, lon: -84.5432722 } as const; // BR lock · Lansing house
export const MAX_ARCS = 420;

export function baseCornerSize(): number {
  if (typeof location === 'undefined') return 148;
  const q = new URLSearchParams(location.search);
  return q.get('earth') === '1' || q.get('view') === 'global' ? 280 : 148;
}
