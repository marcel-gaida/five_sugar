const { app, BrowserWindow, ipcMain, dialog, shell, session, protocol, powerSaveBlocker, net, webContents } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const { writeFileSync } = require('fs');
const { DataStore, renameRecipe, renameFolder, createFolder, transferRecipes, saveNewFile, replaceOwnRecipe } = require('./data-store');
const { Converter, documentKind, SCHEME } = require('./convert');
const { CookbookMaker } = require('./cookbook-maker');
const { FONT_FILES } = require('./cookbook-pages');
const { WebSaver, noteFor } = require('./web-saver');
const { addVideo } = require('./post-recipe');
const { readPicture } = require('./ocr');
const links = require('./web-links');
const inbox = require('./inbox');
const startWindow = require('./splash-window');
const { appFolder } = require('./app-folder');
const { askWhere } = require('./save-dialog');

const isLinux = process.platform === 'linux';

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } }
]);

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
  process.exit(0);
} else {
  app.on('second-instance', (event, commandLine, workingDirectory) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

// Determine the path for the portable data file
// If running as a portable exe or AppImage, use the folder where that file is, see app-folder.js
const portableDir = appFolder({ isPackaged: app.isPackaged, exe: app.getPath('exe'), source: __dirname });
const dataDir = path.join(portableDir, 'data');
const store = new DataStore(dataDir);
// PDF copies of Word documents and e-books. They can be deleted at any time, because they are made again.
const converter = new Converter(path.join(dataDir, 'copies'));
const cookbook = new CookbookMaker(converter);
const webSaver = new WebSaver();

function openStore() {
  const { recovered } = store.load();
  store.dailyBackup();
  if (recovered) {
    tellSplash('ready'); // the message must not be behind the start window
    dialog.showMessageBox({
      type: 'info', title: 'KitchenKeeper',
      message: 'KitchenKeeper restored your library from its newest backup.',
      detail: 'The data file was missing or damaged. Changes made after that backup may be missing.'
    });
  }
}

let mainWindow;
let started = false; // the main window was made

// Only the window of KitchenKeeper may ask for files and data, never a web page or a saved page shown in it.
const isApp = (event) => !!mainWindow && !mainWindow.isDestroyed() && event.sender === mainWindow.webContents && event.senderFrame === event.sender.mainFrame;
const handle = (name, work) => ipcMain.handle(name, (event, ...args) => {
  if (!isApp(event)) throw new Error('Not allowed');
  return work(event, ...args);
});
const listen = (name, work) => ipcMain.on(name, (event, ...args) => { if (isApp(event)) work(event, ...args); });

// The start window of the .exe (splash/portable.nsi) waits for these empty files in its own folder.
// Started in another way, KitchenKeeper shows the same window itself.
function tellSplash(step) {
  if (!process.env.KITCHENKEEPER_SPLASH_DIR) {
    if (step === 'library') startWindow.open();
    else startWindow.close();
    return;
  }
  try { writeFileSync(path.join(process.env.KITCHENKEEPER_SPLASH_DIR, step), ''); } catch (e) { /* it closes by itself later */ }
}

/** Show the window once the library is on screen, so nobody looks at an empty one. */
function showWindow() {
  if (!mainWindow || mainWindow.isVisible() || mainWindow.isMinimized()) return;
  mainWindow.show();
  tellSplash('ready');
}

/** Hand a link to the system. Only web pages, so a recipe can't start other programs. */
async function openLink(url) {
  let allowed = false;
  try { allowed = ['https:', 'http:'].includes(new URL(url).protocol); } catch (e) {}
  if (!allowed) return { success: false, error: 'This kind of link is not opened.' };
  try {
    await shell.openExternal(url);
    return { success: true };
  } catch (err) {
    console.error('Failed to open external url:', err);
    return { success: false, error: err.message };
  }
}

async function createWindow() {
  started = true;
  mainWindow = new BrowserWindow({
    width: 1024,
    height: 768,
    show: false, // see showWindow
    minWidth: 800,
    minHeight: 600,
    icon: path.join(__dirname, 'icons', isLinux ? 'icon256.png' : 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      // Needed for File System Access API
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: true // for saved links, see web-links.js
    },
    // The app draws its own title bar
    frame: false,
    titleBarStyle: 'hiddenInset',
    // Seen for a moment, until the page is there. The same colors as --color-bg in style.css.
    backgroundColor: { dark: '#1c1c1e', solarized: '#002b36' }[store.data.settings?.theme] || '#f5f9f8'
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openLink(url);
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

  // The windows that prepare documents and save web pages are hidden and must not keep the app running.
  mainWindow.on('closed', () => {
    mainWindow = null;
    startWindow.close();
    converter.stop();
    webSaver.stop();
  });

  mainWindow.webContents.on('render-process-gone', showWindow);
  setTimeout(showWindow, 30000); // a very large or slow folder
  mainWindow.loadFile('index.html');
}

async function walkDir(dir, allowedExts) {
  let results = [];
  try {
    const list = await fs.readdir(dir, { withFileTypes: true });
    for (const dirent of list) {
      const fullPath = path.join(dir, dirent.name);
      if (isLinux && dirent.isDirectory() && /^\.Trash(-\d+)?$/.test(dirent.name)) continue; // the trash of a USB drive
      if (dirent.isDirectory()) {
        results.push({
          path: fullPath,
          name: dirent.name,
          isDirectory: true,
          parentPath: dir
        });
        const sub = await walkDir(fullPath, allowedExts);
        results = results.concat(sub);
      } else {
        const ext = path.extname(dirent.name).toLowerCase();
        if (allowedExts.includes(ext) && !dirent.name.startsWith('~$')) { // Word keeps a ~$ file while a document is open
          const doc = documentKind(fullPath);
          const url = ext === '.url' ? await links.readLinkFile(fullPath) : undefined;
          if (url === '') continue; // a shortcut to something else
          const info = await fs.stat(fullPath).catch(() => null);
          results.push({
            path: fullPath,
            name: dirent.name,
            parentPath: dir,
            size: info?.size,
            modified: info ? Math.round(info.mtimeMs) : undefined,
            added: info ? Math.round(info.birthtimeMs || info.mtimeMs) : 0,
            doc,
            url,
            type: url ? 'link' : ext === '.pdf' || doc ? 'pdf' : (ext === '.html' || ext === '.htm' ? 'html' : 'image')
          });
        }
      }
    }
  } catch (err) {
    console.error("Error reading dir:", err);
  }
  return results;
}

app.whenReady().then(() => {
  tellSplash('library');
  try {
    openStore();
  } catch (e) {
    tellSplash('ready');
    dialog.showErrorBox('KitchenKeeper could not open your library', `${e.message}\n\nNothing was changed. Your data and backups are in:\n${store.dir}\n\nTo start with an empty library, move kv_data.json out of that folder.`);
    app.exit(1);
    return;
  }

  // Camera, location, notifications and the rest are never needed. Copying the shopping list is.
  const allowed = permission => permission === 'clipboard-sanitized-write';
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => callback(allowed(permission)));
  session.defaultSession.setPermissionCheckHandler((webContents, permission) => allowed(permission));

  links.guardPages(app, session, openLink);
  app.on('web-contents-created', (event, contents) => {
    if (contents.getType() === 'webview') return; // live pages have their own rules
    contents.on('console-message', (event) => {
      if (webSaver.owns(contents)) return;
      console.log(`[Renderer] ${event.message}`);
    });
    // Neither this window nor a saved page in it can go to another page.
    contents.on('will-frame-navigate', (details) => {
      if (webSaver.owns(contents)) {
        // A page that is being saved may redirect, but only to other web pages.
        if (!/^(https?:|blob:|about:)/i.test(details.url)) details.preventDefault();
        return;
      }
      if (details.isMainFrame || !/^(blob:|about:blank$)/.test(details.url)) details.preventDefault();
    });
  });

  handle('app-ready', () => showWindow());

  // Library data
  handle('read-data', () => store.data);

  handle('write-data', (event, dataToMerge) => {
    try {
      store.update(dataToMerge);
      return { success: !store.lastError, error: store.lastError };
    } catch (e) {
      console.error('Error saving data:', e);
      return { success: false, error: e.message };
    }
  });

  handle('export-data', async () => {
    const filePath = await askWhere(dialog, mainWindow, {
      defaultPath: path.join(app.getPath('documents'), `kitchenkeeper-backup-${new Date().toLocaleDateString('en-CA')}.json`),
      filters: [{ name: 'KitchenKeeper backup', extensions: ['json'] }]
    });
    if (!filePath) return { success: false, canceled: true };
    try {
      await fs.writeFile(filePath, JSON.stringify(store.exportAll(), null, 2));
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  handle('save-text', async (event, title, text) => {
    const filePath = await askWhere(dialog, mainWindow, {
      defaultPath: path.join(app.getPath('downloads'), fileName(title, 'Shopping list') + '.txt'),
      filters: [{ name: 'Text', extensions: ['txt'] }]
    });
    if (!filePath) return { success: false, canceled: true };
    try {
      await fs.writeFile(filePath, String(text));
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  // Letter in the countries that use it, A4 everywhere else
  const pageSize = () => ['US', 'CA', 'MX', 'PH'].includes(app.getLocaleCountryCode()) ? 'Letter' : 'A4';

  handle('print-recipe', (event, landscape) => new Promise((resolve) => {
    mainWindow.webContents.print({ printBackground: true, pageSize: pageSize(), landscape: !!landscape }, (success, reason) =>
      resolve({ success, canceled: /cancel/i.test(reason || ''), error: reason }));
  }));

  const fileName = (title, other) => String(title || '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120).replace(/[. ]+$/, '') || other;
  handle('save-recipe-pdf', async (event, title, landscape) => {
    const name = fileName(title, 'Recipe');
    const filePath = await askWhere(dialog, mainWindow, {
      defaultPath: path.join(app.getPath('documents'), name + '.pdf'),
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    });
    if (!filePath) return { success: false, canceled: true };
    try {
      await fs.writeFile(filePath, await mainWindow.webContents.printToPDF({ printBackground: true, pageSize: pageSize(), landscape: !!landscape, preferCSSPageSize: false }));
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  // The personal cookbook. The page gets the finished PDF, for the preview and to save it.
  const making = (work) => async (event, ...args) => {
    try {
      return { success: true, ...await work(...args) };
    } catch (e) {
      console.error('The cookbook could not be made:', e);
      return { success: false, error: e.message };
    }
  };
  handle('cookbook-pdf', making(async (book) => ({ data: await cookbook.pdf(book) })));
  handle('cookbook-recipe', making(async (recipe, frame, size) => ({ data: await cookbook.recipe(recipe, frame, size) })));
  // data: the PDF itself, or the picture of the cover for an e-book
  handle('save-cookbook', making(async (kind, book, data) => {
    const isEpub = kind === 'epub';
    const filePath = await askWhere(dialog, mainWindow, {
      defaultPath: path.join(app.getPath('documents'), `${fileName(book.title, 'My Cookbook')}.${isEpub ? 'epub' : 'pdf'}`),
      filters: [isEpub ? { name: 'E-book', extensions: ['epub'] } : { name: 'PDF', extensions: ['pdf'] }]
    });
    if (!filePath) return { success: false, canceled: true };
    await fs.writeFile(filePath, isEpub ? await cookbook.epub(book, data) : Buffer.from(data));
    return { path: filePath };
  }));

  handle('import-data', (event, text) => {
    try {
      store.importAll(JSON.parse(text));
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof SyntaxError ? 'This is not a readable JSON file.' : e.message };
    }
  });

  handle('safety-backup', (event, reason) => {
    try {
      store.safetyBackup(['clear', 'reconnect', 'tags'].includes(reason) ? reason : 'change');
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  handle('read-photo', (event, name) => store.readPhoto(String(name)));
  handle('save-photo', (event, bytes) => {
    try {
      return { success: true, name: store.savePhoto(bytes) };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  handle('open-backups', () => shell.openPath(store.usableBackupDir()));

  const folderError = (e) => !e.code ? e.message
    : e.code === 'ENOSPC' ? 'There is not enough space there.'
    : 'KitchenKeeper can\'t save files there. Check that the folder is available, or choose another one.';
  handle('backup-folder', () => store.backupStatus());
  handle('set-backup-folder', (event, dir) => {
    try {
      return { success: true, ...store.setBackupFolder(dir), ...store.backupStatus() };
    } catch (e) {
      console.error('Could not change the backup folder:', e.message);
      return { success: false, error: folderError(e) };
    }
  });

  // Handle window controls
  listen('window-control', (event, action) => {
    if (!mainWindow) return;
    if (action === 'minimize') mainWindow.minimize();
    if (action === 'maximize') {
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      else mainWindow.maximize();
    }
    if (action === 'close') mainWindow.close();
    if (action === 'attention' && !mainWindow.isFocused()) mainWindow.flashFrame(true);
  });

  // 'screen' while cooking, 'app' while a timer runs, '' for normal power saving
  let awake = null;
  listen('stay-awake', (event, kind) => {
    if (awake !== null) powerSaveBlocker.stop(awake);
    awake = kind ? powerSaveBlocker.start(kind === 'screen' ? 'prevent-display-sleep' : 'prevent-app-suspension') : null;
    event.sender.setBackgroundThrottling(!kind);
  });

  handle('read-picture', async (event, bytes) => {
    try {
      return { success: true, items: await readPicture(bytes) };
    } catch (e) {
      console.error('Text recognition failed:', e.message);
      return { success: false, error: e.message };
    }
  });

  // A part of the window as a picture, for a thumbnail
  handle('capture-area', async (event, area) => {
    const zoom = event.sender.getZoomFactor();
    const rect = Object.fromEntries(['x', 'y', 'width', 'height'].map(k => [k, Math.round(area[k] * zoom)]));
    return (await event.sender.capturePage(rect)).toDataURL();
  });

  // Native File Dialog
  handle('select-folder', async (event, options) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      ...(options?.title ? { title: options.title } : {}),
      properties: ['openDirectory']
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  // Scan Directory. Returns null if the folder can't be reached, which is not the same as an empty folder.
  handle('scan-dir', async (event, rootDir, allowedExts) => {
    if (!await fs.readdir(rootDir).then(() => true, () => false)) return null;
    return await walkDir(rootDir, allowedExts);
  });

  // Which of these files are really gone? Anything unclear, such as no permission, does not count.
  handle('missing-files', async (event, paths) => {
    const gone = await Promise.all(paths.map((p) => fs.stat(p).then(() => false, (e) => e.code === 'ENOENT' || e.code === 'ENOTDIR')));
    return paths.filter((p, i) => gone[i]);
  });

  // Changes to recipe files and folders. None of them replaces another file.
  handle('rename-file', (event, oldPath, newName) => renameRecipe(oldPath, newName));
  handle('rename-folder', (event, oldPath, newName) => renameFolder(oldPath, newName));
  handle('create-folder', (event, parent, name) => createFolder(parent, name));
  handle('move-files', (event, filePaths, targetDir) => transferRecipes(filePaths, targetDir));
  handle('copy-files', (event, filePaths, targetDir) => transferRecipes(filePaths, targetDir, true));
  handle('save-new-file', async (event, dir, title, ext, content) => {
    try {
      return { success: true, path: await saveNewFile(dir, title, ext, content) };
    } catch (e) {
      console.error('Could not save the page:', e);
      return { success: false, error: folderError(e) };
    }
  });

  // A recipe written in KitchenKeeper: the fonts for its page, and saving it again after a change
  handle('recipe-fonts', async () => Object.fromEntries(await Promise.all(FONT_FILES.map(async (name) =>
    [name, (await fs.readFile(path.join(__dirname, 'vendor', 'cookbook-fonts', name))).toString('base64')]))));
  handle('save-own-recipe', async (event, file, html) => {
    try {
      await replaceOwnRecipe(String(file), String(html));
      return { success: true };
    } catch (e) {
      console.error('Could not save the recipe:', e);
      return { success: false, error: folderError(e) };
    }
  });

  // Add from URL: first the page is read, then the user names it, then it is saved.
  let readCopy = null;
  handle('read-web-recipe', async (event, url) => {
    readCopy = null;
    try {
      const post = await webSaver.post(url);
      if (post) return { success: true, post };
      readCopy = await webSaver.copy(url);
      return { success: true, url: readCopy.url, title: readCopy.title, note: noteFor(readCopy) };
    } catch (e) {
      console.error('Could not read the web page:', e.message);
      return { success: false, error: e.message };
    }
  });
  handle('save-web-recipe', async (event, title, dir, video) => {
    if (!readCopy) return { success: false, error: 'Read the page again.' };
    try {
      const file = await saveNewFile(dir, title || readCopy.title, '.html', addVideo(readCopy.html, video));
      readCopy = null;
      return { success: true, path: file };
    } catch (e) {
      console.error('Could not save the web page:', e);
      return { success: false, error: folderError(e) };
    }
  });

  // Links to live pages
  handle('add-link', (event, dir, title, url) => links.addLink(dir, title, url));
  handle('link-title', (event, url) => links.linkTitle(url, net.fetch));
  handle('link-picture', (event, url) => links.linkPicture(url, net.fetch));
  handle('clear-website-data', () => links.clearWebsiteData(session));
  // Straight to the page: executeJavaScript of a webview waits until every ad and picture has loaded.
  handle('ask-page', (event, id, code, click) => {
    const page = webContents.fromId(Number(id));
    if (!page || page.getType() !== 'webview' || page.hostWebContents !== event.sender) throw new Error('No such page');
    return page.mainFrame.executeJavaScript(String(code), !!click);
  });

  // Open External URL
  handle('open-external', (event, url) => openLink(url));

  // Show in Folder
  handle('show-in-folder', (event, filePath) => {
    shell.showItemInFolder(filePath);
  });

  // Show Folder Context Menu
  handle('show-folder-context-menu', (event) => {
    return new Promise((resolve) => {
      const { Menu } = require('electron');
      const menu = Menu.buildFromTemplate([
        { label: 'Rename Folder', click: () => resolve('rename') },
        { label: 'Change Icon', click: () => resolve('change-icon') },
        { label: 'Hide from List', click: () => resolve('hide') },
        { type: 'separator' },
        { label: 'Delete Folder', click: () => resolve('delete') }
      ]);
      menu.popup();
      menu.on('menu-will-close', () => setTimeout(() => resolve(null), 100));
    });
  });

  // Delete Folder
  handle('delete-folder', async (event, folderPath) => {
    try {
      await shell.trashItem(folderPath);
      return true;
    } catch (e) {
      console.error(e);
      return false;
    }
  });

  // Read File Buffer
  // Word documents and e-books are turned into a PDF copy the first time they are opened.
  handle('prepare-file', async (event, filePath) => {
    const report = (done, total) => {
      if (!event.sender.isDestroyed()) event.sender.send('prepare-progress', filePath, done, total);
    };
    try {
      if (documentKind(filePath)) await converter.pdfFor(filePath, report);
      return { success: true };
    } catch (e) {
      console.error('Preparing a document failed:', e);
      return { success: false, reason: e.reason || '' };
    }
  });

  handle('read-file-buffer', async (event, filePath) => {
    try {
      return await fs.readFile(documentKind(filePath) ? await converter.pdfFor(filePath) : filePath);
    } catch (e) {
      console.error("Failed to read file buffer:", e);
      return null;
    }
  });

  // The browser extension. It is copied next to the app, because the browser can't load it from inside the app file.
  const companionDir = path.join(portableDir, 'companion');
  handle('open-extension-folder', async () => !await shell.openPath(companionDir));
  handle('collect-recipes', (event, folder) => inbox.collect(path.join(app.getPath('downloads'), 'KitchenKeeper'), folder));
  handle('setup-extension', async () => {
    try {
      const copy = async (from, to, names) => {
        const source = path.join(__dirname, from);
        const target = path.join(companionDir, to);
        await fs.mkdir(target, { recursive: true });
        for (const name of names || await fs.readdir(source)) await fs.writeFile(path.join(target, name), await fs.readFile(path.join(source, name)));
      };
      await copy('extension', 'extension');
      // Firefox: the same extension with its own way to save.
      await copy('extension', 'firefox', ['background.js', 'get-file.js', 'clean-page.js', 'content.js', 'icon-16.png', 'icon-48.png', 'icon-128.png']);
      await copy('firefox', 'firefox');
      // Versions before 1.5 registered a helper program in Windows. It is no longer used.
      if (process.platform === 'win32') require('child_process').execFile('reg', ['delete', 'HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\com.kitchenkeeper.companion', '/f'], () => {});
      return true;
    } catch (e) {
      console.error('Could not copy the extension:', e);
      return false;
    }
  });

  createWindow();
  converter.clean();

  app.on('activate', () => {
    if (!mainWindow) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (!started) return; // only the start window was closed, for a message
  if (process.platform !== 'darwin') app.quit();
});


handle('show-grid-context-menu', (event) => {
    return new Promise((resolve) => {
        const { Menu } = require('electron');
        const menu = Menu.buildFromTemplate([
            { label: isLinux ? 'Open in File Manager' : 'Open in File Explorer', click: () => resolve('open') },
            { type: 'separator' },
            { label: 'Cancel', click: () => resolve(null) }
        ]);
        menu.popup();
    });
});




let currentWatcher = null;
let watcherDebounce = null;

listen('watch-folder', (event, folderPath) => {
    if (currentWatcher && typeof currentWatcher.close === 'function') {
        currentWatcher.close();
        currentWatcher = null;
    }
    try {
        currentWatcher = require('fs').watch(folderPath, { recursive: true }, (eventType, filename) => {
            if (watcherDebounce) clearTimeout(watcherDebounce);
            watcherDebounce = setTimeout(() => {
                if (mainWindow) {
                    mainWindow.webContents.send('vault-changed');
                }
            }, 1000);
        });
        // The drive was unplugged. Without this, the whole app would stop.
        currentWatcher.on('error', (e) => console.error('Watching the recipe folder stopped:', e.message));
    } catch (e) {
        console.error("Failed to watch folder:", e);
    }
});

// Move files to the Recycle Bin. "deleted" lists the ones that really went there.
handle('delete-files', async (event, filePaths) => {
    const deleted = [];
    try {
        for (const filePath of filePaths) {
            await shell.trashItem(filePath);
            deleted.push(filePath);
        }
        return { success: true, deleted };
    } catch (e) {
        console.error(e);
        return { success: false, deleted, error: e.message };
    }
});

// Save anything still waiting before the app closes.
app.on('will-quit', () => {
  try {
    store.flush();
  } catch (e) {
    dialog.showErrorBox('KitchenKeeper could not save your last changes', e.message);
  }
});
