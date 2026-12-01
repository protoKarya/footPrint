// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * FootPrint DESKTOP — Electron shell.
 *
 * - Persistent projects/cache/session under Electron userData
 * - Local Express CAD server (same as browser, rooted in this repo)
 * - Auto-refresh when reality plates / projects change on disk
 *
 * Browser/HUD keeps floating Vite+HTTP; this is the durable CAD workstation.
 */
import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { spawn } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  watch,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const PRELOAD = join(__dirname, 'preload.mjs');

// Durable identity — not the generic "Electron" userData folder
app.setName('FootPrint');
app.setPath('userData', join(app.getPath('appData'), 'FootPrint'));

/** @type {import('electron').BrowserWindow | null} */
let mainWindow = null;
/** @type {import('node:child_process').ChildProcess | null} */
let serverProc = null;
/** @type {import('node:fs').FSWatcher[]} */
const watchers = [];
let plateTimer = null;
let port = 0;

function sessionPath() {
  return join(app.getPath('userData'), 'session.json');
}

function projectsDir() {
  return join(app.getPath('userData'), 'projects');
}

function cacheDir() {
  return join(app.getPath('userData'), 'cache');
}

function placesPath() {
  return join(app.getPath('userData'), 'places.json');
}

function toursPath() {
  return join(app.getPath('userData'), 'tours.json');
}

function readJsonFile(path, fallback) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonFile(path, data) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data, null, 2));
}

function readSession() {
  try {
    return JSON.parse(readFileSync(sessionPath(), 'utf8'));
  } catch {
    return {};
  }
}

function writeSession(patch) {
  const cur = readSession();
  const next = { ...cur, ...patch, updatedAt: new Date().toISOString() };
  if (patch.map) next.map = patch.map;
  if (patch.enabledSources) next.enabledSources = patch.enabledSources;
  if ('lastProject' in patch) next.lastProject = patch.lastProject;
  if (patch.windowBounds) next.windowBounds = patch.windowBounds;
  mkdirSync(dirname(sessionPath()), { recursive: true });
  writeFileSync(sessionPath(), JSON.stringify(next, null, 2));
  return next;
}

function seedProjects() {
  const dest = projectsDir();
  mkdirSync(dest, { recursive: true });
  mkdirSync(cacheDir(), { recursive: true });
  mkdirSync(join(app.getPath('userData'), 'tours'), { recursive: true });
  const src = join(ROOT, 'projects');
  if (!existsSync(src)) return;
  let existing = [];
  try {
    existing = readdirSync(dest).filter((f) => f.endsWith('.json'));
  } catch {
    existing = [];
  }
  if (existing.length > 0) return;
  for (const f of readdirSync(src)) {
    if (!f.endsWith('.json')) continue;
    copyFileSync(join(src, f), join(dest, f));
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const addr = s.address();
      const p = typeof addr === 'object' && addr ? addr.port : 0;
      s.close(() => resolve(p));
    });
    s.on('error', reject);
  });
}

function waitForHealth(p, tries = 60) {
  return new Promise((resolve, reject) => {
    let n = 0;
    const tick = async () => {
      n += 1;
      try {
        const r = await fetch(`http://127.0.0.1:${p}/api/health`);
        if (r.ok) {
          resolve();
          return;
        }
      } catch {
        /* retry */
      }
      if (n >= tries) reject(new Error('footPrint server health timeout'));
      else setTimeout(tick, 250);
    };
    void tick();
  });
}

