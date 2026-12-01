// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Preload — expose a thin desktop API to the footPrint renderer.
 */
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('footprintDesktop', {
  isDesktop: true,
  getSession: () => ipcRenderer.invoke('footprint:get-session'),
  saveSession: (patch) => ipcRenderer.invoke('footprint:save-session', patch),
  getPlaces: () => ipcRenderer.invoke('footprint:get-places'),
  savePlaces: (places) => ipcRenderer.invoke('footprint:save-places', places),
  getTours: () => ipcRenderer.invoke('footprint:get-tours'),
  saveTours: (tours) => ipcRenderer.invoke('footprint:save-tours', tours),
  onPlatesChanged: (cb) => {
    const handler = (_event, info) => cb(info);
    ipcRenderer.on('footprint:plates-changed', handler);
    return () => ipcRenderer.removeListener('footprint:plates-changed', handler);
  },
  onAppFocusRefresh: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('footprint:focus-refresh', handler);
    return () => ipcRenderer.removeListener('footprint:focus-refresh', handler);
  },
});
