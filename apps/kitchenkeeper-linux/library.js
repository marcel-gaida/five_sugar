/**
 * KitchenKeeper: choosing and scanning the recipe folder, the sidebar and the recipe grid.
 */

function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Colors come from the tag list, which can also be imported from a file. */
function safeColor(color) {
    return /^#[0-9a-f]{3,8}$/i.test(color) ? color : '#8a6e5c';
}

async function selectFolder() {
    try {
        const selectedPath = await window.kvAPI.selectFolder({ title: 'Select your recipe folder' });
        if (!selectedPath) return; // User cancelled

        state.absoluteRootPath = selectedPath;
        state.settings.resolvedAbsolutePath = selectedPath;
        state.currentPath = "";
        saveData({ prevFolderName: selectedPath });
        await saveSettings();
        await scanDirectory();
    } catch (err) {
        console.error("User cancelled or error:", err);
    }
}

async function reconnectFolder() {
    if (state.absoluteRootPath) return scanDirectory(); // "Try again"
    try {
        const data = await loadStorage();
        if (data && data.prevFolderName) {
            state.absoluteRootPath = data.prevFolderName;
            state.settings.resolvedAbsolutePath = data.prevFolderName;
            await saveSettings();
            await scanDirectory();
        }
    } catch (err) {
        console.error("Reconnect folder error:", err);
    }
}

var scanComplete = false;
let runningScan = null;
let nextScan = null;

/** Read the recipe folder. A call during a running scan waits for one more scan, so it never gets an old list. */
function scanDirectory() {
    if (!runningScan) {
        runningScan = scanOnce().finally(() => { runningScan = null; });
        return runningScan;
    }
    nextScan ??= runningScan.then(() => {
        nextScan = null;
        return scanDirectory();
    });
    return nextScan;
}

/** Older versions kept a small backup in the recipe folder. Use it when there are no details at all. */
async function readOldBackup() {
    const kinds = ['tags', 'ratings', 'bookmarks', 'annotations'];
    if (state.settings.skipOldBackup || kinds.some(k => Object.keys(state.metadata[k]).length)) return;
    const bytes = await window.kvAPI.readFileBuffer(state.absoluteRootPath + sepOf(state.absoluteRootPath) + 'kitchenvault_backup.json');
    if (!bytes) return;
    try {
        const imported = JSON.parse(new TextDecoder().decode(bytes));
        for (const k of kinds) if (imported[k]) state.metadata[k] = imported[k];
        normalizeMetadata(state.metadata);
        await saveMetadata();
    } catch (e) {
        console.error('The old backup file could not be read:', e);
    }
}

async function scanOnce() {
    if (!state.absoluteRootPath) state.absoluteRootPath = state.settings.resolvedAbsolutePath;
    if (!state.absoluteRootPath) {
        showWelcomeView();
        return;
    }

    try {
        const root = state.absoluteRootPath;
        await window.kvAPI.collectRecipes(root);
        const items = await window.kvAPI.scanDir(root, ALLOWED_EXTS);
        if (!items) {
            showFolderProblem();
            return;
        }

        const files = [];
        const folders = [];
        const hidden = new Set(state.metadata.hiddenRecipes);
        for (const item of items) {
            if (item.name.startsWith('.') || hidden.has(item.path)) continue;
            if (item.isDirectory) {
                // How deep the folder is inside the recipe folder
                const relPath = item.path.replace(root, '').replace(/^[\\\/]+/, '');
                folders.push({ path: item.path, name: item.name, level: relPath.split(/[\\\/]/).length - 1 });
            } else {
                files.push({ path: item.path, name: item.name, type: item.type, doc: item.doc, url: item.url, parentPath: item.parentPath, size: item.size, modified: item.modified, added: item.added });
            }
        }
        state.files = files;
        state.folders = folders;
        const paths = new Set(files.map(f => f.path));
        for (const path of state.selection) if (!paths.has(path)) state.selection.delete(path);

        await readOldBackup();

        if (!state.currentPath) {
            state.currentPath = state.absoluteRootPath; // start at root if not set
        } else {
            // Ensure the currentPath still exists (in case a folder was deleted)
            if (state.currentPath !== state.absoluteRootPath && !state.folders.find(f => f.path === state.currentPath)) {
                state.currentPath = state.absoluteRootPath;
            }
        }
        scanComplete = true;
        indexTexts();
        indexBooks().then(indexTexts); // then it is known which large files are not books

        if (window.kvAPI && window.kvAPI.watchFolder && state.absoluteRootPath) {
            window.kvAPI.watchFolder(state.absoluteRootPath);
        }

        showAppShell();
        renderApp();
        populateFolderDropdowns();

        // Clear welcome status if visible
        const welcomeStatus = document.getElementById('welcome-status');
        if (welcomeStatus) welcomeStatus.classList.add('hidden');

        checkMoved().catch(e => console.error('Looking for moved recipes failed:', e));

        // Show indexing prompt if first time
        if (!state.settings.firstLoadCompleted) {
            const promptEl = document.getElementById('indexing-prompt');
            const countEl = document.getElementById('prompt-file-count');
            if (promptEl) promptEl.classList.remove('hidden');
            if (countEl) countEl.textContent = 'Found ' + state.files.length + ' recipes.';
        } else if (state.settings.showThumbnails) {
            setupLazyThumbnails(state.files);
        }
    } catch (err) {
        console.error("Error scanning directory:", err);
        showFolderProblem();
    }
}

