/**
 * Yarn Vault — popup.js
 * Main application logic for the Yarn Vault Chrome Extension.
 * Handles folder scanning, file browsing, tagging, ratings,
 * bookmarks, PDF viewing, and thumbnail generation.
 *
 * Dependencies: PDF.js (pdf.min.js + pdf.worker.min.js)
 * Storage: chrome.storage.local (metadata) + IndexedDB (thumbnails)
 */


let saveErrorShown = false;

// Electron IPC Bridge
if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
    window.chrome = {
        storage: {
            local: {
                get: async (keys, cb) => {
                    const data = window.yarnyAPI ? await window.yarnyAPI.readData() : {};
                    if (cb) cb(data);
                },
                set: async (items, cb) => {
                    const res = window.yarnyAPI ? await window.yarnyAPI.writeData(items) : { success: true };
                    if (!res.success && !saveErrorShown) {
                        saveErrorShown = true;
                        alert('Yarny could not save your latest changes: ' + res.error);
                    }
                    if (res.success) saveErrorShown = false;
                    if (cb) cb();
                }
            }
        }
    };
}

// Window Controls Setup
document.addEventListener('DOMContentLoaded', () => {
    const minBtn = document.getElementById('btn-minimize');
    const maxBtn = document.getElementById('btn-maximize');
    const closeBtn = document.getElementById('btn-close');
    
    if (minBtn) minBtn.addEventListener('click', () => window.yarnyAPI?.windowControl('minimize'));
    if (maxBtn) maxBtn.addEventListener('click', () => window.yarnyAPI?.windowControl('maximize'));
    if (closeBtn) closeBtn.addEventListener('click', () => window.yarnyAPI?.windowControl('close'));
});

// ============================================================
// SECTION 1: Constants & State
// ============================================================
// Everything Yarny remembers about a pattern is stored under its file path.
const PATH_MAPS = ['tags', 'ratings', 'bookmarks', 'rowCounts', 'rowRounds', 'customThumbnails', 'progress', 'counters', 'projects', 'dismissedTags', 'contents', 'pageNotes', 'fileInfo'];

function normalizeMetadata(metadata) {
    PATH_MAPS.forEach(k => { if (!metadata[k]) metadata[k] = {}; });
    return metadata;
}

/** Carry everything known about a pattern over to its new path. */
async function movePatternData(oldPath, newPath) {
    PATH_MAPS.forEach(k => {
        const map = state.metadata[k];
        if (oldPath !== newPath && oldPath in map) {
            map[newPath] = map[oldPath];
            delete map[oldPath];
        }
    });
    bookmarkUndos.forEach(u => { if (u.path === oldPath) u.path = newPath; });
    try {
        const thumb = await getCachedThumb(oldPath);
        if (thumb) await cacheThumb(newPath, thumb);
    } catch (e) { /* the preview is simply generated again */ }
}

/** Move files and their data, and say so if some had to stay. */
async function movePatternFiles(paths, targetDir) {
    const res = await window.yarnyAPI.moveFiles(paths, targetDir);
    if (!res.success) {
        alert('Failed to move files: ' + res.error);
        return;
    }
    for (const p of res.newPaths) await movePatternData(p.oldPath, p.newPath);
    await saveMetadata();
    clearSelection();
    await scanDirectory();
    const notes = [];
    if (res.skipped.length) notes.push('Not moved, because the folder already has a file with the same name:\n' + res.skipped.join('\n'));
    if (res.failed.length) notes.push('Could not be moved:\n' + res.failed.join('\n'));
    if (notes.length) alert(notes.join('\n\n'));
}

function escapeHtml(text) {
    return String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const state = {
    directoryHandle: null,
    files: [], // Array of { handle, path, name, type, parentPath }
    folders: [], // Array of { path, name, level }
    currentPath: "",
    allPatterns: true, // "All patterns" in the sidebar, instead of one folder
    metadata: normalizeMetadata({}),
    tagLibrary: [],
    settings: {
        showExtensions: true,
        compactGrid: false,
        showThumbnails: true,
        viewMode: 'grid',
        cardSize: 160,
        theme: 'light',
        firstLoadCompleted: false
    },
    searchQuery: '',
    filters: { type: 'all', rating: '0', status: 'all', tags: [], untagged: false },
    sortBy: 'name-asc',
    viewer: {
        activeFile: null,
        pdfDoc: null,
        pageNum: 1,
        zoom: 0.75,
        renderTask: null
    },
    rowCounter: {
        set: null, // counters of the open pattern, see counter.js
        panel: null, // open side panel tab: 'contents', 'counter' or 'project'
        isOpen: false // true while the counter tab is showing
    }
};

const DEFAULT_TAG_COLORS = ["#c0622d","#d4915e","#6b9e6b","#7a9abf","#b07a8a","#c4a020","#7b6ea0","#5f8c78"];
const PREDEFINED_TAGS = [
    { label: "Sea Creatures", color: "#c0622d", isDefault: true },
    { label: "Food", color: "#d4915e", isDefault: true },
    { label: "Animals", color: "#6b9e6b", isDefault: true },
    { label: "Holiday", color: "#7a9abf", isDefault: true },
    { label: "Amigurumi", color: "#b07a8a", isDefault: true },
    { label: "Clothing", color: "#c4a020", isDefault: true },
    { label: "Accessories", color: "#7b6ea0", isDefault: true },
    { label: "Movie/TV", color: "#5f8c78", isDefault: true },
    { label: "Fantasy", color: "#c0622d", isDefault: true },
    { label: "Beginner", color: "#d4915e", isDefault: true },
    { label: "Advanced", color: "#6b9e6b", isDefault: true },
    { label: "Favorite", color: "#7a9abf", isDefault: true }
];
const ALLOWED_EXTS = ['.pdf', '.docx', '.epub', '.jpg', '.jpeg', '.png', '.webp', '.gif', '.url'];

// Setup PDF.js worker
if (typeof pdfjsLib !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = './pdf.worker.min.js';
}

/** Load Storage function. */
async function loadStorage() {
    return new Promise((resolve) => {
        chrome.storage.local.get(null, (data) => {
            state.metadata = normalizeMetadata(data.metadata || {});
            // Migration for stitchCounts & stitchRounds to rowCounts & rowRounds
            if (state.metadata.stitchCounts) {
                state.metadata.rowCounts = { ...state.metadata.stitchCounts, ...state.metadata.rowCounts };
                delete state.metadata.stitchCounts;
            }
            if (state.metadata.stitchRounds) {
                state.metadata.rowRounds = { ...state.metadata.stitchRounds, ...state.metadata.rowRounds };
                delete state.metadata.stitchRounds;
            }
            if (data.settings) {
                state.settings = { ...state.settings, ...data.settings };
            }
            if (data.tagLibrary) {
                state.tagLibrary = data.tagLibrary;
            } else {
                state.tagLibrary = PREDEFINED_TAGS.map(t => ({...t, id: crypto.randomUUID()}));
                saveTagLibrary();
            }
            resolve(data);
        });
    });
}

/** Save Metadata function. */
async function saveMetadata() {
    queueBrowseUpdate();
    return new Promise((resolve) => {
        chrome.storage.local.set({ metadata: state.metadata }, resolve);
    });
}

/** Save Tag Library function. */
async function saveTagLibrary() {
    queueBrowseUpdate();
    return new Promise((resolve) => {
        chrome.storage.local.set({ tagLibrary: state.tagLibrary }, resolve);
    });
}

/** Save Settings function. */
async function saveSettings() {
    return new Promise((resolve) => {
        chrome.storage.local.set({ settings: state.settings }, resolve);
    });
}


/** Open DB function. */

// ============================================================
// SECTION 2: Storage (chrome.storage + IndexedDB)
// ============================================================
function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('YarnVaultDB', 3);
      req.onupgradeneeded = e => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains('handles')) db.createObjectStore('handles');
          if (!db.objectStoreNames.contains('thumbnails')) db.createObjectStore('thumbnails');
      };
      req.onsuccess = e => resolve(e.target.result);
      req.onerror = reject;
    });
}

