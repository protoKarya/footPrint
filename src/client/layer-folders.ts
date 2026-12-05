// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * GE-style folder mapping for data sources.
 */

export const FOLDER_ORDER = [
  'OSINT',
  'Admin',
  'Parks',
  'Michigan',
  'Local',
  'Global',
  'Transit',
  'Private',
  'Other',
] as const;

export type FolderName = (typeof FOLDER_ORDER)[number] | string;

const PRIVATE_IDS = new Set([
  'house-inner-tri',
  'house-beacon-rays',
  'lan-wire-radio',
  'brain-triad-lan',
  'live-signal-tri',
  'lan-illuminate',
  'lan1-inner-full',
  'lan1-mountains',
  'gate-body',
]);

const OSINT_IDS = new Set([
  'osint-tri',
  'outer-bounce-tri',
  'lansing-privacy-triad',
  'unesco-heritage',
  'world-cad',
  'water-flow',
  'depth-height',
  'body-knn',
  'au-golden',
  'earth-was-is-now',
  'website-atlas',
  'lithosphere-plates',
  'mercator-cad',
  'kenshi-atlas',
  'eurasia-deeptime',
  'larvae-er',
]);

/** Map a source id + category into a GE sidebar folder. */
export function folderForSource(id: string, category: string): FolderName {
  if (PRIVATE_IDS.has(id) || /private/i.test(category) || /private/i.test(id)) return 'Private';
  if (OSINT_IDS.has(id) || category === 'Global') {
    if (category === 'Admin') return 'Admin';
    if (category === 'Parks') return 'Parks';
    if (category === 'Michigan') return 'Michigan';
    if (category === 'Local') return 'Local';
    if (category === 'Transit') return 'Transit';
    return 'OSINT';
  }
  if (category === 'Admin') return 'Admin';
  if (category === 'Parks') return 'Parks';
  if (category === 'Michigan') return 'Michigan';
  if (category === 'Local') return 'Local';
  if (category === 'Transit') return 'Transit';
  if (category === 'Global') return 'OSINT';
  return category || 'Other';
}

export function sortFolders(names: string[]): string[] {
  const rank = new Map(FOLDER_ORDER.map((n, i) => [n, i]));
  return [...names].sort((a, b) => {
    const ra = rank.get(a as (typeof FOLDER_ORDER)[number]) ?? 100;
    const rb = rank.get(b as (typeof FOLDER_ORDER)[number]) ?? 100;
    if (ra !== rb) return ra - rb;
    return a.localeCompare(b);
  });
}

const COLLAPSE_KEY = 'footprint_folder_collapse_v1';

export function loadCollapsedFolders(): Set<string> {
  try {
    const raw = localStorage.getItem(COLLAPSE_KEY);
    if (!raw) return new Set(['Private']);
    const arr = JSON.parse(raw) as string[];
    return new Set(Array.isArray(arr) ? arr : ['Private']);
  } catch {
    return new Set(['Private']);
  }
}

export function saveCollapsedFolders(set: Set<string>): void {
  try {
    localStorage.setItem(COLLAPSE_KEY, JSON.stringify([...set]));
  } catch {
    /* ignore */
  }
}
