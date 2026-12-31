/**
 * Yarny: ways to find a pattern (tag filter, "Want to make", "Surprise me") and merging or deleting tags.
 * The filters are part of state.filters: { type, rating, status, tags: [labels], untagged }
 */

const byName = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
const patternCount = (n) => `${n} ${n === 1 ? 'pattern' : 'patterns'}`;
const tagsOf = (path) => state.metadata.tags[path] || [];

// ---- Filters ---------------------------------------------------------------

/** These filters look through every folder. */
function filtersAllFolders() {
    const { status, rating, tags, untagged } = state.filters;
    return !!state.searchQuery || status !== 'all' || rating !== '0' || tags.length > 0 || untagged;
}

/** Folders hidden with a right-click are left out of "All patterns". */
const isHiddenFolder = (path) => (state.metadata.hiddenFolders || []).includes(path);

function isFiltering() {
    return filtersAllFolders() || state.filters.type !== 'all';
}

function matchesTagFilter(path) {
    const tags = tagsOf(path);
    return state.filters.untagged ? !tags.length : state.filters.tags.every(t => tags.includes(t));
}

/** The rating filter is '0' (any), 'none', exactly '1' to '5', or '1+' to '4+'. */
function matchesRating(path) {
    const { rating } = state.filters;
    const stars = state.metadata.ratings[path] || 0;
    if (rating === '0') return true;
    if (rating === 'none') return !stars;
    return rating.endsWith('+') ? stars >= parseInt(rating) : stars === parseInt(rating);
}

/** Search, type, rating and status, but not tags. The tag counts are based on this. */
function matchesOtherFilters(f) {
    const { type, status } = state.filters;
    if (state.searchQuery) {
        const q = state.searchQuery.toLowerCase();
        if (!f.name.toLowerCase().includes(q) && !f.parentPath.toLowerCase().includes(q) &&
            !tagsOf(f.path).some(t => t.toLowerCase().includes(q)) && !projectSearchText(f.path).includes(q) && !noteSearchText(f.path).includes(q) && !linkSearchText(f).includes(q) &&
            !contentsHits(f.path, q).length) return false;
    }
    if (status !== 'all' && state.metadata.projects[f.path]?.status !== status) return false;
    if (type !== 'all' && (f.doc || f.type) !== type) return false;
    return matchesRating(f.path);
}

function setFilters(change) {
    Object.assign(state.filters, change);
    renderGrid();
}

/** Shows everything again: search, type, rating, status and tags. */
function clearFilters() {
    state.searchQuery = '';
    document.getElementById('search-input').value = '';
    setFilters({ type: 'all', rating: '0', status: 'all', tags: [], untagged: false });
}

function toggleTagFilter(label) {
    const { tags } = state.filters;
    setFilters({ untagged: false, tags: tags.includes(label) ? tags.filter(t => t !== label) : [...tags, label] });
}

/** Keep the filter working when a tag is renamed, merged or deleted. */
function replaceTagInFilter(label, newLabel) {
    state.filters.tags = [...new Set(state.filters.tags.map(t => t === label ? newLabel : t).filter(Boolean))];
}

/** After a change to a pattern: show the list again, but only if other patterns belong in it now. */
function refreshFilteredGrid() {
    if (!isFiltering()) return;
    const shown = [...document.querySelectorAll('#grid-container .file-card')].map(c => c.dataset.path).sort();
    const wanted = getFilteredFiles().map(f => f.path).sort();
    if (shown.join('\n') !== wanted.join('\n')) renderGrid();
}

function countTags(files) {
    const count = new Map();
    files.forEach(f => new Set(tagsOf(f.path)).forEach(t => count.set(t, (count.get(t) || 0) + 1)));
    return count;
}

/** Rebuild a list only when it changed, so an open menu or the keyboard focus is not lost. */
function updateList(el, html) {
    if (el.dataset.html === html) return;
    const focused = el.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    el.dataset.html = html;
    el.innerHTML = html;
    if (focused) [...el.children].find(c => c.dataset.key === focused)?.focus();
}

let browseTimer = null;
/** Called on every save. Several saves in a row lead to one update. */
function queueBrowseUpdate() {
    clearTimeout(browseTimer);
    browseTimer = setTimeout(renderBrowse, 30);
}

