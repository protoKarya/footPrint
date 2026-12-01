// SPDX-License-Identifier: AGPL-3.0-or-later
/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { DEFAULT_OSINT_SOURCE_IDS, PRIVATE_SOURCE_IDS, isBrowserOnline } from './earth-chrome.js';

describe('earth-chrome defaults', () => {
  it('keeps private house layers out of the default OSINT pack', () => {
    for (const id of PRIVATE_SOURCE_IDS) {
      expect(DEFAULT_OSINT_SOURCE_IDS).not.toContain(id);
    }
  });

  it('includes core public triangulation + world plates', () => {
    expect(DEFAULT_OSINT_SOURCE_IDS).toContain('osint-tri');
    expect(DEFAULT_OSINT_SOURCE_IDS).toContain('world-cad');
    expect(DEFAULT_OSINT_SOURCE_IDS).toContain('unesco-heritage');
    expect(DEFAULT_OSINT_SOURCE_IDS).toContain('lansing-privacy-triad');
  });

  it('reports browser online flag', () => {
    expect(typeof isBrowserOnline()).toBe('boolean');
  });
});
