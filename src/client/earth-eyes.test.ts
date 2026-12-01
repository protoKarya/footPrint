// SPDX-License-Identifier: AGPL-3.0-or-later
/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { _earthEyesDefaults } from './earth-eyes.js';

describe('earth-eyes defaults', () => {
  it('opens three different spots', () => {
    const { left, center, right } = _earthEyesDefaults;
    expect(left.lat).not.toBe(center.lat);
    expect(center.zoom).not.toBe(right.zoom);
    expect(left.zoom).toBeGreaterThan(right.zoom);
  });
});