/** The recipe folder can't be read. The saved folder and all details stay as they are. */
function showFolderProblem() {
    showWelcomeView();
    document.querySelector('#welcome-view h1').textContent = "This folder can't be reached";
    document.getElementById('welcome-text').textContent = 'Check that its drive is connected. Nothing was deleted.';
    document.getElementById('reconnect-label').textContent = 'Folder:';
    document.getElementById('prev-folder-name').textContent = state.absoluteRootPath;
    document.getElementById('btn-reconnect-folder').textContent = 'Try again';
    document.getElementById('btn-select-folder').textContent = 'Choose another folder';
    document.getElementById('reconnect-container').classList.remove('hidden');
}

function showAppShell() {
    const elWelcome = document.getElementById('welcome-view');
    if (elWelcome) elWelcome.classList.add('hidden');
    const elAppShell = document.getElementById('app-shell');
    if (elAppShell) elAppShell.classList.remove('hidden');
}

function showWelcomeView() {
    const elAppShell = document.getElementById('app-shell');
    if (elAppShell) elAppShell.classList.add('hidden');
    const elWelcome = document.getElementById('welcome-view');
    if (elWelcome) elWelcome.classList.remove('hidden');
}

function renderApp() {
    renderSidebar();
    renderBreadcrumbs();
    renderGrid();
    applySettingsToUI();
}

function openFolder(path) {
    state.currentPath = path || '';
    state.searchQuery = '';
    document.getElementById('search-input').value = '';
    renderApp();
}

/** A row in the list of folders, for the mouse and the keyboard. */
function folderRow(row, path) {
    row.tabIndex = 0;
    row.setAttribute('role', 'button');
    if (row.classList.contains('active')) row.setAttribute('aria-current', 'true');
    row.onclick = () => openFolder(path);
    row.onkeydown = (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        openFolder(path);
        document.querySelector('.folder-item.active')?.focus();
    };
}

