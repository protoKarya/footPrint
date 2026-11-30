// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('leaflet', () => ({
  circleMarker: vi.fn(() => ({})),
}));

vi.mock('../datasources.js', () => ({
  registerSource: vi.fn(),
}));

vi.mock('../html.js', () => ({
  escHtml: (s: string) => s,
}));

import { registerSource } from '../datasources.js';
import { registerLithosphereSource } from './lithosphere.js';

describe('lithosphere source', () => {
  beforeEach(() => {
    vi.mocked(registerSource).mockClear();
  });

  it('registers Global lithosphere plates source', () => {
    registerLithosphereSource();
    expect(registerSource).toHaveBeenCalledOnce();
    const def = vi.mocked(registerSource).mock.calls[0]?.[0];
    expect(def?.name).toBe('Lithosphere Plates');
    expect(def?.category).toBe('Global');
  });

  it('fetch builds plate lines and Bonin memory points', async () => {
    registerLithosphereSource();
    const def = vi.mocked(registerSource).mock.calls[0]?.[0] as {
      fetch: (b: unknown) => Promise<GeoJSON.Feature[]>;
    };
    const doc = {
      plates: [
        {
          id: 'japan_trench',
          name: 'Japan trench',
          type: 'subduction',
          coords: [
            [142, 42],
            [143, 40],
          ],
        },
      ],
      quakes: {
        memory: [
          {
            id: 'bonin',
            mag: 6.5,
            place: 'Bonin Islands',
            lat: 27.8,
            lon: 139.7,
            depth_km: 475,
          },
        ],
      },
      home: { lat: 42.688, lon: -84.542, label: 'BR' },
      type_colors: { subduction: '#f85149' },
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => doc,
      }),
    );
    const feats = await def.fetch({});
    expect(feats.some((f) => f.geometry.type === 'LineString')).toBe(true);
    expect(feats.some((f) => f.properties?.['kind'] === 'quake-memory')).toBe(true);
    expect(feats.some((f) => f.properties?.['kind'] === 'home')).toBe(true);
  });
});