function renderBrowse() {
    const { tags: chosen, untagged, status } = state.filters;
    const base = state.files.filter(matchesOtherFilters);
    const total = countTags(base);
    const narrowed = chosen.length ? countTags(base.filter(f => chosen.every(t => tagsOf(f.path).includes(t)))) : total;
    const labels = [...new Set([...state.tagLibrary.map(t => t.label), ...total.keys(), ...chosen])].sort(byName);
    const without = base.filter(f => !tagsOf(f.path).length).length;

    // Sidebar
    const row = (key, dot, text, n, on) =>
        `<button class="tag-filter${on ? ' active' : ''}" data-key="${escapeHtml(key)}" aria-pressed="${on}"${n || on ? '' : ' disabled'}>` +
        `<span class="suggest-dot" style="${dot}"></span><span class="tag-filter-name">${escapeHtml(text)}</span><small>${n}</small></button>`;
    updateList(document.getElementById('tag-filter-list'),
        row('untagged', 'border: 1px solid currentColor', 'Untagged', without, untagged) +
        labels.map(l => row(`tag:${l}`, `background:${getTagColor(l)}`, l, narrowed.get(l) || 0, chosen.includes(l))).join(''));

    // Menu above the patterns
    const menu = document.getElementById('filter-tag');
    updateList(menu, '<option value="">Any Tag</option>' +
        (chosen.length > 1 ? `<option value="several">${chosen.length} tags</option>` : '') +
        `<option value="untagged">Untagged (${without})</option>` +
        labels.filter(l => total.get(l) || chosen.includes(l))
            .map(l => `<option value="tag:${escapeHtml(l)}">${escapeHtml(l)} (${total.get(l) || 0})</option>`).join(''));
    menu.value = untagged ? 'untagged' : chosen.length > 1 ? 'several' : chosen.length ? `tag:${chosen[0]}` : '';
    document.getElementById('filter-status').value = status;
    document.getElementById('filter-rating').value = state.filters.rating;
    document.getElementById('filter-type').value = state.filters.type;

    // All patterns
    const all = document.getElementById('btn-all-patterns');
    const showsAll = state.allPatterns && !filtersAllFolders();
    all.classList.toggle('active', showsAll);
    all.setAttribute('aria-pressed', String(showsAll));
    document.getElementById('all-count').textContent = state.files.filter(f => !isHiddenFolder(f.parentPath)).length;

    // Want to make
    const want = document.getElementById('btn-want-list');
    want.classList.toggle('active', status === 'want');
    want.setAttribute('aria-pressed', String(status === 'want'));
    document.getElementById('want-count').textContent = state.files.filter(f => isWanted(f.path)).length;
    updateWantAction();
}

/** The line above the patterns that says which filters are on. */
function renderFilterSummary(count) {
    const { tags, untagged, status, rating, type } = state.filters;
    const box = document.getElementById('filter-summary');
    const chips = [
        ...(type !== 'all' ? [[document.querySelector(`#filter-type option[value="${type}"]`).textContent, () => setFilters({ type: 'all' })]] : []),
        ...(status !== 'all' ? [[PROJECT_STATUSES[status], () => setFilters({ status: 'all' })]] : []),
        ...(rating !== '0' ? [[document.querySelector(`#filter-rating option[value="${rating}"]`).textContent, () => setFilters({ rating: '0' })]] : []),
        ...(untagged ? [['Untagged', () => setFilters({ untagged: false })]] : []),
        ...tags.map(t => [t, () => toggleTagFilter(t)])
    ];
    box.classList.toggle('hidden', !chips.length);
    box.innerHTML = '';
    if (!chips.length) return;
    const text = document.createElement('span');
    text.textContent = patternCount(count) + (filtersAllFolders() ? ' in all folders' : '');
    box.appendChild(text);
    chips.forEach(([label, remove]) => {
        const chip = document.createElement('button');
        chip.className = 'filter-chip';
        chip.title = `Remove the filter ${label}`;
        chip.innerHTML = `${escapeHtml(label)} <span aria-hidden="true">×</span>`;
        chip.onclick = remove;
        box.appendChild(chip);
    });
    const clear = document.createElement('button');
    clear.className = 'btn btn-ghost';
    clear.textContent = state.searchQuery ? 'Clear search and filters' : 'Clear filters';
    clear.onclick = clearFilters;
    box.appendChild(clear);
}

