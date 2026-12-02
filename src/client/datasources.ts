// SPDX-License-Identifier: AGPL-3.0-or-later
import * as L from 'leaflet';
import type { DataSourceDef, DataSourceState, SourceRegistry, SourceUpdateCallback } from '../types/source.js';
import { isTileSource, isVectorSource, isWmsSource } from '../types/source.js';
import { escHtml } from './html.js';
import { followPath, stopPathFollow } from './path-follow.js';

let map: L.Map | null = null;
const sources: SourceRegistry = {};
let onSourceUpdate: SourceUpdateCallback | null = null;

export function initDataSources(leafletMap: L.Map, updateCallback: SourceUpdateCallback): void {
  map = leafletMap;
  onSourceUpdate = updateCallback;
}

export function registerSource(def: DataSourceDef): DataSourceState {
  const sourceType = def.type ?? 'vector';

  let layer: L.TileLayer | L.GeoJSON;

  if (isWmsSource(def)) {
    layer = L.tileLayer.wms(def.wmsUrl, {
      layers: def.wmsLayers,
      format: def.wmsFormat ?? 'image/png',
      transparent: true,
      version: def.wmsVersion ?? '1.1.1',
      maxZoom: 24,
      opacity: def.opacity ?? 0.5,
      attribution: def.attribution ?? '',
    });
  } else if (isTileSource(def)) {
    layer = L.tileLayer(def.tileUrl, {
      maxZoom: 24,
      opacity: def.opacity ?? 0.6,
      attribution: def.attribution ?? '',
    });
  } else if (isVectorSource(def)) {
    const vecDef = def;
    layer = L.geoJSON(undefined, {
      style:
        vecDef.style ??
        (() => ({
          color: vecDef.color,
          weight: 2,
          opacity: 0.8,
          fillOpacity: 0.15,
        })),
      pointToLayer:
        vecDef.pointToLayer ??
        ((_feat: GeoJSON.Feature, latlng: L.LatLng) =>
          L.circleMarker(latlng, {
            radius: 5,
            color: vecDef.color,
            fillColor: vecDef.color,
            fillOpacity: 0.5,
            weight: 1,
          })),
      onEachFeature: (feature: GeoJSON.Feature, featureLayer: L.Layer) => {
        if (!(featureLayer instanceof L.Path)) return;
        const path = featureLayer;
        const geomType = feature.geometry?.type;
        const isLine = geomType === 'LineString' || geomType === 'MultiLineString';
        const followBtn = isLine
          ? `<br><button type="button" class="fp-follow-path" data-fp-follow="1">Follow path →</button>` +
            `<br><i>dbl-click line to ride</i>`
          : '';
        if (vecDef.popupContent) {
          path.bindPopup(vecDef.popupContent(feature) + followBtn, { maxWidth: 300, className: 'data-popup' });
        } else {
          const props = feature.properties ?? {};
          const rows = Object.entries(props)
            .filter(([k]) => !k.startsWith('_'))
            .slice(0, 12)
            .map(([k, v]) => `<tr><td>${escHtml(k)}</td><td>${escHtml(String(v ?? ''))}</td></tr>`)
            .join('');
          if (rows || followBtn) {
            path.bindPopup(
              `<div class="data-popup-content">${rows ? `<table>${rows}</table>` : ''}${followBtn}</div>`,
              {
                maxWidth: 300,
                className: 'data-popup',
              },
            );
          }
        }
        if (isLine && map) {
          const m = map;
          path.on('popupopen', (ev: L.PopupEvent) => {
            const el = ev.popup.getElement();
            const btn = el?.querySelector('[data-fp-follow]');
            if (!(btn instanceof HTMLElement)) return;
            btn.onclick = (e) => {
              e.preventDefault();
              e.stopPropagation();
              path.closePopup();
              followPath(m, feature);
            };
          });
          path.on('dblclick', (e: L.LeafletMouseEvent) => {
            L.DomEvent.stopPropagation(e);
            L.DomEvent.preventDefault(e);
            stopPathFollow();
            followPath(m, feature);
          });
        }
      },
    });
  } else {
    throw new Error(`Unknown source type: ${(def as { type: string }).type}`);
  }

  const state: DataSourceState = {
    id: def.id,
    name: def.name,
    category: def.category,
    color: def.color,
    type: sourceType,
    minZoom: 'minZoom' in def ? def.minZoom : undefined,
    enabled: false,
    loading: false,
    featureCount: 0,
    layer,
    lastBounds: null,
    error: null,
    fetch: 'fetch' in def ? def.fetch : undefined,
    style: 'style' in def ? def.style : undefined,
    pointToLayer: 'pointToLayer' in def ? def.pointToLayer : undefined,
    popupContent: 'popupContent' in def ? def.popupContent : undefined,
    tileUrl: isTileSource(def) ? def.tileUrl : isWmsSource(def) ? def.wmsUrl : undefined,
    opacity: 'opacity' in def ? def.opacity : undefined,
    attribution: 'attribution' in def ? def.attribution : undefined,
  };

  sources[state.id] = state;
  notify();
  return state;
}

