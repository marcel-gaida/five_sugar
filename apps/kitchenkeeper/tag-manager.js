/**
 * KitchenKeeper: the tag manager. Add, rename, color, duplicate, merge and delete tags.
 * A tag can be on a recipe, on a recipe inside a book, and among the suggestions that were closed. A change covers all of them.
 */

const tagUndos = []; // merged and deleted tags that can still come back, while the tag manager is open
const byTagName = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });

/** Every list of tags: { get, set }. set works even when the list was emptied and removed in the meantime. */
function tagLists() {
    const { tags, dismissedTags, recipes } = state.metadata;
    const lists = [];
    for (const map of [tags, dismissedTags]) {
        for (const path of Object.keys(map)) lists.push({ get: () => map[path] || [], set: (list) => { map[path] = list; } });
    }
    for (const [path, book] of Object.entries(recipes)) {
        for (const key of Object.keys(book)) {
            if (book[key].tags) lists.push({ get: () => recipes[path]?.[key]?.tags || [], set: (list) => { ((recipes[path] ||= {})[key] ||= {}).tags = list; } });
        }
    }
    return lists;
}

/** Replace a tag everywhere, or take it out when into is empty. Returns a function that takes it back. */
function replaceTag(from, into) {
    const changes = tagLists().filter(list => list.get().includes(from)).map((list) => {
        const before = list.get();
        list.set([...new Set(before.map(t => (t === from ? into : t)).filter(Boolean))]);
        return { list, at: before.indexOf(from), keep: !into || before.includes(into) };
    });
    const { filters } = state;
    filters.tags = [...new Set(filters.tags.map(t => (t === from ? into : t)).filter(Boolean))];
    return () => changes.forEach(({ list, at, keep }) => {
        const now = list.get().filter(t => t !== from);
        if (keep) now.splice(at, 0, from);
        list.set(keep ? now : now.map(t => (t === into ? from : t)));
    });
}

/** On how many recipes a tag is, with the recipes inside books. */
function tagUse(...labels) {
    const has = (tags = []) => labels.some(l => tags.includes(l));
    return state.files.reduce((n, { path }) => n + has(tagsOf(path)) + Object.values(state.metadata.recipes[path] || {}).filter(r => has(r.tags)).length, 0);
}

// ---- The panel ---------------------------------------------------------------------

const TAG_ICONS = {
    duplicate: 'M9 9h11v11H9zM5 15H4V4h11v1',
    merge: 'M4 5h3l6 7h7M4 19h3l4-4.5M17 9l3 3-3 3',
    delete: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5'
};

function openTagManager() {
    clearTagUndo();
    document.getElementById('tag-error').textContent = '';
    renderTagManager();
    const overlay = document.getElementById('panel-overlay');
    overlay.classList.remove('hidden');
    overlay.classList.add('visible');
    document.getElementById('tag-manager-panel').classList.add('open');
    document.getElementById('new-tag-input').focus({ preventScroll: true });
}

function closeTagManager() {
    const panel = document.getElementById('tag-manager-panel');
    if (!panel.classList.contains('open')) return;
    panel.classList.remove('open');
    clearTagUndo();
    if (state.viewer.activeFile) return; // the open recipe stays
    const overlay = document.getElementById('panel-overlay');
    overlay.classList.remove('visible');
    overlay.classList.add('hidden');
    document.getElementById('tag-manager-toggle').focus();
}

