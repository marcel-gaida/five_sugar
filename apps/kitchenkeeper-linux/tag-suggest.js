/**
 * KitchenKeeper: suggested tags in an open recipe, and a window with suggestions for many recipes.
 * Nothing is tagged without a click. Suggestions you close are kept in state.metadata.dismissedTags[path].
 */

const SUGGESTIONS_SHOWN = 5;
let suggestText = { path: null, text: '' }; // what the open recipe says about itself

function suggestionsFor(file, text = '') {
    return KitchenTags.suggest({ name: file.name, text }, {
        library: state.tagLibrary.map(t => t.label),
        have: tagsOf(file.path),
        dismissed: state.metadata.dismissedTags[file.path]
    });
}

/** Add a tag to the library if it is new. */
function ensureTag(label) {
    if (tagNamed(label)) return false;
    state.tagLibrary.push({ id: crypto.randomUUID(), label, color: DEFAULT_TAG_COLORS[state.tagLibrary.length % DEFAULT_TAG_COLORS.length], isDefault: false });
    return true;
}

function renderSuggestions() {
    const file = state.viewer.activeFile;
    const box = document.getElementById('viewer-tag-suggestions');
    box.innerHTML = '';
    if (!file) return;
    const { path } = file;
    for (const { tag, reason } of suggestionsFor(file, suggestText.path === path ? suggestText.text : '').slice(0, SUGGESTIONS_SHOWN)) {
        const chip = document.createElement('span');
        chip.className = 'suggest-chip';
        chip.innerHTML = `<button class="suggest-add" title="Add this tag. ${escapeHtml(reason)}.">+ ${escapeHtml(tag)}</button>` +
            `<button class="suggest-hide" title="Don't suggest this here" aria-label="Don't suggest ${escapeHtml(tag)} here">&times;</button>`;
        chip.querySelector('.suggest-add').onclick = () => {
            if (ensureTag(tag)) saveTagLibrary();
            addTagToFile(path, tag);
        };
        chip.querySelector('.suggest-hide').onclick = () => {
            state.metadata.dismissedTags[path] = [...(state.metadata.dismissedTags[path] || []), tag];
            saveMetadata();
            renderSuggestions();
        };
        box.appendChild(chip);
    }
}

/** Read the beginning of the open recipe. Books are left out, they hold every kind of recipe. */
async function readForSuggestions() {
    const file = state.viewer.activeFile;
    const pdf = state.viewer.pdfDoc;
    if (!file) return;
    let text = '';
    try {
        if (file.type === 'html') {
            const doc = document.getElementById('html-view').contentDocument;
            text = [doc.title, ...[...doc.querySelectorAll('h1')].slice(0, 2).map(h => h.textContent)].join(' . ');
        } else if (pdf && pdf.numPages <= 6) {
            const { items } = await (await pdf.getPage(1)).getTextContent();
            text = items.map(i => i.str).join(' ').slice(0, 600);
        }
    } catch (e) { /* the name is enough */ }
    if (state.viewer.activeFile !== file) return;
    suggestText = { path: file.path, text };
    renderSuggestions();
}

// ---- Many recipes at once ------------------------------------------------------------

let tagReview = []; // [{ tag, files }]
let tagUndo = null;

function openTagReview() {
    const byTag = new Map();
    for (const file of state.files) {
        for (const { tag } of suggestionsFor(file)) byTag.set(tag, [...(byTag.get(tag) || []), file]);
    }
    tagReview = [...byTag].map(([tag, files]) => ({ tag, files })).sort((a, b) => b.files.length - a.files.length || a.tag.localeCompare(b.tag));
    const list = document.getElementById('tag-review-list');
    list.innerHTML = '';
    tagReview.forEach(({ tag, files }, i) => {
        const group = document.createElement('details');
        group.innerHTML = `<summary><input type="checkbox" data-group="${i}" aria-label="All suggestions for ${escapeHtml(tag)}"><strong>${escapeHtml(tag)}</strong><small>${recipeCount(files.length)}</small></summary>` +
            files.map((f, n) => `<label><input type="checkbox" data-i="${i}" data-n="${n}"><span>${escapeHtml(shownName(f))}</span></label>`).join('');
        list.appendChild(group);
    });
    document.getElementById('tag-review-info').textContent = tagReview.length
        ? 'Suggested from the recipe names. Open a tag to see its recipes, and tick what is right.'
        : 'There is nothing to suggest right now.';
    updateTagReview();
    document.getElementById('modal-tag-review').classList.remove('hidden');
}

