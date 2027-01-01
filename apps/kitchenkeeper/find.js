/**
 * KitchenKeeper: ways to find a recipe: several tags, "Want to cook", and "Surprise me".
 * The filters are state.filters: { type, rating, status, tags: [labels], untagged }
 */

const NO_FILTERS = { type: 'all', rating: '0', status: 'all', tags: [], untagged: false };
const CONTINUE_DAYS = 14; // recipes opened longer ago are not offered any more
const CONTINUE_SHOWN = 3;
const tagsOf = (path) => state.metadata.tags[path] || [];
const recipeCount = (n) => `${n} ${n === 1 ? 'recipe' : 'recipes'}`;

function isFiltering() {
    const { type, rating, status, tags, untagged } = state.filters;
    return !!state.searchQuery.trim() || type !== 'all' || String(rating) !== '0' || status !== 'all' || tags.length > 0 || untagged;
}

function matchesTags(path) {
    const tags = tagsOf(path);
    return state.filters.untagged ? !tags.length : state.filters.tags.every(t => tags.includes(t));
}

function matchesStatus(path) {
    const { status } = state.filters;
    if (status === 'all') return true;
    if (status === 'want') return isWanted(path);
    return (cookedDates(path).length > 0) === (status === 'cooked');
}

/** For "Continue cooking": the last three recipes that were opened. When one is hidden or cooked, no older one takes its place. */
function continueFiles() {
    const since = Date.now() - CONTINUE_DAYS * 24 * 3600 * 1000;
    const openedAt = (f) => state.metadata.progress[f.path]?.openedAt || 0;
    return state.files
        .filter(f => openedAt(f) > since)
        .sort((a, b) => openedAt(b) - openedAt(a))
        .slice(0, CONTINUE_SHOWN)
        .filter(f => !(state.metadata.cooking[f.path]?.doneAt >= openedAt(f)));
}

function setFilters(change) {
    Object.assign(state.filters, change);
    renderGrid();
}

function clearFilters() {
    state.searchQuery = '';
    document.getElementById('search-input').value = '';
    setFilters({ ...NO_FILTERS, tags: [] });
}

/** After a change to one recipe: draw the list again, but only if other recipes belong in it now. */
function refreshFilteredGrid() {
    if (!isFiltering()) return;
    const grid = document.getElementById('grid-container');
    const files = getFilteredFiles();
    const shown = [...grid.querySelectorAll('.file-card')].map(c => c.dataset.path).sort().join('\n');
    if (shown === files.map(f => f.path).sort().join('\n')) { renderFilters(files); return; }
    const place = grid.scrollTop;
    renderGrid();
    grid.scrollTop = place;
}

/** The menus, and the line that says which filters are on. */
function renderFilters(files = getFilteredFiles()) {
    const { type, rating, status, tags, untagged } = state.filters;
    const menu = (id) => document.getElementById(id);
    menu('filter-type').value = type;
    menu('filter-rating').value = String(rating);
    menu('filter-status').value = status;

    // A second tag narrows the list down, so only tags that still lead somewhere are offered.
    const anyTag = getFilteredFiles({ ignoreTags: true });
    const count = new Map();
    (untagged ? anyTag : files).forEach(f => new Set(tagsOf(f.path)).forEach(t => count.set(t, (count.get(t) || 0) + 1)));
    if (!untagged) countEntryTags(count);
    const labels = [...count.keys()].filter(t => !tags.includes(t)).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
    menu('filter-tag').innerHTML = `<option value="">${tags.length ? 'Add a Tag' : 'Any Tag'}</option>` +
        `<option value="untagged">Untagged (${anyTag.filter(f => !tagsOf(f.path).length).length})</option>` +
        labels.map(t => `<option value="tag:${escapeHtml(t)}">${escapeHtml(t)} (${count.get(t)})</option>`).join('');
    menu('filter-tag').value = untagged ? 'untagged' : '';

    const optionText = (id) => menu(id).selectedOptions[0]?.textContent || '';
    const chips = [
        ...(type !== 'all' ? [[optionText('filter-type'), { type: 'all' }]] : []),
        ...(status !== 'all' ? [[optionText('filter-status'), { status: 'all' }]] : []),
        ...(String(rating) !== '0' ? [[optionText('filter-rating'), { rating: '0' }]] : []),
        ...(untagged ? [['Untagged', { untagged: false }]] : []),
        ...tags.map(t => [t, { tags: tags.filter(x => x !== t) }])
    ];
    const box = document.getElementById('filter-summary');
    box.classList.toggle('hidden', !chips.length);
    box.innerHTML = '';
    if (!chips.length) return;
    const text = document.createElement('span');
    text.textContent = recipeCount(files.length);
    box.appendChild(text);
    for (const [label, change] of chips) {
        const chip = document.createElement('button');
        chip.className = 'filter-chip';
        chip.title = `Remove the filter ${label}`;
        chip.innerHTML = `${escapeHtml(label)} <span aria-hidden="true">&times;</span>`;
        chip.onclick = () => setFilters(change);
        box.appendChild(chip);
    }
    const clear = document.createElement('button');
    clear.className = 'filter-clear';
    clear.textContent = state.searchQuery ? 'Clear search and filters' : 'Clear filters';
    clear.onclick = clearFilters;
    box.appendChild(clear);
}

