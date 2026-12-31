const { app, BrowserWindow, ipcMain, dialog, protocol, shell, session, net, webContents } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const { writeFileSync } = require('fs');
const crypto = require('crypto');
const { DataStore, renamePattern, movePatterns, photoName } = require('./data-store');
const { readPicture } = require('./ocr');
const { Converter, documentKind, SCHEME } = require('./convert');
const links = require('./web-links');

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } }
]);

// All Yarny copies share one data folder in the user's app data.
const portableDir = process.env.PORTABLE_EXECUTABLE_DIR || (app.isPackaged ? path.dirname(app.getPath('exe')) : __dirname);
const store = new DataStore(path.join(app.getPath('userData'), 'library'));
// PDF copies of Word documents and e-books. They can be deleted at any time, because Yarny makes them again.
const converter = new Converter(path.join(app.getPath('userData'), 'copies'));

function openStore() {
  const { recovered } = store.load();
  // Bring in data that an older version kept next to the app.
  const report = store.importLegacy([
    path.join(portableDir, 'yarny_data.json'),
    path.join(portableDir, 'data', 'yarny_data.json')
  ]);
  if (report) console.log('Imported older data:', JSON.stringify(report));
  store.dailyBackup();
  if (recovered) {
    tellSplash('ready'); // the message must not be behind the start window
    dialog.showMessageBox({
      type: 'info', title: 'Yarny',
      message: 'Yarny restored your library from its newest backup.',
      detail: 'The data file was missing or damaged. Changes made after that backup may be missing.'
    });
  }
}

let mainWindow;

// The start window of the .exe (splash/portable.nsi) waits for these empty files in its own folder.
function tellSplash(step) {
  if (!process.env.YARNY_SPLASH_DIR) return;
  try { writeFileSync(path.join(process.env.YARNY_SPLASH_DIR, step), ''); } catch (e) { /* it closes by itself later */ }
}

/** Show the window once the library is on screen, so nobody looks at an empty one. */
function showWindow() {
  if (!mainWindow || mainWindow.isVisible() || mainWindow.isMinimized()) return;
  mainWindow.show();
  tellSplash('ready');
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1024,
    height: 768,
    show: !process.env.YARNY_SPLASH_DIR,
    minWidth: 800,
    minHeight: 600,
    icon: path.join(__dirname, 'icons', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      // Needed for File System Access API
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true // for saved links, see the rules in web-links.js
    },
    // Frameless transparent window for glassmorphic effect
    transparent: true,
    frame: false,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#00000000'
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?|mailto):/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  // After a full screen video in a web page, a frameless window stays at the size of the screen.
  // Windows has resized it before we hear about it, so its last quiet size is remembered.
  let normal = { bounds: mainWindow.getBounds(), maximized: false };
  let filled = false;
  let quiet = null;
  const remember = () => {
    clearTimeout(quiet);
    quiet = setTimeout(() => {
      if (mainWindow && !filled && !mainWindow.isMinimized()) normal = { bounds: mainWindow.getBounds(), maximized: mainWindow.isMaximized() };
    }, 500);
  };
  ['resize', 'move'].forEach((name) => mainWindow.on(name, remember));
  mainWindow.webContents.on('did-attach-webview', (event, page) => {
    const restore = () => setTimeout(() => {
      if (!mainWindow || !filled) return;
      filled = false;
      if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
      if (normal.maximized) mainWindow.maximize();
      else mainWindow.setBounds(normal.bounds);
    }, 100);
    page.on('enter-html-full-screen', () => { filled = true; clearTimeout(quiet); });
    page.on('leave-html-full-screen', restore);
    page.on('destroyed', restore);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    converter.stop();
  });

  mainWindow.loadFile('index.html');
  mainWindow.webContents.on('render-process-gone', showWindow);
  setTimeout(showWindow, 30000); // a very large or slow folder
}

// Documents and pictures Yarny can't open. They are only counted, so nobody wonders where they are.
const OTHER_EXTS = ['.doc', '.odt', '.rtf', '.txt', '.md', '.pages', '.mobi', '.azw', '.azw3', '.djvu', '.xps',
  '.htm', '.html', '.mht', '.heic', '.avif', '.bmp', '.tif', '.tiff', '.svg', '.zip', '.rar', '.7z'];

