/**
 * Yarny data store (main process).
 * One shared data file, safe writes, automatic backups, and import of the
 * separate data files older Yarny copies left behind.
 */
const fs = require('fs');
const path = require('path');

// Every metadata map that is keyed by a pattern's file path.
const PATH_MAPS = [
  'tags', 'ratings', 'bookmarks', 'rowCounts', 'rowRounds',
  'customThumbnails', 'progress', 'counters', 'projects', 'dismissedTags', 'contents', 'pageNotes', 'fileInfo'
];
const KEEP_DAILY = 30;
const KEEP_SAFETY = 10;
const RETRY_SAVE = 3000; // ms
// Exact names only, so other files in a folder the user chose are never touched.
const STAMP = '\\d{4}-\\d{2}-\\d{2}_\\d{6}-\\d{3}';
const BACKUP_NAME = new RegExp(`^(daily-\\d{4}-\\d{2}-\\d{1,2}|before-[a-z]+-${STAMP})(-\\d+)?\\.json$`);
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
  if (!isObject(parsed)) throw new Error('Not a Yarny data file');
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
  const probe = path.join(dir, `yarny-test-${process.pid}.tmp`);
  fs.writeFileSync(probe, '');
  fs.unlinkSync(probe);
}
const sameContent = (a, b) => fs.readFileSync(a).equals(fs.readFileSync(b));

