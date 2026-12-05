// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * FootPrint DESKTOP — ONE app, THREE Pi-eyes (same Earth body).
 * TypeScript / RustScript ethos: Result-shaped watchers, no panic on expected absence.
 */
import { app, BrowserWindow, ipcMain, shell, type BrowserWindow as BW } from 'electron';
import { spawn, type ChildProcess } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  watch,
  writeFileSync,
  type FSWatcher,
} from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const PRELOAD = join(__dirname, 'preload.js');
const SHELL = join(__dirname, '..', 'shell.html');

app.setName('FootPrint');
app.setPath('userData', join(app.getPath('appData'), 'FootPrint'));

let mainWindow: BW | null = null;
let serverProc: ChildProcess | null = null;
const watchers: FSWatcher[] = [];
let plateTimer: ReturnType<typeof setTimeout> | null = null;
let port = 0;

type SessionPatch = {
  map?: unknown;
  enabledSources?: unknown;
  lastProject?: unknown;
  windowBounds?: Electron.Rectangle | { width?: number; height?: number; x?: number; y?: number };
  triPane?: boolean;
  updatedAt?: string;
  [key: string]: unknown;
};

type SessionState = SessionPatch & {
  windowBounds?: { width?: number; height?: number; x?: number; y?: number };
};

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

function sessionPath(): string {
  return join(app.getPath('userData'), 'session.json');
}
function projectsDir(): string {
  return join(app.getPath('userData'), 'projects');
}
function cacheDir(): string {
  return join(app.getPath('userData'), 'cache');
}
function placesPath(): string {
  return join(app.getPath('userData'), 'places.json');
}
function toursPath(): string {
  return join(app.getPath('userData'), 'tours.json');
}

function readJsonFile<T>(path: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile(path: string, data: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data, null, 2));
}

function readSession(): SessionState {
  try {
    return JSON.parse(readFileSync(sessionPath(), 'utf8')) as SessionState;
  } catch {
    return {};
  }
}

function writeSession(patch: SessionPatch): SessionState {
  const cur = readSession();
  const next: SessionState = { ...cur, ...patch, updatedAt: new Date().toISOString() };
  if (patch.map !== undefined) next.map = patch.map;
  if (patch.enabledSources !== undefined) next.enabledSources = patch.enabledSources;
  if ('lastProject' in patch) next.lastProject = patch.lastProject;
  if (patch.windowBounds !== undefined) next.windowBounds = patch.windowBounds;
  if (patch.triPane) next.triPane = true;
  mkdirSync(dirname(sessionPath()), { recursive: true });
  writeFileSync(sessionPath(), JSON.stringify(next, null, 2));
  return next;
}

function seedProjects(): void {
  const dest = projectsDir();
  mkdirSync(dest, { recursive: true });
  mkdirSync(cacheDir(), { recursive: true });
  mkdirSync(join(app.getPath('userData'), 'tours'), { recursive: true });
  const src = join(ROOT, 'projects');
  if (!existsSync(src)) return;
  let existing: string[] = [];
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

function portFree(p: number): Promise<boolean> {
  return new Promise((resolve) => {
    const s = createServer();
    s.once('error', () => {
      resolve(false);
    });
    s.listen(p, '127.0.0.1', () => {
      s.close(() => {
        resolve(true);
      });
    });
  });
}

async function pickPort(): Promise<number> {
  if (await portFree(3002)) return 3002;
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const addr = s.address();
      const p = typeof addr === 'object' && addr ? addr.port : 0;
      s.close(() => {
        resolve(p);
      });
    });
    s.on('error', reject);
  });
}

function waitForHealth(p: number, tries = 80): Promise<void> {
  return new Promise((resolve, reject) => {
    let n = 0;
    const tick = async (): Promise<void> => {
      n += 1;
      try {
        const r = await fetch(`http://127.0.0.1:${String(p)}/api/health`);
        if (r.ok) {
          resolve();
          return;
        }
      } catch {
        /* retry */
      }
      if (n >= tries) reject(new Error('footPrint server health timeout'));
      else setTimeout(() => {
        void tick();
      }, 250);
    };
    void tick();
  });
}

