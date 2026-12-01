// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Tours — record map path / play via path-follow densify.
 */
import type * as L from 'leaflet';
import { followPath, stopPathFollow, _pathFollowMath } from './path-follow.js';

export type TourPoint = { lat: number; lng: number; zoom: number; t: number };

export type Tour = {
  id: string;
  name: string;
  createdAt: string;
  points: TourPoint[];
};

type ToursApi = {
  getTours: () => Promise<Tour[]>;
  saveTours: (tours: Tour[]) => Promise<void>;
};

declare global {
  interface Window {
    footprintDesktop?: {
      getTours?: () => Promise<Tour[]>;
      saveTours?: (tours: Tour[]) => Promise<void>;
    };
  }
}

const LS_KEY = 'footprint_tours_v1';

function browserApi(): ToursApi {
  return {
    async getTours() {
      try {
        const raw = localStorage.getItem(LS_KEY);
        if (!raw) return [];
        const p = JSON.parse(raw) as Tour[];
        return Array.isArray(p) ? p : [];
      } catch {
        return [];
      }
    },
    async saveTours(tours) {
      localStorage.setItem(LS_KEY, JSON.stringify(tours));
    },
  };
}

function api(): ToursApi {
  const d = window.footprintDesktop;
  if (d?.getTours && d?.saveTours) return { getTours: () => d.getTours!(), saveTours: (t) => d.saveTours!(t) };
  return browserApi();
}

let recording = false;
let buffer: TourPoint[] = [];
let recordTimer: number | null = null;
let mapRef: L.Map | null = null;

function toast(msg: string): void {
  let el = document.getElementById('fp-earth-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'fp-earth-toast';
    el.className = 'earth-toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  window.setTimeout(() => el?.classList.remove('show'), 2400);
}

export function isTourRecording(): boolean {
  return recording;
}

export function startTourRecord(map: L.Map): void {
  stopPathFollow();
  recording = true;
  buffer = [];
  mapRef = map;
  const sample = (): void => {
    if (!recording || !mapRef) return;
    const c = mapRef.getCenter();
    buffer.push({ lat: c.lat, lng: c.lng, zoom: mapRef.getZoom(), t: Date.now() });
  };
  sample();
  recordTimer = window.setInterval(sample, 400);
  const btn = document.getElementById('btn-tour-rec');
  btn?.classList.add('active');
  if (btn) btn.textContent = 'Stop';
  toast('tour REC');
}

export async function stopTourRecord(name?: string): Promise<Tour | null> {
  recording = false;
  if (recordTimer != null) {
    window.clearInterval(recordTimer);
    recordTimer = null;
  }
  const btn = document.getElementById('btn-tour-rec');
  btn?.classList.remove('active');
  if (btn) btn.textContent = 'Rec';
  if (buffer.length < 2) {
    toast('tour too short');
    buffer = [];
    return null;
  }
  const tour: Tour = {
    id: `tour_${Date.now().toString(36)}`,
    name: name ?? `Tour ${new Date().toLocaleString()}`,
    createdAt: new Date().toISOString(),
    points: [...buffer],
  };
  buffer = [];
  const all = await api().getTours();
  all.push(tour);
  await api().saveTours(all);
  toast(`tour saved · ${String(tour.points.length)} pts`);
  return tour;
}

export function tourToFeature(tour: Tour): GeoJSON.Feature {
  return {
    type: 'Feature',
    properties: { name: tour.name, id: tour.id, kind: 'tour' },
    geometry: {
      type: 'LineString',
      coordinates: tour.points.map((p) => [p.lng, p.lat]),
    },
  };
}

export function playTour(map: L.Map, tour: Tour): void {
  const feature = tourToFeature(tour);
  followPath(map, feature, { durationMs: Math.min(45_000, Math.max(5_000, tour.points.length * 80)) });
  toast(`playing · ${tour.name}`);
}

export async function listTours(): Promise<Tour[]> {
  return api().getTours();
}

export async function playLastTour(map: L.Map): Promise<void> {
  const tours = await listTours();
  const last = tours[tours.length - 1];
  if (!last) {
    toast('no tours yet — hit Rec');
    return;
  }
  playTour(map, last);
}

export function initTours(map: L.Map): void {
  mapRef = map;
  document.getElementById('btn-tour-rec')?.addEventListener('click', () => {
    if (recording) void stopTourRecord();
    else startTourRecord(map);
  });
  document.getElementById('btn-tour-play')?.addEventListener('click', () => {
    void playLastTour(map);
  });
  document.getElementById('btn-tour-stop')?.addEventListener('click', () => {
    stopPathFollow();
    if (recording) void stopTourRecord();
    toast('tour stop');
  });
}

export const _tourMath = {
  tourToFeature,
  densify: _pathFollowMath.densify,
};
