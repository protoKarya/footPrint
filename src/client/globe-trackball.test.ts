// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { _globeMath } from './globe-trackball.js';

describe('globe-trackball math', () => {
  it('projects home-facing center to front of sphere', () => {
    const v = _globeMath.lonLatToVec(-84.543, 42.689);
    const view = _globeMath.toView(v, -84.543, 42.689);
    expect(view.x).toBeGreaterThan(0.95);
    const p = _globeMath.project(view, 100, 100, 50);
    expect(p.front).toBe(true);
    expect(Math.abs(p.sx - 100)).toBeLessThan(2);
    expect(Math.abs(p.sy - 100)).toBeLessThan(2);
  });

  it('FOV shrinks as zoom increases', () => {
    expect(_globeMath.fovHalfDeg(10)).toBeLessThan(_globeMath.fovHalfDeg(4));
  });

  it('wraps longitude and clamps latitude', () => {
    expect(_globeMath.wrapLon(190)).toBe(-170);
    expect(_globeMath.clampLat(95)).toBe(85);
  });
});