// ---- Surprise me -----------------------------------------------------------------

const surprise = { file: null, seen: new Set() };

/** Picks from what is on screen, so the filters decide what it can be. */
function showSurprise() {
    const pool = getFilteredFiles();
    if (!pool.length) {
        alert('There is no recipe to pick from here. Try another folder or fewer filters.');
        return;
    }
    let fresh = pool.filter(f => !surprise.seen.has(f.path));
    if (!fresh.length) { // every recipe had its turn
        surprise.seen.clear();
        fresh = pool.length > 1 ? pool.filter(f => f.path !== surprise.file?.path) : pool;
    }
    const file = surprise.file = fresh[Math.floor(Math.random() * fresh.length)];
    surprise.seen.add(file.path);
    document.getElementById('surprise-name').textContent = shownName(file);
    document.getElementById('surprise-info').textContent = tagsOf(file.path).join(', ') ||
        (pool.length > 1 ? `Picked from ${recipeCount(pool.length)}` : 'The only recipe here');
    document.getElementById('btn-surprise-again').disabled = pool.length < 2;
    renderSurpriseWant();
    const img = document.getElementById('surprise-picture');
    img.removeAttribute('src');
    const chosen = state.metadata.customThumbnails[file.path];
    Promise.resolve(chosen || getCachedThumb(file.path))
        .then(src => src || generateAndCacheThumb(file.path))
        .then(src => { if (src && surprise.file === file) img.src = src; })
        .catch(() => {});
    document.getElementById('modal-surprise').classList.remove('hidden');
    document.getElementById('btn-surprise-open').focus();
}

function renderSurpriseWant() {
    const on = isWanted(surprise.file.path);
    const button = document.getElementById('btn-surprise-want');
    button.classList.toggle('active', on);
    button.setAttribute('aria-pressed', String(on));
}

const closeSurprise = () => document.getElementById('modal-surprise').classList.add('hidden');

document.addEventListener('DOMContentLoaded', () => {
    const on = (id, type, fn) => document.getElementById(id).addEventListener(type, fn);
    on('filter-status', 'change', (e) => setFilters({ status: e.target.value }));
    on('filter-tag', 'change', (e) => {
        const { value } = e.target;
        if (value.startsWith('tag:')) setFilters({ untagged: false, tags: [...new Set([...state.filters.tags, value.slice(4)])] });
        else setFilters({ untagged: value === 'untagged', tags: [] });
    });
    on('btn-surprise', 'click', showSurprise);
    on('btn-surprise-again', 'click', showSurprise);
    on('btn-surprise-close', 'click', closeSurprise);
    on('btn-surprise-open', 'click', () => { closeSurprise(); openViewer(surprise.file); });
    on('btn-surprise-want', 'click', () => {
        editCooking(surprise.file.path, { want: !isWanted(surprise.file.path) });
        afterCookingChange(surprise.file.path);
        renderSurpriseWant();
    });
    on('modal-surprise', 'keydown', (e) => { if (e.key === 'Escape') closeSurprise(); });
});
