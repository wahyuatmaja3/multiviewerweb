import { app, BrowserWindow, ipcMain, shell } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AppConfigState } from '../src/core/types';
import {
  applyPaneSession,
  attachWebviewSessionSync,
  clearPaneStorage,
  getGeoForSession,
  registerProxyAuthHandler,
  type PaneSessionInput,
} from './sessionManager';
import {
  connectVpnProfile,
  disconnectVpnProfile,
  fetchExternalIpInfo,
} from './vpnManager';

// Improve Linux compatibility across containers / AppImage / Wayland / X11
if (process.platform === 'linux') {
  app.commandLine.appendSwitch('disable-features', 'UseOzonePlatform');
  if (process.env.ELECTRON_NO_SANDBOX === '1') {
    app.commandLine.appendSwitch('no-sandbox');
  }
}

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.userAgentFallback =
  process.platform === 'linux'
    ? 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36'
    : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';

let mainWindow: BrowserWindow | null = null;

function getStateFilePath(): string {
  return path.join(app.getPath('userData'), 'multiviewer-state.json');
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1520,
    height: 920,
    minWidth: 1024,
    minHeight: 640,
    backgroundColor: '#090d16',
    title: 'GeoPulse Multiviewer',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      sandbox: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  registerProxyAuthHandler();

  app.on('web-contents-created', (_event, contents) => {
    if (contents.getType() === 'webview') {
      attachWebviewSessionSync(contents);
      contents.setWindowOpenHandler(({ url }) => {
        if (/^https?:\/\//i.test(url)) {
          void contents.loadURL(url);
        }
        return { action: 'deny' };
      });
    }
  });

  ipcMain.on('geo:get-sync', (event) => {
    event.returnValue = getGeoForSession(event.sender.session);
  });

  ipcMain.handle('app:get-webview-preload-url', () => {
    return pathToFileURL(path.join(__dirname, 'webviewPreload.js')).href;
  });

  ipcMain.handle('session:apply', (_event, input: PaneSessionInput) => {
    return applyPaneSession(input);
  });

  ipcMain.handle('session:clear-storage', (_event, partition: string) => {
    return clearPaneStorage(partition);
  });

  ipcMain.handle('vpn:connect', (_event, options) => {
    return connectVpnProfile(options);
  });

  ipcMain.handle('vpn:disconnect', (_event, options) => {
    return disconnectVpnProfile(options);
  });

  ipcMain.handle('network:external-ip', () => {
    return fetchExternalIpInfo();
  });

  ipcMain.handle('state:load', async (): Promise<AppConfigState | null> => {
    try {
      const raw = await fs.readFile(getStateFilePath(), 'utf8');
      return JSON.parse(raw) as AppConfigState;
    } catch {
      return null;
    }
  });

  ipcMain.handle('state:save', async (_event, state: AppConfigState) => {
    await fs.writeFile(getStateFilePath(), JSON.stringify(state, null, 2), 'utf8');
  });

  ipcMain.handle('app:open-external', async (_event, url: string) => {
    if (/^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
    }
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
