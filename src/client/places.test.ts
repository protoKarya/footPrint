// SPDX-License-Identifier: AGPL-3.0-or-later
/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { createPlace } from './places.js';

describe('places', () => {
  it('createPlace fills id and createdAt', () => {
    const p = createPlace({ name: 'BR', lat: 42.68, lng: -84.54, zoom: 18 });
    expect(p.name).toBe('BR');
    expect(p.id).toMatch(/^place_/);
    expect(p.createdAt).toBeTruthy();
  });
});
