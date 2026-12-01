// SPDX-License-Identifier: AGPL-3.0-or-later
/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { isDesktopShell } from './desktop-bridge.js';

describe('desktop-bridge', () => {
  it('is inert in browser/jsdom (no footprintDesktop)', () => {
    expect(isDesktopShell()).toBe(false);
  });
});