function renderSidebar() {
    const tree = document.getElementById('folder-tree');
    tree.innerHTML = '';

    // Add Root Folder explicit node
    const rootName = state.absoluteRootPath ? state.absoluteRootPath.split(/[\\\/]/).filter(Boolean).pop() : 'Library location';
    const rootDiv = document.createElement('div');
    rootDiv.className = `folder-item ${(!state.currentPath || state.currentPath === state.absoluteRootPath) ? 'active' : ''}`;
    const rootCount = state.files ? state.files.length : 0;
    rootDiv.innerHTML = `
        <div class="folder-indent" style="width: 0px"></div>
        <svg class="folder-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg>
        <span class="folder-name-text" title="${escapeHtml(state.absoluteRootPath || '')}">${escapeHtml(rootName)}</span>
        <span class="folder-count-badge">${rootCount}</span>
    `;
    folderRow(rootDiv, state.absoluteRootPath);
    rootDiv.ondragover = (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        rootDiv.classList.add('drag-over');
    };
    rootDiv.ondragleave = (e) => {
        rootDiv.classList.remove('drag-over');
    };
    rootDiv.ondrop = async (e) => {
        e.preventDefault();
        rootDiv.classList.remove('drag-over');
        try {
            const data = e.dataTransfer.getData('application/json');
            const paths = JSON.parse(data);
            if (paths && paths.length > 0) {
                const targetDir = state.absoluteRootPath;
                if (!targetDir) return;

                await moveRecipes(paths, targetDir);
            }
        } catch (err) {
            console.error("Drop error", err);
        }
    };
    tree.appendChild(rootDiv);

    state.folders.forEach(folder => {
        if (state.metadata.hiddenFolders.includes(folder.path)) return;

        const div = document.createElement('div');
        div.className = `folder-item ${state.currentPath === folder.path ? 'active' : ''}`;
        const iconDef = resolveFolderIcon(state.metadata.folderIcons?.[folder.path]);
        const folderCount = state.files ? state.files.filter(f => f.path.startsWith(folder.path + '\\') || f.path.startsWith(folder.path + '/')).length : 0;
        div.innerHTML = `
            <div class="folder-indent" style="width: ${(folder.level + 1) * 16}px"></div>
            <svg class="folder-icon" viewBox="0 0 24 24" fill="currentColor">${iconDef.sidebarSvg || iconDef.svg}</svg>
            <span class="folder-name-text">${escapeHtml(folder.name)}</span>
            <span class="folder-count-badge">${folderCount}</span>
        `;
        folderRow(div, folder.path);

        div.oncontextmenu = async (e) => {
            e.preventDefault();
            const action = await window.kvAPI.showFolderContextMenu();
            if (action === 'hide') {
                state.metadata.hiddenFolders.push(folder.path);
                await saveMetadata();
                renderSidebar();
                renderHiddenList();
            } else if (action === 'rename') {
                openRename({ path: folder.path, name: folder.name, isFolder: true });
            } else if (action === 'delete') {
                if (!confirm(`Move the folder "${folder.name}" and everything in it (${folderCount === 1 ? '1 recipe' : folderCount + ' recipes'}) to the ${TRASH}?`)) return;
                if (!await window.kvAPI.deleteFolder(folder.path)) {
                    alert('The folder could not be deleted. A file in it may be open in another program.');
                }
                await scanDirectory();
            } else if (action === 'change-icon') {
                openFolderIconPicker(folder.path, state.metadata.folderIcons?.[folder.path]);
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

                    await moveRecipes(paths, targetDir);
                }
            } catch (err) {
                console.error("Drop error", err);
            }
        };

        tree.appendChild(div);
    });
}

function renderBreadcrumbs() {
    const container = document.getElementById('breadcrumbs');
    container.innerHTML = '';
    const root = state.absoluteRootPath;
    if (!root) return;
    const add = (label, title, action, className) => {
        const item = document.createElement('button');
        item.className = className;
        item.textContent = label;
        item.title = title;
        item.onclick = action;
        container.appendChild(item);
    };
    // "Recipes / Ice Cream": each part opens that folder here
    let path = root;
    add(root.split(/[\\/]/).filter(Boolean).pop() || root, root, () => openFolder(root), 'breadcrumb-item');
    for (const part of (state.currentPath || root).slice(root.length).split(/[\\/]/).filter(Boolean)) {
        const here = path += sepOf(root) + part;
        container.insertAdjacentHTML('beforeend', '<span class="breadcrumb-separator">/</span>');
        add(part, here, () => openFolder(here), 'breadcrumb-item');
    }
    add(window.kvAPI.isLinux ? 'Show in folder' : 'Show in Explorer', path, () => window.kvAPI.showInFolder(path), 'breadcrumb-explorer');
}

/** The name as it is shown, with or without its ending. */
function shownName(file) {
    const name = state.settings.showExtensions ? file.name : file.name.replace(/\.[^/.]+$/, '');
    return (name.trim() ? name : file.name).replace(/_/g, ' ');
}

/** The short label that tells what kind of file it is. */
function fileTypeLabel(file) {
    if (file.doc) return file.doc === 'epub' ? 'EPUB' : 'WORD';
    if (isLink(file)) return KitchenLinks.isYouTube(file.url) ? 'YOUTUBE' : 'LINK';
    return { pdf: 'PDF', html: 'WEB' }[file.type] || 'IMAGE';
}

/** Word documents and e-books open as a PDF, but have their own place in the type list. */
function matchesType(file) {
    return state.filters.type === 'all' || (file.doc || file.type) === state.filters.type;
}

/** The rating filter is '0' (any), 'none', exactly '1' to '5', or '1+' to '4+'. */
const matchesRating = (path) => matchesStars(state.metadata.ratings[path] || 0);

function matchesStars(stars) {
    const { rating } = state.filters;
    if (rating === '0') return true;
    if (rating === 'none') return !stars;
    return rating.endsWith('+') ? stars >= parseInt(rating) : stars === parseInt(rating);
}