function renderTagManager() {
    const box = document.getElementById('tag-manager-list');
    box.innerHTML = '';
    for (const tag of [...state.tagLibrary].sort((a, b) => byTagName(a.label, b.label))) {
        const name = escapeHtml(tag.label), count = tagUse(tag.label);
        const row = document.createElement('div');
        row.className = 'tag-row';
        row.innerHTML = `<div class="tag-swatch-wrapper"><input type="color" class="tag-color-input" value="${safeColor(tag.color)}" title="Change the color" aria-label="Color of ${name}"></div>` +
            `<input type="text" class="tag-row-name" value="${name}" aria-label="Name of the tag ${name}" title="Click to rename">` +
            `<small title="${count ? `On ${recipeCount(count)}` : 'No recipe uses it'}">${count}</small>` +
            [['duplicate', 'Duplicate'], ['merge', 'Merge into another tag'], ['delete', 'Delete']].map(([id, title]) =>
                `<button class="btn-icon" data-do="${id}" title="${title}" aria-label="${title}: ${name}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${TAG_ICONS[id]}"/></svg></button>`).join('');
        const label = row.querySelector('.tag-row-name');
        row.querySelector('.tag-color-input').onchange = (e) => { tag.color = e.target.value; showTagChange(); };
        label.onchange = () => renameTag(tag, label.value);
        label.onkeydown = (e) => {
            if (e.key === 'Enter') { e.preventDefault(); label.blur(); } // Enter must not press the button that gets the focus
            if (e.key === 'Escape') { e.stopPropagation(); label.value = tag.label; label.blur(); }
        };
        for (const button of row.querySelectorAll('button')) {
            button.onmousedown = (e) => e.preventDefault(); // a name that is being edited keeps the list as it is until the click
            button.onclick = () => ({ duplicate: duplicateTag, merge: () => openMergeTags(tag.label), delete: deleteTag })[button.dataset.do](tag);
        }
        box.appendChild(row);
    }
    if (!state.tagLibrary.length) box.innerHTML = '<p class="companion-description">No tags yet. Add one above.</p>';
}

/** Save, and draw everything that shows tags. */
function showTagChange(undone = '') {
    saveTagLibrary();
    saveMetadata();
    renderTagManager();
    if (state.viewer.activeFile) {
        renderViewerTags();
        if (shownEntry) renderEntryDetails();
    }
    renderGrid();
    const text = [undone, tagUndos.at(-1)?.text].filter(Boolean).join(' ');
    document.getElementById('tag-status').classList.toggle('hidden', !text);
    document.getElementById('tag-status-text').textContent = text;
    document.getElementById('btn-tag-undo').classList.toggle('hidden', !tagUndos.length);
}

function clearTagUndo() {
    tagUndos.length = 0;
    document.getElementById('tag-status').classList.add('hidden');
}

function undoTagChange() {
    const change = tagUndos.pop();
    if (!change) return;
    change.undo();
    if (!tagNamed(change.tag.label)) state.tagLibrary.push(change.tag);
    showTagChange(change.undone);
}

// ---- Changes -------------------------------------------------------------------------

function createTag() {
    const input = document.getElementById('new-tag-input');
    const label = input.value.trim();
    if (!label) return;
    const there = tagNamed(label);
    document.getElementById('tag-error').textContent = there ? `\u201c${there.label}\u201d is already there.` : '';
    if (there) return;
    state.tagLibrary.push({ id: crypto.randomUUID(), label, color: document.getElementById('new-tag-color').value, isDefault: false });
    input.value = '';
    showTagChange();
}

/** Two tags with the same name become one, after a question. */
function renameTag(tag, text) {
    const label = text.trim();
    if (!label || label === tag.label) { renderTagManager(); return; }
    const same = tagNamed(label);
    if (same && same !== tag) { openMergeTags(tag.label, same.label); return; }
    clearTagUndo();
    replaceTag(tag.label, label);
    tag.label = label;
    showTagChange();
}

function duplicateTag(tag) {
    let label = `${tag.label} (Copy)`;
    for (let n = 2; tagNamed(label); n++) label = `${tag.label} (Copy ${n})`;
    state.tagLibrary.push({ id: crypto.randomUUID(), label, color: tag.color, isDefault: false });
    showTagChange();
}

