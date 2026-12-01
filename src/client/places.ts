// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Places bookmarks — GE-style My Places (desktop IPC or localStorage).
 */
import type * as L from 'leaflet';
import { escHtml } from './html.js';
import './earth-chrome.css';

export type Place = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  zoom: number;
  notes?: string;
  createdAt: string;
};

type PlacesApi = {
  getPlaces: () => Promise<Place[]>;
  savePlaces: (places: Place[]) => Promise<void>;
};

declare global {
  interface Window {
    footprintDesktop?: {
      isDesktop?: boolean;
      getPlaces?: () => Promise<Place[]>;
      savePlaces?: (places: Place[]) => Promise<void>;
    };
  }
}

const LS_KEY = 'footprint_places_v1';

function browserStore(): PlacesApi {
  return {
    async getPlaces() {
      try {
        const raw = localStorage.getItem(LS_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw) as Place[];
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    },
    async savePlaces(places) {
      localStorage.setItem(LS_KEY, JSON.stringify(places));
    },
  };
}

function resolveApi(): PlacesApi {
  const d = window.footprintDesktop;
  if (d?.getPlaces && d?.savePlaces) {
    return { getPlaces: () => d.getPlaces!(), savePlaces: (p) => d.savePlaces!(p) };
  }
  return browserStore();
}

function uid(): string {
  return `place_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createPlace(partial: Omit<Place, 'id' | 'createdAt'> & { id?: string }): Place {
  return {
    id: partial.id ?? uid(),
    name: partial.name,
    lat: partial.lat,
    lng: partial.lng,
    zoom: partial.zoom,
    notes: partial.notes,
    createdAt: new Date().toISOString(),
  };
}

export async function listPlaces(): Promise<Place[]> {
  return resolveApi().getPlaces();
}

export async function upsertPlace(place: Place): Promise<Place[]> {
  const api = resolveApi();
  const all = await api.getPlaces();
  const idx = all.findIndex((p) => p.id === place.id);
  const next = [...all];
  if (idx >= 0) next[idx] = place;
  else next.push(place);
  await api.savePlaces(next);
  return next;
}

export async function removePlace(id: string): Promise<Place[]> {
  const api = resolveApi();
  const next = (await api.getPlaces()).filter((p) => p.id !== id);
  await api.savePlaces(next);
  return next;
}

function renderList(ul: HTMLElement, places: Place[], map: L.Map): void {
  ul.innerHTML = '';
  if (places.length === 0) {
    ul.innerHTML = '<li class="hint">No places yet — Add here.</li>';
    return;
  }
  for (const p of places) {
    const li = document.createElement('li');
    li.className = 'place-item';
    li.innerHTML = `<button type="button" class="place-fly">${escHtml(p.name)}</button>
      <button type="button" class="place-del" title="Delete">&times;</button>
      <div class="place-meta">${p.lat.toFixed(5)}, ${p.lng.toFixed(5)} · z${String(p.zoom)}</div>`;
    li.querySelector('.place-fly')?.addEventListener('click', () => {
      map.setView([p.lat, p.lng], p.zoom);
    });
    li.querySelector('.place-del')?.addEventListener('click', () => {
      void removePlace(p.id).then((next) => renderList(ul, next, map));
    });
    ul.appendChild(li);
  }
}

export function initPlaces(map: L.Map): void {
  const panel = document.getElementById('places-panel');
  const list = document.getElementById('places-list');
  const addBtn = document.getElementById('btn-place-add');
  const toggleBtn = document.getElementById('btn-places');
  if (!(list instanceof HTMLElement)) return;

  const refresh = (): void => {
    void listPlaces().then((places) => renderList(list, places, map));
  };

  addBtn?.addEventListener('click', () => {
    const c = map.getCenter();
    const name = window.prompt('Place name', `Place ${c.lat.toFixed(4)}, ${c.lng.toFixed(4)}`);
    if (!name) return;
    const place = createPlace({ name, lat: c.lat, lng: c.lng, zoom: map.getZoom() });
    void upsertPlace(place).then((places) => renderList(list, places, map));
  });

  toggleBtn?.addEventListener('click', () => {
    panel?.classList.toggle('hidden');
    toggleBtn.classList.toggle('active', !panel?.classList.contains('hidden'));
  });

  refresh();
}

export const _placesTest = { createPlace, uid };