function renderNoResults() {
    const emptyWant = state.filters.status === 'want' && !state.files.some(f => isWanted(f.path));
    const view = document.getElementById('no-results-view');
    view.querySelector('h3').textContent = emptyWant ? 'Nothing on your list yet' : 'No patterns match your search';
    view.querySelector('p').textContent = emptyWant
        ? 'Open a pattern and choose Want to make in its Project tab. For several patterns, select them with Ctrl+click and choose Want to make.'
        : 'Try other words or fewer filters.';
    const onlySearch = JSON.stringify(state.filters) === JSON.stringify({ ...state.filters, type: 'all', rating: '0', status: 'all', tags: [], untagged: false });
    document.getElementById('btn-clear-filters').textContent = !state.searchQuery ? 'Clear filters' : onlySearch ? 'Clear search' : 'Clear search and filters';
}

// ---- Want to make ----------------------------------------------------------

const isWanted = (path) => state.metadata.projects[path]?.status === 'want';

function updateWantAction() {
    const paths = [...multiSelectState.selectedPaths];
    document.getElementById('btn-bulk-want').textContent =
        paths.length && paths.every(isWanted) ? 'Remove from Want to make' : 'Want to make';
}

/** Put the selected patterns on the list, or take them off if all of them are on it. */
function toggleBulkWant() {
    const paths = [...multiSelectState.selectedPaths];
    const remove = paths.every(isWanted);
    // Active, paused, finished and frogged projects keep their status.
    const kept = remove ? [] : paths.filter(p => state.metadata.projects[p]?.status && !isWanted(p));
    paths.filter(p => !kept.includes(p)).forEach(p => {
        editProject(p, { status: remove ? null : 'want' });
        updateCardMeta(p);
    });
    saveMetadata();
    clearSelection();
    refreshFilteredGrid();
    if (kept.length) {
        alert(`${patternCount(kept.length)} kept the status you already gave, such as Active or Finished. ` +
            'You can change it in the Project tab.');
    }
}

// ---- Surprise me -----------------------------------------------------------

const surprise = { file: null, seen: new Set() };

/** What is on screen. In a folder without filters, its subfolders count too. */
function surprisePool() {
    const hidden = state.metadata.hiddenFolders || [];
    const inside = (path, dir) => path === dir || path.startsWith(dir + '\\') || path.startsWith(dir + '/');
    const files = (isFiltering() ? getFilteredFiles() : state.files.filter(f => inside(f.parentPath, state.currentPath)))
        .filter(f => !hidden.some(dir => inside(f.parentPath, dir)));
    if (state.filters.status !== 'all') return files;
    return files.filter(f => !['finished', 'frogged'].includes(state.metadata.projects[f.path]?.status));
}

function showSurprise() {
    const pool = surprisePool();
    if (!pool.length) {
        alert('There is no pattern to pick from here. Try another folder or fewer filters.');
        return;
    }
    let fresh = pool.filter(f => !surprise.seen.has(f.path));
    if (!fresh.length) { // every pattern had its turn
        surprise.seen.clear();
        fresh = pool.length > 1 ? pool.filter(f => f.path !== surprise.file?.path) : pool;
    }
    const file = surprise.file = fresh[Math.floor(Math.random() * fresh.length)];
    surprise.seen.add(file.path);

    document.getElementById('surprise-name').textContent = file.name.replace(/\.[^/.]+$/, '');
    document.getElementById('surprise-info').textContent = pool.length > 1 ? `Picked from ${patternCount(pool.length)}` : 'The only pattern here';
    document.getElementById('surprise-tags').innerHTML = tagsOf(file.path).map(tagChipHtml).join('');
    document.getElementById('btn-surprise-again').disabled = pool.length < 2;
    renderSurpriseWant();
    showSurprisePicture(file);
    document.getElementById('modal-surprise').classList.remove('hidden');
    document.getElementById('btn-surprise-open').focus();
}

async function showSurprisePicture(file) {
    const img = document.getElementById('surprise-picture');
    img.removeAttribute('src');
    const cover = isLink(file) && !state.metadata.customThumbnails[file.path];
    document.getElementById('surprise-cover').innerHTML = cover ? linkCoverHtml(file) : fileCoverHtml(file);
    if (cover) return;
    try {
        let src = state.metadata.customThumbnails[file.path] || await getCachedThumb(file.path);
        if (!src) {
            await generateAndCacheThumb(file.path);
            src = await getCachedThumb(file.path);
        }
        if (src && surprise.file === file) {
            document.getElementById('surprise-cover').innerHTML = '';
            img.src = src;
        }
    } catch (e) { /* the name is enough */ }
}

