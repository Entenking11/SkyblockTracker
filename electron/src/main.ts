import fs from 'node:fs';
import type http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, nativeTheme, Notification as ElectronNotification, session, shell, Tray } from 'electron';
import { ensurePersistentDataPaths } from './dataMigration.js';
import { DesktopUpdater } from './updater.js';
import {
  applyCompactMode,
  COMPACT_MIN_HEIGHT,
  COMPACT_MIN_WIDTH,
  loadCompactState,
  loadWindowState,
  NORMAL_MIN_HEIGHT,
  NORMAL_MIN_WIDTH,
  saveWindowState,
} from './windowState.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Allow isolated userData path during automated smoke verification
if (process.env.TRACKER_USER_DATA_DIR) {
  app.setPath('userData', process.env.TRACKER_USER_DATA_DIR);
}

app.setAppUserModelId('com.skyblock.mining-tracker');

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let balloonDismissTimer: NodeJS.Timeout | null = null;
let httpServer: http.Server | null = null;
let serverContext: {
  db: {
    close(): void;
    getSettings?: () => { minimizeToTrayOnClose?: boolean; language?: 'de' | 'en' };
  };
  scheduler: { start(): void; stop(): void; checkAndRunIfDue(): Promise<void> };
  iconCache?: { warmMissingIcons(): Promise<number> };
  profileSync?: { start(): void; stop(): void };
  mayorSync?: { start(): void; stop(): void };
  eventBus?: { closeAll(): void };
} | null = null;
let appIconPath: string | null = null;
let isQuitting = false;
let internalPort = 0;
let updater: DesktopUpdater | null = null;

function shutdownBackendAndTray(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    saveWindowState(app.getPath('userData'), mainWindow);
  }
  if (serverContext) {
    try {
      serverContext.scheduler.stop();
      serverContext.profileSync?.stop();
      serverContext.mayorSync?.stop();
      serverContext.eventBus?.closeAll();
    } catch {
      // Ignore
    }
  }
  if (httpServer) {
    try {
      httpServer.close();
    } catch {
      // Ignore
    }
    httpServer = null;
  }
  if (serverContext) {
    try {
      serverContext.db.close();
    } catch {
      // Ignore
    }
    serverContext = null;
  }
  if (balloonDismissTimer) {
    clearTimeout(balloonDismissTimer);
    balloonDismissTimer = null;
  }
  if (tray) {
    tray.destroy();
    tray = null;
  }
}

function formatErrorDetails(err: unknown): string {
  if (err instanceof Error) {
    return err.stack || err.message;
  }
  return String(err);
}

function logStartupError(err: unknown): string | null {
  const details = formatErrorDetails(err);
  console.error('[Electron Startup Error]', details);
  try {
    const userDataDir = app.getPath('userData');
    fs.mkdirSync(userDataDir, { recursive: true });
    const logPath = path.join(userDataDir, 'startup.log');
    const line = `[${new Date().toISOString()}] ${details}\n\n`;
    fs.appendFileSync(logPath, line, 'utf8');
    return logPath;
  } catch {
    return null;
  }
}

process.on('uncaughtException', (err) => {
  logStartupError(err);
});

process.on('unhandledRejection', (reason) => {
  logStartupError(reason);
});

function resolveFirstExisting(candidates: string[]): string | null {
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function getAppResources() {
  const appPath = app.getAppPath();
  const unpackedBase = app.isPackaged ? path.join(process.resourcesPath, 'app.asar.unpacked') : appPath;
  const repoRoot = path.resolve(__dirname, '../..');

  const serverEntry = resolveFirstExisting([
    path.join(appPath, 'server', 'index.js'),
    path.join(repoRoot, 'server', 'dist', 'index.js'),
  ]);

  const clientDistDir = resolveFirstExisting([
    path.join(unpackedBase, 'client', 'dist'),
    path.join(appPath, 'client', 'dist'),
    path.join(repoRoot, 'client', 'dist'),
  ]);

  const iconPath = resolveFirstExisting([
    path.join(unpackedBase, 'electron', 'assets', 'icon.ico'),
    path.join(appPath, 'electron', 'assets', 'icon.ico'),
    path.join(repoRoot, 'electron', 'assets', 'icon.ico'),
    path.join(unpackedBase, 'electron', 'assets', 'icon.png'),
    path.join(appPath, 'electron', 'assets', 'icon.png'),
    path.join(repoRoot, 'electron', 'assets', 'icon.png'),
  ]);

  const trayIconPath = resolveFirstExisting([
    path.join(unpackedBase, 'electron', 'assets', 'tray.png'),
    path.join(appPath, 'electron', 'assets', 'tray.png'),
    path.join(repoRoot, 'electron', 'assets', 'tray.png'),
    path.join(unpackedBase, 'electron', 'assets', 'icon.ico'),
    path.join(appPath, 'electron', 'assets', 'icon.ico'),
    path.join(repoRoot, 'electron', 'assets', 'icon.ico'),
  ]) ?? iconPath;

  const preloadPath = resolveFirstExisting([
    path.join(appPath, 'electron', 'preload.cjs'),
    path.join(repoRoot, 'electron', 'preload.cjs'),
  ]);

  const legacyDataDirs = [path.join(repoRoot, 'server', 'data')];

  return { serverEntry, clientDistDir, iconPath, trayIconPath, preloadPath, legacyDataDirs };
}

function isLocalhostUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
  } catch {
    return false;
  }
}