/** Tx Complete function. */
function txComplete(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** Save Handle function. */
async function saveHandle(handle) {
    const db = await openDB();
    const tx = db.transaction('handles', 'readwrite');
    tx.objectStore('handles').put(handle, 'rootDir');
    await txComplete(tx);
}

/** Load Handle function. */
async function loadHandle() {
    const db = await openDB();
    const tx = db.transaction('handles', 'readonly');
    const req = tx.objectStore('handles').get('rootDir');
    return new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

/** Added to the end of a saved preview, where it does not change the picture. Shows whether the file is still the same. */
const thumbStamp = file => `#${file.size}-${file.modified}`;

/** Get Cached Thumb function. */
async function getCachedThumb(filePath) {
    const db = await openDB();
    const tx = db.transaction('thumbnails', 'readonly');
    const req = tx.objectStore('thumbnails').get(filePath);
    return new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

/** Cache Thumb function. */
async function cacheThumb(filePath, base64DataUrl) {
    const db = await openDB();
    const tx = db.transaction('thumbnails', 'readwrite');
    tx.objectStore('thumbnails').put(base64DataUrl, filePath);
    await txComplete(tx);
}

/** Clear Thumbnail Cache function. */
async function clearThumbnailCache() {
    const db = await openDB();
    const tx = db.transaction('thumbnails', 'readwrite');
    tx.objectStore('thumbnails').clear();
    await txComplete(tx);
}



// ============================================================
// SECTION 3: File System (scanDirectory, folder walking)
// ============================================================
/** Select Folder function. */
async function selectFolder() {
    try {
        const path = await window.yarnyAPI.selectFolder();
        if (!path) return;
        state.directoryHandle = { name: path };
        state.currentPath = path;
        state.allPatterns = true;
        chrome.storage.local.set({ prevFolderName: path });
        await scanDirectory();
    } catch (err) {
        console.error("User cancelled or error:", err);
    }
}

let scanComplete = false;

/** Scan Directory function. */
async function scanDirectory() {
    state.files = [];
    state.folders = [];
    failedThumbs.clear();
    indexingCancelled = false;
    
    // Folder scanning is now handled by IPC

    try {
        try {
            const db = await openDB();
            const tx = db.transaction('thumbnails', 'readonly');
            const store = tx.objectStore('thumbnails');
            const countReq = store.count();
            const cachedCount = await new Promise(r => countReq.onsuccess = () => r(countReq.result));
        } catch (dbErr) {
            console.warn("Failed to initialize or query thumbnails database:", dbErr);
        }
        
        const results = await window.yarnyAPI.scanDir(state.directoryHandle.name, ALLOWED_EXTS);
        if (!results) {
            showFolderProblem(state.directoryHandle.name);
            return;
        }
        
        state.files = results.filter(r => !r.isDirectory && !r.skipped).map(r => ({
            handle: { name: r.name }, // mock handle for compatibility
            path: r.path,
            name: r.name,
            type: r.type,
            url: r.url, // the address of a link
            doc: r.doc, // 'word' or 'epub' when a PDF copy is shown
            size: r.size,
            modified: r.modified,
            added: r.added,
            parentPath: r.parentPath
        }));
        state.skipped = results.filter(r => r.skipped);

        const uniqueDirs = [...new Set([
            state.directoryHandle.name, 
            ...state.files.map(f => f.parentPath),
            ...results.filter(r => r.isDirectory).map(r => r.path)
        ])];
        uniqueDirs.sort();
        state.folders = uniqueDirs.map(d => {
            let relPath = d.replace(state.directoryHandle.name, '').replace(/^[\\\/]+/, '');
            if (d === state.directoryHandle.name) relPath = '';
            const parts = relPath ? relPath.split(/[\\\/]/) : [];
            const folderName = parts.length > 0 ? parts[parts.length - 1] : state.directoryHandle.name.split(/[\\\/]/).pop();
            return {
                path: d,
                name: folderName,
                level: parts.length
            };
        });
        
        // Check if metadata is empty
        const isEmpty = !state.metadata.tags || (
            Object.keys(state.metadata.tags).length === 0 &&
            Object.keys(state.metadata.ratings || {}).length === 0 &&
            Object.keys(state.metadata.bookmarks || {}).length === 0
        );

        if (isEmpty) {
            try {
                const data = await window.yarnyAPI.readData();
                if (data && data.metadata) {
                    // It shouldn't be empty if it read from IPC, but just in case
                }
            } catch (e) {}
        }
        
        if (!state.currentPath) {
            state.currentPath = state.directoryHandle.name; // start at root if no path
        }
        scanComplete = true;
        
        showAppShell();
        renderApp();
        // Show indexing prompt if first time
        if (!state.settings.firstLoadCompleted) {
            const promptEl = document.getElementById('indexing-prompt');
            const countEl = document.getElementById('prompt-file-count');
            if (promptEl) promptEl.classList.remove('hidden');
            if (countEl) countEl.textContent = 'Found ' + state.files.length + ' patterns.';
        } else if (state.settings.showThumbnails) {
            setupLazyThumbnails(state.files);
        }
        indexBooks();
        showSkipped();
        checkMoved();
    } catch (err) {
        console.error("Error scanning directory:", err);
        showFolderProblem(state.directoryHandle.name);
    }
}



// ============================================================
// SECTION 4: UI Rendering (showAppShell, renderApp, renderSidebar, renderGrid, etc.)
// ============================================================
/** Show App Shell function. */
function showAppShell() {
    const elWelcome = document.getElementById('welcome-view');
    if (elWelcome) elWelcome.classList.add('hidden');
    const elAppShell = document.getElementById('app-shell');
    if (elAppShell) elAppShell.classList.remove('hidden');
}

/** The library folder can't be reached, for example because its drive is not connected. Nothing saved is changed. */
function showFolderProblem(path) {
    state.directoryHandle = null;
    document.getElementById('prev-folder-name').textContent = path;
    document.getElementById('reconnect-container').classList.remove('hidden');
    showWelcomeView();
}

/** Show Welcome View function. */
function showWelcomeView() {
    const elAppShell = document.getElementById('app-shell');
    if (elAppShell) elAppShell.classList.add('hidden');
    const elWelcome = document.getElementById('welcome-view');
    if (elWelcome) elWelcome.classList.remove('hidden');
}

/** Render App function. */
function renderApp() {
    renderSidebar();
    renderBreadcrumbs();
    renderGrid();
    applySettingsToUI();
}

/** Render Sidebar function. */
function renderSidebar() {
    const tree = document.getElementById('folder-tree');
    tree.innerHTML = '';
    const own = new Map();
    state.files.forEach(f => own.set(f.parentPath, (own.get(f.parentPath) || 0) + 1));
    
    state.folders.forEach(folder => {
        if (state.metadata.hiddenFolders && state.metadata.hiddenFolders.includes(folder.path)) return;

        const count = own.get(folder.path) || 0;
        const below = [...own].reduce((sum, [dir, n]) => sum + (dir.startsWith(folder.path + '\\') || dir.startsWith(folder.path + '/') ? n : 0), 0);
        const div = document.createElement('div');
        div.className = `folder-item ${!state.allPatterns && state.currentPath === folder.path ? 'active' : ''}`;
        div.title = `${patternCount(count)} in ${folder.name}` + (below ? `, ${below} more in its subfolders` : '');
        div.innerHTML = `
            <div class="folder-indent" style="width: ${folder.level * 16}px"></div>
            <svg class="folder-icon" viewBox="0 0 24 24"><path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg>
            <span>${escapeHtml(folder.name)}</span>
            <small>${count}</small>
        `;
        div.onclick = () => showFolder(folder.path);

        div.oncontextmenu = async (e) => {
            e.preventDefault();
            const action = await window.yarnyAPI.showFolderContextMenu();
            if (action === 'hide') {
                if (!state.metadata.hiddenFolders) state.metadata.hiddenFolders = [];
                state.metadata.hiddenFolders.push(folder.path);
                await window.yarnyAPI.writeData({ metadata: state.metadata });
                renderSidebar();
                if (state.allPatterns) renderGrid();
            } else if (action === 'delete') {
                const held = count + below ? ` and everything in it, including ${patternCount(count + below)}` : ' and everything in it';
                if (!confirm(`Move the folder "${folder.name}"${held} to the Recycle Bin?`)) return;
                const success = await window.yarnyAPI.deleteFolder(folder.path);
                if (success) {
                    await scanDirectory(); // Re-scan the full directory to clear deleted files
                } else {
                    alert('The folder was not deleted. A file in it may be open in another program.');
                }
            }
        };

        div.ondragover = (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            div.classList.add('drag-over');
        };
        div.ondragleave = (e) => {
            div.classList.remove('drag-over');
        };
        div.ondrop = async (e) => {
            e.preventDefault();
            div.classList.remove('drag-over');
            
            try {
                const data = e.dataTransfer.getData('application/json');
                const paths = JSON.parse(data);
                if (paths && paths.length > 0) {
                    const targetDir = folder.path;
                    await movePatternFiles(paths, targetDir);
                }
            } catch (err) {
                console.error("Drop error", err);
            }
        };

        tree.appendChild(div);
    });
}

/** Show one folder, or every pattern when no folder is given. Turns off the search and the filters that look in every folder. */
function showFolder(path) {
    state.allPatterns = !path;
    state.currentPath = path || state.directoryHandle.name;
    state.searchQuery = "";
    Object.assign(state.filters, { status: 'all', rating: '0', tags: [], untagged: false });
    document.getElementById('search-input').value = "";
    renderApp();
}

/** Render Breadcrumbs function. */
function renderBreadcrumbs() {
    const container = document.getElementById('breadcrumbs');
    container.innerHTML = '';
    
    const parts = state.currentPath ? state.currentPath.split('/') : [];
    
    let html = '';
    let currentPath = "";
    
    parts.forEach((part, index) => {
        if (!part) return;
        currentPath += currentPath ? `/${part}` : part;
        if (index > 0) {
            html += `<span class="breadcrumb-separator"> / </span>`;
        }
        html += `<span class="breadcrumb-item" data-path="${escapeHtml(currentPath)}">${escapeHtml(part)}</span>`;
    });
    
    container.innerHTML = html;
    
    container.querySelectorAll('.breadcrumb-item').forEach(item => {
        item.title = "Open in File Explorer";
        item.onclick = () => {
            window.yarnyAPI.openPath(item.dataset.path);
        };
    });
}



// ============================================================
// SECTION 9: Search & Filter & Sort
// ============================================================
/** Get Filtered Files function. */
function getFilteredFiles() {
    // Search, tags and status look through every folder, see browse.js
    const files = state.files.filter(f => matchesOtherFilters(f) && matchesTagFilter(f.path) &&
        (filtersAllFolders() || (state.allPatterns ? !isHiddenFolder(f.parentPath) : f.parentPath === state.currentPath)));
    
    // Apply sort
    const sortBy = state.sortBy || 'name-asc';

    if (sortBy === 'name-asc') {
        files.sort((a, b) =>
            a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
        );
    } else if (sortBy === 'name-desc') {
        files.sort((a, b) =>
            b.name.localeCompare(a.name, undefined, { numeric: true, sensitivity: 'base' })
        );
    } else if (sortBy === 'rating-desc' || sortBy === 'rating-asc') {
        // Patterns without stars always come last. Equal ratings are sorted by name.
        const stars = (f) => state.metadata.ratings[f.path] || 0;
        const direction = sortBy === 'rating-asc' ? 1 : -1;
        files.sort((a, b) =>
            (stars(a) ? 0 : 1) - (stars(b) ? 0 : 1) || (stars(a) - stars(b)) * direction || byName(a.name, b.name)
        );
    } else if (sortBy === 'newest' || sortBy === 'opened') {
        // Patterns that were never opened come last, by name.
        const time = sortBy === 'newest' ? (f) => f.added || 0 : (f) => state.metadata.progress[f.path]?.openedAt || 0;
        files.sort((a, b) => time(b) - time(a) || byName(a.name, b.name));
    } else if (sortBy === 'finished') {
        // Finished patterns without a date come after those with one, and all others last.
        const time = (f) => (isFinished(f.path) ? state.metadata.projects[f.path].finishedAt || 1 : 0);
        files.sort((a, b) => time(b) - time(a) || byName(a.name, b.name));
    }
    
    return files;
}

/** Update Card Meta function. */
function updateCardMeta(path) {
    const safePath = path.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const card = document.querySelector(`.file-card[data-path="${safePath}"]`);
    if (!card) return;
    
    // Update Rating
    const rating = state.metadata.ratings[path] || 0;
    const ratingEl = card.querySelector('.card-rating');
    if (ratingEl) {
        let starsHtml = '';
        for(let i=1; i<=5; i++) {
            starsHtml += `<span class="star ${i <= rating ? 'filled' : ''}">★</span>`;
        }
        ratingEl.innerHTML = starsHtml;
        // Re-attach handlers
        ratingEl.querySelectorAll('.star').forEach((node, idx) => {
            node.onclick = (e) => {
                e.stopPropagation();
                const newRating = rating === idx + 1 ? 0 : idx + 1;
                state.metadata.ratings[path] = newRating;
                saveMetadata();
                updateCardMeta(path);
                refreshFilteredGrid();
                if(state.viewer.activeFile && state.viewer.activeFile.path === path) {
                    renderViewerHeader();
                }
            };
        });
    }
    
    // Update Bookmarks
    const bookmarks = state.metadata.bookmarks[path] || [];
    const metaEl = card.querySelector('.card-meta');
    if (metaEl) {
        const oldBadge = metaEl.querySelector('.badge');
        if (oldBadge) oldBadge.remove();
        if (bookmarks.length) {
            metaEl.insertAdjacentHTML('beforeend', `<div class="badge">${bookmarks.length}</div>`);
        }
    }
    
    // Update Tags
    const tags = state.metadata.tags[path] || [];
    const tagsEl = card.querySelector('.card-tags');
    if (tagsEl) {
        tagsEl.innerHTML = cardTagsHtml(path, tags);
    }
}

/** Render Grid function. */
function renderGrid() {
    const grid = document.getElementById('grid-container');
    const files = getFilteredFiles();
    renderContinue();
    
    const searchCountEl = document.getElementById('search-count');
    if (searchCountEl) {
        searchCountEl.classList.toggle('hidden', !state.searchQuery);
        searchCountEl.textContent = `${files.length} ${files.length === 1 ? 'result' : 'results'}`;
    }
    renderBrowse();
    renderFilterSummary(files.length);
    renderBookHits(files);
    
    if (files.length === 0) {
        grid.innerHTML = '';
        if (scanComplete) {
            if (isFiltering()) {
                renderNoResults();
                document.getElementById('no-results-view').classList.remove('hidden');
                document.getElementById('empty-folder-view').classList.add('hidden');
            } else {
                document.getElementById('no-results-view').classList.add('hidden');
                document.getElementById('empty-folder-view').classList.remove('hidden');
            }
        }
        return;
    }
    
    document.getElementById('no-results-view').classList.add('hidden');
    document.getElementById('empty-folder-view').classList.add('hidden');
    
    grid.innerHTML = '';
    files.forEach(f => {
        const card = document.createElement('div');
        card.className = 'file-card';
        card.dataset.path = f.path;
        
        const rating = state.metadata.ratings[f.path] || 0;
        const tags = state.metadata.tags[f.path] || [];
        const bookmarks = state.metadata.bookmarks[f.path] || [];
        
        let starsHtml = '';
        for(let i=1; i<=5; i++) {
            starsHtml += `<span class="star ${i <= rating ? 'filled' : ''}">★</span>`;
        }
        
        const tagsHtml = cardTagsHtml(f.path, tags);
        
        const displayName = shownName(f);

        const hlName = highlightText(displayName, state.searchQuery);
        
        const customThumb = state.metadata.customThumbnails && state.metadata.customThumbnails[f.path];
        
        card.innerHTML = `
            ${isLink(f) && !customThumb ? linkCoverHtml(f, 'card-thumb') : `<img class="card-thumb" data-path="${escapeHtml(f.path)}" ${customThumb ? ` src="${customThumb}"` : ''}>${customThumb ? '' : fileCoverHtml(f, 'card-thumb')}`}
            <div class="card-footer">
                <div class="card-name" title="${escapeHtml(displayName)}">${hlName}</div>
                <div class="card-meta">
                    <div class="star-rating card-rating">${starsHtml}</div>
                    ${bookmarks.length ? `<div class="badge">${bookmarks.length}</div>` : ''}
                </div>
                <div class="card-tags">${tagsHtml}</div>
            </div>
        `;
        
        card.classList.remove('skeleton');
        card.classList.add('loaded');
        
        card.draggable = true;
        card.ondragstart = (e) => {
            let pathsToMove = [];
            if (multiSelectState.selectedPaths.has(f.path)) {
                pathsToMove = Array.from(multiSelectState.selectedPaths);
            } else {
                pathsToMove = [f.path];
            }
            e.dataTransfer.setData('application/json', JSON.stringify(pathsToMove));
            e.dataTransfer.effectAllowed = 'move';
        };

        card.onclick = (e) => {
            if(!e.target.closest('.card-rating')) {
                if (multiSelectState.active || e.ctrlKey || e.metaKey || e.shiftKey) {
                    handleRangeSelection(e, f, Array.from(grid.children).indexOf(card), files);
                    return;
                }
                openViewer(f);
            }
        };
        
        // Rating handler
        const starNodes = card.querySelectorAll('.card-rating .star');
        starNodes.forEach((node, idx) => {
            node.onclick = (e) => {
                e.stopPropagation();
                const newRating = rating === idx + 1 ? 0 : idx + 1; // toggle
                state.metadata.ratings[f.path] = newRating;
                saveMetadata();
                updateCardMeta(f.path);
                refreshFilteredGrid();
                if(state.viewer.activeFile && state.viewer.activeFile.path === f.path) {
                    renderViewerHeader();
                }
            };
        });
        
        if (multiSelectState.selectedPaths.has(f.path)) {
            card.classList.add('selected');
        }
        
        grid.appendChild(card);
    });
    
    if (scanComplete && state.settings.firstLoadCompleted) { // not before the first question about previews is answered
        setupLazyThumbnails(files);
    }
}

/** Status and tags are separate, because each has its own column in the list view. */
function cardTagsHtml(path, tags) {
    return `<span class="card-status">${statusChipHtml(path)}</span><span class="card-tag-list">${tags.map(tagChipHtml).join('')}</span>`;
}

/** Escaped text with every match marked. */
function highlightText(text, query) {
    if (!query) return escapeHtml(text);
    const regex = new RegExp(`(${query.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')})`, 'gi');
    return text.split(regex).map((part, i) => i % 2 ? `<mark>${escapeHtml(part)}</mark>` : escapeHtml(part)).join('');
}

// MULTI-SELECT STATE
let multiSelectState = {
    active: false,
    selectedPaths: new Set(),
    lastSelectedPath: null
};

function handleRangeSelection(e, fileObj, currentIndex, filesList) {
    // The list may have been filtered or sorted since the last click
    const lastIndex = filesList.findIndex(f => f.path === multiSelectState.lastSelectedPath);
    if (e.shiftKey && lastIndex !== -1) {
        const start = Math.min(lastIndex, currentIndex);
        const end = Math.max(lastIndex, currentIndex);
        
        for (let i = start; i <= end; i++) {
            multiSelectState.selectedPaths.add(filesList[i].path);
        }
    } else {
        if (multiSelectState.selectedPaths.has(fileObj.path)) {
            multiSelectState.selectedPaths.delete(fileObj.path);
        } else {
            multiSelectState.selectedPaths.add(fileObj.path);
        }
        multiSelectState.lastSelectedPath = fileObj.path;
    }
    
    updateMultiSelectUI();
}

function toggleSelection(path) {
    if (multiSelectState.selectedPaths.has(path)) {
        multiSelectState.selectedPaths.delete(path);
    } else {
        multiSelectState.selectedPaths.add(path);
    }
    updateMultiSelectUI();
}

function updateMultiSelectUI() {
    updateWantAction();
    if (multiSelectState.selectedPaths.size > 0) {
        multiSelectState.active = true;
        document.getElementById('multi-select-bar').classList.remove('hidden');
        document.getElementById('multi-select-count').textContent = `${multiSelectState.selectedPaths.size} selected`;
    } else {
        multiSelectState.active = false;
        document.getElementById('multi-select-bar').classList.add('hidden');
        multiSelectState.lastSelectedPath = null;
    }
    
    // Update visual state of cards
    document.querySelectorAll('.file-card').forEach(card => {
        if (multiSelectState.selectedPaths.has(card.dataset.path)) {
            card.classList.add('selected');
        } else {
            card.classList.remove('selected');
        }
    });
}

function clearSelection() {
    multiSelectState.selectedPaths.clear();
    multiSelectState.lastSelectedPath = null;
    updateMultiSelectUI();
}

/** Get Tag Color function. */
function getTagColor(tag) {
    const libTag = state.tagLibrary.find(t => t.label === tag);
    if (libTag && libTag.color) return libTag.color;
    
    let hash = 0;
    for (let i = 0; i < tag.length; i++) {
        hash = tag.charCodeAt(i) + ((hash << 5) - hash);
    }
    return DEFAULT_TAG_COLORS[Math.abs(hash) % DEFAULT_TAG_COLORS.length];
}

/** White text on dark tags, black text on light ones. One of the two is always easy to read. */
function tagTextColor(color) {
    if (color.length === 4) color = color.replace(/[^#]/g, '$&$&'); // #abc
    const [r, g, b] = [1, 3, 5].map(i => {
        const v = parseInt(color.slice(i, i + 2), 16) / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= 4.5 ? '#fff' : '#000';
}

function tagChipHtml(label) {
    const color = getTagColor(label);
    return `<span class="tag-chip" style="background-color:${color};color:${tagTextColor(color)}">${escapeHtml(label)}</span>`;
}

// --- 4. THUMBNAILS (Queue and Cache) ---
let thumbnailQueue = [];
let isProcessingThumbnails = false;
let indexingCancelled = false; // stopped by the user, until Resume or the next scan
const failedThumbs = new Set(); // damaged files, not tried again until the next scan
let totalThumbsToProcess = 0;
let processedThumbsCount = 0;



// ============================================================
// SECTION 5: Thumbnails (queue, cache, IndexedDB)
// ============================================================
/** Setup Lazy Thumbnails function. */
function setupLazyThumbnails(files) {
    if (!state.settings.showThumbnails) return;
    checkUncachedAndQueue(files);
}

/** Check Uncached And Queue function. */
async function checkUncachedAndQueue(files) {
    const db = await openDB();
    const tx = db.transaction('thumbnails', 'readonly');
    const store = tx.objectStore('thumbnails');
    
    let uncached = [];
    for (let f of files) {
        if (isLink(f)) continue;
        const req = store.get(f.path);
        const res = await new Promise(r => req.onsuccess = () => r(req.result));
        // The old preview of a changed file stays until the new one is ready
        if (!res?.endsWith(thumbStamp(f)) && !failedThumbs.has(f.path)) uncached.push(f.path);
        if (res) {
            const img = document.querySelector(`.card-thumb[data-path="${f.path.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`);
            if (img && !(state.metadata.customThumbnails && state.metadata.customThumbnails[f.path])) {
                img.src = res;
            }
        }
    }
    
    if (uncached.length > 0) {
        if (isProcessingThumbnails || indexingCancelled) {
            for (let path of uncached) {
                if (!thumbnailQueue.includes(path)) {
                    thumbnailQueue.push(path);
                    totalThumbsToProcess++;
                }
            }
        } else {
            thumbnailQueue = uncached;
            totalThumbsToProcess = uncached.length;
            processedThumbsCount = 0;
        }
        if (indexingCancelled) return;
        
        document.getElementById('indexing-banner').classList.remove('hidden');
        document.getElementById('indexing-banner-text').textContent = `Making previews: ${processedThumbsCount} of ${totalThumbsToProcess}`;
        document.getElementById('indexing-progress-fill').style.width = '0%';
        document.getElementById('btn-indexing-stop').classList.remove('hidden');
        document.getElementById('btn-indexing-resume').classList.add('hidden');
        document.getElementById('btn-indexing-dismiss').classList.add('hidden');
        
        if (!isProcessingThumbnails) {
            processQueue();
        }
    } else {
        if (!isProcessingThumbnails) {
            document.getElementById('indexing-banner').classList.add('hidden');
        }
    }
}

/** Update Progress UI function. */
function updateProgressUI() {
    const p = Math.round((processedThumbsCount / Math.max(1, totalThumbsToProcess)) * 100) || 0;
    document.getElementById('indexing-progress-fill').style.width = p + '%';
    
    if (indexingCancelled) {
        document.getElementById('indexing-banner-text').textContent = `Previews paused: ${processedThumbsCount} of ${totalThumbsToProcess}`;
    } else {
        document.getElementById('indexing-banner-text').textContent = `Making previews: ${processedThumbsCount} of ${totalThumbsToProcess}`;
        if (processedThumbsCount >= totalThumbsToProcess) {
             document.getElementById('indexing-banner-text').textContent = 'All previews are ready';
             document.getElementById('btn-indexing-stop').classList.add('hidden');
             setTimeout(() => {
                 if (isProcessingThumbnails) return; // more were added in the meantime
                 document.getElementById('indexing-banner').classList.add('hidden');
             }, 2000);
        }
    }
}

/** Process Queue function. */
async function processQueue() {
    if (isProcessingThumbnails) return;
    isProcessingThumbnails = true;
    indexingCancelled = false;
    
    while (thumbnailQueue.length > 0) {
        if (indexingCancelled) {
            isProcessingThumbnails = false;
            updateProgressUI();
            document.getElementById('btn-indexing-stop').classList.add('hidden');
            document.getElementById('btn-indexing-resume').classList.remove('hidden');
            document.getElementById('btn-indexing-dismiss').classList.remove('hidden');
            return;
        }
        
        const path = thumbnailQueue.shift();
        
        await generateAndCacheThumb(path);
        
        processedThumbsCount++;
        updateProgressUI();
        
        // Yield to UI thread after EVERY single file
        await new Promise(r => setTimeout(r, 0));
    }
    
    isProcessingThumbnails = false;
}

/** Generate And Cache Thumb function. */
async function generateAndCacheThumb(path) {
    let blobUrl = null, pdf = null;
    try {
        const fileObj = state.files.find(f => f.path === path);
        if (!fileObj || isLink(fileObj)) return null;

        const cached = await getCachedThumb(path);
        if (cached?.endsWith(thumbStamp(fileObj))) {
            const imgEl = document.querySelector(`.card-thumb[data-path="${path.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`);
            if (imgEl && !state.metadata.customThumbnails[path]) imgEl.src = cached;
            return cached;
        }

        const canvas = document.createElement('canvas');

        if (fileObj.type === 'image') {
            const buffer = await window.yarnyAPI.readFileBuffer(fileObj.path);
            const blob = new Blob([buffer]);
            blobUrl = URL.createObjectURL(blob);
            
            const img = new Image();
            img.src = blobUrl;
            await new Promise((resolve, reject) => {
                img.onload = resolve;
                img.onerror = reject;
            });
            const maxW = 200;
            const scale = Math.min(1, maxW / img.width);
            canvas.width = img.width * scale;
            canvas.height = img.height * scale;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        } else if (fileObj.type === 'pdf') {
            const buffer = await window.yarnyAPI.readFileBuffer(fileObj.path);
            const blob = new Blob([buffer], { type: 'application/pdf' });
            blobUrl = URL.createObjectURL(blob);
            const loadingTask = pdfjsLib.getDocument({ url: blobUrl, isEvalSupported: false });
            pdf = loadingTask; // set before it is ready, so a damaged file is cleaned up too
            const page = await (await loadingTask.promise).getPage(1);
            
            const viewport = page.getViewport({ scale: fileObj.doc ? 245 / page.getViewport({ scale: 1 }).width : 0.4 }); // e-book pages are small
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            const renderContext = {
                canvasContext: canvas.getContext('2d'),
                viewport: viewport
            };
            await page.render(renderContext).promise;
        }

        const dataUrl = canvas.toDataURL('image/jpeg', 0.75) + thumbStamp(fileObj);
        await cacheThumb(path, dataUrl);
        
        const imgEl = document.querySelector(`.card-thumb[data-path="${path.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`);
        if (imgEl && !(state.metadata.customThumbnails && state.metadata.customThumbnails[path])) {
            imgEl.src = dataUrl;
        }
        if (!state.metadata.customThumbnails?.[path]) {
            document.querySelectorAll('#continue-list img').forEach(img => { if (img.dataset.cover === path) img.src = dataUrl; });
        }
        
        return dataUrl;
    } catch (e) {
        console.error("Error generating thumbnail for", path, e);
        failedThumbs.add(path);
        return null;
    } finally {
        if (blobUrl) URL.revokeObjectURL(blobUrl);
        pdf?.destroy();
    }
}

// --- 5. VIEWER ---
function setZoom(delta) {
    if (delta === 0) {
        state.viewer.zoom = isLink(state.viewer.activeFile) ? 1 : 0.75;
    } else {
        state.viewer.zoom = Math.max(0.25, Math.min(4, state.viewer.zoom + delta));
    }
    
    if (isLink(state.viewer.activeFile)) {
        zoomLink();
    } else if (state.viewer.activeFile && state.viewer.activeFile.type === 'pdf') {
        renderPdfPage();
    } else {
        const img = document.getElementById('image-view');
        if (img) {
            const panelWidth = document.getElementById('viewer-content').clientWidth - 32;
            img.style.width = (panelWidth * state.viewer.zoom) + 'px';
        }
    }
    rememberPlace();
    captureProgressSoon();
    
    const resetBtn = document.getElementById('btn-zoom-reset');
    if (resetBtn) resetBtn.textContent = Math.round(state.viewer.zoom * 100) + '%';
}



// The place on the page, noted only while the viewer has a settled width. A growing
// window can push the scroll position to the top before the page has been redrawn.
const viewerFit = { width: 0, x: 0, y: 0 };
function rememberPlace() {
    const box = document.getElementById('viewer-content');
    if (box.offsetWidth !== viewerFit.width) return;
    viewerFit.x = box.scrollWidth ? box.scrollLeft / box.scrollWidth : 0;
    viewerFit.y = box.scrollHeight ? box.scrollTop / box.scrollHeight : 0;
}

/** Fit the open pattern to a resized viewer, keeping the zoom level and the place on the page. */
function refitViewer() {
    const file = state.viewer.activeFile;
    if (!file) return;
    const box = document.getElementById('viewer-content');
    const { x, y } = viewerFit;
    const keepPlace = () => {
        box.scrollLeft = x * box.scrollWidth;
        box.scrollTop = y * box.scrollHeight;
    };
    if (file.type === 'pdf') {
        renderPdfPage(keepPlace);
    } else {
        const img = document.getElementById('image-view');
        img.style.transition = 'none';
        img.style.width = ((box.clientWidth - 32) * state.viewer.zoom) + 'px';
        keepPlace();
        img.style.transition = '';
    }
}

/** Watch the outer width, so a scrollbar appearing never triggers another resize. */
function watchViewerSize() {
    const box = document.getElementById('viewer-content');
    viewerFit.width = box.offsetWidth;
    let timer = null;
    const settle = () => {
        if (state.viewer.activeFile && !progressReady) { // still opening
            timer = setTimeout(settle, 120);
            return;
        }
        if (box.offsetWidth === viewerFit.width) return;
        viewerFit.width = box.offsetWidth;
        refitViewer();
    };
    box.addEventListener('scroll', rememberPlace);
    new ResizeObserver(() => {
        clearTimeout(timer);
        timer = setTimeout(settle, 120);
    }).observe(box);
}
document.addEventListener('DOMContentLoaded', watchViewerSize);

// ============================================================
// SECTION 6: File Viewer (openViewer, renderPdfPage, closeViewer)
// ============================================================
/** Word documents and e-books are shown as a PDF copy. Making it can take a moment the first time. */
async function prepareDocument(fileObj, isCurrent) {
    const status = document.getElementById('viewer-loading');
    const what = fileObj.doc === 'epub' ? 'e-book' : 'Word document';
    status.textContent = `Getting this ${what} ready. This is only needed the first time.`;
    const timer = setTimeout(() => { if (isCurrent()) status.classList.remove('hidden'); }, 300);
    const result = await window.yarnyAPI.prepareFile(fileObj.path);
    clearTimeout(timer);
    if (!isCurrent()) return;
    status.classList.add('hidden');
    if (!result.success) throw Object.assign(new Error('No PDF copy could be made'), {
        text: result.reason === 'protected'
            ? (fileObj.doc === 'epub' ? 'This e-book is copy-protected, so Yarny can\'t open it.' : 'This Word document has a password, so Yarny can\'t open it. Save a copy without the password to use it here.')
            : `This ${what} could not be opened. The file may be damaged or no longer available.`
    });
}

window.yarnyAPI.onPrepareProgress((path, done, total) => {
    if (state.viewer.activeFile?.path !== path || total < 2) return;
    document.getElementById('viewer-loading').textContent = done < total
        ? `Getting this e-book ready: part ${done + 1} of ${total}. This is only needed the first time.`
        : 'Putting the e-book together...';
});

/** Open Viewer function. */
async function openViewer(fileObj) {
    stopThumbnailSelection();
    if (state.viewer.activeFile) closeViewer();
    state.viewer.activeFile = fileObj;
    const saved = beginProgress(fileObj.path);
    const isCurrent = () => state.viewer.activeFile === fileObj;
    
    const resetBtn = document.getElementById('btn-zoom-reset');
    if (resetBtn) resetBtn.textContent = Math.round(state.viewer.zoom * 100) + '%';
    
    renderViewerHeader();
    renderViewerTags();
    renderBookmarks();
    showContentsControls();
    
    document.getElementById('pdf-controls').classList.add('hidden');
    document.getElementById('pdf-canvas').classList.add('hidden');
    document.getElementById('image-view').classList.add('hidden');
    document.getElementById('line-marker').classList.add('hidden');
    renderNotes();
    
    const overlay = document.getElementById('panel-overlay');
    if (overlay) { overlay.classList.remove('hidden'); overlay.classList.add('visible'); }
    document.getElementById('viewer-panel').classList.add('open');
    
    let blobUrl = null;
    try {
        if (isLink(fileObj)) {
            openLink(fileObj);
            finishProgress(fileObj.path);
            loadRowState();
            return;
        }
        if (fileObj.doc) await prepareDocument(fileObj, isCurrent);
        if (!isCurrent()) return;
        const buffer = await window.yarnyAPI.readFileBuffer(fileObj.path);
        if (!isCurrent()) return;
        if (!buffer) throw new Error('The file could not be read');
        
        if (fileObj.type === 'pdf') {
            blobUrl = URL.createObjectURL(new Blob([buffer], { type: 'application/pdf' }));
            const pdfDoc = await pdfjsLib.getDocument({ url: blobUrl, isEvalSupported: false }).promise;
            if (!isCurrent()) { pdfDoc.destroy(); return; }
            document.getElementById('pdf-controls').classList.remove('hidden');
            state.viewer.pdfDoc = pdfDoc;
            state.viewer.pageNum = Math.min(Math.max(1, saved.page || 1), pdfDoc.numPages);
            document.getElementById('page-count').textContent = pdfDoc.numPages;
            progressFor(fileObj.path).pages = pdfDoc.numPages;
            document.getElementById('page-num-input').max = pdfDoc.numPages;
            document.getElementById('page-num-input').value = state.viewer.pageNum;
            await renderPdfPage();
        } else {
            blobUrl = URL.createObjectURL(new Blob([buffer]));
            const img = document.getElementById('image-view');
            img.src = blobUrl;
            await img.decode();
            if (!isCurrent()) return;
            const panelWidth = document.getElementById('viewer-content').clientWidth - 32;
            img.style.transition = 'none'; // full size at once, so the scroll position fits
            img.style.width = (panelWidth * state.viewer.zoom) + 'px';
            img.classList.remove('hidden');
            void img.offsetWidth;
            img.style.transition = '';
        }
        if (!isCurrent()) return;
        finishProgress(fileObj.path);
        suggestFromText(fileObj);
    } catch (e) {
        console.error("Error rendering file in viewer", e);
        if (isCurrent()) alert(e.text || 'This pattern could not be opened. The file may be damaged or no longer available.');
    } finally {
        if (blobUrl) URL.revokeObjectURL(blobUrl);
    }
    if (isCurrent()) loadRowState();
}

/** File name as shown to the user. The extension is left out when it is turned off in Settings, and always for links. */
function shownName(f) {
    return ((!state.settings.showExtensions || isLink(f)) && f.name.replace(/\.[^/.]+$/, '').trim()) || f.name;
}

/** Kind of file for the small label next to the name of an open file. */
function fileTypeLabel(f) {
    if (isLink(f)) return siteName(f.url) === 'YouTube' ? 'YOUTUBE' : 'LINK';
    if (f.doc) return f.doc === 'epub' ? 'EPUB' : 'WORD';
    return f.type === 'pdf' ? 'PDF' : 'IMAGE';
}

/** Render Viewer Header function. */
function renderViewerHeader() {
    renderFinishedButton();
    const f = state.viewer.activeFile;
    if(!f) return;
    const title = document.getElementById('viewer-title');
    title.textContent = shownName(f);
    title.title = f.url || f.name;
    document.getElementById('btn-crop-thumb').title = isLink(f) ? 'Choose a picture for this link' : 'Choose the part of the page to show as the preview';
    document.getElementById('viewer-type').textContent = fileTypeLabel(f);
    
    const rating = state.metadata.ratings[f.path] || 0;
    const ratingContainer = document.getElementById('viewer-rating');
    let starsHtml = '';
    for(let i=1; i<=5; i++) {
        starsHtml += `<span class="star ${i <= rating ? 'filled' : ''}">★</span>`;
    }
    ratingContainer.innerHTML = starsHtml;
    
    ratingContainer.querySelectorAll('.star').forEach((node, idx) => {
        node.onclick = () => {
            const newRating = rating === idx + 1 ? 0 : idx + 1;
            state.metadata.ratings[f.path] = newRating;
            saveMetadata();
            renderViewerHeader();
            updateCardMeta(f.path);
            refreshFilteredGrid();
        };
    });
}

// Selecting a thumbnail belongs to the pattern it was started in
function stopThumbnailSelection() {
    if (document.querySelector('.cropping')) document.getElementById('btn-crop-thumb').click();
}

/** Close Viewer function. */
function closeViewer() {
    stopThumbnailSelection();
    const wasOpen = !!state.viewer.activeFile;
    captureProgress();
    closeLink();
    closeNote();
    setNoteMode(false);
    progressReady = false;
    const overlay = document.getElementById('panel-overlay');
    if (overlay) { overlay.classList.remove('visible'); overlay.classList.add('hidden'); }
    document.getElementById('viewer-panel').classList.remove('open');
    document.getElementById('viewer-loading').classList.add('hidden');
    state.viewer.activeFile = null;
    renderNotes();
    showRound();
    if(state.viewer.pdfDoc) {
        state.viewer.pdfDoc.destroy();
        state.viewer.pdfDoc = null;
    }
    closeSidePanel();
    state.rowCounter.set = null;
    if (wasOpen) {
        renderContinue();
        if (['opened', 'finished'].includes(state.sortBy)) renderGrid();
        else refreshFilteredGrid();
    }
}



/** Render Pdf Page function. */
async function renderPdfPage(onSized) {
    const pdfDoc = state.viewer.pdfDoc;
    if (!pdfDoc) return;
    const pageNum = state.viewer.pageNum;
    const request = state.viewer.renderRequest = (state.viewer.renderRequest || 0) + 1;
    
    if (state.viewer.renderTask) {
        try {
            state.viewer.renderTask.cancel();
        } catch (err) {
            // Ignore if task was already finished
        }
        state.viewer.renderTask = null;
    }
    
    const page = await pdfDoc.getPage(pageNum);
    // A newer page or zoom was requested meanwhile
    if (request !== state.viewer.renderRequest || state.viewer.pdfDoc !== pdfDoc) return;
    const canvas = document.getElementById('pdf-canvas');
    const ctx = canvas.getContext('2d');
    
    const panelWidth = document.getElementById('viewer-content').clientWidth - 32;
    const unscaledViewport = page.getViewport({ scale: 1.0 });
    const scale = (panelWidth / unscaledViewport.width) * state.viewer.zoom;
    const viewport = page.getViewport({ scale: scale });
    
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    canvas.classList.remove('hidden');
    if (onSized) onSized();
    rememberPlace();
    renderMarker();
    renderNotes();
    showRound();
    markCurrentEntry();
    captureProgressSoon();
    
    const renderContext = {
        canvasContext: ctx,
        viewport: viewport
    };
    
    state.viewer.renderTask = page.render(renderContext);
    try {
        await state.viewer.renderTask.promise;
    } catch (err) {
        if (err.name === 'HeadingTaskCancelledException' || err.name === 'RenderingCancelledException') {
            // Render was cancelled, ignore
            return;
        }
        console.error("PDF render error:", err);
    }
    
    const pageInput = document.getElementById('page-num-input');
    if (pageInput) pageInput.value = state.viewer.pageNum;
}



// ============================================================
// SECTION 7: Bookmarks
// ============================================================
/** Save Bookmark function. */
async function saveBookmark() {
    const label = document.getElementById('bookmark-label-input').value.trim();
    if (!label || !state.viewer.activeFile) return;
    
    const path = state.viewer.activeFile.path;
    const position = await bookmarkPosition();
    if (state.viewer.activeFile?.path !== path) return;
    const counter = state.rowCounter.set ? activeCounter() : null;
    if (counter) storeCounters(path); // keeps the counter id the bookmark points to
    if (!state.metadata.bookmarks[path]) state.metadata.bookmarks[path] = [];
    state.metadata.bookmarks[path].push({
        id: crypto.randomUUID(), label, ...position, rowCount: counter?.count || 0, counterId: counter?.id
    });
    sortBookmarks(state.metadata.bookmarks[path]);
    
    refreshBookmarkViews(path);
    
    document.getElementById('bookmark-label-input').value = "";
    document.getElementById('add-bookmark-form').classList.add('hidden');
}

window.deleteBookmark = function(idx) {
    const path = state.viewer.activeFile.path;
    removeBookmark(path, state.metadata.bookmarks[path][idx]);
}

window.jumpToBookmark = function(idx) {
    const path = state.viewer.activeFile.path;
    applyBookmark(state.metadata.bookmarks[path][idx]);
}

const stitchIcon = `
<svg viewBox="0 0 24 24" width="13" height="13" fill="none"
     stroke="var(--color-primary)" stroke-width="1.8"
     stroke-linecap="round" stroke-linejoin="round"
     style="flex-shrink:0; vertical-align:middle;">
  <!-- Outer body -->
  <rect x="2" y="5" width="17" height="14" rx="2.5" ry="2.5"/>
  <!-- Digit window -->
  <rect x="5" y="8.5" width="11" height="6" rx="1"/>
  <!-- Two digit dividers inside window -->
  <line x1="9" y1="8.5" x2="9" y2="14.5"/>
  <line x1="13" y1="8.5" x2="13" y2="14.5"/>
  <!-- Side click button -->
  <line x1="19" y1="10" x2="22" y2="10"/>
  <line x1="19" y1="13" x2="22" y2="13"/>
</svg>`;

const bookmarkIcon = `
<svg viewBox="0 0 24 24" width="13" height="13" fill="none"
     stroke="var(--color-accent)" stroke-width="2"
     stroke-linecap="round" stroke-linejoin="round"
     style="flex-shrink:0; vertical-align:middle;">
  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
</svg>`;

/** Render Bookmarks function. */
/** The row saved with a bookmark. Row 0 of a plain bookmark only means that nothing was counted. */
function bookmarkRow(b) {
    const count = savedRow(b);
    return count || b.isRowBookmark || b.isStitchBookmark ? count : null;
}

function renderBookmarks() {
    const list = document.getElementById('viewer-bookmarks-list');
    if (!list) return;
    
    list.innerHTML = '';
    const file = state.viewer.activeFile;
    if (!file) return;
    
    const bmarks = state.metadata.bookmarks[file.path] || [];
    bmarks.forEach((b, idx) => {
        const rCount = bookmarkRow(b);
        const isRow = rCount !== null;
        const item = document.createElement('div');
        item.className = `bookmark-item ${isRow ? 'row-bookmark' : ''}`;
        
        const pageText = [bookmarkPlace(b), isRow && `row: ${rCount}`].filter(Boolean).join(' · ');
        const icon = isRow ? stitchIcon : bookmarkIcon;
        item.innerHTML = `
            <span class="bookmark-item-icon bookmark-icon" style="margin-right: 6px; cursor: pointer;">${icon}</span>
            <span class="bookmark-label" title="${escapeHtml(b.label)}" style="flex: 1; cursor: pointer;">${escapeHtml(b.label)}</span>
            <span class="bookmark-page" style="margin-right: 8px;">${escapeHtml(pageText)}</span>
            <button class="btn-icon btn-del-bookmark" title="Delete Bookmark">✕</button>
        `;
        
        const triggerJump = () => jumpToBookmark(idx);
        item.querySelector('.bookmark-item-icon').onclick = triggerJump;
        item.querySelector('.bookmark-label').onclick = triggerJump;
        item.querySelector('.btn-del-bookmark').onclick = () => deleteBookmark(idx);
        list.appendChild(item);
    });
}



// ============================================================
// SECTION 10: Settings & Theme
// ============================================================
const THEMES = ['light', 'dark', 'solarized', 'mono'];
/** Apply Theme function. */
function applyTheme(theme) {
    if (!THEMES.includes(theme)) theme = 'light';
    document.documentElement.setAttribute('data-theme', theme);
    state.settings.theme = theme;
    document.querySelectorAll('.theme-select-control')
        .forEach(el => el.value = theme);
}

/** Set View Mode function. */
function setViewMode(mode) {
    state.settings.viewMode = mode;
    saveSettings();
    const grid = document.getElementById('grid-container');
    if (!grid) return;
    
    grid.classList.remove('view-list');
    document.getElementById('btn-view-grid').classList.remove('active');
    document.getElementById('btn-view-list').classList.remove('active');
    
    if (mode === 'list') {
        grid.classList.add('view-list');
        document.getElementById('btn-view-list').classList.add('active');
        document.getElementById('size-slider-group').classList.add('hidden');
    } else {
        document.getElementById('btn-view-grid').classList.add('active');
        document.getElementById('size-slider-group').classList.remove('hidden');
    }
}

/** Apply Settings To UI function. */
function applySettingsToUI() {
    const grid = document.getElementById('grid-container');
    if (!grid) return;
    
    setViewMode(state.settings.viewMode || 'grid');
    
    applyTheme(state.settings.theme || 'light');
    
    const cardSize = state.settings.cardSize || 160;
    document.documentElement.style.setProperty('--card-size', `${cardSize}px`);
    const slider = document.getElementById('card-size-slider');
    if (slider) slider.value = cardSize;
    
    grid.classList.toggle('grid-compact', !!state.settings.compactGrid);
    
    document.getElementById('setting-extensions').checked = !!state.settings.showExtensions;
    document.getElementById('setting-compact').checked = !!state.settings.compactGrid;
    
    const thumbToggle = document.getElementById('setting-thumbnails');
    if (thumbToggle) thumbToggle.checked = state.settings.showThumbnails;
}



/** Render Sidebar Bookmarks function. */
function renderSidebarBookmarks() {
    const list = document.getElementById('sidebar-bookmarks-list');
    if (!list) return;
    
    list.innerHTML = '';
    const bookmarks = state.metadata.bookmarks;
    
    // Group by file path
    for (const [path, items] of Object.entries(bookmarks)) {
        if (!items || items.length === 0) continue;
        
        const fileObj = state.files.find(f => f.path === path);
        if (!fileObj) continue; 
        
        const groupDiv = document.createElement('div');
        groupDiv.className = 'bookmark-file-group';
        
        const titleDiv = document.createElement('div');
        titleDiv.className = 'bookmark-file-title';
        titleDiv.title = fileObj.name;
        titleDiv.textContent = shownName(fileObj);
        titleDiv.onclick = () => openViewer(fileObj);
        groupDiv.appendChild(titleDiv);
        
        items.forEach((b) => {
            const rCount = bookmarkRow(b);
            const isRow = rCount !== null;
            const itemDiv = document.createElement('div');
            itemDiv.className = `sidebar-bookmark-item ${isRow ? 'row-bookmark' : ''}`;
            
            const pageText = [bookmarkPlace(b), isRow && `row: ${rCount}`].filter(Boolean).join(' · ');
            const icon = isRow ? stitchIcon : bookmarkIcon;
            itemDiv.innerHTML = `
                <span class="bookmark-item-icon sidebar-bookmark-icon">${icon}</span>
                <span class="sidebar-bookmark-label" title="${escapeHtml(b.label)}">${escapeHtml(b.label)}</span>
                <span class="sidebar-bookmark-page">${escapeHtml(pageText)}</span>
            `;
            itemDiv.onclick = async () => {
                await openViewer(fileObj);
                setTimeout(() => { if (state.viewer.activeFile === fileObj) applyBookmark(b); }, 300);
            };
            itemDiv.oncontextmenu = async (e) => {
                e.preventDefault();
                if (await window.yarnyAPI.showBookmarkContextMenu() !== 'delete') return;
                removeBookmark(path, b);
            };
            groupDiv.appendChild(itemDiv);
        });
        
        list.appendChild(groupDiv);
    }
    
    if (list.innerHTML === '') {
        list.innerHTML = `<div style="padding: 16px; text-align: center; color: var(--color-text-muted); font-size: 12px;">No bookmarks yet</div>`;
    }
}

// ============================================================
// SECTION 8: Tagging System
// ============================================================
/** Init Tag Autocomplete function. */
function initTagAutocomplete() {
  const viewerInput = document.getElementById('viewer-tag-input');
  const viewerDropdown = document.getElementById('tag-autocomplete-dropdown');
  const viewerColor = document.getElementById('viewer-tag-color');
  if (viewerInput && viewerDropdown) {
    attachTagAutocomplete(viewerInput, viewerDropdown, viewerColor,
      () => state.viewer.activeFile ? (state.metadata.tags[state.viewer.activeFile.path] || []) : [],
      (label) => { if (state.viewer.activeFile) addTagToFile(state.viewer.activeFile.path, label); }
    );
  }

  const bulkInput = document.getElementById('bulk-tag-input');
  const bulkDropdown = document.getElementById('bulk-tag-autocomplete-dropdown');
  const bulkColor = document.getElementById('bulk-tag-color');
  if (bulkInput && bulkDropdown) {
    attachTagAutocomplete(bulkInput, bulkDropdown, bulkColor,
      () => [], // Allow assigning any tag
      (label) => {
        setBulkTag(label, true);
      }
    );
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.viewer-tag-input-wrapper')) {
      if (viewerDropdown) { viewerDropdown.classList.add('hidden'); viewerDropdown.innerHTML = ''; }
      if (bulkDropdown) { bulkDropdown.classList.add('hidden'); bulkDropdown.innerHTML = ''; }
    }
  });
}

/** Attach Tag Autocomplete function. */
function attachTagAutocomplete(inputEl, dropdownEl, colorInputEl, existingTagsFetcher, onSelectTag) {
  if (!inputEl || !dropdownEl) return;

  inputEl.addEventListener('input', () => {
    const query = inputEl.value.trim().toLowerCase();
    dropdownEl.innerHTML = '';
    if (!query) { dropdownEl.classList.add('hidden'); return; }

    const existing = existingTagsFetcher();
    
    // Filter duplicates and existing
    const uniqueMatches = [];
    const seen = new Set(existing);
    state.tagLibrary.forEach(t => {
      if (t.label.toLowerCase().includes(query) && !seen.has(t.label)) {
        seen.add(t.label);
        uniqueMatches.push(t);
      }
    });

    uniqueMatches.forEach(tag => {
      const item = document.createElement('div');
      item.className = 'autocomplete-item';
      item.innerHTML = `<span class="autocomplete-dot" style="background:${escapeHtml(tag.color)}"></span>${escapeHtml(tag.label)}`;
      item.onmousedown = (e) => {
        e.preventDefault(); // Prevent input from losing focus or triggering click-offs
        onSelectTag(tag.label);
        inputEl.value = '';
        dropdownEl.classList.add('hidden');
      };
      dropdownEl.appendChild(item);
    });

    const exactMatch = state.tagLibrary.find(t => t.label.toLowerCase() === query);
    if (!exactMatch) {
      const createItem = document.createElement('div');
      createItem.className = 'autocomplete-item autocomplete-create';
      createItem.textContent = `+ Create "${inputEl.value.trim()}"`;
      createItem.onmousedown = (e) => {
        e.preventDefault();
        const newColor = colorInputEl ? colorInputEl.value : DEFAULT_TAG_COLORS[state.tagLibrary.length % DEFAULT_TAG_COLORS.length];
        const newTag = {
          id: Date.now().toString(),
          label: inputEl.value.trim(),
          color: newColor,
          isDefault: false
        };
        state.tagLibrary.push(newTag);
        saveTagLibrary();
        onSelectTag(newTag.label);
        inputEl.value = '';
        dropdownEl.classList.add('hidden');
      };
      dropdownEl.appendChild(createItem);
    }

    dropdownEl.classList.toggle('hidden', dropdownEl.children.length === 0);
  });

  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const first = dropdownEl.querySelector('.autocomplete-item');
      if (first) {
        e.preventDefault();
        first.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      }
    }
    if (e.key === 'Escape') {
      dropdownEl.classList.add('hidden');
    }
  });
}

/** Add Tag To File function. */
function addTagToFile(filePath, label) {
  if (!state.metadata.tags[filePath]) state.metadata.tags[filePath] = [];
  if (!state.metadata.tags[filePath].includes(label)) {
    state.metadata.tags[filePath].push(label);
    saveMetadata();
    renderViewerTags();
    updateCardMeta(filePath);
  }
}

let bulkTagsBefore = null; // what Cancel goes back to

function openBulkTags() {
    const paths = Array.from(multiSelectState.selectedPaths);
    bulkTagsBefore = {
        tags: new Map(paths.map(p => [p, [...(state.metadata.tags[p] || [])]])),
        library: new Set(state.tagLibrary.map(t => t.id))
    };
    document.getElementById('modal-bulk-tag').classList.remove('hidden');
    const input = document.getElementById('bulk-tag-input');
    input.value = '';
    renderBulkTagList();
    setTimeout(() => input.focus(), 50);
}

function closeBulkTags() {
    bulkTagsBefore = null;
    document.getElementById('modal-bulk-tag').classList.add('hidden');
}

function cancelBulkTags() {
    if (bulkTagsBefore) {
        const { tags, library } = bulkTagsBefore;
        tags.forEach((list, path) => { state.metadata.tags[path] = list; });
        if (state.tagLibrary.some(t => !library.has(t.id))) {
            state.tagLibrary = state.tagLibrary.filter(t => library.has(t.id));
            saveTagLibrary();
        }
        saveMetadata();
        tags.forEach((list, path) => updateCardMeta(path));
    }
    closeBulkTags();
}

/** Add a tag to all selected patterns, or remove it from all of them. */
function setBulkTag(label, on) {
    const paths = Array.from(multiSelectState.selectedPaths);
    paths.forEach(p => {
        const rest = (state.metadata.tags[p] || []);
        if (on !== rest.includes(label)) state.metadata.tags[p] = on ? [...rest, label] : rest.filter(t => t !== label);
    });
    saveMetadata();
    renderBulkTagList();
    paths.forEach(p => updateCardMeta(p));
}

/** The whole tag list. Each tag shows whether all, some or none of the selected patterns have it. */
function renderBulkTagList() {
    const list = document.getElementById('bulk-tag-list');
    if (!list) return;
    const paths = Array.from(multiSelectState.selectedPaths);
    const count = {};
    paths.forEach(p => new Set(state.metadata.tags[p] || []).forEach(t => { count[t] = (count[t] || 0) + 1; }));
    const labels = [...new Set([...state.tagLibrary.map(t => t.label), ...Object.keys(count)])].sort((a, b) => a.localeCompare(b));
    const which = paths.length === 1 ? 'the selected pattern' : `all ${paths.length} selected patterns`;
    document.getElementById('bulk-tag-info').textContent = labels.length
        ? `Click a tag to add it to ${which}. Click it again to remove it.`
        : 'You have no tags yet. Type a name below to create one.';
    const focused = list.contains(document.activeElement) ? document.activeElement.dataset.tag : null;
    list.innerHTML = '';
    labels.forEach(label => {
        const n = count[label] || 0;
        const all = n > 0 && n === paths.length;
        const button = document.createElement('button');
        button.className = 'bulk-tag' + (all ? ' on' : n ? ' some' : '');
        button.dataset.tag = label;
        button.setAttribute('aria-pressed', all ? 'true' : n ? 'mixed' : 'false');
        button.title = all ? `Remove from ${which}` : `Add to ${which}`;
        button.innerHTML = `<span class="suggest-dot" style="background:${getTagColor(label)}"></span>${escapeHtml(label)}` +
            (all ? '<span aria-hidden="true">✓</span>' : n ? `<small>${n} of ${paths.length}</small>` : '');
        button.onclick = () => setBulkTag(label, !all);
        list.appendChild(button);
        if (label === focused) button.focus();
    });
}

/** Render Viewer Tags function. */
function renderViewerTags() {
  const container = document.getElementById('viewer-tags-container');
  if (!container || !state.viewer.activeFile) return;
  const path = state.viewer.activeFile.path;
  const tags = state.metadata.tags[path] || [];
  container.innerHTML = '';
  tags.forEach((label) => {
    const color = getTagColor(label);
    const chip = document.createElement('span');
    chip.className = 'tag-chip removable';
    chip.style.backgroundColor = color;
    chip.style.color = tagTextColor(color);
    chip.innerHTML = `${escapeHtml(label)} <button class="tag-remove" aria-label="Remove ${escapeHtml(label)}">×</button>`;
    chip.querySelector('.tag-remove').onclick = (e) => {
      e.stopPropagation();
      state.metadata.tags[path] = state.metadata.tags[path].filter(t => t !== label);
      saveMetadata();
      renderViewerTags();
      updateCardMeta(path);
    };
    container.appendChild(chip);
  });
  renderTagSuggestions();
}

/** Render Settings Tag List function. */
function renderSettingsTagList() {
  const container = document.getElementById('settings-tag-list');
  if (!container) return;
  container.innerHTML = '';
  const counts = countTags(state.files);
  const sorted = state.tagLibrary.map((tag, idx) => ({ tag, idx }))
    .sort((a, b) => a.tag.label.localeCompare(b.tag.label, undefined, { sensitivity: 'base', numeric: true }));
  sorted.forEach(({ tag, idx }) => {
    const count = counts.get(tag.label) || 0;
    const name = escapeHtml(tag.label);
    const row = document.createElement('div');
    row.className = 'tag-row';
    row.innerHTML = `
      <div class="tag-swatch-wrapper">
        <input type="color" class="edit-tag-color tag-color-input" value="${tag.color}" title="Change the color" aria-label="Color of ${name}">
      </div>
      <input type="text" class="edit-tag-label tag-name-input" value="${name}" title="${name}" aria-label="Name of the tag ${name}">
      <small class="tag-count" title="${count ? `On ${patternCount(count)}` : 'No pattern uses it'}">${count}</small>
      <div class="tag-actions">
        <button class="btn-icon btn-dup-tag" title="Duplicate tag" aria-label="Duplicate ${name}">
          <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
          </svg>
        </button>
        <button class="btn-icon btn-merge-tag" title="Merge into another tag" aria-label="Merge ${name} into another tag">
          <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 5h3l6 7h7"></path>
            <path d="M4 19h3l4-4.5"></path>
            <path d="M17 9l3 3-3 3"></path>
          </svg>
        </button>
        <button class="btn-icon btn-del-tag" title="Delete tag" aria-label="Delete ${name}">
          <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
        </button>
      </div>
    `;

    const colorInput = row.querySelector('.edit-tag-color');
    const labelInput = row.querySelector('.edit-tag-label');

    colorInput.addEventListener('change', () => window.editTagInLibrary(idx, row));
    labelInput.addEventListener('change', () => window.editTagInLibrary(idx, row));
    labelInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') labelInput.blur();
    });

    // Keeps a name that is being edited in focus, so the list is not redrawn before the click
    row.querySelector('.tag-actions').onmousedown = (e) => e.preventDefault();
    row.querySelector('.btn-dup-tag').onclick = () => window.duplicateTagFromLibrary(idx);
    row.querySelector('.btn-merge-tag').onclick = () => openMergeTags(tag.label);
    row.querySelector('.btn-del-tag').onclick = () => deleteTag(idx);
    container.appendChild(row);
  });
}

