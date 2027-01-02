/**
 * KitchenKeeper data store (main process).
 * Safe writes of the data file, automatic backups, recovery, and changes to recipe files that never replace another file.
 */
const fs = require('fs');
const path = require('path');

// Every metadata map that is keyed by a recipe's file path. The page has the same list in state.js.
const PATH_MAPS = ['tags', 'ratings', 'bookmarks', 'annotations', 'shoppingLists', 'fileInfo', 'contents', 'customThumbnails', 'progress', 'cooking', 'dismissedTags', 'recipes', 'pageNotes'];
const KEEP_DAILY = 30;
const KEEP_SAFETY = 10;
const RETRY_SAVE = 3000; // ms
// Exact names only, so other files in a folder the user chose are never touched.
const STAMP = '\\d{4}-\\d{2}-\\d{2}_\\d{6}-\\d{3}';
const BACKUP_NAME = new RegExp(`^(daily-\\d{4}-\\d{2}-\\d{1,2}|before-[a-z]+-${STAMP})(-\\d+)?\\.json$`);
const PHOTO_NAME = new RegExp(`^cooked-${STAMP}\\.jpg$`);
const DAMAGED_NAME = new RegExp(`^damaged-${STAMP}(-\\d+)?\\.json$`);

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const emptyData = () => ({ metadata: {}, tagLibrary: null, settings: {} });
const pad = (n) => String(n).padStart(2, '0');