function showAndFocusWindow(): void {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function updateTrayMenu(lang: 'de' | 'en'): void {
  if (!tray) return;
  const openLabel = lang === 'en' ? 'Open' : 'Öffnen';
  const quitLabel = lang === 'en' ? 'Quit completely' : 'Vollständig beenden';

  const contextMenu = Menu.buildFromTemplate([
    {
      label: openLabel,
      click: () => showAndFocusWindow(),
    },
    { type: 'separator' },
    {
      label: quitLabel,
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
}

function createTray(trayIconPath: string | null, lang: 'de' | 'en' = 'de'): void {
  const image = trayIconPath ? nativeImage.createFromPath(trayIconPath) : nativeImage.createEmpty();
  tray = new Tray(image);
  tray.setToolTip('SkyBlock Tracker');
  updateTrayMenu(lang);
  tray.on('click', () => showAndFocusWindow());
  tray.on('double-click', () => showAndFocusWindow());
  tray.on('balloon-click', () => showAndFocusWindow());
}

async function startInternalBackend(
  serverEntry: string,
  dbPath: string,
  iconsDir: string,
  clientDistDir: string | null
): Promise<number> {
  const serverModule = await import(pathToFileURL(serverEntry).href);
  const created = serverModule.createApp({
    dbPath,
    iconsDir,
    clientDistDir: clientDistDir ?? undefined,
  });
  serverContext = created;

  return new Promise<number>((resolve, reject) => {
    const srv: http.Server = created.app.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Interner Server-Port konnte nicht ermittelt werden.'));
        return;
      }
      httpServer = srv;
      created.scheduler.start();
      created.profileSync?.start();
      if (process.env.TRACKER_SMOKE_TEST !== '1') {
        created.mayorSync?.start();
        setTimeout(() => {
          void created.scheduler.checkAndRunIfDue();
        }, 2000).unref();
        setTimeout(() => {
          void created.iconCache?.warmMissingIcons();
        }, 3000).unref();
      }
      resolve(addr.port);
    });
    srv.on('error', reject);
  });
}

async function runSmokeTestIfRequested(dbPath: string, port: number): Promise<void> {
  if (process.env.TRACKER_SMOKE_TEST !== '1') return;

  const reportPath = process.env.TRACKER_SMOKE_REPORT;
  try {
    const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
    const health = (await healthRes.json()) as { ok?: boolean };

    const stateRes = await fetch(`http://127.0.0.1:${port}/api/state`);
    const state = (await stateRes.json()) as { items?: unknown[]; settings?: { unlockedForgeSlots?: number } };

    // Verify SQLite write + read persistence
    await fetch(`http://127.0.0.1:${port}/api/inventory/titanium`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantityBase: 4321 }),
    });
    const state2 = (await (await fetch(`http://127.0.0.1:${port}/api/state`)).json()) as {
      inventoryPool?: Record<string, number>;
    };

    const report = {
      serverStarted: Boolean(health.ok),
      port,
      windowLoaded: Boolean(mainWindow && !mainWindow.isDestroyed()),
      trayCreated: Boolean(tray),
      itemsCount: state.items?.length ?? 0,
      unlockedForgeSlots: state.settings?.unlockedForgeSlots ?? 0,
      dbPersisted: fs.existsSync(dbPath) && state2.inventoryPool?.['titanium'] === 4321,
      dbPath,
    };

    if (reportPath) {
      fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
    }
  } finally {
    isQuitting = true;
    app.quit();
  }
}