/** A file name people can recognize: the pattern's name plus a short id. */
function photoName(patternName, id) {
  const slug = String(patternName || '').replace(/\.[^.]+$/, '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '');
  return `${slug || 'project'}-${id}.jpg`;
}

class DataStore {
  constructor(dir) {
    this.dir = dir;
    this.file = path.join(dir, 'yarny_data.json');
    this.defaultBackupDir = path.join(dir, 'backups');
    this.backupDir = this.defaultBackupDir;
    // Kept apart from the data file: if that file is damaged, the backups must still be found.
    this.locationsFile = path.join(dir, 'locations.json');
    this.backupDay = null;
    this.defaultPhotoDir = path.join(dir, 'photos');
    this.photoDir = this.defaultPhotoDir;
    this.data = emptyData();
    this.timer = null;
    this.dirty = false;
    this.lastError = null;
  }

  load() {
    fs.mkdirSync(this.defaultBackupDir, { recursive: true });
    fs.mkdirSync(this.defaultPhotoDir, { recursive: true });
    try {
      const folder = readJson(this.locationsFile).backupFolder;
      if (typeof folder === 'string' && path.isAbsolute(folder)) this.backupDir = folder;
    } catch (e) {
      if (e.code !== 'ENOENT') console.error('Could not read the backup location, using the default folder:', e.message);
    }
    const result = this.loadData();
    this.collectWaitingBackups();
    const chosen = this.data.photoFolder;
    if (typeof chosen === 'string' && path.isAbsolute(chosen)) this.photoDir = chosen;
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
      if (!recovered) throw new Error('The Yarny data file is damaged and no readable backup was found.');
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

  /** Copy the data file into the backup folder. A problem with a chosen folder never stops Yarny. */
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

  /** Copy every Yarny backup from one folder to another. Nothing is replaced or removed here. */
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
        console.error('Could not save Yarny data, trying again:', e.message);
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

  // ---- Photos -------------------------------------------------------------
  photoPath(name) {
    if (typeof name !== 'string' || !/^[a-z0-9-]+\.jpg$/i.test(name)) return null;
    return path.join(this.photoDir, name);
  }
  savePhoto(name, bytes) {
    const file = this.photoPath(name);
    if (!file) throw new Error('Invalid photo name');
    try {
      fs.mkdirSync(this.photoDir, { recursive: true });
      fs.writeFileSync(file, Buffer.from(bytes));
    } catch (e) {
      throw new Error(`Yarny can't save to the photo folder: ${this.photoDir}\n\nCheck that it is available, or choose another folder in Settings.`, { cause: e });
    }
  }
  /** Where a photo is now. Folders used earlier are checked too, so no photo gets lost. */
  findPhoto(name) {
    if (!this.photoPath(name)) return null;
    const old = Array.isArray(this.data.oldPhotoFolders) ? this.data.oldPhotoFolders : [];
    return [this.photoDir, this.defaultPhotoDir, ...old].map((dir) => path.join(dir, name)).find((f) => fs.existsSync(f)) || null;
  }

  /**
   * Use another photo folder (null = the default one) and move Yarny's photos there.
   * Photos are copied first and removed from the old place only after the new folder is saved.
   */
  setPhotoFolder(dir) {
    const target = dir ? path.resolve(dir) : this.defaultPhotoDir;
    if (samePath(target, this.photoDir)) return { moved: 0, missing: 0 };
    const names = [...new Set(Object.values(this.data.metadata?.projects || {}).map((p) => p?.photo).filter((n) => this.photoPath(n)))];
    const copied = [];
    const originals = [];
    const before = { data: this.data, photoDir: this.photoDir };
    let missing = 0;
    try {
      checkFolder(target);
      for (const name of names) {
        const from = this.findPhoto(name);
        const to = path.join(target, name);
        if (!from) { missing++; continue; }
        if (samePath(from, to)) continue;
        if (fs.existsSync(to)) {
          if (!fs.readFileSync(from).equals(fs.readFileSync(to))) throw new Error(`"${name}" already exists there.`);
        } else {
          copied.push(to);
          fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
        }
        originals.push(from);
      }
      this.dailyBackup();
      const old = [this.photoDir, ...(this.data.oldPhotoFolders || [])].filter((d) => !samePath(d, target) && !samePath(d, this.defaultPhotoDir));
      this.data = { ...this.data, photoFolder: dir ? target : null, oldPhotoFolders: [...new Set(old)] };
      this.photoDir = target;
      this.dirty = true;
      this.flush();
    } catch (e) {
      Object.assign(this, before);
      copied.forEach((f) => { try { fs.unlinkSync(f); } catch { /* was not created */ } });
      throw e;
    }
    originals.forEach((f) => { try { fs.unlinkSync(f); } catch (e) { console.error('Could not remove the old photo copy:', f, e.message); } });
    return { moved: originals.length, missing };
  }

  /** Yarny's own photos should not show up as patterns when they are kept inside the library. */
  isOwnPhoto(file) {
    return samePath(path.dirname(file), this.photoDir) && /^[a-z0-9-]+-[0-9a-f]{8}\.jpg$/.test(path.basename(file));
  }

  // ---- Export / import ----------------------------------------------------
  exportAll() {
    const photos = {};
    for (const project of Object.values(this.data.metadata?.projects || {})) {
      const file = this.findPhoto(project?.photo);
      if (file) photos[project.photo] = fs.readFileSync(file).toString('base64');
    }
    return { yarnyBackup: 1, exportedAt: new Date().toISOString(), ...this.data, photos };
  }

  /** Accepts a full backup or the older export that held only the metadata. */
  importAll(imported) {
    if (!isObject(imported)) throw new Error('This is not a Yarny backup file.');
    const metadata = isObject(imported.metadata) ? imported.metadata : imported;
    const maps = PATH_MAPS.filter((k) => k in metadata);
    if (!maps.length || maps.some((k) => !isObject(metadata[k]))) {
      if (!(isObject(imported.metadata) && Array.isArray(imported.tagLibrary))) {
        throw new Error('This is not a Yarny backup file.');
      }
    }
    this.safetyBackup('import');
    const patch = { metadata };
    if (Array.isArray(imported.tagLibrary)) patch.tagLibrary = imported.tagLibrary;
    if (isObject(imported.settings)) patch.settings = imported.settings;
    for (const [name, base64] of Object.entries(isObject(imported.photos) ? imported.photos : {})) {
      if (this.photoPath(name) && typeof base64 === 'string') this.savePhoto(name, Buffer.from(base64, 'base64'));
    }
    this.update(patch);
    this.flush();
  }

  // ---- Older data files ---------------------------------------------------
  /** Import data files from older Yarny copies, each one only once. */
  importLegacy(files) {
    const done = new Set(this.data.importedLegacy || []);
    const key = (f) => path.resolve(f).toLowerCase();
    const sources = [...new Set(files)]
      .filter((f) => key(f) !== key(this.file) && !done.has(key(f)) && fs.existsSync(f));
    if (!sources.length) return null;

    const readable = [];
    for (const file of sources) {
      try {
        readable.push({ file, time: fs.statSync(file).mtimeMs, data: readJson(file) });
      } catch (e) {
        console.error('Skipping unreadable data file:', file, e.message);
      }
    }
    if (!readable.length) return null;
    if (fs.existsSync(this.file)) this.safetyBackup('merge');
    const { data, report } = mergeLegacy(this.data, readable);
    data.importedLegacy = [...done, ...readable.map((r) => key(r.file))];
    this.data = data;
    this.dirty = true;
    this.flush();
    return report;
  }
}

function listFilesByName(root) {
  const found = new Map();
  const walk = (dir) => {
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else {
        const name = e.name.toLowerCase();
        found.set(name, [...(found.get(name) || []), full]);
      }
    }
  };
  walk(root);
  return found;
}

/**
 * Combine older files into the current data. Nothing is dropped: tags and
 * bookmarks are united, newer files win where only one value fits, and entries
 * whose pattern can't be found are kept in `unmatchedLegacy`.
 */
function mergeLegacy(current, sources) {
  const ordered = [...sources].sort((a, b) => a.time - b.time);
  const roots = [...new Set(ordered.map((s) => s.data.prevFolderName).filter((p) => p && path.isAbsolute(p)))];
  const byName = new Map(); // built only when needed

  const resolvePath = (key) => {
    if (path.isAbsolute(key)) return key;
    for (const root of roots) {
      for (const base of [path.dirname(root), root]) {
        const full = path.join(base, key);
        if (fs.existsSync(full)) return full;
      }
    }
    // The pattern was moved: accept it only if one file in the library has that name.
    for (const root of roots) {
      if (!byName.has(root)) byName.set(root, listFilesByName(root));
      const hits = byName.get(root).get(path.basename(key).toLowerCase()) || [];
      if (hits.length === 1) return hits[0];
    }
    return null;
  };

  const metadata = {};
  const unmatched = { ...(current.unmatchedLegacy || {}) };
  const matchedKeys = new Set();
  const hidden = new Set();
  const isEmpty = (v) => v == null || v === 0 || (Array.isArray(v) && !v.length);
  const bookmarkId = (b) => JSON.stringify([b.label, b.posData, b.rowCount ?? b.stitchCount ?? null]);

  const put = (map, key, value) => {
    const target = (metadata[map] ||= {});
    if (map === 'tags') {
      target[key] = [...new Set([...(target[key] || []), ...value])];
    } else if (map === 'bookmarks') {
      const seen = new Set((target[key] || []).map(bookmarkId));
      target[key] = [...(target[key] || []), ...value.filter((b) => !seen.has(bookmarkId(b)))];
    } else {
      target[key] = value;
    }
  };

  const layers = [...ordered.map((s) => s.data), current];
  const tagLibrary = [];
  let settings = {};
  let prevFolderName;
  for (const layer of layers) {
    const m = { ...(layer.metadata || {}) };
    if (m.stitchCounts) m.rowCounts = { ...m.stitchCounts, ...m.rowCounts };
    if (m.stitchRounds) m.rowRounds = { ...m.stitchRounds, ...m.rowRounds };
    for (const map of PATH_MAPS) {
      for (const [key, value] of Object.entries(m[map] || {})) {
        if (isEmpty(value)) continue;
        const full = resolvePath(key);
        if (full) {
          put(map, full, value);
          if (full !== key) matchedKeys.add(key);
        } else {
          (unmatched[key] ||= {})[map] = value;
        }
      }
    }
    (m.hiddenFolders || []).forEach((f) => hidden.add(f));
    for (const tag of layer.tagLibrary || []) {
      const i = tagLibrary.findIndex((t) => t.label.toLowerCase() === tag.label.toLowerCase());
      if (i === -1) tagLibrary.push({ ...tag });
      else tagLibrary[i] = { ...tagLibrary[i], ...tag };
    }
    settings = { ...settings, ...(layer.settings || {}) };
    if (layer.prevFolderName && path.isAbsolute(layer.prevFolderName)) prevFolderName = layer.prevFolderName;
  }
  if (hidden.size) metadata.hiddenFolders = [...hidden];

  // Tags used on patterns but missing from the tag list would have no color.
  const colors = ['#c0622d', '#d4915e', '#6b9e6b', '#7a9abf', '#b07a8a', '#c4a020', '#7b6ea0', '#5f8c78'];
  for (const label of new Set(Object.values(metadata.tags || {}).flat())) {
    if (!tagLibrary.some((t) => t.label.toLowerCase() === label.toLowerCase())) {
      tagLibrary.push({
        id: `recovered-${tagLibrary.length}`, label,
        color: colors[tagLibrary.length % colors.length], isDefault: false
      });
    }
  }

  const data = { ...current, metadata, settings, tagLibrary: tagLibrary.length ? tagLibrary : null };
  if (prevFolderName) data.prevFolderName = prevFolderName;
  if (Object.keys(unmatched).length) data.unmatchedLegacy = unmatched;
  return {
    data,
    report: { sources: ordered.map((s) => s.file), reconnected: matchedKeys.size, unmatched: Object.keys(unmatched) }
  };
}

// ---- Pattern files ---------------------------------------------------------
const removeFiles = (files) => files.forEach((f) => {
  try { fs.unlinkSync(f); } catch (e) { if (e.code !== 'ENOENT') console.error('Could not remove a file:', f, e.message); }
});
const samePath = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

/** Give a pattern a new name. Never replaces another file. */
async function renamePattern(oldPath, requestedName) {
  let name = String(requestedName || '').trim();
  const ext = path.extname(oldPath);
  if (!name.toLowerCase().endsWith(ext.toLowerCase())) name += ext;
  const stem = name.slice(0, -ext.length || undefined);
  if (!stem.trim() || /[<>:"/\\|?*\x00-\x1f]/.test(name) || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(stem)) {
    return { success: false, error: 'That name contains characters Windows does not allow.' };
  }
  const newPath = path.join(path.dirname(oldPath), name);
  if (!samePath(oldPath, newPath) && fs.existsSync(newPath)) {
    return { success: false, error: `"${name}" already exists in this folder.` };
  }
  try {
    await fs.promises.rename(oldPath, newPath);
    return { success: true, newPath };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

/** Move patterns. A file whose name is already taken in the target stays where it is. */
async function movePatterns(filePaths, targetDir) {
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
      try {
        await fs.promises.rename(oldPath, newPath);
      } catch (e) {
        if (e.code !== 'EXDEV') throw e;
        // Different drive: copy without overwriting, then remove the original.
        await fs.promises.copyFile(oldPath, newPath, fs.constants.COPYFILE_EXCL);
        await fs.promises.unlink(oldPath);
      }
      result.newPaths.push({ oldPath, newPath, name });
    } catch (e) {
      result.failed.push(`${name} (${e.message})`);
    }
  }
  return result;
}

module.exports = { DataStore, mergeLegacy, renamePattern, movePatterns, photoName, PATH_MAPS };