/** Save the stars. The list is made again when they decide what it shows. */
function setRating(path, rating) {
    state.metadata.ratings[path] = rating;
    saveMetadata();
    if (state.filters.rating !== '0' || state.sortBy.startsWith('rating')) {
        const grid = document.getElementById('grid-container');
        const place = grid.scrollTop;
        renderGrid();
        grid.scrollTop = place;
    } else {
        updateCardMeta(path);
    }
    if (state.viewer.activeFile?.path === path) renderViewerHeader();
}

function getFilteredFiles({ ignoreTags = false } = {}) {
    let files = [...state.files];

    // Search everywhere, or show the open folder with everything in it
    const ranks = new Map();
    if (state.searchQuery.trim()) {
        for (const f of files) ranks.set(f, searchHit(f)?.rank);
        files = files.filter(f => ranks.get(f) !== undefined);
    } else files = files.filter(inCurrentFolder);

    // Apply type filter
    if (state.filters.type !== 'all') {
        files = files.filter(matchesType);
    }

    // Apply rating filter
    if (state.filters.rating !== '0') {
        files = files.filter(f => matchesRating(f.path));
    }

    files = files.filter(f => matchesStatus(f.path) && (ignoreTags || matchesTags(f.path)));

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
        // Recipes without stars always come last. Equal ratings are sorted by name.
        const stars = (f) => state.metadata.ratings[f.path] || 0;
        const direction = sortBy === 'rating-asc' ? 1 : -1;
        files.sort((a, b) =>
            (stars(a) ? 0 : 1) - (stars(b) ? 0 : 1) || (stars(a) - stars(b)) * direction ||
            a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
        );
    } else {
        // Newest, oldest or last opened first. Recipes that were never opened come last.
        const time = sortBy === 'opened' ? (f) => state.metadata.progress[f.path]?.openedAt || 0 : (f) => f.added || 0;
        const direction = sortBy === 'added-asc' ? 1 : -1;
        files.sort((a, b) => (time(a) - time(b)) * direction || a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
    }

    // Best results first, each group in the chosen order
    if (ranks.size) files.sort((a, b) => ranks.get(a) - ranks.get(b));
    return files;
}

/** An open folder shows what is in its subfolders too. */
function inCurrentFolder(file) {
    const { currentPath, absoluteRootPath } = state;
    return !currentPath || currentPath === absoluteRootPath || file.path.startsWith(currentPath + '\\') || file.path.startsWith(currentPath + '/');
}

/** How the search fits a file: { rank, where, line }, or null. */
function searchHit(file) {
    const root = state.absoluteRootPath || '';
    return KitchenSearch.match(state.searchQuery, {
        name: file.name.replace(/\.[^/.]+$/, ''),
        // Only the folders inside the library, not the ones above it
        others: [file.parentPath.startsWith(root) ? file.parentPath.slice(root.length) : '', ...(state.metadata.tags[file.path] || []), file.url || ''],
        content: recipeTexts.get(file.path)?.content
    });
}

/** Why a recipe was found, when its name doesn't show it. */
function hitLine(file) {
    const hit = state.searchQuery.trim() && searchHit(file);
    const line = hit ? KitchenSearch.reason(hit, recipeTexts.get(file.path)?.content) : '';
    if (!line) return '';
    return `<div class="card-hit" title="${escapeHtml(line)}"><span>${hit.where === 'ingredients' ? 'Ingredient' : 'In the text'}:</span> ${highlightText(line, state.searchQuery)}</div>`;
}