async function bootstrap(): Promise<void> {
  // Follow Windows so the in-app "System" theme option sees the real light/dark preference.
  nativeTheme.themeSource = 'system';
  Menu.setApplicationMenu(null);

  // Grant desktop notifications cleanly inside Electron
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === 'notifications');
  });

  const userDataDir = app.getPath('userData');
  const resources = getAppResources();
  if (!resources.serverEntry) {
    throw new Error('Backend server/dist/index.js nicht gefunden.');
  }

  const persistent = ensurePersistentDataPaths(userDataDir, resources.legacyDataDirs);
  if (process.env.TRACKER_SMOKE_TEST === '1') console.log('[smoke] paths ready:', persistent.dbPath);
  internalPort = await startInternalBackend(
    resources.serverEntry,
    persistent.dbPath,
    persistent.iconsDir,
    resources.clientDistDir
  );
  if (process.env.TRACKER_SMOKE_TEST === '1') console.log('[smoke] backend listening on port:', internalPort);

  const initialSettings = serverContext?.db.getSettings?.();
  const initialLang = initialSettings?.language === 'en' ? 'en' : 'de';
  appIconPath = resources.iconPath;
  createTray(resources.trayIconPath, initialLang);
  if (process.env.TRACKER_SMOKE_TEST === '1') console.log('[smoke] tray created');

  const winState = loadWindowState(userDataDir);
  const startCompact = loadCompactState(userDataDir).compact;
  const winIcon = resources.iconPath ? nativeImage.createFromPath(resources.iconPath) : null;
  mainWindow = new BrowserWindow({
    x: winState.x,
    y: winState.y,
    width: winState.width,
    height: winState.height,
    minWidth: startCompact ? COMPACT_MIN_WIDTH : NORMAL_MIN_WIDTH,
    minHeight: startCompact ? COMPACT_MIN_HEIGHT : NORMAL_MIN_HEIGHT,
    title: 'SkyBlock Mining & Forging Tracker',
    icon: winIcon && !winIcon.isEmpty() ? winIcon : (resources.iconPath ?? undefined),
    backgroundColor: '#121316',
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#191b1f',
      symbolColor: '#bfc3c9',
      height: 56,
    },
    show: process.env.TRACKER_SMOKE_TEST !== '1',
    webPreferences: {
      preload: resources.preloadPath ?? undefined,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  if (winState.isMaximized && process.env.TRACKER_SMOKE_TEST !== '1') {
    mainWindow.maximize();
  }

  // Open external links (e.g. Hypixel Wiki) in default system browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!isLocalhostUrl(url) && (url.startsWith('https://') || url.startsWith('http://'))) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isLocalhostUrl(url)) {
      event.preventDefault();
      if (url.startsWith('https://') || url.startsWith('http://')) {
        void shell.openExternal(url);
      }
    }
  });

  // Minimize silently to System Tray on close (X) if enabled, otherwise quit completely
  mainWindow.on('close', (event) => {
    saveWindowState(userDataDir, mainWindow!);
    const minimizeToTray = serverContext?.db.getSettings?.().minimizeToTrayOnClose ?? true;
    if (!isQuitting && minimizeToTray) {
      event.preventDefault();
      mainWindow?.hide();
    } else if (!isQuitting) {
      isQuitting = true;
      app.quit();
    }
  });

  updater = new DesktopUpdater((updateState) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('desktop:update-status', updateState);
    }
  });

  const targetUrl = process.env.ELECTRON_DEV_URL || `http://127.0.0.1:${internalPort}/`;
  if (process.env.TRACKER_SMOKE_TEST === '1') console.log('[smoke] loading URL:', targetUrl);
  mainWindow.webContents.once('did-finish-load', () => {
    if (process.env.TRACKER_SMOKE_TEST === '1') console.log('[smoke] did-finish-load fired');
    if (updater && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('desktop:update-status', updater.getState());
    }
    updater?.startStartupCheck();
    void runSmokeTestIfRequested(persistent.dbPath, internalPort);
  });
  mainWindow.webContents.once('did-fail-load', (_e, code, desc) => {
    if (process.env.TRACKER_SMOKE_TEST === '1') console.error('[smoke] did-fail-load:', code, desc);
  });
  await mainWindow.loadURL(targetUrl);
  if (process.env.TRACKER_SMOKE_TEST === '1') console.log('[smoke] loadURL resolved');
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