async function walkDir(dir, allowedExts) {
  let results = [];
  try {
    const list = await fs.readdir(dir, { withFileTypes: true });
    for (const dirent of list) {
      const fullPath = path.join(dir, dirent.name);
      if (dirent.isDirectory()) {
        results.push({
          path: fullPath,
          isDirectory: true,
          parentPath: dir
        });
        const sub = await walkDir(fullPath, allowedExts);
        results = results.concat(sub);
      } else {
        const ext = path.extname(dirent.name).toLowerCase();
        const lockFile = dirent.name.startsWith('~$'); // left by Word while a document is open
        if (allowedExts.includes(ext) && !lockFile && !store.isOwnPhoto(fullPath)) {
          const doc = documentKind(fullPath);
          const info = await fs.stat(fullPath).catch(() => null);
          const url = ext === '.url' ? await links.readLinkFile(fullPath) : undefined;
          if (url === '') continue; // a shortcut to something that is not a web page
          results.push({
            path: fullPath,
            name: dirent.name,
            parentPath: dir,
            type: url ? 'link' : ext === '.pdf' || doc ? 'pdf' : 'image', // documents are shown as a PDF copy
            url,
            doc,
            size: info?.size || 0,
            modified: Math.round(info?.mtimeMs || 0),
            added: Math.round(info?.birthtimeMs || info?.mtimeMs || 0)
          });
        } else if (OTHER_EXTS.includes(ext) && !lockFile) {
          results.push({ path: fullPath, name: dirent.name, parentPath: dir, skipped: true });
        }
      }
    }
  } catch (err) {
    console.error("Error reading dir:", err);
  }
  return results;
}

// Two open windows could overwrite each other's changes, so allow only one.
const isFirstInstance = app.requestSingleInstanceLock();
if (!isFirstInstance) app.quit();
app.on('second-instance', () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
});