window.editTagInLibrary = function(idx, rowEl) {
    const newColor = rowEl.querySelector('.edit-tag-color').value;
    const newLabel = rowEl.querySelector('.edit-tag-label').value.trim();
    if (!newLabel) return;
    
    const oldTag = state.tagLibrary[idx];
    const labelChanged = oldTag.label !== newLabel;
    
    // Check for duplicates
    const sameName = labelChanged && state.tagLibrary.find((t, i) => i !== idx && t.label.toLowerCase() === newLabel.toLowerCase());
    if (sameName) {
        openMergeTags(oldTag.label, sameName.label);
        return;
    }
    clearTagUndo();
    
    const oldLabel = oldTag.label;
    oldTag.label = newLabel;
    oldTag.color = newColor;
    
    if (labelChanged) {
        replaceTagInFilter(oldLabel, newLabel);
        for (const path in state.metadata.tags) {
            const tagsArray = state.metadata.tags[path];
            const tagIdx = tagsArray.indexOf(oldLabel);
            if (tagIdx !== -1) {
                tagsArray[tagIdx] = newLabel;
            }
        }
        replaceTagIn(state.metadata.dismissedTags, oldLabel, newLabel);
    }
    
    saveTagLibrary();
    if (labelChanged) {
        saveMetadata();
        renderGrid();
        if (state.viewer.activeFile) {
            renderViewerTags();
        }
    }
    renderSettingsTagList();
};

