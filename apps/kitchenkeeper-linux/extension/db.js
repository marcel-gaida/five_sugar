const DB_NAME = 'KitchenKeeperCompanionDB';
const STORE_NAME = 'handles';

function openDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME);
            }
        };
        request.onsuccess = (e) => resolve(e.target.result);
        request.onerror = (e) => reject(e.target.error);
    });
}

async function saveDirectoryHandle(handle) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(handle, 'defaultFolder');
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
    });
}

async function getDirectoryHandle() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get('defaultFolder');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

/**
 * Where recipes are saved: "Online" or "Online Recipes" in the chosen folder. It is made when there is none.
 * The app does the same for Firefox, see inbox.js.
 */
async function onlineFolder(dir) {
    const isOnline = (name) => /^online( recipes)?$/i.test(name);
    if (isOnline(dir.name)) return dir;
    let found = null;
    for await (const item of dir.values()) {
        if (item.kind === 'directory' && isOnline(item.name) && (!found || item.name.length < found.name.length)) found = item;
    }
    return found || dir.getDirectoryHandle('Online Recipes', { create: true });
}

async function verifyPermission(fileHandle, readWrite) {
    const options = {
        mode: readWrite ? 'readwrite' : 'read'
    };
    
    // Check if permission was already granted. If so, return true.
    if ((await fileHandle.queryPermission(options)) === 'granted') {
        return true;
    }
    
    // Request permission. If the user grants permission, return true.
    if ((await fileHandle.requestPermission(options)) === 'granted') {
        return true;
    }
    
    // The user didn't grant permission, so return false.
    return false;
}