/** Small marks on a card: in a cookbook, cooked or planned, bookmarks and notes. */
function cardBadges(path) {
    const badge = (kind, title, icon, text = '') => `<div class="badge badge-${kind}" title="${title}">
  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icon}"/></svg>${text}</div>`;
    const cooked = cookedDates(path);
    const count = (state.metadata.bookmarks[path] || []).length;
    const hasAnnotations = Object.values(state.metadata.annotations[path] || {}).some(text => text.trim() !== '') || notesOf(path).length > 0;
    const used = cookbookUse(path);
    return (used.whole ? badge('cookbook', escapeHtml(used.text), 'M19 17V3H7a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h12v4H7a2 2 0 0 1-2-2M9 7.5h6') : '') +
        (used.part ? badge('cookbook-part', escapeHtml(used.text), 'M12 6.5C10 5 7 4.5 3 4.5v13c4 0 7 .5 9 2 2-1.5 5-2 9-2v-13c-4 0-7 .5-9 2zM12 6.5v13', used.part) : '') +
        (isWanted(path) ? badge('cook', 'Want to cook', 'M12 5v14M5 12h14') : '') +
        (cooked.length ? badge('cook', `Cooked ${dayText(new Date(cooked[0] + 'T12:00'))}`, 'M20 6 9 17l-5-5', cooked.length > 1 ? cooked.length : '') : '') +
        (count ? badge('bookmark', `${count} bookmark${count !== 1 ? 's' : ''}`, 'M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z', count) : '') +
        (hasAnnotations ? badge('annotation', 'Has annotations or notes', 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z') : '');
}

/** Five stars to click, or to choose with the arrow keys. The same star again removes them. */
function drawStars(box, path, rating) {
    box.innerHTML = '';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', rating ? `${rating} of 5 stars` : 'No stars');
    for (let n = 1; n <= 5; n++) {
        const star = document.createElement('button');
        star.className = `star${n <= rating ? ' filled' : ''}`;
        star.textContent = '\u2605';
        star.tabIndex = n === (rating || 1) ? 0 : -1; // one stop for the Tab key
        star.setAttribute('aria-label', `${n} of 5 stars`);
        star.setAttribute('aria-pressed', String(n === rating));
        star.onclick = (e) => {
            e.stopPropagation();
            setRating(path, rating === n ? 0 : n);
            if (e.detail === 0) box.children[n - 1]?.focus(); // chosen with the keyboard
        };
        star.onkeydown = (e) => {
            const next = { ArrowRight: star.nextSibling, ArrowLeft: star.previousSibling }[e.key];
            if (next) { e.preventDefault(); next.focus(); }
        };
        box.appendChild(star);
    }
}

function updateCardMeta(path) {
    const safePath = path.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const card = document.querySelector(`.file-card[data-path="${safePath}"]`);
    if (!card) return;

    // Update Rating
    const rating = state.metadata.ratings[path] || 0;
    const ratingEl = card.querySelector('.card-rating');
    if (ratingEl) drawStars(ratingEl, path, rating);

    const badgesEl = card.querySelector('.card-badges');
    if (badgesEl) badgesEl.innerHTML = cardBadges(path);

    // Update Tags
    const tags = state.metadata.tags[path] || [];
    const tagsEl = card.querySelector('.card-tags');
    if (tagsEl) {
        let tagsHtml = '';
        tags.forEach(t => {
            const tagInfo = state.tagLibrary.find(x => x.label === t);
            const color = tagInfo ? tagInfo.color : '#8a6e5c';
            tagsHtml += `<span class="tag-chip" style="background-color:${safeColor(color)};color:#fff">${escapeHtml(t)}</span>`;
        });
        tagsEl.innerHTML = tagsHtml;
    }
}

let freshRecipe = ''; // the one that was just added, marked for a moment

/** Bring a new recipe into view and mark it. Filters that hide it are switched off. */
function showFreshRecipe(path) {
    if (!state.files.some(f => f.path === path)) return;
    const cardOf = () => [...document.querySelectorAll('#grid-container .file-card')].find(c => c.dataset.path === path);
    if (!cardOf()) clearFilters();
    const card = cardOf();
    if (!card) return;
    freshRecipe = path;
    card.classList.add('fresh');
    card.scrollIntoView({ block: 'center' });
    card.focus({ preventScroll: true });
    setTimeout(() => {
        if (freshRecipe !== path) return;
        freshRecipe = '';
        cardOf()?.classList.remove('fresh');
    }, 5000);
}

function renderGrid() {
    const grid = document.getElementById('grid-container');
    const files = getFilteredFiles();

    const searchCountEl = document.getElementById('search-count');
    if (searchCountEl) {
        searchCountEl.classList.toggle('hidden', !state.searchQuery.trim());
        searchCountEl.textContent = `${files.length} ${files.length === 1 ? 'result' : 'results'}`;
    }

    renderFilters(files);
    renderContinue();
    renderBookHits(booksToSearch());

    if (files.length === 0) {
        grid.innerHTML = '';
        if (scanComplete) {
            if (isFiltering()) {
                const inBooks = !document.getElementById('book-hits').classList.contains('hidden');
                document.getElementById('no-results-view').classList.toggle('hidden', inBooks);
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

        let tagsHtml = tags.map(t => {
            const libTag = state.tagLibrary.find(lt => lt.label === t);
            const color = libTag ? libTag.color : '#8a6e5c';
            return `<span class="tag-chip" style="background-color: ${safeColor(color)}; color: #fff">${escapeHtml(t)}</span>`;
        }).join('');

        const displayName = shownName(f);

        const hlName = highlightText(displayName, state.searchQuery);

        let iconSvg = '';
        if (f.type === 'pdf') {
            iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="%234e6b5c" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>`;
        } else if (f.type === 'html') {
            iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="%234e6b5c" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>`;
        } else if (isLink(f)) {
            iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="%234e6b5c" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"></path></svg>`;
        } else {
            iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="%234e6b5c" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>`;
        }
        const placeholderSvg = `data:image/svg+xml;charset=UTF-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100%25' height='100%25' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' fill='%23e8eee5'/%3E%3Cg transform='translate(32, 32)'%3E${encodeURIComponent(iconSvg)}%3C/g%3E%3C/svg%3E`;

        card.innerHTML = `
            <div class="card-thumb-container" style="position: relative;">
                <img class="card-thumb" draggable="false" data-path="${escapeHtml(f.path)}" src="${escapeHtml((state.settings.showThumbnails && state.metadata.customThumbnails[f.path]) || placeholderSvg)}">
                <input type="checkbox" class="card-select-checkbox" data-path="${escapeHtml(f.path)}">
            </div>
            <div class="card-footer">
                <div class="card-name" title="${escapeHtml(displayName)}">${hlName}</div>
                ${hitLine(f)}
                <div class="card-meta">
                    <div class="star-rating card-rating"></div>
                    <div class="card-badges" style="display:flex; gap:4px; align-items:center;">
                        ${cardBadges(f.path)}
                    </div>
                </div>
                <div class="card-tags">${tagsHtml}</div>
            </div>
        `;

        card.classList.remove('skeleton');
        card.classList.add('loaded');
        card.classList.toggle('fresh', f.path === freshRecipe);
        if (state.selection.has(f.path)) {
            card.classList.add('selected');
            const cb = card.querySelector('.card-select-checkbox');
            if (cb) cb.checked = true;
        }

        card.onclick = (e) => {
            if(e.target.closest('.card-rating')) return;

            if (e.target.classList.contains('card-select-checkbox')) {
                toggleSelection(f.path, card);
                return;
            }

            if (e.shiftKey || e.ctrlKey || e.metaKey) {
                toggleSelection(f.path, card);
                return;
            }

            // If we have items selected already, clicking another card selects it instead of opening, to make bulk flow smooth
            if (state.selection.size > 0) {
                toggleSelection(f.path, card);
                return;
            }

            openViewer(f);
        };

        // Drag and drop support
        card.draggable = true;
        card.ondragstart = (e) => {
            let pathsToDrag = [f.path];
            // If dragging a selected item, drag all currently selected items
            if (state.selection.has(f.path)) {
                pathsToDrag = Array.from(state.selection);
            }
            e.dataTransfer.setData('application/json', JSON.stringify(pathsToDrag));
            e.dataTransfer.effectAllowed = 'move';
        };

        // Add Context Menu
        card.oncontextmenu = async (e) => {
            e.preventDefault();
            const action = await window.kvAPI.showGridContextMenu();
            if (action === 'open') {
                window.kvAPI.showInFolder(f.path);
            }
        };

        // Rating handler
        drawStars(card.querySelector('.card-rating'), f.path, rating);

        // Tab goes from card to card, Enter opens it
        card.tabIndex = 0;
        card.setAttribute('role', 'group');
        card.setAttribute('aria-label', displayName);
        card.onkeydown = (e) => { if (e.key === 'Enter' && e.target === card) openViewer(f); };

        grid.appendChild(card);
    });

    if (scanComplete) {
        setupLazyThumbnails(files);
    }
}

function highlightText(text, query) {
    if (!query) return escapeHtml(text);
    return KitchenSearch.parts(text, query).map(([part, hit]) => hit ? `<mark>${escapeHtml(part)}</mark>` : escapeHtml(part)).join('');
}

function getTagColor(tag) {
    let hash = 0;
    for (let i = 0; i < tag.length; i++) {
        hash = tag.charCodeAt(i) + ((hash << 5) - hash);
    }
    return TAG_COLORS[Math.abs(hash) % TAG_COLORS.length];
}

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

// Global watcher for Vault changes
if (window.kvAPI && window.kvAPI.onVaultChanged) {
    // Recipes saved with Firefox come in when the app is used again. The watcher then shows them.
    window.addEventListener('focus', () => { if (state.absoluteRootPath) window.kvAPI.collectRecipes(state.absoluteRootPath); });
    window.kvAPI.onVaultChanged(async () => {
        console.log("Vault folder changed, rescanning...");
        await scanDirectory();
    });
}