function updateTagReview() {
    const chosen = document.querySelectorAll('#tag-review-list input[data-n]:checked').length;
    const button = document.getElementById('btn-tag-review-apply');
    button.disabled = !chosen;
    button.textContent = chosen ? `Add ${chosen} ${chosen === 1 ? 'tag' : 'tags'}` : 'Add tags';
    document.querySelectorAll('#tag-review-list input[data-group]').forEach((all) => {
        const boxes = [...all.closest('details').querySelectorAll('input[data-n]')];
        const on = boxes.filter(b => b.checked).length;
        all.checked = on === boxes.length;
        all.indeterminate = on > 0 && on < boxes.length;
    });
}

async function applyTagReview() {
    const button = document.getElementById('btn-tag-review-apply');
    const info = document.getElementById('tag-review-info');
    const chosen = [...document.querySelectorAll('#tag-review-list input[data-n]:checked')].map((b) => {
        const { tag, files } = tagReview[b.dataset.i];
        return { tag, path: files[b.dataset.n].path };
    });
    if (button.disabled || !chosen.length) return;
    button.disabled = true;
    const backup = await window.kvAPI.safetyBackup('tags');
    if (!backup.success) {
        info.textContent = `Nothing was tagged, because the backup could not be saved: ${backup.error}`;
        button.disabled = false;
        return;
    }
    const newTags = new Set();
    for (const { tag, path } of chosen) {
        if (ensureTag(tag)) newTags.add(tag);
        state.metadata.tags[path] = [...new Set([...tagsOf(path), tag])];
    }
    tagUndo = { chosen, newTags };
    await Promise.all([saveTagLibrary(), saveMetadata()]);
    renderGrid();
    openTagReview();
    info.textContent = `${chosen.length} ${chosen.length === 1 ? 'tag was' : 'tags were'} added.`;
    document.getElementById('btn-tag-review-undo').classList.remove('hidden');
}

async function undoTagReview() {
    if (!tagUndo) return;
    const { chosen, newTags } = tagUndo;
    tagUndo = null;
    for (const { tag, path } of chosen) {
        state.metadata.tags[path] = tagsOf(path).filter(t => t !== tag);
        if (!state.metadata.tags[path].length) delete state.metadata.tags[path];
    }
    const used = new Set(Object.values(state.metadata.tags).flat());
    state.tagLibrary = state.tagLibrary.filter(t => !newTags.has(t.label) || used.has(t.label));
    document.getElementById('btn-tag-review-undo').classList.add('hidden');
    await Promise.all([saveTagLibrary(), saveMetadata()]);
    renderGrid();
    openTagReview();
}

function closeTagReview() {
    tagUndo = null;
    document.getElementById('btn-tag-review-undo').classList.add('hidden');
    document.getElementById('modal-tag-review').classList.add('hidden');
    if (!document.getElementById('tag-manager-panel').classList.contains('open')) return;
    renderTagManager();
    document.getElementById('btn-open-tag-review').focus();
}

document.addEventListener('DOMContentLoaded', () => {
    const on = (id, type, fn) => document.getElementById(id).addEventListener(type, fn);
    on('btn-open-tag-review', 'click', () => {
        openTagReview();
        document.getElementById('btn-tag-review-close').focus();
    });
    on('btn-tag-review-close', 'click', closeTagReview);
    on('btn-tag-review-apply', 'click', applyTagReview);
    on('btn-tag-review-undo', 'click', undoTagReview);
    on('tag-review-list', 'change', (e) => {
        if (e.target.dataset.group) e.target.closest('details').querySelectorAll('input[data-n]').forEach(b => { b.checked = e.target.checked; });
        updateTagReview();
    });
    on('modal-tag-review', 'keydown', (e) => { if (e.key === 'Escape') closeTagReview(); });
});
