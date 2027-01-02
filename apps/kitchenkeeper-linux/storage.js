/**
 * KitchenKeeper: reading and saving the data file, the backup file and the stored thumbnails.
 */

/** Make sure every part of the details exists, so no other code has to check. */
function normalizeMetadata(data) {
    const metadata = data && typeof data === 'object' ? data : {};
    for (const key of [...PATH_MAPS, 'folderIcons']) {
        if (!metadata[key] || typeof metadata[key] !== 'object' || Array.isArray(metadata[key])) metadata[key] = {};
    }
    for (const key of ['hiddenFolders', 'hiddenRecipes']) {
        if (!Array.isArray(metadata[key])) metadata[key] = [];
    }
    // A cover is always a picture in the data file itself. An imported backup must not bring a web address or anything else.
    for (const [path, src] of Object.entries(metadata.customThumbnails)) {
        if (!/^data:image\/(jpeg|png|webp|gif|avif|bmp);base64,[\w+/=]+$/.test(src)) delete metadata.customThumbnails[path];
    }
    KitchenCookbook.normalizeShelf(metadata, () => crypto.randomUUID());
    return metadata;
}

async function loadStorage() {
    const data = await window.kvAPI.readData();
    state.metadata = normalizeMetadata(data.metadata);
    if (data.settings) {
        state.settings = { ...state.settings, ...data.settings };
    }
    if (Array.isArray(data.tagLibrary)) {
        state.tagLibrary = data.tagLibrary;
    } else {
        state.tagLibrary = PREDEFINED_TAGS.map(t => ({...t, id: crypto.randomUUID()}));
        saveTagLibrary();
    }
    return data;
}

let saveFailed = false;

/** Save a part of the data file. Tells you once when saving stops working. */
async function saveData(part) {
    const res = await window.kvAPI.writeData(part).catch(e => ({ success: false, error: e.message }));
    if (!res.success && !saveFailed) {
        alert('KitchenKeeper could not save your changes. It will keep trying while it is open.\n\n' + res.error);
    }
    saveFailed = !res.success;
    return res;
}

const saveMetadata = () => saveData({ metadata: state.metadata });
const saveTagLibrary = () => saveData({ tagLibrary: state.tagLibrary });
const saveSettings = () => saveData({ settings: state.settings });

function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('KitchenVaultDB', 2);
      req.onupgradeneeded = e => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains('handles')) db.createObjectStore('handles');
          if (!db.objectStoreNames.contains('thumbnails')) db.createObjectStore('thumbnails');
      };
      req.onsuccess = e => resolve(e.target.result);
      req.onerror = reject;
    });
}

function txComplete(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

async function getCachedThumb(filePath) {
    const db = await openDB();
    const tx = db.transaction('thumbnails', 'readonly');
    const req = tx.objectStore('thumbnails').get(filePath);
    return new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function cacheThumb(filePath, base64DataUrl) {
    const db = await openDB();
    const tx = db.transaction('thumbnails', 'readwrite');
    tx.objectStore('thumbnails').put(base64DataUrl, filePath);
    await txComplete(tx);
}

/** The picture of this file is made again the next time it is shown. */
async function forgetThumb(filePath) {
    const db = await openDB();
    const tx = db.transaction('thumbnails', 'readwrite');
    tx.objectStore('thumbnails').delete(filePath);
    await txComplete(tx);
}

async function clearThumbnailCache() {
    const db = await openDB();
    const tx = db.transaction('thumbnails', 'readwrite');
    tx.objectStore('thumbnails').clear();
    await txComplete(tx);
}