function dayStamp(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function timeStamp(d = new Date()) {
  return `${dayStamp(d)}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}-${String(d.getMilliseconds()).padStart(3, '0')}`;
}
function readJson(file) {
  const parsed = JSON.parse(fs.readFileSync(file, 'utf-8').replace(/^\uFEFF/, ''));
  if (!isObject(parsed)) throw new Error('Not a KitchenKeeper data file');
  return parsed;
}
/** Write to a temporary file first, so a crash can never leave a half-written file. */
function writeAtomic(file, text) {
  const tmp = `${file}.tmp`;
  const fd = fs.openSync(tmp, 'w');
  try {
    fs.writeFileSync(fd, text);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, file);
}

/** Make sure a folder exists and can be written to. */
function checkFolder(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const probe = path.join(dir, `kitchenkeeper-test-${process.pid}.tmp`);
  fs.writeFileSync(probe, '');
  fs.unlinkSync(probe);
}
const sameContent = (a, b) => fs.readFileSync(a).equals(fs.readFileSync(b));

class DataStore {
  constructor(dir) {
    this.dir = dir;
    this.file = path.join(dir, 'kv_data.json');
    this.defaultBackupDir = path.join(dir, 'backups');
    this.backupDir = this.defaultBackupDir;
    // Kept apart from the data file: if that file is damaged, the backups must still be found.
    this.locationsFile = path.join(dir, 'locations.json');
    this.backupDay = null;
    this.data = emptyData();
    this.timer = null;
    this.dirty = false;
    this.lastError = null;
  }

  load() {
    // The first start with backups: keep the data file of the older version untouched.
    if (fs.existsSync(this.file) && !fs.existsSync(this.defaultBackupDir)) {
      fs.copyFileSync(this.file, path.join(this.dir, 'kv_data-before-1.4.0.json'));
    }
    fs.mkdirSync(this.defaultBackupDir, { recursive: true });
    try {
      const folder = readJson(this.locationsFile).backupFolder;
      if (typeof folder === 'string' && path.isAbsolute(folder)) this.backupDir = folder;
    } catch (e) {
      if (e.code !== 'ENOENT') console.error('Could not read the backup location, using the default folder:', e.message);
    }
    const result = this.loadData();
    this.collectWaitingBackups();
    return result;
  }

  loadData() {
    if (!fs.existsSync(this.file)) {
      const recovered = this.newestReadableBackup();
      if (recovered) {
        this.data = recovered;
        this.dirty = true;
        this.flush();
      }
      return { isNew: !recovered, recovered: !!recovered };
    }
    try {
      this.data = readJson(this.file);
      return { isNew: false, recovered: false };
    } catch (err) {
      console.error('Data file is damaged, trying the newest backup:', err);
      this.writeBackup(`damaged-${timeStamp()}.json`);
      const recovered = this.newestReadableBackup();
      if (!recovered) throw new Error('The KitchenKeeper data file is damaged and no readable backup was found.');
      this.data = recovered;
      this.dirty = true;
      this.flush();
      return { isNew: false, recovered: true };
    }
  }

  newestReadableBackup() {
    for (const { file } of this.backupFiles()) {
      try { return readJson(file); } catch { /* try the next one */ }
    }
    return null;
  }

  listBackups() {
    return this.backupFiles().map((f) => f.name);
  }

  /** Backups in the chosen folder and in the default one, newest first. A missing drive is skipped. */
  backupFiles() {
    const dirs = samePath(this.backupDir, this.defaultBackupDir) ? [this.backupDir] : [this.backupDir, this.defaultBackupDir];
    const found = [];
    for (const dir of dirs) {
      let names = [];
      try { names = fs.readdirSync(dir); } catch { continue; }
      for (const name of names.filter((n) => BACKUP_NAME.test(n))) {
        const file = path.join(dir, name);
        try { found.push({ name, file, time: fs.statSync(file).mtimeMs }); } catch { /* just removed */ }
      }
    }
    return found.sort((a, b) => b.time - a.time);
  }

  /** The chosen backup folder, or the default one while the chosen one can't be used. */
  usableBackupDir() {
    try {
      checkFolder(this.backupDir);
      return this.backupDir;
    } catch {
      fs.mkdirSync(this.defaultBackupDir, { recursive: true });
      return this.defaultBackupDir;
    }
  }

  /** Copy the data file into the backup folder. A problem with a chosen folder never stops KitchenKeeper. */
  writeBackup(name) {
    const dirs = [...new Set([this.usableBackupDir(), this.defaultBackupDir])];
    for (const dir of dirs) {
      const target = path.join(dir, name);
      if (fs.existsSync(target)) return target;
      try {
        fs.copyFileSync(this.file, target, fs.constants.COPYFILE_EXCL);
        return target;
      } catch (e) {
        try { fs.unlinkSync(target); } catch { /* was not created */ }
        if (dir === dirs[dirs.length - 1]) throw e;
        console.error('Could not back up to the chosen folder, using the default one:', e.message);
      }
    }
  }

  /** Copy every KitchenKeeper backup from one folder to another. Nothing is replaced or removed here. */
  copyBackups(from, to, copied) {
    const originals = [];
    for (const name of fs.readdirSync(from).filter((n) => BACKUP_NAME.test(n) || DAMAGED_NAME.test(n))) {
      const source = path.join(from, name);
      let target = path.join(to, name);
      for (let i = 2; fs.existsSync(target) && !sameContent(source, target); i++) {
        target = path.join(to, name.replace(/\.json$/, `-${i}.json`));
      }
      if (!fs.existsSync(target)) {
        copied.push(target);
        fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
        const { atime, mtime } = fs.statSync(source);
        fs.utimesSync(target, atime, mtime);
        if (!sameContent(source, target)) throw new Error(`"${name}" could not be copied correctly.`);
      }
      originals.push(source);
    }
    return originals;
  }

  /** Backups made while the chosen folder was away move there once it is back. */
  collectWaitingBackups() {
    if (samePath(this.backupDir, this.defaultBackupDir)) return;
    const copied = [];
    try {
      if (this.usableBackupDir() !== this.backupDir) return;
      removeFiles(this.copyBackups(this.defaultBackupDir, this.backupDir, copied));
    } catch (e) {
      removeFiles(copied);
      console.error('Could not move waiting backups:', e.message);
    }
  }

  backupStatus() {
    return {
      path: this.backupDir,
      isDefault: samePath(this.backupDir, this.defaultBackupDir),
      available: this.usableBackupDir() === this.backupDir
    };
  }

  /**
   * Use another backup folder (null = the default one) and move the existing backups there.
   * Originals are removed only after every copy is checked and the new location is saved.
   */
  setBackupFolder(dir) {
    const target = dir ? path.resolve(dir) : this.defaultBackupDir;
    if (samePath(target, this.backupDir)) return { moved: 0, unreachable: false };
    const copied = [];
    const originals = [];
    let unreachable = false;
    try {
      checkFolder(target);
      const sources = [this.backupDir, this.defaultBackupDir].filter((d, i, all) => !samePath(d, target) && all.findIndex((x) => samePath(x, d)) === i);
      for (const source of sources) {
        try { fs.readdirSync(source); } catch { unreachable = true; continue; }
        originals.push(...this.copyBackups(source, target, copied));
      }
      writeAtomic(this.locationsFile, JSON.stringify({ backupFolder: samePath(target, this.defaultBackupDir) ? null : target }, null, 2));
    } catch (e) {
      removeFiles(copied);
      throw e;
    }
    this.backupDir = target;
    this.backupDay = null;
    removeFiles(originals);
    return { moved: originals.length, unreachable };
  }

  /** Merge top-level keys and schedule a write. Memory is updated immediately. */
  update(patch) {
    if (!isObject(patch)) throw new Error('Invalid data');
    this.dailyBackup();
    this.data = { ...this.data, ...patch };
    this.dirty = true;
    this.saveSoon(250);
  }

  /** A virus scanner or a sync program can hold the file for a moment, so a failed save is tried again. */
  saveSoon(delay) {
    this.timer ||= setTimeout(() => {
      try {
        this.flush();
      } catch (e) {
        console.error('Could not save KitchenKeeper data, trying again:', e.message);
        this.saveSoon(RETRY_SAVE);
      }
    }, delay);
  }

  flush() {
    clearTimeout(this.timer);
    this.timer = null;
    if (!this.dirty) return;
    try {
      writeAtomic(this.file, JSON.stringify(this.data, null, 2));
      this.dirty = false;
      this.lastError = null;
    } catch (e) {
      this.lastError = e.message;
      throw e;
    }
  }

  /** Copy the data as it was before today's first change. */
  dailyBackup() {
    const day = dayStamp();
    if (this.backupDay === day || !fs.existsSync(this.file)) return; // checked once a day, so a slow drive never delays saving
    const name = `daily-${day}.json`;
    if (!this.listBackups().includes(name)) {
      this.flush();
      this.writeBackup(name);
      this.prune('daily-', KEEP_DAILY);
    }
    this.backupDay = day;
  }

  /** Extra copy taken right before an import or a clear. */
  safetyBackup(reason) {
    this.flush();
    if (!fs.existsSync(this.file)) return null;
    const target = this.writeBackup(`before-${reason}-${timeStamp()}.json`);
    this.prune('before-', KEEP_SAFETY);
    return target;
  }

  prune(prefix, keep) {
    removeFiles(this.backupFiles().filter((f) => f.name.startsWith(prefix)).slice(keep).map((f) => f.file));
  }

  // ---- Photos of cooked dishes --------------------------------------------
  // They stay when a photo is removed or changed, because older backups still name them.
  savePhoto(bytes) {
    const name = `cooked-${timeStamp()}.jpg`;
    this.writePhoto(name, Buffer.from(bytes));
    return name;
  }

  writePhoto(name, bytes) {
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error('This is not a JPG picture.');
    fs.mkdirSync(path.join(this.dir, 'photos'), { recursive: true });
    fs.writeFileSync(path.join(this.dir, 'photos', name), bytes);
  }

  readPhoto(name) {
    if (!PHOTO_NAME.test(name)) return null;
    try { return fs.readFileSync(path.join(this.dir, 'photos', name)); } catch (e) { return null; }
  }

  // ---- Export / import ----------------------------------------------------
  exportAll() {
    const photos = {};
    for (const { photo } of Object.values(this.data.metadata?.cooking || {})) {
      const bytes = photo && this.readPhoto(photo);
      if (bytes) photos[photo] = bytes.toString('base64');
    }
    return { kitchenKeeperBackup: 1, exportedAt: new Date().toISOString(), ...this.data, photos };
  }

  /** Accepts a full backup or the older export that held only the metadata. */
  importAll(imported) {
    if (!isObject(imported)) throw new Error('This is not a KitchenKeeper backup file.');
    const metadata = isObject(imported.metadata) ? imported.metadata : imported;
    const maps = PATH_MAPS.filter((k) => k in metadata);
    const isBackup = maps.length ? maps.every((k) => isObject(metadata[k])) : isObject(imported.metadata) && Array.isArray(imported.tagLibrary);
    if (!isBackup) throw new Error('This is not a KitchenKeeper backup file.');
    this.safetyBackup('import');
    if (isObject(imported.photos)) {
      for (const [name, text] of Object.entries(imported.photos)) {
        if (PHOTO_NAME.test(name) && typeof text === 'string' && !this.readPhoto(name)) this.writePhoto(name, Buffer.from(text, 'base64'));
      }
    }
    const patch = { metadata };
    if (Array.isArray(imported.tagLibrary)) patch.tagLibrary = imported.tagLibrary;
    if (isObject(imported.settings)) {
      // The recipe folder of this computer stays. A backup from another one can name a folder that isn't here.
      const here = this.data.settings?.resolvedAbsolutePath;
      patch.settings = { ...imported.settings, ...(here ? { resolvedAbsolutePath: here } : {}) };
    }
    this.update(patch);
    this.flush();
  }
}

// ---- Recipe files ----------------------------------------------------------
const removeFiles = (files) => files.forEach((f) => {
  try { fs.unlinkSync(f); } catch (e) { if (e.code !== 'ENOENT') console.error('Could not remove a file:', f, e.message); }
});
// On Linux, "Soup.pdf" and "soup.pdf" are two files.
const pathKey = (p) => process.platform === 'linux' ? path.resolve(p) : path.resolve(p).toLowerCase();
const samePath = (a, b) => pathKey(a) === pathKey(b);
const DENIED = process.platform === 'linux' ? 'The system did not allow it. The file or folder may be protected.' : 'Windows did not allow it. The file or folder may be open in another program.';
const NOT_ALLOWED = 'That name can\'t be used. Names can\'t be empty, start with a dot or contain \\ / : * ? " < > |';

function isGoodName(name) {
  return !!name && !name.startsWith('.') && !/[<>:"/\\|?*\x00-\x1f]/.test(name) && !/[. ]$/.test(name) &&
    !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name);
}

async function renameTo(oldPath, name) {
  const newPath = path.join(path.dirname(oldPath), name);
  if (!samePath(oldPath, newPath) && fs.existsSync(newPath)) return { success: false, error: `"${name}" already exists in this folder.` };
  try {
    await fs.promises.rename(oldPath, newPath);
    return { success: true, newPath };
  } catch (e) {
    return { success: false, error: ['EPERM', 'EBUSY', 'EACCES'].includes(e.code) ? DENIED : e.message };
  }
}

/** Give a recipe a new name. The extension stays, and another file is never replaced. */
async function renameRecipe(oldPath, requestedName) {
  let name = String(requestedName || '').trim();
  const ext = path.extname(oldPath);
  if (!name.toLowerCase().endsWith(ext.toLowerCase())) name += ext;
  const stem = name.slice(0, name.length - ext.length).trim();
  if (!isGoodName(name) || !stem) return { success: false, error: NOT_ALLOWED };
  return renameTo(oldPath, name);
}

async function renameFolder(oldPath, requestedName) {
  const name = String(requestedName || '').trim();
  return isGoodName(name) ? renameTo(oldPath, name) : { success: false, error: NOT_ALLOWED };
}

async function createFolder(parent, requestedName) {
  const name = String(requestedName || '').trim();
  if (!isGoodName(name)) return { success: false, error: NOT_ALLOWED };
  try {
    await fs.promises.mkdir(path.join(parent, name));
    return { success: true };
  } catch (e) {
    return { success: false, error: e.code === 'EEXIST' ? `"${name}" already exists in this folder.` : e.message };
  }
}

/** Copy without ever replacing a file. An unfinished copy is removed again. */
async function copyNew(from, to) {
  try {
    await fs.promises.copyFile(from, to, fs.constants.COPYFILE_EXCL);
  } catch (e) {
    if (e.code !== 'EEXIST') await fs.promises.unlink(to).catch(() => {});
    throw e;
  }
}

/** Move or copy recipes. A file whose name is already taken in the target stays where it is. */
async function transferRecipes(filePaths, targetDir, copy = false) {
  const result = { success: true, newPaths: [], skipped: [], failed: [] };
  try {
    await fs.promises.mkdir(targetDir, { recursive: true });
  } catch (e) {
    return { ...result, success: false, error: e.message };
  }
  for (const oldPath of filePaths) {
    const name = path.basename(oldPath);
    const newPath = path.join(targetDir, name);
    if (samePath(oldPath, newPath)) continue;
    if (fs.existsSync(newPath)) { result.skipped.push(name); continue; }
    try {
      if (copy) await copyNew(oldPath, newPath);
      else {
        try {
          await fs.promises.rename(oldPath, newPath);
        } catch (e) {
          if (e.code !== 'EXDEV') throw e;
          await copyNew(oldPath, newPath); // a different drive
          await fs.promises.unlink(oldPath);
        }
      }
      result.newPaths.push({ oldPath, newPath, name });
    } catch (e) {
      result.failed.push(`${name} (${e.message})`);
    }
  }
  return result;
}

/** Save a web page under its title. If that name is taken, a number is added. */
async function saveNewFile(dir, title, ext, content) {
  let stem = String(title || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+/, '').slice(0, 120).replace(/[. ]+$/, '');
  if (!isGoodName(stem)) stem = 'Recipe';
  await fs.promises.mkdir(dir, { recursive: true });
  for (let i = 1; ; i++) {
    const file = path.join(dir, `${stem}${i > 1 ? ` (${i})` : ''}${ext}`);
    try {
      await fs.promises.writeFile(file, content, { encoding: 'utf-8', flag: 'wx' });
      return file;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
  }
}

/** Save a recipe that was written in KitchenKeeper again. No other file is ever replaced. */
async function replaceOwnRecipe(file, html) {
  const isOwn = (text) => text.slice(0, 500).includes('<meta name="kk-own"');
  if (!isOwn(html) || !/\.html?$/i.test(file) || !isOwn(await fs.promises.readFile(file, 'utf-8'))) throw new Error('This recipe was not written in KitchenKeeper.');
  // First next to it, so the old one is still there if something goes wrong.
  const part = `${file}.saving`;
  try {
    await fs.promises.writeFile(part, html, 'utf-8');
    await fs.promises.rename(part, file);
  } catch (e) {
    await fs.promises.rm(part, { force: true }).catch(() => {});
    throw e;
  }
}

module.exports = { DataStore, PATH_MAPS, renameRecipe, renameFolder, createFolder, transferRecipes, saveNewFile, replaceOwnRecipe };