app.whenReady().then(() => {
  if (!isFirstInstance) return;
  tellSplash('library');
  try {
    openStore();
  } catch (e) {
    tellSplash('ready');
    dialog.showErrorBox('Yarny could not open your library', `${e.message}\n\nNothing was changed. Your data and backups are in:\n${store.dir}`);
    app.exit(1);
    return;
  }

  const openExternal = (url) => { if (/^https?:\/\//i.test(url)) shell.openExternal(url); };
  links.guardPages(app, session, openExternal);
  ipcMain.handle('open-external', (event, url) => openExternal(String(url)));
  ipcMain.handle('link-title', (event, url) => links.linkTitle(url, net.fetch));
  ipcMain.handle('add-link', (event, dir, title, url) => links.addLink(dir, title, url));
  // Straight to the page: executeJavaScript of a webview waits until every ad and picture has loaded.
  ipcMain.handle('ask-page', (event, id, code, click) => {
    const page = webContents.fromId(Number(id));
    if (!page || page.getType() !== 'webview' || page.hostWebContents !== event.sender) throw new Error('No such page');
    return page.mainFrame.executeJavaScript(String(code), !!click);
  });
  ipcMain.handle('clear-website-data', () => links.clearWebsiteData(session));

  app.on('web-contents-created', (event, contents) => {
    if (contents.getType() === 'webview') return; // messages of websites
    contents.on('console-message', (event) => {
      console.log(`[Renderer] ${event.message}`);
    });
  });

  ipcMain.handle('app-ready', () => showWindow());

  // Library data
  ipcMain.handle('read-data', () => store.data);

  ipcMain.handle('write-data', (event, dataToMerge) => {
    try {
      store.update(dataToMerge);
      return { success: !store.lastError, error: store.lastError };
    } catch (e) {
      console.error('Error saving data:', e);
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('export-data', async () => {
    const result = await dialog.showSaveDialog(mainWindow, {
      defaultPath: path.join(app.getPath('documents'), `yarny-backup-${new Date().toLocaleDateString('en-CA')}.json`),
      filters: [{ name: 'Yarny backup', extensions: ['json'] }]
    });
    if (result.canceled) return { success: false, canceled: true };
    try {
      await fs.writeFile(result.filePath, JSON.stringify(store.exportAll(), null, 2));
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('import-data', (event, text) => {
    try {
      store.importAll(JSON.parse(text));
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof SyntaxError ? 'This is not a readable JSON file.' : e.message };
    }
  });

  ipcMain.handle('safety-backup', (event, reason) => {
    try {
      store.safetyBackup(['clear', 'tags', 'reconnect'].includes(reason) ? reason : 'change');
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('open-backups', () => shell.openPath(store.usableBackupDir()));

  const folderError = (e) => !e.code ? e.message
    : e.code === 'ENOSPC' ? 'There is not enough space there.'
    : 'Yarny can\'t save files there. Check that the folder is available, or choose another one.';
  ipcMain.handle('backup-folder', () => store.backupStatus());
  ipcMain.handle('set-backup-folder', (event, dir) => {
    try {
      return { success: true, ...store.setBackupFolder(dir), ...store.backupStatus() };
    } catch (e) {
      console.error('Could not change the backup folder:', e.message);
      return { success: false, error: folderError(e) };
    }
  });

  // Project photos
  ipcMain.handle('save-photo', (event, bytes, patternName) => {
    try {
      const name = photoName(patternName, crypto.randomBytes(4).toString('hex'));
      store.savePhoto(name, bytes);
      return { success: true, name };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });
  ipcMain.handle('read-photo', async (event, name) => {
    const file = store.findPhoto(name);
    try { return file ? await fs.readFile(file) : null; } catch { return null; }
  });

  const photoFolder = () => ({ path: store.photoDir, isDefault: store.photoDir === store.defaultPhotoDir });
  ipcMain.handle('photo-folder', photoFolder);
  ipcMain.handle('set-photo-folder', (event, dir) => {
    try {
      return { success: true, ...store.setPhotoFolder(dir), ...photoFolder() };
    } catch (e) {
      console.error('Could not change the photo folder:', e.message);
      return { success: false, error: folderError(e) };
    }
  });
  ipcMain.handle('show-photo', (event, name) => {
    const file = store.findPhoto(name);
    if (file) shell.showItemInFolder(file);
    else shell.openPath(store.photoDir);
  });

  // Text recognition for patterns that are only pictures
  ipcMain.handle('read-picture', async (event, bytes) => {
    try {
      return { success: true, items: await readPicture(bytes) };
    } catch (e) {
      console.error('Text recognition failed:', e.message);
      return { success: false, error: e.message };
    }
  });

  // Handle window controls
  ipcMain.on('window-control', (event, action) => {
    if (!mainWindow) return;
    if (action === 'minimize') mainWindow.minimize();
    if (action === 'maximize') {
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      else mainWindow.maximize();
    }
    if (action === 'close') mainWindow.close();
  });

  // Native File Dialog
  ipcMain.handle('select-folder', async (event, options) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      ...(options?.title ? { title: options.title } : {}),
      ...(options?.pictures ? { defaultPath: app.getPath('pictures') } : {}),
      properties: ['openDirectory']
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  // Scan Directory. Returns null if the folder can't be reached, which is not the same as an empty folder.
  ipcMain.handle('scan-dir', async (event, rootDir, allowedExts) => {
    if (!await fs.readdir(rootDir).then(() => true, () => false)) return null;
    return await walkDir(rootDir, allowedExts);
  });

  // Which of these files are really gone? Anything unclear, such as no permission, does not count.
  ipcMain.handle('missing-files', async (event, paths) => {
    const gone = await Promise.all(paths.map((p) => fs.stat(p).then(() => false, (e) => e.code === 'ENOENT' || e.code === 'ENOTDIR')));
    return paths.filter((p, i) => gone[i]);
  });

  // Rename File
  ipcMain.handle('rename-file', (event, oldPath, newName) => renamePattern(oldPath, newName));

  ipcMain.handle('create-folder', async (event, targetPath) => {
    try {
      await fs.mkdir(targetPath, { recursive: true });
      return true;
    } catch (e) {
      console.error(e);
      return false;
    }
  });

  // Move Files
  ipcMain.handle('move-files', (event, filePaths, targetDir) => movePatterns(filePaths, targetDir));

  // Show in Folder
  ipcMain.handle('show-in-folder', (event, filePath) => {
    shell.showItemInFolder(filePath);
  });

  // Open Path directly
  ipcMain.handle('open-path', (event, filePath) => {
    shell.openPath(filePath);
  });

  // Show Folder Context Menu
  ipcMain.handle('show-folder-context-menu', (event) => {
    return new Promise((resolve) => {
      const { Menu } = require('electron');
      const menu = Menu.buildFromTemplate([
        { label: 'Hide from List', click: () => resolve('hide') },
        { type: 'separator' },
        { label: 'Delete Folder', click: () => resolve('delete') }
      ]);
      menu.popup();
      menu.on('menu-will-close', () => setTimeout(() => resolve(null), 100));
    });
  });

  // Show Bookmark Context Menu
  ipcMain.handle('show-bookmark-context-menu', () => {
    return new Promise((resolve) => {
      const { Menu } = require('electron');
      const menu = Menu.buildFromTemplate([
        { label: 'Delete Bookmark', click: () => resolve('delete') }
      ]);
      menu.on('menu-will-close', () => setTimeout(() => resolve(null), 100));
      menu.popup();
    });
  });

  // Delete Folder
  ipcMain.handle('delete-folder', async (event, folderPath) => {
    try {
      await shell.trashItem(folderPath);
      return true;
    } catch (e) {
      console.error(e);
      return false;
    }
  });

  // Make the PDF copy of a Word document or e-book, if there is none yet
  ipcMain.handle('prepare-file', async (event, filePath) => {
    const report = (done, total) => { if (!event.sender.isDestroyed()) event.sender.send('prepare-progress', filePath, done, total); };
    try {
      if (documentKind(filePath)) await converter.pdfFor(filePath, report);
      return { success: true };
    } catch (e) {
      console.error('Could not make a PDF copy of', filePath, e.message);
      return { success: false, reason: e.reason || '' };
    }
  });

  // Read File Buffer
  ipcMain.handle('read-file-buffer', async (event, filePath) => {
    try {
      const data = await fs.readFile(documentKind(filePath) ? await converter.pdfFor(filePath) : filePath);
      return data;
    } catch (e) {
      console.error(e);
      return null;
    }
  });

  createWindow();
  converter.clean();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Save anything still waiting before the app closes.
app.on('will-quit', () => {
  try { store.flush(); } catch (e) { console.error('Could not save on exit:', e); }
});
