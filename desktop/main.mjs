// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * FootPrint DESKTOP — ONE app, THREE Pi-eyes (same Earth body).
 *
 * Single window · single instance · three panes (left/center/right).
 * Relaunch focuses the existing window — does not open three apps.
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
const SHELL = join(__dirname, 'shell.html');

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

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });
}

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
  if (patch.triPane) next.triPane = true;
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

function portFree(p) {
  return new Promise((resolve) => {
    const s = createServer();
    s.once('error', () => resolve(false));
    s.listen(p, '127.0.0.1', () => {
      s.close(() => resolve(true));
    });
  });
}

async function pickPort() {
  // Prefer 3002 so one hub matches browser/HUD docs; else ephemeral
  if (await portFree(3002)) return 3002;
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

function waitForHealth(p, tries = 80) {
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
  port = await pickPort();
  const env = {
    ...process.env,
    PORT: String(port),
    FOOTPRINT_PROJECTS_DIR: projectsDir(),
    FOOTPRINT_CACHE_DIR: cacheDir(),
    SKIP_CSP: '1',
  };
  const entry = join(ROOT, 'dist', 'server.js');
  if (!existsSync(entry)) {
    throw new Error('dist/server.js missing — run npm run build first');
  }
  serverProc = spawn(process.execPath, [entry], {
    cwd: ROOT,
    env: { ...env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  serverProc.stdout?.on('data', (buf) => process.stdout.write(`[fp-server] ${buf}`));
  serverProc.stderr?.on('data', (buf) => process.stderr.write(`[fp-server] ${buf}`));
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
      // nudge iframes via executeJavaScript on shell (optional)
      void mainWindow.webContents.executeJavaScript(
        `window.dispatchEvent(new CustomEvent('fp-plates',{detail:${JSON.stringify({ path: path ?? '' })}}))`,
      ).catch(() => {});
    }
  }, 450);
}

/**
 * Safe plate/data watchers — never throw on vite rebuild churn.
 * Node recursive FSWatcher scandir()'s children; vite deletes dist/client/assets
 * mid-build → ENOENT uncaught in main → Electron error dialog. RustScript ethos:
 * Result-shaped paths, no panic on expected absence.
 */
function watchDir(dir, { recursive = true } = {}) {
  if (!existsSync(dir)) {
    try {
      mkdirSync(dir, { recursive: true });
    } catch {
      return;
    }
  }
  try {
    const w = watch(dir, { recursive }, (eventType, filename) => {
      try {
        if (!existsSync(dir)) return;
        if (!filename) {
          emitPlatesChanged(dir);
          return;
        }
        const name = String(filename);
        // Ignore vite asset hash churn under assets/ — only nudge on plate-like files
        if (name.includes(`${join('assets', '')}`) || name.startsWith('assets/') || name.startsWith(`assets\\`)) {
          if (!(name.endsWith('.json') || name.endsWith('.geojson'))) return;
        }
        if (
          name.endsWith('.geojson') ||
          name.endsWith('.json') ||
          name.endsWith('.js') ||
          name.endsWith('.css') ||
          name.endsWith('.html')
        ) {
          emitPlatesChanged(join(dir, name));
        }
      } catch (err) {
        console.warn('[desktop] watch callback', dir, eventType, err);
      }
    });
    w.on('error', (err) => {
      console.warn('[desktop] watch error (re-arm)', dir, err?.code || err?.message || err);
      try {
        w.close();
      } catch {
        /* ignore */
      }
      const idx = watchers.indexOf(w);
      if (idx >= 0) watchers.splice(idx, 1);
      setTimeout(() => watchDir(dir, { recursive }), 750);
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
  // dist/client: non-recursive — vite nukes assets/ during build; recursive scandir panics
  watchDir(join(ROOT, 'dist', 'client'), { recursive: false });
}

// Swallow expected FSWatcher ENOENT during rebuild; rethrow real main-process faults
process.on('uncaughtException', (err) => {
  const code = err && /** @type {NodeJS.ErrnoException} */ (err).code;
  const msg = String(err && err.message ? err.message : err);
  const stack = String(err && err.stack ? err.stack : '');
  if (
    code === 'ENOENT' &&
    (stack.includes('recursive_watch') ||
      stack.includes('FSWatcher') ||
      msg.includes('scandir') ||
      msg.includes('dist/client'))
  ) {
    console.warn('[desktop] ignored watch ENOENT:', msg);
    return;
  }
  console.error('[desktop] uncaughtException', err);
  throw err;
});

async function createWindow() {
  const session = readSession();
  const bounds = session.windowBounds ?? { width: 1680, height: 960 };
  mainWindow = new BrowserWindow({
    width: bounds.width ?? 1680,
    height: bounds.height ?? 960,
    x: bounds.x,
    y: bounds.y,
    minWidth: 1100,
    minHeight: 700,
    title: 'FootPrint — One Earth · Three Pi-eyes',
    backgroundColor: '#0a0e14',
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webviewTag: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  await mainWindow.loadFile(SHELL, { query: { port: String(port) } });
  writeSession({ triPane: true });

  mainWindow.on('close', () => {
    if (!mainWindow) return;
    writeSession({ windowBounds: mainWindow.getBounds(), triPane: true });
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

if (gotLock) {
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
      else {
        mainWindow?.show();
        mainWindow?.focus();
      }
    });
  });

  app.on('window-all-closed', () => {
    stopServer();
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('before-quit', () => {
    stopServer();
  });
}
