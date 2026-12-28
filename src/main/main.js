const { app, BrowserWindow, ipcMain, Menu, net, shell } = require('electron');
const path = require('path');
const { JsonStore } = require('./store');
const { compareVersions } = require('./version');

let mainWindow = null;

function getDataPath(filename) {
  return path.join(app.getPath('userData'), filename);
}

const tracks = new JsonStore(() => getDataPath('tracker-data.json'), (data) => Array.isArray(data?.tracks));
const settingsStore = new JsonStore(() => getDataPath('settings.json'), (data) => !!data && typeof data === 'object');

function isSafeExternalUrl(url) {
  try {
    const parsed = new URL(String(url));
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function createWindow() {
  Menu.setApplicationMenu(null);

  const isSmoke = process.argv.includes('--smoke-test');

  mainWindow = new BrowserWindow({
    width: 980,
    height: 780,
    minWidth: 460,
    minHeight: 500,
    show: !isSmoke,
    backgroundColor: '#111318',
    title: 'GrindLog',
    icon: path.join(__dirname, '../../build/icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  if (isSmoke) {
    const errors = [];
    mainWindow.webContents.on('console-message', (_e, level, msg) => {
      if (level >= 2) errors.push(msg);
    });
    mainWindow.webContents.on('did-finish-load', async () => {
      try {
        await new Promise((r) => setTimeout(r, 400));
        const res = await mainWindow.webContents.executeJavaScript(`({
          title: document.title,
          brand: document.querySelector('.bn span')?.textContent,
          heading: document.querySelector('#app h1')?.textContent,
          emptyCard: document.querySelector('.empty-home h2')?.textContent,
          hasApi: !!window.desktopAPI
        })`);
        console.log('SMOKE_RESULT:', JSON.stringify({ ...res, errors }));
        app.exit(errors.length ? 1 : 0);
      } catch (err) {
        console.error('SMOKE_ERROR:', err);
        app.exit(1);
      }
    });
  }

  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const currentUrl = mainWindow.webContents.getURL();
    if (url !== currentUrl && isSafeExternalUrl(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  mainWindow.on('enter-full-screen', () => {
    mainWindow?.webContents.send('window:fullscreen-changed', true);
  });

  mainWindow.on('leave-full-screen', () => {
    mainWindow?.webContents.send('window:fullscreen-changed', false);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('store:load', () => tracks.load());
ipcMain.handle('store:save', (_event, data) => tracks.save(data));

const DEFAULT_UPDATE_SOURCE = 'Arekes101/grindlog';

ipcMain.handle('settings:load', async () => {
  const { data } = await settingsStore.load();
  return { ...data, updateSource: data?.updateSource || DEFAULT_UPDATE_SOURCE };
});

ipcMain.handle('settings:save', (_event, settings) => settingsStore.save(settings));

ipcMain.handle('app:get-info', () => {
  return {
    name: 'GrindLog',
    version: app.getVersion(),
    dataPath: getDataPath('tracker-data.json'),
    defaultUpdateSource: DEFAULT_UPDATE_SOURCE
  };
});

ipcMain.handle('app:check-update', async (_event, sourceInput) => {
  const currentVersion = app.getVersion();
  const raw = String(sourceInput || DEFAULT_UPDATE_SOURCE).trim();
  if (!raw) {
    return { ok: false, error: 'Enter a GitHub repository (owner/repo) or a version JSON URL.' };
  }

  let fetchUrl = raw;
  let isGitHubApi = false;
  if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(raw)) {
    fetchUrl = `https://api.github.com/repos/${raw}/releases/latest`;
    isGitHubApi = true;
  } else if (!isSafeExternalUrl(raw)) {
    return { ok: false, error: 'Invalid URL. Use owner/repo or https://...' };
  }

  try {
    const res = await net.fetch(fetchUrl, {
      headers: {
        'User-Agent': `GrindLog/${currentVersion}`,
        Accept: 'application/json'
      }
    });
    if (!res.ok) {
      if (isGitHubApi && res.status === 404) {
        return {
          ok: true,
          currentVersion,
          latestVersion: currentVersion,
          hasUpdate: false,
          downloadUrl: '',
          notes: `No releases published yet on ${raw}.`
        };
      }
      return { ok: false, error: `Update check returned HTTP ${res.status}.` };
    }
    const json = await res.json();

    let latestVersion = '';
    let downloadUrl = '';
    let notes = '';

    if (isGitHubApi || json.tag_name) {
      latestVersion = String(json.tag_name || json.name || '').replace(/^v/i, '');
      const exeAsset = Array.isArray(json.assets)
        ? json.assets.find((a) => /setup.*\.exe$/i.test(a.name)) || json.assets.find((a) => /\.exe$/i.test(a.name))
        : null;
      downloadUrl = (exeAsset && exeAsset.browser_download_url) || json.html_url || '';
      notes = String(json.body || '').slice(0, 600);
    } else {
      latestVersion = String(json.version || '').replace(/^v/i, '');
      downloadUrl = String(json.url || json.downloadUrl || '');
      notes = String(json.notes || '').slice(0, 600);
    }

    if (!latestVersion) {
      return { ok: false, error: 'Could not read version number from update source.' };
    }

    const hasUpdate = compareVersions(latestVersion, currentVersion) > 0;
    return {
      ok: true,
      currentVersion,
      latestVersion,
      hasUpdate,
      downloadUrl: isSafeExternalUrl(downloadUrl) ? downloadUrl : '',
      notes
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'Could not reach update server.' };
  }
});

ipcMain.handle('shell:open-external', async (_event, url) => {
  if (isSafeExternalUrl(url)) {
    await shell.openExternal(url);
    return true;
  }
  return false;
});

ipcMain.handle('window:toggle-fullscreen', () => {
  if (!mainWindow) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
});

ipcMain.handle('window:is-fullscreen', () => {
  return mainWindow ? mainWindow.isFullScreen() : false;
});

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Finish writing before the app closes.
let flushed = false;
app.on('before-quit', (event) => {
  if (flushed) return;
  event.preventDefault();
  Promise.all([tracks.idle(), settingsStore.idle()]).then(() => {
    flushed = true;
    app.quit();
  });
});
