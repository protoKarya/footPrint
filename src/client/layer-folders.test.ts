// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { folderForSource, sortFolders } from './layer-folders.js';

describe('layer-folders', () => {
  it('maps private ids to Private', () => {
    expect(folderForSource('lan-wire-radio', 'Local')).toBe('Private');
    expect(folderForSource('brain-triad-lan', 'Local')).toBe('Private');
    expect(folderForSource('house-inner-tri', 'Local')).toBe('Private');
  });

  it('maps osint-tri to OSINT', () => {
    expect(folderForSource('osint-tri', 'Global')).toBe('OSINT');
  });

  it('sorts folders in GE order', () => {
    expect(sortFolders(['Private', 'OSINT', 'Admin'])[0]).toBe('OSINT');
  });
});