async function startCadServer() {
  port = await freePort();
  const env = {
    ...process.env,
    PORT: String(port),
    FOOTPRINT_PROJECTS_DIR: projectsDir(),
    FOOTPRINT_CACHE_DIR: cacheDir(),
    SKIP_CSP: '1', // desktop loads via localhost; preload needs inline bridge already injected
  };
  const entry = join(ROOT, 'dist', 'server.js');
  if (!existsSync(entry)) {
    throw new Error('dist/server.js missing — run npm run build first');
  }
  // Run Express under Electron's Node (ELECTRON_RUN_AS_NODE) — no separate node PATH needed
  serverProc = spawn(process.execPath, [entry], {
    cwd: ROOT,
    env: { ...env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  serverProc.stdout?.on('data', (buf) => {
    process.stdout.write(`[fp-server] ${buf}`);
  });
  serverProc.stderr?.on('data', (buf) => {
    process.stderr.write(`[fp-server] ${buf}`);
  });
  serverProc.on('exit', (code) => {
    console.error(`[fp-server] exited ${code}`);
    serverProc = null;
  });
  await waitForHealth(port);
  return port;
}

function emitPlatesChanged(path) {
  if (plateTimer) clearTimeout(plateTimer);
  plateTimer = setTimeout(() => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('footprint:plates-changed', {
        path: path ?? '',
        at: new Date().toISOString(),
      });
    }
  }, 450);
}

function watchDir(dir) {
  if (!existsSync(dir)) return;
  try {
    const w = watch(dir, { recursive: true }, (_event, filename) => {
      if (!filename) {
        emitPlatesChanged(dir);
        return;
      }
      const name = String(filename);
      if (name.endsWith('.geojson') || name.endsWith('.json') || name.endsWith('.js') || name.endsWith('.css')) {
        emitPlatesChanged(join(dir, name));
      }
    });
    watchers.push(w);
  } catch (err) {
    console.warn('[desktop] watch failed', dir, err);
  }
}

function startWatchers() {
  watchDir(join(ROOT, 'public', 'data'));
  watchDir(join(ROOT, 'data'));
  watchDir(projectsDir());
  // UI rebuilds — soft notify (renderer refreshes layers; full reload optional)
  watchDir(join(ROOT, 'dist', 'client'));
}

async function createWindow() {
  const session = readSession();
  const bounds = session.windowBounds ?? { width: 1440, height: 900 };
  mainWindow = new BrowserWindow({
    width: bounds.width ?? 1440,
    height: bounds.height ?? 900,
    x: bounds.x,
    y: bounds.y,
    minWidth: 960,
    minHeight: 640,
    title: 'FootPrint Desktop — Gaia CAD',
    backgroundColor: '#0d1117',
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  // LEFT Pi-eye — home BR; eyes hub stays on organism :3002 when available
  await mainWindow.loadURL(
    `http://127.0.0.1:${port}/footprint/?eye=left&eyesHub=http://127.0.0.1:3002`,
  );

  mainWindow.on('close', () => {
    if (!mainWindow) return;
    writeSession({ windowBounds: mainWindow.getBounds() });
  });

  mainWindow.on('focus', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('footprint:focus-refresh');
    }
  });
}

function stopServer() {
  for (const w of watchers) {
    try {
      w.close();
    } catch {
      /* ignore */
    }
  }
  watchers.length = 0;
  if (serverProc && !serverProc.killed) {
    serverProc.kill('SIGTERM');
    serverProc = null;
  }
}

app.whenReady().then(async () => {
  seedProjects();

  ipcMain.handle('footprint:get-session', () => readSession());
  ipcMain.handle('footprint:save-session', (_e, patch) => writeSession(patch ?? {}));
  ipcMain.handle('footprint:get-places', () => {
    const data = readJsonFile(placesPath(), []);
    return Array.isArray(data) ? data : [];
  });
  ipcMain.handle('footprint:save-places', (_e, places) => {
    writeJsonFile(placesPath(), Array.isArray(places) ? places : []);
    return true;
  });
  ipcMain.handle('footprint:get-tours', () => {
    const data = readJsonFile(toursPath(), []);
    return Array.isArray(data) ? data : [];
  });
  ipcMain.handle('footprint:save-tours', (_e, tours) => {
    writeJsonFile(toursPath(), Array.isArray(tours) ? tours : []);
    return true;
  });

  await startCadServer();
  startWatchers();
  await createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) void createWindow();
  });
});

app.on('window-all-closed', () => {
  stopServer();
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  stopServer();
});