function renderSurpriseWant() {
    const status = state.metadata.projects[surprise.file.path]?.status;
    const button = document.getElementById('btn-surprise-want');
    button.classList.toggle('hidden', !!status && status !== 'want');
    button.classList.toggle('active', status === 'want');
    button.setAttribute('aria-pressed', String(status === 'want'));
    button.textContent = status === 'want' ? 'Want to make ✓' : 'Want to make';
}

function closeSurprise() {
    document.getElementById('modal-surprise').classList.add('hidden');
    refreshFilteredGrid();
}

// ---- Merge and delete tags -------------------------------------------------

const tagUndos = []; // merged and deleted tags that can still come back, while the Tag Manager is open

function openMergeTags(from = '', into = '') {
    const labels = state.tagLibrary.map(t => t.label).sort(byName);
    const count = countTags(state.files);
    [['merge-from', from], ['merge-into', into]].forEach(([id, value]) => {
        const select = document.getElementById(id);
        select.innerHTML = '<option value="">Choose a tag</option>' + labels.map(l =>
            `<option value="${escapeHtml(l)}">${escapeHtml(l)} (${count.get(l) || 0})</option>`).join('');
        select.value = value;
    });
    updateMergeInfo();
    document.getElementById('modal-merge').classList.remove('hidden');
    document.getElementById(from ? (into ? 'btn-merge-confirm' : 'merge-into') : 'merge-from').focus();
}

function updateMergeInfo() {
    const from = document.getElementById('merge-from').value;
    const into = document.getElementById('merge-into').value;
    const ready = from && into && from !== into;
    const affected = state.files.filter(f => tagsOf(f.path).includes(from));
    const after = state.files.filter(f => tagsOf(f.path).some(t => t === from || t === into)).length;
    document.getElementById('btn-merge-confirm').disabled = !ready;
    document.getElementById('merge-info').textContent = ready
        ? `${patternCount(affected.length)} will change from "${from}" to "${into}", and "${from}" is removed from your tags. "${into}" will then have ${patternCount(after)}.`
        : from && from === into ? 'Choose two different tags.' : 'The first tag is removed. Its patterns get the second tag instead.';
}

/** Replace a tag in one of the lists per pattern. Returns what is needed to undo it. */
function replaceTagIn(map, from, into) {
    return Object.keys(map).filter(p => map[p].includes(from)).map(path => {
        const hadBoth = map[path].includes(into);
        map[path] = [...new Set(map[path].map(t => t === from ? into : t))];
        return { path, hadBoth };
    });
}

function putTagBack(map, changes, from, into) {
    changes.forEach(({ path, hadBoth }) => {
        const list = map[path] || [];
        map[path] = [...new Set(hadBoth ? [...list, from] : list.map(t => t === into ? from : t))];
    });
}

async function mergeTags() {
    const from = document.getElementById('merge-from').value;
    const into = document.getElementById('merge-into').value;
    const button = document.getElementById('btn-merge-confirm');
    if (button.disabled || !from || !into || from === into) return;
    button.disabled = true;
    const backup = await window.yarnyAPI.safetyBackup('tags');
    if (!backup.success) {
        document.getElementById('merge-info').textContent = `Nothing was merged, because the backup could not be saved: ${backup.error}`;
        button.disabled = false;
        return;
    }
    const changed = state.files.filter(f => tagsOf(f.path).includes(from)).length;
    const index = state.tagLibrary.findIndex(t => t.label === from);
    const [tag] = state.tagLibrary.splice(index, 1);
    const tags = replaceTagIn(state.metadata.tags, from, into);
    const dismissed = replaceTagIn(state.metadata.dismissedTags, from, into);
    replaceTagInFilter(from, into);
    document.getElementById('modal-merge').classList.add('hidden');
    tagUndos.push({
        text: `"${from}" was merged into "${into}" (${patternCount(changed)}).`,
        undone: `"${from}" and "${into}" are separate tags again.`,
        undo() {
            putTagBack(state.metadata.tags, tags, from, into);
            putTagBack(state.metadata.dismissedTags, dismissed, from, into);
            putInLibrary(tag, index);
        }
    });
    afterTagChange();
}

