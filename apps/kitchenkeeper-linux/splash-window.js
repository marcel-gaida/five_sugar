/**
 * KitchenKeeper: the start window when the app is not started from the portable .exe, which has its own (splash/portable.nsi).
 * Both have the same design, splash/splash.html.
 */
const { BrowserWindow, app } = require('electron');
const path = require('path');

let win = null;

function open() {
  win = new BrowserWindow({
    width: 520, height: 300, useContentSize: true, center: true, show: false, frame: false, resizable: false, maximizable: false, fullscreenable: false,
    title: 'KitchenKeeper', icon: path.join(__dirname, 'icons', process.platform === 'linux' ? 'icon256.png' : 'icon.ico'), backgroundColor: '#ffffff',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  const { webContents } = win;
  webContents.once('dom-ready', () => {
    webContents.executeJavaScript(`document.documentElement.dataset.live = ''; document.getElementById('version').textContent = 'Version ' + ${JSON.stringify(app.getVersion())}; document.getElementById('status').textContent = 'Opening your library...';`).catch(() => {});
  });
  win.once('ready-to-show', () => win?.show());
  win.on('closed', () => { win = null; });
  win.loadFile(path.join(__dirname, 'splash', 'splash.html')).catch(() => {}); // it was closed before
}

function close() {
  win?.destroy();
  win = null;
}

module.exports = { open, close };
