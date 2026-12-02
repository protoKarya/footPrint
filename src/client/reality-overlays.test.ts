// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Map as LeafletMap } from 'leaflet';

vi.mock('leaflet', () => {
  const layerGroup = {
    addTo: vi.fn(function (this: unknown) {
      return this;
    }),
    clearLayers: vi.fn(),
    remove: vi.fn(),
  };
  return {
    layerGroup: vi.fn(() => layerGroup),
    circleMarker: vi.fn(() => ({
      bindPopup: vi.fn().mockReturnThis(),
      addTo: vi.fn().mockReturnThis(),
    })),
    marker: vi.fn(() => ({
      bindPopup: vi.fn().mockReturnThis(),
      addTo: vi.fn().mockReturnThis(),
    })),
    polyline: vi.fn(() => ({
      bindPopup: vi.fn().mockReturnThis(),
      addTo: vi.fn().mockReturnThis(),
    })),
    latLngBounds: vi.fn(() => ({})),
  };
});

import { applyRealityOverlays, clearRealityOverlays } from './reality-overlays.js';

const map = {
  fitBounds: vi.fn(),
  setView: vi.fn(),
} as unknown as LeafletMap;

beforeEach(() => {
  clearRealityOverlays();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (String(url).includes('gis-reality-seed')) {
        return {
          ok: true,
          json: async () => ({
            cornerBR: { lat: 42.6886042, lon: -84.5432722, place: 'BR' },
            colorLock: {
              red: { place: '4422', lat: 42.6885563, lon: -84.543208 },
            },
            meters: { w: 83.72, h: 71.78 },
          }),
        };
      }
      if (String(url).includes('gis-deep-anchors')) {
        return {
          ok: true,
          json: async () => ({
            deep_anchors: [{ id: 'giza', name: 'Giza', lat: 29.9792, lon: 31.1342, layer: 'ancient' }],
          }),
        };
      }
      return { ok: false, json: async () => ({}) };
    }),
  );
});

describe('applyRealityOverlays', () => {
  it('no-ops for non-Southgate projects', async () => {
    await applyRealityOverlays(map, { name: 'Lansing Scuffle', savedAt: '', layers: {} }, 'lansing-scuffle');
    expect(map.fitBounds).not.toHaveBeenCalled();
    expect(map.setView).not.toHaveBeenCalled();
  });

  it('fits local seed for Southgate', async () => {
    await applyRealityOverlays(
      map,
      { name: 'Southgate × Samantha — Gaia Reality Seed', savedAt: '', layers: {} },
      'southgate-samantha',
    );
    expect(map.fitBounds).toHaveBeenCalled();
  });
});