/** Delete a tag from the library and from every pattern. */
function deleteTag(index) {
    const [tag] = state.tagLibrary.splice(index, 1);
    if (!tag) return;
    const { label } = tag;
    const map = state.metadata.tags;
    const used = state.files.filter(f => tagsOf(f.path).includes(label)).length;
    const places = Object.keys(map).filter(p => map[p].includes(label)).map(path => ({ path, at: map[path].indexOf(label) }));
    places.forEach(({ path }) => { map[path] = map[path].filter(t => t !== label); });
    replaceTagInFilter(label);
    tagUndos.push({
        text: `"${label}" was deleted. ${used ? `It was on ${patternCount(used)}.` : 'No pattern used it.'}`,
        undone: `"${label}" is back.`,
        undo() {
            const tags = state.metadata.tags;
            places.forEach(({ path, at }) => {
                const list = tags[path] || (tags[path] = []);
                if (!list.includes(label)) list.splice(at, 0, label);
            });
            putInLibrary(tag, index);
        }
    });
    afterTagChange();
}

function putInLibrary(tag, index) {
    if (!state.tagLibrary.some(t => t.label === tag.label)) state.tagLibrary.splice(index, 0, tag);
}

/** Takes back the latest merge or deletion. Earlier ones can be taken back after it. */
function undoTagChange() {
    const change = tagUndos.pop();
    if (!change) return;
    change.undo();
    afterTagChange(change.undone);
}

function afterTagChange(undone = '') {
    saveTagLibrary();
    saveMetadata();
    renderSettingsTagList();
    if (state.viewer.activeFile) renderViewerTags();
    renderGrid();
    const text = [undone, tagUndos[tagUndos.length - 1]?.text].filter(Boolean).join(' ');
    document.getElementById('merge-status').classList.toggle('hidden', !text);
    document.getElementById('merge-status-text').textContent = text;
    document.getElementById('btn-merge-undo').classList.toggle('hidden', !tagUndos.length);
}

/** Hides the message, and ends the chance to undo. */
function clearTagUndo() {
    tagUndos.length = 0;
    document.getElementById('merge-status').classList.add('hidden');
}

function closeMergeTags() {
    document.getElementById('modal-merge').classList.add('hidden');
    renderSettingsTagList(); // puts the old name back after a rename that was not merged
}

document.addEventListener('DOMContentLoaded', () => {
    const on = (id, type, fn) => document.getElementById(id).addEventListener(type, fn);
    on('tag-filter-list', 'click', (e) => {
        const key = e.target.closest('.tag-filter')?.dataset.key;
        if (key === 'untagged') setFilters({ untagged: !state.filters.untagged, tags: [] });
        else if (key) toggleTagFilter(key.slice(4));
    });
    on('filter-tag', 'change', (e) => {
        const value = e.target.value;
        if (value !== 'several') setFilters({ untagged: value === 'untagged', tags: value.startsWith('tag:') ? [value.slice(4)] : [] });
    });
    on('btn-all-patterns', 'click', () => showFolder(null));
    on('btn-clear-filters', 'click', clearFilters);
    on('btn-want-list', 'click', () => setFilters({ status: state.filters.status === 'want' ? 'all' : 'want' }));
    on('btn-bulk-want', 'click', toggleBulkWant);

    on('btn-surprise', 'click', showSurprise);
    on('btn-surprise-again', 'click', showSurprise);
    on('btn-surprise-close', 'click', closeSurprise);
    on('btn-surprise-open', 'click', () => {
        closeSurprise();
        openViewer(surprise.file);
    });
    on('btn-surprise-want', 'click', () => {
        const { path } = surprise.file;
        editProject(path, { status: isWanted(path) ? null : 'want' });
        saveMetadata();
        updateCardMeta(path);
        renderSurpriseWant();
    });

    on('btn-merge-tags', 'click', () => openMergeTags());
    on('merge-from', 'change', updateMergeInfo);
    on('merge-into', 'change', updateMergeInfo);
    on('btn-merge-confirm', 'click', mergeTags);
    on('btn-merge-cancel', 'click', closeMergeTags);
    on('btn-merge-undo', 'click', undoTagChange);
    on('tag-manager-toggle', 'click', clearTagUndo);
    on('modal-surprise', 'keydown', (e) => { if (e.key === 'Escape') closeSurprise(); });
    on('modal-merge', 'keydown', (e) => { if (e.key === 'Escape') closeMergeTags(); });
});
