// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Desktop shell bridge — persistence + auto-refresh when Electron is present.
 * Browser / HUD builds stay floating: this module no-ops without footprintDesktop.
 */
import type * as L from 'leaflet';
import {
  getAllSources,
  listEnabledSourceIds,
  refreshAllEnabled,
  restoreEnabledSources,
} from './datasources.js';
import { applyRealityOverlays } from './reality-overlays.js';
import { loadProject as apiLoadProject } from './api.js';
import { deserializeLayers, getEngineeringLayerEntityIds } from './layers.js';
import { deselectShape, bindAllShapeInteractions } from './drawing.js';
import { clearHistory } from '../core/history.js';
import { createDimensionsForEngineeringShapes } from './dimensions.js';

type DesktopSession = {
  map?: { lat: number; lng: number; zoom: number };
  enabledSources?: string[];
  lastProject?: string | null;
};

type FootprintDesktopApi = {
  isDesktop: true;
  getSession: () => Promise<DesktopSession>;
  saveSession: (patch: DesktopSession) => Promise<void>;
  onPlatesChanged: (cb: (info: { path?: string; at: string }) => void) => () => void;
  onAppFocusRefresh: (cb: () => void) => () => void;
};

declare global {
  interface Window {
    footprintDesktop?: FootprintDesktopApi;
  }
}

function toast(msg: string): void {
  let el = document.getElementById('fp-desktop-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'fp-desktop-toast';
    el.style.cssText =
      'position:fixed;left:50%;bottom:56px;transform:translateX(-50%);z-index:1200;' +
      'background:rgba(12,18,28,0.92);color:#f2e8d5;border:1px solid #f2c85a;' +
      'padding:8px 14px;font:12px ui-monospace,monospace;pointer-events:none;' +
      'transition:opacity 0.3s;';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.style.opacity = '1';
  window.setTimeout(() => {
    if (el) el.style.opacity = '0';
  }, 2800);
}

function markDesktopChrome(): void {
  document.documentElement.classList.add('fp-desktop');
  const bar = document.getElementById('status-bar') ?? document.querySelector('.status-bar');
  if (document.getElementById('fp-desktop-badge')) return;
  const badge = document.createElement('span');
  badge.id = 'fp-desktop-badge';
  badge.textContent = 'DESKTOP · live';
  badge.title = 'Persistent CAD shell — auto-refreshes when plates update';
  badge.style.cssText =
    'margin-left:10px;color:#f2c85a;font:11px ui-monospace,monospace;letter-spacing:0.06em;';
  if (bar instanceof HTMLElement) bar.appendChild(badge);
  else document.body.appendChild(badge);
}

export function isDesktopShell(): boolean {
  return Boolean(window.footprintDesktop?.isDesktop);
}

/**
 * Wire persistence + plate auto-refresh. Safe to call from browser (no-op).
 */
export async function initDesktopBridge(map: L.Map): Promise<void> {
  const api = window.footprintDesktop;
  if (!api?.isDesktop) return;

  markDesktopChrome();

  let saveTimer: number | null = null;
  const persistNow = async (): Promise<void> => {
    const c = map.getCenter();
    const title = document.title;
    const m = /FootPrint\s+[—\-]\s+(.+)$/.exec(title);
    await api.saveSession({
      map: { lat: c.lat, lng: c.lng, zoom: map.getZoom() },
      enabledSources: listEnabledSourceIds(),
      lastProject: m?.[1]?.trim() ?? undefined,
    });
  };
  const scheduleSave = (): void => {
    if (saveTimer != null) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      void persistNow();
    }, 600);
  };

  map.on('moveend', scheduleSave);
  map.on('zoomend', scheduleSave);
  document.getElementById('data-source-list')?.addEventListener('change', () => {
    scheduleSave();
  });

  const session = await api.getSession();
  if (session.map && Number.isFinite(session.map.lat)) {
    map.setView([session.map.lat, session.map.lng], session.map.zoom ?? map.getZoom(), {
      animate: false,
    });
  }

  if (session.enabledSources?.length) {
    window.setTimeout(() => {
      void restoreEnabledSources(session.enabledSources ?? []).then(() => {
        toast(`restored ${String(session.enabledSources?.length ?? 0)} layers`);
      });
    }, 500);
  }

  // Prefer last desktop project after default auto-load settles
  if (session.lastProject) {
    const want = session.lastProject;
    window.setTimeout(() => {
      void (async () => {
        try {
          const data = await apiLoadProject(want);
          deselectShape();
          clearHistory();
          deserializeLayers(data.layers);
          document.title = `FootPrint — ${want}`;
          setTimeout(() => {
            bindAllShapeInteractions();
            createDimensionsForEngineeringShapes(getEngineeringLayerEntityIds());
          }, 50);
          void applyRealityOverlays(map, data, want);
          await api.saveSession({ lastProject: want });
        } catch {
          /* keep whatever auto-load chose */
        }
      })();
    }, 900);
  }

  let refreshBusy = false;
  const softRefresh = async (why: string): Promise<void> => {
    if (refreshBusy) return;
    refreshBusy = true;
    try {
      await refreshAllEnabled();
      toast(`auto-refresh · ${why}`);
      void getAllSources();
    } finally {
      refreshBusy = false;
    }
  };

  api.onPlatesChanged((info) => {
    void softRefresh(info.path ? info.path.split(/[\\/]/).slice(-2).join('/') : 'plates');
  });

  api.onAppFocusRefresh(() => {
    void softRefresh('focus');
  });

  window.addEventListener('beforeunload', () => {
    void persistNow();
  });

  toast('DESKTOP shell · persistence on');
}