export function getAllSources(): SourceRegistry {
  return sources;
}

export async function toggleSource(id: string): Promise<void> {
  const src = sources[id];
  if (!src) return;

  if (src.enabled) {
    disableSource(id);
  } else {
    await enableSource(id);
  }
}

export async function enableSource(id: string): Promise<void> {
  const src = sources[id];
  if (!src || src.enabled || !map) return;

  src.enabled = true;
  src.layer.addTo(map);

  if (src.type === 'vector') {
    await fetchSource(id);
  }
  notify();
}

function disableSource(id: string): void {
  const src = sources[id];
  if (!src || !src.enabled || !map) return;

  src.enabled = false;
  map.removeLayer(src.layer);
  notify();
}

export async function fetchSource(id: string, forceBounds?: L.LatLngBounds): Promise<void> {
  const src = sources[id];
  if (!src || !src.enabled || src.type !== 'vector' || !map) return;

  const zoom = map.getZoom();
  if (src.minZoom != null && zoom < src.minZoom) {
    src.error = `Zoom in to level ${String(src.minZoom)}+ to load`;
    notify();
    return;
  }

  const bounds = forceBounds ?? map.getBounds();
  const boundsKey = bounds.toBBoxString();
  if (src.lastBounds === boundsKey && src.featureCount > 0) return;

  src.loading = true;
  src.error = null;
  notify();

  try {
    if (!src.fetch) return;
    const result = await src.fetch(bounds);
    const geoLayer = src.layer as L.GeoJSON;
    geoLayer.clearLayers();

    const features = Array.isArray(result) ? result : [];
    const fc: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: features as GeoJSON.Feature[],
    };
    geoLayer.addData(fc);
    src.featureCount = features.length;
    src.lastBounds = boundsKey;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Fetch failed';
    console.error(`[DataSource:${id}] fetch failed:`, err);
    src.error = message;
  } finally {
    src.loading = false;
    notify();
  }
}

export async function fetchAllEnabled(forceBounds?: L.LatLngBounds): Promise<void> {
  const tasks = Object.keys(sources)
    .filter((id) => {
      const src = sources[id];
      return src?.enabled && src.type === 'vector';
    })
    .map((id) => fetchSource(id, forceBounds));
  await Promise.allSettled(tasks);
}

/** Force re-fetch every enabled vector source (desktop plate auto-refresh). */
export async function refreshAllEnabled(): Promise<void> {
  for (const src of Object.values(sources)) {
    if (src?.enabled && src.type === 'vector') {
      src.lastBounds = null;
    }
  }
  await fetchAllEnabled();
}

export function listEnabledSourceIds(): string[] {
  return Object.values(sources)
    .filter((s) => s.enabled)
    .map((s) => s.id);
}

export async function restoreEnabledSources(ids: readonly string[]): Promise<void> {
  for (const id of ids) {
    const src = sources[id];
    if (src && !src.enabled) await enableSource(id);
  }
}

function notify(): void {
  if (onSourceUpdate) onSourceUpdate(sources);
}
