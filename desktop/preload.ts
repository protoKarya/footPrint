// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Preload — thin desktop API for the FootPrint renderer (TypeScript / RustScript ethos).
 */
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';

export type FootprintDesktopApi = {
  readonly isDesktop: true;
  getSession: () => Promise<unknown>;
  saveSession: (patch: Record<string, unknown>) => Promise<unknown>;
  getPlaces: () => Promise<unknown>;
  savePlaces: (places: unknown) => Promise<boolean>;
  getTours: () => Promise<unknown>;
  saveTours: (tours: unknown) => Promise<boolean>;
  onPlatesChanged: (cb: (info: unknown) => void) => () => void;
  onAppFocusRefresh: (cb: () => void) => () => void;
};

const api: FootprintDesktopApi = {
  isDesktop: true,
  getSession: () => ipcRenderer.invoke('footprint:get-session') as Promise<unknown>,
  saveSession: (patch) => ipcRenderer.invoke('footprint:save-session', patch) as Promise<unknown>,
  getPlaces: () => ipcRenderer.invoke('footprint:get-places') as Promise<unknown>,
  savePlaces: (places) => ipcRenderer.invoke('footprint:save-places', places) as Promise<boolean>,
  getTours: () => ipcRenderer.invoke('footprint:get-tours') as Promise<unknown>,
  saveTours: (tours) => ipcRenderer.invoke('footprint:save-tours', tours) as Promise<boolean>,
  onPlatesChanged: (cb) => {
    const handler = (_event: IpcRendererEvent, info: unknown): void => {
      cb(info);
    };
    ipcRenderer.on('footprint:plates-changed', handler);
    return () => {
      ipcRenderer.removeListener('footprint:plates-changed', handler);
    };
  },
  onAppFocusRefresh: (cb) => {
    const handler = (): void => {
      cb();
    };
    ipcRenderer.on('footprint:focus-refresh', handler);
    return () => {
      ipcRenderer.removeListener('footprint:focus-refresh', handler);
    };
  },
};

contextBridge.exposeInMainWorld('footprintDesktop', api);