window.duplicateTagFromLibrary = function(idx) {
    const oldTag = state.tagLibrary[idx];
    if (!oldTag) return;
    
    let newLabel = oldTag.label + " (Copy)";
    // Ensure unique name
    let counter = 1;
    while (state.tagLibrary.some(t => t.label.toLowerCase() === newLabel.toLowerCase())) {
        counter++;
        newLabel = oldTag.label + ` (Copy ${counter})`;
    }
    
    state.tagLibrary.push({
        label: newLabel,
        color: oldTag.color
    });
    saveTagLibrary();
    renderSettingsTagList();
};

function handleAddTag() {
    const inputEl = document.getElementById('settings-new-tag-input');
    const colorEl = document.getElementById('settings-new-tag-color');
    const errorMsgEl = document.getElementById('tag-error-message');
    if (!inputEl || !colorEl) return;
    
    if (errorMsgEl) errorMsgEl.style.display = 'none';
    
    const label = inputEl.value.trim();
    if (!label) return;
    
    if (state.tagLibrary.some(t => t.label.toLowerCase() === label.toLowerCase())) {
        if (errorMsgEl) errorMsgEl.style.display = 'block';
        inputEl.focus();
        return;
    }
    
    const newTag = {
        id: Date.now().toString(),
        label: label,
        color: colorEl.value
    };
    
    state.tagLibrary.push(newTag);
    saveTagLibrary();
    renderSettingsTagList();
    inputEl.value = '';
    inputEl.focus();
}

