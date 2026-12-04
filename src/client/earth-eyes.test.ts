// SPDX-License-Identifier: AGPL-3.0-or-later
/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { _earthEyesDefaults } from './earth-eyes.js';
import { HOUSE1_BR, LAN2_CROSS_TARGET, findNorthMarker } from '../shared/gate-eye-spots.js';

describe('earth-eyes RGB triad inside house', () => {
  it('R=Polaris SOUTH · G=eastGate EAST · B=biomeGate WEST with different pane rotations', () => {
    const { left, center, right } = _earthEyesDefaults;
    expect(left.rgb).toBe('R');
    expect(left.cardinal).toBe('S');
    expect(left.viewRotationDeg).toBe(180);
    expect(left.gate).toContain('POLARIS');
    expect(center.rgb).toBe('G');
    expect(center.cardinal).toBe('E');
    expect(center.viewRotationDeg).toBe(-90);
    expect(center.gate).toBe('eastGate');
    expect(right.rgb).toBe('B');
    expect(right.cardinal).toBe('W');
    expect(right.viewRotationDeg).toBe(90);
    expect(right.gate).toBe('biomeGate');
  });

  it('seats sit inside house around BR (not yard-north surface-null)', () => {
    const { left, center, right } = _earthEyesDefaults;
    for (const e of [left, center, right]) {
      expect(Math.abs(e.lat - HOUSE1_BR.lat)).toBeLessThan(0.00005);
      expect(Math.abs(e.lng - HOUSE1_BR.lng)).toBeLessThan(0.00005);
    }
    // Polaris SOUTH is south of BR
    expect(left.lat).toBeLessThan(HOUSE1_BR.lat);
    // eastGate EAST is east of BR (larger lng)
    expect(center.lng).toBeGreaterThan(HOUSE1_BR.lng);
    // biomeGate WEST is west of BR
    expect(right.lng).toBeLessThan(HOUSE1_BR.lng);
  });

  it('FIND NORTH is opposite Polaris south', () => {
    const n = findNorthMarker();
    expect(n.lat).toBeGreaterThan(HOUSE1_BR.lat);
    expect(LAN2_CROSS_TARGET.id).toBe('lan2-h2');
  });

  it('BACK vectors form peace/birdfoot shared compass at north', async () => {
    const { analyzeSharedCompass } = await import('../shared/gate-eye-spots.js');
    const a = analyzeSharedCompass();
    expect(a.shape).toBe('peace-birdfoot');
    expect(a.northStem.back).toBe('N');
    expect(a.rotateToNorthDeg).toBe(0);
    expect(a.faceAnglesDeg.rg).toBe(90);
    expect(a.faceAnglesDeg.gb).toBe(180);
    const backs = a.rays.map((r) => r.back).sort().join('');
    expect(backs).toBe('ENW'); // E, N, W
  });
});