async function startCadServer(): Promise<number> {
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
  serverProc.stdout?.on('data', (buf: Buffer) => {
    process.stdout.write(`[fp-server] ${buf.toString()}`);
  });
  serverProc.stderr?.on('data', (buf: Buffer) => {
    process.stderr.write(`[fp-server] ${buf.toString()}`);
  });
  serverProc.on('exit', (code) => {
    console.error(`[fp-server] exited ${String(code)}`);
    serverProc = null;
  });
  await waitForHealth(port);
  return port;
}

function emitPlatesChanged(path?: string): void {
  if (plateTimer) clearTimeout(plateTimer);
  plateTimer = setTimeout(() => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('footprint:plates-changed', {
        path: path ?? '',
        at: new Date().toISOString(),
      });
      void mainWindow.webContents
        .executeJavaScript(
          `window.dispatchEvent(new CustomEvent('fp-plates',{detail:${JSON.stringify({ path: path ?? '' })}}))`,
        )
        .catch(() => {
          /* ignore */
        });
    }
  }, 450);
}

function watchDir(dir: string, opts: { recursive?: boolean } = {}): void {
  const recursive = opts.recursive ?? true;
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
        if (
          name.includes(`${join('assets', '')}`) ||
          name.startsWith('assets/') ||
          name.startsWith('assets\\')
        ) {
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
    w.on('error', (err: NodeJS.ErrnoException) => {
      console.warn('[desktop] watch error (re-arm)', dir, err.code ?? err.message);
      try {
        w.close();
      } catch {
        /* ignore */
      }
      const idx = watchers.indexOf(w);
      if (idx >= 0) watchers.splice(idx, 1);
      setTimeout(() => {
        watchDir(dir, { recursive });
      }, 750);
    });
    watchers.push(w);
  } catch (err) {
    console.warn('[desktop] watch failed', dir, err);
  }
}

function startWatchers(): void {
  watchDir(join(ROOT, 'public', 'data'));
  watchDir(join(ROOT, 'data'));
  watchDir(projectsDir());
  watchDir(join(ROOT, 'dist', 'client'), { recursive: false });
}

process.on('uncaughtException', (err: NodeJS.ErrnoException) => {
  const code = err.code;
  const msg = String(err.message ?? err);
  const stack = String(err.stack ?? '');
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

async function createWindow(): Promise<void> {
  const session = readSession();
  const bounds = session.windowBounds ?? { width: 1680, height: 960 };
  const winOpts: Electron.BrowserWindowConstructorOptions = {
    width: bounds.width ?? 1680,
    height: bounds.height ?? 960,
    minWidth: 1100,
    minHeight: 700,
    title: 'FootPrint — EARTH · rgb→1',
    backgroundColor: '#0a0e14',
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webviewTag: false,
    },
  };
  if (typeof bounds.x === 'number') winOpts.x = bounds.x;
  if (typeof bounds.y === 'number') winOpts.y = bounds.y;
  mainWindow = new BrowserWindow(winOpts);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  // Same-origin HTTP shell — file:// parents are blocked by Chromium CSP ('*' ≠ file:)
  const shellUrl = `http://127.0.0.1:${String(port)}/earth-shell?port=${String(port)}`;
  if (existsSync(SHELL)) {
    await mainWindow.loadURL(shellUrl);
  } else {
    await mainWindow.loadURL(`http://127.0.0.1:${String(port)}/footprint/?earth=1&view=global&keepView=1#seven-seas`);
  }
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

function stopServer(): void {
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
  void app.whenReady().then(async () => {
    seedProjects();

    ipcMain.handle('footprint:get-session', () => readSession());
    ipcMain.handle('footprint:save-session', (_e, patch: SessionPatch | undefined) =>
      writeSession(patch ?? {}),
    );
    ipcMain.handle('footprint:get-places', () => {
      const data = readJsonFile<unknown>(placesPath(), []);
      return Array.isArray(data) ? data : [];
    });
    ipcMain.handle('footprint:save-places', (_e, places: unknown) => {
      writeJsonFile(placesPath(), Array.isArray(places) ? places : []);
      return true;
    });
    ipcMain.handle('footprint:get-tours', () => {
      const data = readJsonFile<unknown>(toursPath(), []);
      return Array.isArray(data) ? data : [];
    });
    ipcMain.handle('footprint:save-tours', (_e, tours: unknown) => {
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