ipcMain.on(
  'desktop:settings-changed',
  (_event, payload: { language?: string; titleBar?: { color?: unknown; symbolColor?: unknown } } | undefined) => {
    if (payload?.language === 'de' || payload?.language === 'en') {
      updateTrayMenu(payload.language);
    }
    const bar = payload?.titleBar;
    if (
      bar &&
      typeof bar.color === 'string' &&
      typeof bar.symbolColor === 'string' &&
      HEX_COLOR.test(bar.color) &&
      HEX_COLOR.test(bar.symbolColor) &&
      mainWindow &&
      !mainWindow.isDestroyed()
    ) {
      mainWindow.setTitleBarOverlay({ color: bar.color, symbolColor: bar.symbolColor, height: 56 });
      mainWindow.setBackgroundColor(bar.color);
    }
  }
);

ipcMain.on('desktop:set-compact', (_event, compact: unknown) => {
  if (typeof compact === 'boolean' && mainWindow && !mainWindow.isDestroyed()) {
    applyCompactMode(app.getPath('userData'), mainWindow, compact);
  }
});

ipcMain.on('desktop:tray-tooltip', (_event, tooltip: unknown) => {
  if (tray && !tray.isDestroyed() && typeof tooltip === 'string' && tooltip.trim()) {
    tray.setToolTip(tooltip.trim().slice(0, 120));
  }
});

ipcMain.handle(
  'desktop:show-notification',
  (_event, payload: { title?: string; body?: string; silent?: boolean } | undefined) => {
    const title = String(payload?.title || 'SkyBlock Mining Tracker');
    const body = String(payload?.body || '');

    // Windows 10/11 suppresses Toast notifications for unpacked/portable .exe without Start Menu shortcut;
    // tray.displayBalloon works reliably on Windows 10/11 for portable binaries.
    if (process.platform === 'win32' && tray && !tray.isDestroyed()) {
      if (balloonDismissTimer) {
        clearTimeout(balloonDismissTimer);
        balloonDismissTimer = null;
      }
      const customIcon = appIconPath ? nativeImage.createFromPath(appIconPath) : undefined;
      tray.displayBalloon({
        icon: customIcon && !customIcon.isEmpty() ? customIcon : undefined,
        iconType: customIcon && !customIcon.isEmpty() ? 'custom' : 'info',
        title,
        content: body,
        noSound: Boolean(payload?.silent),
        respectQuietTime: false,
      });
      balloonDismissTimer = setTimeout(() => {
        balloonDismissTimer = null;
        if (tray && !tray.isDestroyed()) {
          try {
            tray.removeBalloon();
          } catch {
            // Ignore if tray is already gone
          }
        }
      }, 5000);
      return { ok: true };
    }

    if (!ElectronNotification.isSupported()) {
      return { ok: false, reason: 'unsupported' };
    }
    const notification = new ElectronNotification({
      title,
      body,
      icon: appIconPath ?? undefined,
      silent: Boolean(payload?.silent),
    });
    notification.on('click', () => showAndFocusWindow());
    notification.show();
    return { ok: true };
  }
);

ipcMain.handle('desktop:get-app-version', () => app.getVersion());

ipcMain.handle('desktop:get-update-status', () => updater?.getState() ?? null);

ipcMain.handle('desktop:check-for-updates', async () => {
  if (!updater) {
    return {
      status: 'error',
      currentVersion: app.getVersion(),
      availableVersion: null,
      progressPct: null,
      errorMessage: 'Updater not initialized',
      devMode: !app.isPackaged,
    };
  }
  return updater.checkNow();
});

ipcMain.handle('desktop:quit-and-install', () => {
  if (!updater) return false;
  return updater.quitAndInstall(() => {
    isQuitting = true;
    shutdownBackendAndTray();
  });
});

app.on('second-instance', () => {
  showAndFocusWindow();
});

app.on('before-quit', () => {
  isQuitting = true;
  shutdownBackendAndTray();
});

app.on('window-all-closed', () => {
  // Keep running in System Tray until user selects "Vollständig beenden"
  if (isQuitting) {
    app.quit();
  }
});

if (gotSingleInstanceLock) {
  app.whenReady().then(() => bootstrap()).catch((err) => {
    const logPath = logStartupError(err);
    if (process.env.TRACKER_SMOKE_TEST !== '1') {
      const message = err instanceof Error ? err.message : String(err);
      const logHint = logPath ? `\n\nLog-Datei: ${logPath}` : '';
      dialog.showErrorBox(
        'SkyBlock Mining Tracker – Startfehler',
        `Die Anwendung konnte nicht gestartet werden:\n\n${message}${logHint}`
      );
    }
    isQuitting = true;
    app.quit();
  });
}
