/**
 * KitchenKeeper: stars, tags and a note for one recipe in a cookbook.
 * Saved per book in state.metadata.recipes[path]['page|title']: { stars, tags: [labels], note }
 */

const entryKey = (entry) => `${entry.page}|${entry.title}`;
const entryDetails = (path, entry) => state.metadata.recipes[path]?.[entryKey(entry)] || {};
let shownEntry = null; // { path, entry } in the panel below the contents

/** Change the details of a recipe. Empty ones are not kept. */
function editEntry({ path, entry }, change) {
    const details = { ...entryDetails(path, entry), ...change };
    const book = state.metadata.recipes[path] ||= {};
    if (details.stars || details.tags?.length || details.note) book[entryKey(entry)] = details;
    else delete book[entryKey(entry)];
    if (!Object.keys(book).length) delete state.metadata.recipes[path];
    saveMetadata();
}

/** The mark behind a name in the contents. */
function entryMark(path, entry) {
    const { stars, tags, note } = entryDetails(path, entry);
    if (stars) return `<em title="${escapeHtml(stars)} of 5 stars">${escapeHtml(stars)}\u2605</em>`;
    return tags?.length || note ? '<em title="Has tags or a note">\u2022</em>' : '';
}

/** Called for the recipe of the open page. Without one, the panel is hidden. */
function showEntryDetails(path, entry) {
    const same = shownEntry && entry && shownEntry.path === path && entryKey(shownEntry.entry) === entryKey(entry);
    document.getElementById('entry-details').classList.toggle('hidden', !entry);
    if (same) return; // the note may be typed right now
    shownEntry = entry ? { path, entry } : null;
    if (entry) renderEntryDetails();
}

function renderEntryDetails() {
    const { path, entry } = shownEntry;
    const { stars = 0, tags = [], note = '' } = entryDetails(path, entry);
    document.getElementById('entry-name').textContent = entry.title;
    document.getElementById('entry-note').value = note;
    const rating = document.getElementById('entry-rating');
    rating.innerHTML = '';
    for (let n = 1; n <= 5; n++) {
        const star = document.createElement('button');
        star.className = `star${n <= stars ? ' filled' : ''}`;
        star.textContent = '\u2605';
        star.setAttribute('aria-label', `${n} of 5 stars`);
        star.onclick = () => { editEntry(shownEntry, { stars: n === stars ? 0 : n }); afterEntryChange(); };
        rating.appendChild(star);
    }
    const box = document.getElementById('entry-tags');
    box.innerHTML = '';
    for (const label of tags) {
        const chip = document.createElement('span');
        chip.className = 'tag-chip removable';
        chip.style.cssText = `background-color:${safeColor(state.tagLibrary.find(t => t.label === label)?.color)};color:#fff`;
        chip.innerHTML = `${escapeHtml(label)} <button class="tag-remove" aria-label="Remove ${escapeHtml(label)}">&times;</button>`;
        chip.querySelector('button').onclick = () => { editEntry(shownEntry, { tags: tags.filter(t => t !== label) }); afterEntryChange(); };
        box.appendChild(chip);
    }
    document.getElementById('tag-names').innerHTML = state.tagLibrary.filter(t => !tags.includes(t.label)).map(t => `<option value="${escapeHtml(t.label)}">`).join('');
}

function afterEntryChange() {
    renderEntryDetails();
    renderContents();
    if (isFiltering()) renderGrid();
}

function addEntryTag() {
    const input = document.getElementById('entry-tag-input');
    const text = input.value.trim();
    if (!text || !shownEntry) return;
    let tag = tagNamed(text);
    if (!tag) {
        tag = { id: crypto.randomUUID(), label: text, color: DEFAULT_TAG_COLORS[state.tagLibrary.length % DEFAULT_TAG_COLORS.length], isDefault: false };
        state.tagLibrary.push(tag);
        saveTagLibrary();
    }
    input.value = '';
    editEntry(shownEntry, { tags: [...new Set([...(entryDetails(shownEntry.path, shownEntry.entry).tags || []), tag.label])] });
    afterEntryChange();
}

// ---- Finding them ----------------------------------------------------------------

/** How often each tag is used by recipes in books. */
function countEntryTags(count) {
    for (const path of new Set(state.files.map(f => f.path))) {
        for (const { tags = [] } of Object.values(state.metadata.recipes[path] || {})) {
            // With other tags chosen, only what has them too
            if (state.filters.tags.every(t => tags.includes(t))) tags.forEach(t => count.set(t, (count.get(t) || 0) + 1));
        }
    }
}

/** Recipes in books for the search, the chosen tags and the stars. */
function findEntries(file, query) {
    const { tags, rating, status } = state.filters;
    const narrowed = status === 'all' && (tags.length > 0 || !['0', 'none'].includes(rating));
    const q = query.toLowerCase();
    const found = new Map(contentsHits(file.path, query).map(h => [entryKey(h), h]));
    const marked = state.metadata.recipes[file.path];
    if (marked) {
        const list = contentsOf(file.path);
        list.forEach((entry, i) => {
            const details = marked[entryKey(entry)];
            if (!details || found.has(entryKey(entry))) return;
            const text = [...(details.tags || []), details.note || ''].join(' ').toLowerCase();
            if (q ? q.length > 1 && text.includes(q) : narrowed) {
                found.set(entryKey(entry), { title: entry.title, page: entry.page, section: parentsOf(list, i).map(p => list[p].title).join(', ') });
            }
        });
    }
    return [...found.values()].filter((h) => {
        const details = entryDetails(file.path, h);
        return tags.every(t => details.tags?.includes(t)) && matchesStars(details.stars || 0);
    });
}

document.addEventListener('DOMContentLoaded', () => {
    const on = (id, type, fn) => document.getElementById(id).addEventListener(type, fn);
    on('entry-tag-input', 'change', addEntryTag); // Enter, or a choice from the list
    on('entry-note', 'input', (e) => { if (shownEntry) editEntry(shownEntry, { note: e.target.value.trim() }); });
    on('entry-note', 'change', () => renderContents());
});