const elBtnSettingsAddTag = document.getElementById('btn-settings-add-tag');
if (elBtnSettingsAddTag) {
    elBtnSettingsAddTag.addEventListener('click', handleAddTag);
}

const inputElSettingsAddTag = document.getElementById('settings-new-tag-input');
if (inputElSettingsAddTag) {
    inputElSettingsAddTag.addEventListener('input', () => {
        const errorMsgEl = document.getElementById('tag-error-message');
        if (errorMsgEl) errorMsgEl.style.display = 'none';
    });
    inputElSettingsAddTag.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleAddTag();
        }
    });
}

/** Setup Add Tag Btn function. */
function setupAddTagBtn() {
  const btn = document.getElementById('btn-add-tag-to-viewer');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const input = document.getElementById('viewer-tag-input');
    if (input) {
      input.focus();
      input.scrollIntoView({ behavior: 'smooth' });
    }
  });
}

// --- 9. EVENT DELEGATION & INIT ---

// ============================================================
// SECTION 11: Event Listeners (DOMContentLoaded block)
// ============================================================
async function reconnectFolder(path) {
    state.directoryHandle = { name: path };
    await scanDirectory();
}

document.addEventListener('DOMContentLoaded', async () => {
    const data = await loadStorage();
    
    // Theme
    if(data.theme) document.documentElement.setAttribute('data-theme', data.theme);
    
    // First Launch check
    if(data.prevFolderName) {
        document.getElementById('reconnect-container').classList.add('hidden');
        reconnectFolder(data.prevFolderName).finally(() => window.yarnyAPI.appReady());
    } else {
        window.yarnyAPI.appReady();
    }
    
    // The library is opening already, so the welcome page must not cover it.
    if (!data.prevFolderName) try {
        const savedHandle = await loadHandle();
        if (savedHandle) {
            // queryPermission doesn't require user gesture, allows silent auto-opening
            const permission = await savedHandle.queryPermission({ mode: 'readwrite' });
            if (permission === 'granted') {
                state.directoryHandle = savedHandle;
                await scanDirectory();
            } else {
                showWelcomeView();
            }
        } else {
            showWelcomeView();
        }
    } catch (e) {
        showWelcomeView();
    }
    
    // --- Global Handlers ---
    const elBtnSelectFolder = document.getElementById('btn-select-folder');
    if (elBtnSelectFolder) elBtnSelectFolder.addEventListener('click', selectFolder);
    const elBtnNewFolder = document.getElementById('btn-new-folder');
    if (elBtnNewFolder) {
        elBtnNewFolder.addEventListener('click', () => {
            if (!state.directoryHandle || !state.directoryHandle.name) return;
            document.getElementById('new-folder-input').value = '';
            document.getElementById('modal-new-folder').classList.remove('hidden');
            document.getElementById('new-folder-input').focus();
        });
        
        document.getElementById('btn-cancel-new-folder').addEventListener('click', () => {
            document.getElementById('modal-new-folder').classList.add('hidden');
        });
        
        document.getElementById('btn-confirm-new-folder').addEventListener('click', async () => {
            const newName = document.getElementById('new-folder-input').value.trim();
            if (!newName) return;
            document.getElementById('modal-new-folder').classList.add('hidden');
            const targetPath = state.currentPath ? state.currentPath + '/' + newName : state.directoryHandle.name + '/' + newName;
            const success = await window.yarnyAPI.createFolder(targetPath);
            if (success) {
                await scanDirectory();
            } else {
                alert("Failed to create folder.");
            }
        });
    }
    const elBtnReconnectFolder = document.getElementById('btn-reconnect-folder');
    if (elBtnReconnectFolder) elBtnReconnectFolder.addEventListener('click', () => reconnectFolder(document.getElementById('prev-folder-name').textContent));
    const elBtnChangeFolder = document.getElementById('btn-change-folder');
    if (elBtnChangeFolder) elBtnChangeFolder.addEventListener('click', selectFolder);
    
    // Indexing Prompt Handlers
    const elBtnPromptYes = document.getElementById('btn-prompt-yes');
    if (elBtnPromptYes) elBtnPromptYes.addEventListener('click', () => {
        state.settings.firstLoadCompleted = true;
        saveSettings();
        document.getElementById('indexing-prompt').classList.add('hidden');
        setupLazyThumbnails(state.files);
    });
    
    const elBtnPromptNo = document.getElementById('btn-prompt-no');
    
    if (elBtnPromptNo) elBtnPromptNo.addEventListener('click', () => {
        state.settings.firstLoadCompleted = true;
        saveSettings();
        document.getElementById('indexing-prompt').classList.add('hidden');
    });
    
    // Indexing Banner Handlers
    const elBtnIndexingStop = document.getElementById('btn-indexing-stop');
    if (elBtnIndexingStop) elBtnIndexingStop.addEventListener('click', () => {
        indexingCancelled = true;
        document.getElementById('btn-indexing-stop').classList.add('hidden');
        document.getElementById('btn-indexing-resume').classList.remove('hidden');
        document.getElementById('btn-indexing-dismiss').classList.remove('hidden');
    });
    
    const elBtnIndexingResume = document.getElementById('btn-indexing-resume');
    
    if (elBtnIndexingResume) elBtnIndexingResume.addEventListener('click', () => {
        indexingCancelled = false;
        // If the last preview is still being made, that run goes on. Otherwise processQueue starts a new one.
        document.getElementById('btn-indexing-stop').classList.remove('hidden');
        document.getElementById('btn-indexing-resume').classList.add('hidden');
        document.getElementById('btn-indexing-dismiss').classList.add('hidden');
        processQueue();
    });
    
    const elBtnIndexingDismiss = document.getElementById('btn-indexing-dismiss');
    
    if (elBtnIndexingDismiss) elBtnIndexingDismiss.addEventListener('click', () => {
        document.getElementById('indexing-banner').classList.add('hidden');
    });
    
    // Settings Scan Handlers
    const elBtnReindexAll = document.getElementById('btn-reindex-all');
    if (elBtnReindexAll) elBtnReindexAll.addEventListener('click', async () => {
        if(confirm("Re-index all thumbnails? This will clear the cache and might take a while.")) {
            await clearThumbnailCache();
            scanDirectory();
        }
    });
    
    const elBtnScanNew = document.getElementById('btn-scan-new');
    if (elBtnScanNew) elBtnScanNew.addEventListener('click', () => {
        scanDirectory();
    });
    
    document.querySelectorAll('.theme-select-control').forEach(el => {
        el.addEventListener('change', function () {
            applyTheme(this.value);
            saveSettings();
        });
    });
    
    const btnGrid = document.getElementById('btn-view-grid');
    const btnList = document.getElementById('btn-view-list');
    if (btnGrid) btnGrid.addEventListener('click', () => setViewMode('grid'));
    if (btnList) btnList.addEventListener('click', () => setViewMode('list'));
    
    const sizeSlider = document.getElementById('card-size-slider');
    if (sizeSlider) sizeSlider.addEventListener('input', (e) => {
        const val = e.target.value;
        document.documentElement.style.setProperty('--card-size', `${val}px`);
        state.settings.cardSize = parseInt(val, 10);
        saveSettings();
    });
    
    // Search
    let searchTimeout;
    const elSearchInput = document.getElementById('search-input');
    if (elSearchInput) elSearchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            state.searchQuery = e.target.value;
            renderGrid();
        }, 200);
    });
    
    const elBtnClearSearch = document.getElementById('btn-clear-search');
    
    if (elBtnClearSearch) elBtnClearSearch.addEventListener('click', () => {
        document.getElementById('search-input').value = '';
        state.searchQuery = '';
        renderGrid();
        document.getElementById('search-input').focus();
    });
    
    // Filters
    const elFilterType = document.getElementById('filter-type');
    if (elFilterType) elFilterType.addEventListener('change', (e) => {
        state.filters.type = e.target.value;
        renderGrid();
    });
    const elFilterRating = document.getElementById('filter-rating');
    if (elFilterRating) elFilterRating.addEventListener('change', (e) => {
        state.filters.rating = e.target.value;
        renderGrid();
    });
    document.getElementById('filter-status').addEventListener('change', (e) => {
        state.filters.status = e.target.value;
        renderGrid();
    });
    const elSortBy = document.getElementById('sort-by');
    if (elSortBy) elSortBy.addEventListener('change', (e) => {
        state.sortBy = e.target.value;
        renderGrid();
    });
    
    // Viewer Overlay
    const elPanelOverlay = document.getElementById('panel-overlay');
    if (elPanelOverlay) elPanelOverlay.addEventListener('click', () => {
        closeViewer();
        document.getElementById('settings-panel').classList.remove('open');
        document.getElementById('tag-manager-panel').classList.remove('open');
        document.getElementById('about-panel').classList.remove('open');
        elPanelOverlay.classList.remove('visible');
        elPanelOverlay.classList.add('hidden');
    });
    
    // Viewer actions
    const elBtnCloseViewer = document.getElementById('btn-close-viewer');
    if (elBtnCloseViewer) elBtnCloseViewer.addEventListener('click', closeViewer);
    
    const elBtnToggleExpand = document.getElementById('btn-toggle-expand');
    if (elBtnToggleExpand) {
        elBtnToggleExpand.addEventListener('click', () => {
            const viewerPanel = document.getElementById('viewer-panel');
            if (viewerPanel) {
                viewerPanel.classList.toggle('expanded');
                const expandIcon = elBtnToggleExpand.querySelector('.icon-expand');
                const compressIcon = elBtnToggleExpand.querySelector('.icon-compress');
                if (expandIcon) expandIcon.classList.toggle('hidden');
                if (compressIcon) compressIcon.classList.toggle('hidden');
            }
        });
    }
    
    const elBtnPrevPage = document.getElementById('btn-prev-page');
    
    if (elBtnPrevPage) elBtnPrevPage.addEventListener('click', () => {
        if(state.viewer.pageNum > 1) {
            state.viewer.pageNum--;
            renderPdfPage();
        }
    });
    const elBtnNextPage = document.getElementById('btn-next-page');
    if (elBtnNextPage) elBtnNextPage.addEventListener('click', () => {
        if(state.viewer.pageNum < (state.viewer.pdfDoc?.numPages || 0)) {
            state.viewer.pageNum++;
            renderPdfPage();
        }
    });
    const elPageNumInput = document.getElementById('page-num-input');
    if (elPageNumInput) elPageNumInput.addEventListener('change', (e) => {
        let val = parseInt(e.target.value);
        if(val >= 1 && val <= (state.viewer.pdfDoc?.numPages || 0)) {
            state.viewer.pageNum = val;
            renderPdfPage();
        } else {
            e.target.value = state.viewer.pageNum;
        }
    });
    
    document.addEventListener('keydown', (e) => {
        if (!state.viewer.activeFile || state.viewer.activeFile.type !== 'pdf' || !state.viewer.pdfDoc) return;
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
        
        if (e.key === 'ArrowLeft' && state.viewer.pageNum > 1) {
            state.viewer.pageNum--;
            renderPdfPage();
        } else if (e.key === 'ArrowRight' && state.viewer.pageNum < state.viewer.pdfDoc.numPages) {
            state.viewer.pageNum++;
            renderPdfPage();
        }
    });
    
    const elBtnZoomIn = document.getElementById('btn-zoom-in');
    
    if (elBtnZoomIn) elBtnZoomIn.addEventListener('click', () => setZoom(0.25));
    const elBtnZoomOut = document.getElementById('btn-zoom-out');
    if (elBtnZoomOut) elBtnZoomOut.addEventListener('click', () => setZoom(-0.25));
    const elBtnZoomReset = document.getElementById('btn-zoom-reset');
    if (elBtnZoomReset) elBtnZoomReset.addEventListener('click', () => setZoom(0));
    
    // Native click-to-zoom logic
    function handleNativeZoomClick(e) {
        e.preventDefault();
        
        const canvas = e.target;
        const container = document.getElementById('viewer-content');
        
        const rectBefore = canvas.getBoundingClientRect();
        const ratioX = (e.clientX - rectBefore.left) / rectBefore.width;
        const ratioY = (e.clientY - rectBefore.top) / rectBefore.height;
        
        const delta = (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) ? -0.25 : 0.25;
        setZoom(delta);
        
        setTimeout(() => {
            const rectAfter = canvas.getBoundingClientRect();
            
            const currentScreenX = rectAfter.left + (ratioX * rectAfter.width);
            const currentScreenY = rectAfter.top + (ratioY * rectAfter.height);
            
            container.scrollLeft += (currentScreenX - e.clientX);
            container.scrollTop += (currentScreenY - e.clientY);
        }, 10);
    }
    
    document.getElementById('pdf-canvas').addEventListener('click', handleNativeZoomClick);
    document.getElementById('image-view').addEventListener('click', handleNativeZoomClick);
    
    // Global modifier key tracker for zoom cursor
    document.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) {
            document.body.classList.add('zoom-out-mode');
        }
    });
    document.addEventListener('keyup', (e) => {
        if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
            document.body.classList.remove('zoom-out-mode');
        }
    });
    window.addEventListener('blur', () => {
        document.body.classList.remove('zoom-out-mode');
    });
    
    // Tags Autocomplete
    initTagAutocomplete();
    
    // Bookmarks Tab
    const sidebarTabs = ['folders', 'tags', 'bookmarks'];
    sidebarTabs.forEach(name => {
        document.getElementById(`tab-${name}`).onclick = () => {
            sidebarTabs.forEach(t => {
                document.getElementById(`tab-${t}`).classList.toggle('active', t === name);
                document.getElementById(`panel-${t}`).classList.toggle('hidden', t !== name);
            });
            if (name === 'bookmarks') renderSidebarBookmarks();
        };
    });
    
    const elBtnAddBookmark = document.getElementById('btn-add-bookmark');
    
    if (elBtnAddBookmark) elBtnAddBookmark.addEventListener('click', () => {
        document.getElementById('add-bookmark-form').classList.remove('hidden');
        document.getElementById('bookmark-label-input').focus();
    });
    const elBtnCancelBookmark = document.getElementById('btn-cancel-bookmark');
    if (elBtnCancelBookmark) elBtnCancelBookmark.addEventListener('click', () => {
        document.getElementById('add-bookmark-form').classList.add('hidden');
    });
    const elBtnSaveBookmark = document.getElementById('btn-save-bookmark');
    if (elBtnSaveBookmark) elBtnSaveBookmark.addEventListener('click', saveBookmark);
    const elBookmarkLabelInput = document.getElementById('bookmark-label-input');
    if (elBookmarkLabelInput) elBookmarkLabelInput.addEventListener('keydown', (e) => {
        if(e.key === 'Enter') saveBookmark();
    });
    
    // Tag Manager Toggle
    const elTagManagerToggle = document.getElementById('tag-manager-toggle');
    if (elTagManagerToggle) elTagManagerToggle.addEventListener('click', () => {
        const ov = document.getElementById('panel-overlay');
        if (ov) { ov.classList.remove('hidden'); ov.classList.add('visible'); }
        document.getElementById('tag-manager-panel').classList.add('open');
        renderSettingsTagList();
    });
    const elBtnCloseTagManager = document.getElementById('btn-close-tag-manager');
    if (elBtnCloseTagManager) elBtnCloseTagManager.addEventListener('click', () => {
        const ov = document.getElementById('panel-overlay');
        if (ov) { ov.classList.remove('visible'); ov.classList.add('hidden'); }
        document.getElementById('tag-manager-panel').classList.remove('open');
    });

    // Settings
    const elSettingsToggle = document.getElementById('settings-toggle');
    if (elSettingsToggle) elSettingsToggle.addEventListener('click', () => {
        const ov = document.getElementById('panel-overlay');
        if (ov) { ov.classList.remove('hidden'); ov.classList.add('visible'); }
        document.getElementById('settings-panel').classList.add('open');
        renderSettingsTagList();
    });
    const elBtnCloseSettings = document.getElementById('btn-close-settings');
    if (elBtnCloseSettings) elBtnCloseSettings.addEventListener('click', () => {
        const ov = document.getElementById('panel-overlay');
        if (ov) { ov.classList.remove('visible'); ov.classList.add('hidden'); }
        document.getElementById('settings-panel').classList.remove('open');
    });
    
    // About
    const elAboutToggle = document.getElementById('about-toggle');
    if (elAboutToggle) elAboutToggle.addEventListener('click', () => {
        const ov = document.getElementById('panel-overlay');
        if (ov) { ov.classList.remove('hidden'); ov.classList.add('visible'); }
        document.getElementById('about-panel').classList.add('open');
    });
    const elBtnCloseAbout = document.getElementById('btn-close-about');
    if (elBtnCloseAbout) elBtnCloseAbout.addEventListener('click', () => {
        const ov = document.getElementById('panel-overlay');
        if (ov) { ov.classList.remove('visible'); ov.classList.add('hidden'); }
        document.getElementById('about-panel').classList.remove('open');
    });
    
    document.getElementById('setting-extensions').addEventListener('change', (e) => {
        state.settings.showExtensions = e.target.checked;
        saveSettings();
        applySettingsToUI();
        renderGrid();
        renderViewerHeader();
        renderSidebarBookmarks();
    });
    document.getElementById('setting-compact').addEventListener('change', (e) => {
        state.settings.compactGrid = e.target.checked;
        saveSettings();
        applySettingsToUI();
    });
    
    const settingThumbnails = document.getElementById('setting-thumbnails');
    if (settingThumbnails) {
        settingThumbnails.addEventListener('change', (e) => {
            state.settings.showThumbnails = e.target.checked;
            saveSettings();
            renderGrid();
        });
    }

    const btnClearCache = document.getElementById('btn-clear-cache');
    if (btnClearCache) {
        btnClearCache.addEventListener('click', async () => {
            await clearThumbnailCache();
            alert("Thumbnail cache cleared.");
            renderGrid();
        });
    }
    
    setupAddTagBtn();
    
    // Data Sync
    const elBtnExportData = document.getElementById('btn-export-data');
    if (elBtnExportData) elBtnExportData.addEventListener('click', () => {
        window.yarnyAPI.exportData().then(res => {
            if (!res.success && !res.canceled) alert('The backup could not be saved: ' + res.error);
        });
    });
    
    const elBtnImportData = document.getElementById('btn-import-data');
    
    if (elBtnImportData) elBtnImportData.addEventListener('click', () => {
        document.getElementById('import-data-input').click();
    });
    
    const elImportDataInput = document.getElementById('import-data-input');
    
    if (elImportDataInput) elImportDataInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if(!file) return;
        const reader = new FileReader();
        const statusMsg = document.getElementById('import-status');
        reader.onload = async (ev) => {
            const res = await window.yarnyAPI.importData(ev.target.result);
            if (res.success) {
                await loadStorage();
                renderApp();
            }
            statusMsg.textContent = res.success ? 'Backup imported.' : res.error;
            statusMsg.className = `status-message ${res.success ? 'success' : 'error'}`;
        };
        reader.readAsText(file);
    });
    
    const elBtnClearData = document.getElementById('btn-clear-data');
    if (elBtnClearData) elBtnClearData.addEventListener('click', async () => {
        if(confirm("Delete all tags, ratings, bookmarks, notes, counters and project details? Your pattern files are not touched, and Yarny saves a backup first.")) {
            const backup = await window.yarnyAPI.safetyBackup('clear');
            if (!backup.success) {
                alert('Nothing was deleted, because the backup could not be saved: ' + backup.error);
                return;
            }
            state.metadata = normalizeMetadata({});
            saveMetadata();
            renderApp();
        }
    });

    // Multi-Select Bindings
    document.getElementById('btn-cancel-select').addEventListener('click', () => {
        clearSelection();
    });

    document.getElementById('btn-bulk-tag').addEventListener('click', openBulkTags);
    document.getElementById('btn-cancel-bulk-tag').addEventListener('click', cancelBulkTags);
    document.getElementById('btn-confirm-bulk-tag').addEventListener('click', () => {
        closeBulkTags();
        clearSelection();
        refreshFilteredGrid();
    });

    // Rename Binding
    document.getElementById('btn-rename-file').addEventListener('click', () => {
        if (!state.viewer.activeFile) return;
        const file = state.viewer.activeFile;
        const currentName = isLink(file) ? shownName(file) : file.name;
        document.getElementById('rename-input').value = currentName;
        document.getElementById('modal-rename').classList.remove('hidden');
    });

    document.getElementById('btn-cancel-rename').addEventListener('click', () => {
        document.getElementById('modal-rename').classList.add('hidden');
    });

    let renaming = false; // pressing Enter twice must not rename twice
    document.getElementById('btn-confirm-rename').addEventListener('click', async () => {
        if (renaming || !state.viewer.activeFile) return;
        const newName = document.getElementById('rename-input').value.trim();
        if (!newName || newName === state.viewer.activeFile.name || (isLink(state.viewer.activeFile) && newName === shownName(state.viewer.activeFile))) {
            document.getElementById('modal-rename').classList.add('hidden');
            return;
        }
        
        const oldPath = state.viewer.activeFile.path;
        renaming = true;
        const res = await window.yarnyAPI.renameFile(oldPath, newName).finally(() => { renaming = false; });
        if (res.success) {
            document.getElementById('modal-rename').classList.add('hidden');
            closeViewer(); // saves the reading position under the old path first
            await movePatternData(oldPath, res.newPath);
            await saveMetadata();
            await scanDirectory(); // refresh everything
        } else {
            alert('The file was not renamed. ' + res.error);
        }
    });
    document.getElementById('rename-input').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') document.getElementById('btn-confirm-rename').click();
    });

    // Bulk Move Binding
    document.getElementById('btn-bulk-move').addEventListener('click', async () => {
        if (multiSelectState.selectedPaths.size === 0) return;
        
        const targetDir = await window.yarnyAPI.selectFolder();
        if (!targetDir) return;
        
        await movePatternFiles(Array.from(multiSelectState.selectedPaths), targetDir);
    });

    // Show in Folder Binding
    document.getElementById('btn-show-folder').addEventListener('click', () => {
        if (!state.viewer.activeFile) return;
        window.yarnyAPI.showInFolder(state.viewer.activeFile.path);
    });

    // Custom Thumbnail Crop Logic
    let cropState = { active: false, isDragging: false, startX: 0, startY: 0 };
    document.getElementById('btn-crop-thumb').addEventListener('click', () => {
        const link = isLink(state.viewer.activeFile);
        if (link && !cropState.active && !linkCanBeCaptured()) { document.getElementById('link-picture').click(); return; }
        cropState.active = !cropState.active;
        const vc = document.getElementById('viewer-content');
        vc.classList.toggle('cropping', cropState.active);
        if (cropState.active) {
            vc.style.cursor = 'crosshair';
            alert(link ? 'Click and drag over the page or video to select the part to show as the cover.\n\nTo use a picture from your computer, click "Choose a picture".'
                : 'Click and drag over the image/PDF to select a custom thumbnail region.');
        } else {
            vc.style.cursor = '';
            document.getElementById('crop-box').classList.add('hidden');
        }
    });

    const vc = document.getElementById('viewer-content');
    const cropBox = document.getElementById('crop-box');

    vc.addEventListener('mousedown', (e) => {
        if (!cropState.active) return;
        if (e.target.id === 'btn-crop-thumb' || e.target.closest('#viewer-header')) return;
        const rect = vc.getBoundingClientRect();
        cropState.startX = e.clientX - rect.left + vc.scrollLeft;
        cropState.startY = e.clientY - rect.top + vc.scrollTop;
        cropBox.style.left = cropState.startX + 'px';
        cropBox.style.top = cropState.startY + 'px';
        cropBox.style.width = '0px';
        cropBox.style.height = '0px';
        cropBox.classList.remove('hidden');
        cropState.isDragging = true;
    });

    vc.addEventListener('mousemove', (e) => {
        if (!cropState.active || !cropState.isDragging) return;
        const rect = vc.getBoundingClientRect();
        const curX = e.clientX - rect.left + vc.scrollLeft;
        const curY = e.clientY - rect.top + vc.scrollTop;
        
        const x = Math.min(cropState.startX, curX);
        const y = Math.min(cropState.startY, curY);
        const w = Math.abs(curX - cropState.startX);
        const h = Math.abs(curY - cropState.startY);
        
        cropBox.style.left = x + 'px';
        cropBox.style.top = y + 'px';
        cropBox.style.width = w + 'px';
        cropBox.style.height = h + 'px';
    });

    vc.addEventListener('mouseup', async (e) => {
        if (!cropState.active || !cropState.isDragging) return;
        cropState.isDragging = false;
        
        // Need a minimum drag area to avoid accidental clicks
        const boxRect = cropBox.getBoundingClientRect();
        if (boxRect.width < 20 || boxRect.height < 20) {
            cropBox.classList.add('hidden');
            return;
        }
        
        if (isLink(state.viewer.activeFile)) {
            const file = state.viewer.activeFile;
            const picture = await captureLink(); // before the question, because a video goes on
            if (!cropState.active || state.viewer.activeFile !== file) return;
            if (picture && confirm('Set this region as the custom thumbnail?')) {
                const page = document.querySelector('#link-view webview').getBoundingClientRect();
                await setLinkPicture(picture, {
                    x: (boxRect.left - page.left) / page.width, y: (boxRect.top - page.top) / page.height,
                    w: boxRect.width / page.width, h: boxRect.height / page.height
                });
                stopThumbnailSelection();
            }
            cropBox.classList.add('hidden');
            return;
        }

        if (confirm("Set this region as the custom thumbnail?")) {
            const source = document.getElementById('pdf-canvas').classList.contains('hidden') 
                ? document.getElementById('image-view') 
                : document.getElementById('pdf-canvas');
                
            const sourceRect = source.getBoundingClientRect();
            
            // coordinates of cropBox relative to source
            const relX = boxRect.left - sourceRect.left;
            const relY = boxRect.top - sourceRect.top;
            
            let scaleX = 1, scaleY = 1;
            if (source.tagName.toLowerCase() === 'canvas') {
                scaleX = source.width / sourceRect.width;
                scaleY = source.height / sourceRect.height;
            } else {
                scaleX = source.naturalWidth / sourceRect.width;
                scaleY = source.naturalHeight / sourceRect.height;
            }
            
            const cropX = relX * scaleX;
            const cropY = relY * scaleY;
            const cropW = boxRect.width * scaleX;
            const cropH = boxRect.height * scaleY;
            
            const canvas = document.createElement('canvas');
            canvas.width = 250;
            canvas.height = 250;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#fff';
            ctx.fillRect(0,0,250,250);
            
            ctx.drawImage(source, cropX, cropY, cropW, cropH, 0, 0, 250, 250);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
            
            if (!state.metadata.customThumbnails) state.metadata.customThumbnails = {};
            state.metadata.customThumbnails[state.viewer.activeFile.path] = dataUrl;
            saveMetadata();
            
            cropState.active = false;
            vc.classList.remove('cropping');
            vc.style.cursor = '';
            cropBox.classList.add('hidden');
            
            await scanDirectory();
        } else {
            cropBox.classList.add('hidden');
        }
    });

});