function deleteTag(tag) {
    const used = tagUse(tag.label);
    state.tagLibrary = state.tagLibrary.filter(t => t !== tag);
    tagUndos.push({
        tag, undo: replaceTag(tag.label, ''),
        text: `\u201c${tag.label}\u201d was deleted. ${used ? `It was on ${recipeCount(used)}.` : 'No recipe used it.'}`,
        undone: `\u201c${tag.label}\u201d is back.`
    });
    showTagChange();
}

// ---- Merging ---------------------------------------------------------------------------

function openMergeTags(from = '', into = '') {
    const labels = state.tagLibrary.map(t => t.label).sort(byTagName);
    for (const [id, value] of [['merge-from', from], ['merge-into', into]]) {
        const select = document.getElementById(id);
        select.innerHTML = '<option value="">Choose a tag</option>' + labels.map(l => `<option value="${escapeHtml(l)}">${escapeHtml(l)} (${tagUse(l)})</option>`).join('');
        select.value = value;
    }
    showMergeInfo();
    document.getElementById('modal-merge').classList.remove('hidden');
    document.getElementById(from ? (into ? 'btn-merge-confirm' : 'merge-into') : 'merge-from').focus();
}

function showMergeInfo() {
    const from = document.getElementById('merge-from').value, into = document.getElementById('merge-into').value;
    const ready = from && into && from !== into;
    document.getElementById('btn-merge-confirm').disabled = !ready;
    document.getElementById('merge-info').textContent = ready
        ? `${recipeCount(tagUse(from))} will change from \u201c${from}\u201d to \u201c${into}\u201d, and \u201c${from}\u201d is removed from your tags. \u201c${into}\u201d will then be on ${recipeCount(tagUse(from, into))}.`
        : from && from === into ? 'Choose two different tags.' : 'The first tag is removed. Its recipes get the second tag instead.';
}

async function mergeTags() {
    const from = document.getElementById('merge-from').value, into = document.getElementById('merge-into').value;
    const button = document.getElementById('btn-merge-confirm');
    if (button.disabled) return;
    button.disabled = true;
    const backup = await window.kvAPI.safetyBackup('tags');
    if (!backup.success) {
        document.getElementById('merge-info').textContent = `Nothing was merged, because the backup could not be saved: ${backup.error}`;
        button.disabled = false;
        return;
    }
    const used = tagUse(from), tag = tagNamed(from);
    state.tagLibrary = state.tagLibrary.filter(t => t !== tag);
    tagUndos.push({
        tag, undo: replaceTag(from, into),
        text: `\u201c${from}\u201d was merged into \u201c${into}\u201d (${recipeCount(used)}).`,
        undone: `\u201c${from}\u201d and \u201c${into}\u201d are separate tags again.`
    });
    document.getElementById('modal-merge').classList.add('hidden');
    showTagChange();
}

function closeMergeTags() {
    document.getElementById('modal-merge').classList.add('hidden');
    renderTagManager(); // the old name comes back after a rename that was not merged
}

document.addEventListener('DOMContentLoaded', () => {
    const on = (id, type, fn) => document.getElementById(id).addEventListener(type, fn);
    on('tag-manager-toggle', 'click', openTagManager);
    on('btn-close-tag-manager', 'click', closeTagManager);
    on('panel-overlay', 'click', () => document.getElementById('tag-manager-panel').classList.remove('open'));
    on('btn-create-tag', 'click', createTag);
    on('new-tag-input', 'keydown', (e) => { if (e.key === 'Enter') createTag(); });
    on('new-tag-input', 'input', () => { document.getElementById('tag-error').textContent = ''; });
    on('btn-tag-undo', 'click', undoTagChange);
    on('btn-merge-tags', 'click', () => openMergeTags());
    on('merge-from', 'change', showMergeInfo);
    on('merge-into', 'change', showMergeInfo);
    on('btn-merge-confirm', 'click', mergeTags);
    on('btn-merge-cancel', 'click', closeMergeTags);
    on('modal-merge', 'keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') closeMergeTags(); });
    on('tag-manager-panel', 'keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') closeTagManager(); });
});
