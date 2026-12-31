/**
 * Yarny: shows tag suggestions, for the open pattern and for many patterns at once.
 * The suggestions themselves come from tag-suggest.js. Nothing is tagged without a click.
 */
const SUGGEST_TEXT_PAGES = 30; // enough to know what a file is about, also in books
const SUGGEST_PICTURE_PAGES = 3; // text recognition is slower
const patternTexts = new Map(); // path -> text read this session
let suggestJob = null; // the review in progress

function tagUse() {
    const used = {};
    Object.values(state.metadata.tags).flat().forEach(t => { used[t] = (used[t] || 0) + 1; });
    return used;
}

function suggestionsFor(file, used = tagUse()) {
    return YarnyTags.suggest({ name: file.name, text: patternTexts.get(file.path) }, {
        library: state.tagLibrary.map(t => t.label), used,
        have: state.metadata.tags[file.path] || [], dismissed: state.metadata.dismissedTags[file.path] || []
    });
}

/** Add tags that are not in the tag list yet. Returns the new ones. */
function addToTagLibrary(labels) {
    const added = labels.filter(l => !state.tagLibrary.some(t => t.label === l)).map((label, i) => ({
        id: crypto.randomUUID(), label, isDefault: false,
        color: DEFAULT_TAG_COLORS[(state.tagLibrary.length + i) % DEFAULT_TAG_COLORS.length]
    }));
    if (added.length) {
        state.tagLibrary.push(...added);
        saveTagLibrary();
    }
    return added;
}

// ---- Open pattern ----------------------------------------------------------

function renderTagSuggestions() {
    const box = document.getElementById('viewer-tag-suggestions');
    const file = state.viewer.activeFile;
    const list = file ? suggestionsFor(file) : [];
    box.classList.toggle('hidden', !list.length);
    box.innerHTML = list.length ? '<span>Suggested:</span>' : '';
    list.forEach(({ tag, reason, best }) => {
        const chip = document.createElement('span');
        chip.className = 'suggest-chip';
        chip.innerHTML = `<button title="${escapeHtml(`Add this tag. ${best ? 'Most likely match. ' : ''}Found ${reason}`)}">+ ${escapeHtml(tag)}</button>` +
            `<button class="suggest-dismiss" title="Don't suggest this for this pattern" aria-label="Don't suggest ${escapeHtml(tag)}">×</button>`;
        const [add, dismiss] = chip.querySelectorAll('button');
        add.onclick = () => {
            addToTagLibrary([tag]);
            addTagToFile(file.path, tag);
        };
        dismiss.onclick = () => {
            state.metadata.dismissedTags[file.path] = [...(state.metadata.dismissedTags[file.path] || []), tag];
            saveMetadata();
            renderTagSuggestions();
        };
        box.appendChild(chip);
    });
}

async function pdfText(pdf, isCurrent) {
    let text = '';
    for (let n = 1; n <= Math.min(pdf.numPages, SUGGEST_TEXT_PAGES) && isCurrent(); n++) {
        const content = await (await pdf.getPage(n)).getTextContent();
        text += content.items.map(i => i.str).join(' ') + ' ';
    }
    return text;
}

/** The open pattern's name says nothing: look at its text. */
async function suggestFromText(file) {
    const pdf = state.viewer.pdfDoc;
    if (!pdf || patternTexts.has(file.path) || YarnyTags.nameIsEnough(file.name)) return;
    const isCurrent = () => state.viewer.activeFile === file && state.viewer.pdfDoc === pdf;
    try {
        const text = await pdfText(pdf, isCurrent);
        if (!isCurrent()) return;
        if (text.trim().length < 40) return; // only pictures; the library check reads those
        patternTexts.set(file.path, text);
        renderTagSuggestions();
    } catch (e) {
        if (isCurrent()) console.warn('No tag suggestions from the text:', e);
    }
}

// ---- Many patterns ---------------------------------------------------------

/** Text of a pattern that is not open. Picture-only files use Windows text recognition. */
async function readPatternText(file, isCurrent) {
    const buffer = await window.yarnyAPI.readFileBuffer(file.path);
    if (!buffer) throw new Error('The file could not be read');
    if (file.type !== 'pdf') {
        const img = await createImageBitmap(new Blob([buffer]));
        const scale = Math.min(READ_WIDTH / img.width, 9000 / img.height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        img.close();
        return (await pictureText(canvas, 1)).items.map(i => i.text).join(' ');
    }
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false }).promise;
    try {
        let text = await pdfText(pdf, isCurrent);
        if (text.trim().length < 40) {
            const pages = Array.from({ length: Math.min(pdf.numPages, SUGGEST_PICTURE_PAGES) }, (_, i) => i + 1);
            const read = await Promise.all(pages.map(async n => (await pagePictureText(await pdf.getPage(n))).items.map(i => i.text).join(' ')));
            text = read.join(' ');
        }
        return text;
    } finally {
        pdf.destroy();
    }
}

const countOf = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function suggestButtons({ apply, undo, close }) {
    document.getElementById('btn-suggest-apply').classList.toggle('hidden', !apply);
    document.getElementById('btn-suggest-undo').classList.toggle('hidden', !undo);
    document.getElementById('btn-suggest-close').textContent = close;
}

function openTagReview(files) {
    const job = suggestJob = { files, rows: [], unread: files.filter(f => !isLink(f) && !patternTexts.has(f.path) && !YarnyTags.nameIsEnough(f.name)), undo: null };
    document.getElementById('suggest-progress').classList.add('hidden');
    document.getElementById('modal-suggest').classList.remove('hidden');
    collectSuggestions(job, files);
    showSuggestions(job);
    document.getElementById('btn-suggest-close').focus();
}

function collectSuggestions(job, files) {
    const used = tagUse();
    files.forEach(file => suggestionsFor(file, used).forEach(({ tag, reason, best }) => {
        // Suggestions from the text are less certain, so they start unchecked.
        job.rows.push({ file, tag, reason: best ? `Most likely, ${reason}` : reason, on: !reason.endsWith('in the text') });
    }));
}

function showSuggestions(job, note = '') {
    const withTags = new Set(job.rows.map(r => r.file.path)).size;
    document.getElementById('suggest-info').textContent = (job.rows.length
        ? `Found tags for ${withTags} of ${countOf(job.files.length, 'pattern', 'patterns')}. Uncheck what doesn't fit.`
        : 'No new tags to suggest.') + note;
    renderSuggestGroups(job);
    suggestButtons({ apply: job.rows.length > 0, close: job.rows.length ? 'Cancel' : 'Close' });
    const read = document.getElementById('btn-suggest-read');
    read.classList.toggle('hidden', !job.unread.length);
    read.textContent = `Read ${countOf(job.unread.length, 'pattern', 'patterns')} with unclear names`;
}

/** Optional, because picture-only patterns take a few seconds each. */
async function readUnclearPatterns() {
    const job = suggestJob;
    const isCurrent = () => suggestJob === job && !job.undo;
    const info = document.getElementById('suggest-info');
    const bar = document.getElementById('suggest-progress');
    const files = job.unread;
    const before = job.rows.length;
    let unreadable = 0;
    job.unread = [];
    document.getElementById('btn-suggest-read').classList.add('hidden');
    bar.max = files.length;
    bar.classList.remove('hidden');
    for (const [i, file] of files.entries()) {
        bar.value = i;
        info.textContent = `Reading ${i + 1} of ${files.length}. This can take a few minutes.`;
        try {
            const text = await readPatternText(file, isCurrent);
            if (!isCurrent()) return;
            patternTexts.set(file.path, text);
        } catch (e) {
            if (!isCurrent()) return;
            unreadable++;
            console.warn('Could not read', file.name, e);
        }
    }
    bar.classList.add('hidden');
    collectSuggestions(job, files.filter(f => patternTexts.has(f.path)));
    const found = job.rows.length - before;
    showSuggestions(job, (found ? ` Reading found ${found} more. These start unchecked.` : ' Reading found nothing more.') +
        (unreadable ? ` ${countOf(unreadable, 'pattern', 'patterns')} could not be read.` : ''));
}

function renderSuggestGroups(job) {
    const list = document.getElementById('suggest-list');
    list.innerHTML = '';
    const groups = Map.groupBy(job.rows, r => r.tag);
    [...groups].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).forEach(([tag, rows]) => {
        const group = document.createElement('details');
        group.className = 'suggest-group';
        group.innerHTML = `<summary><input type="checkbox" aria-label="All ${escapeHtml(tag)}">` +
            `<span class="suggest-dot" style="background:${getTagColor(tag)}"></span><strong>${escapeHtml(tag)}</strong><span class="suggest-count"></span></summary>`;
        const all = group.querySelector('input');
        const boxes = [];
        const refresh = () => {
            const on = rows.filter(r => r.on).length;
            all.checked = on === rows.length;
            all.indeterminate = on > 0 && on < rows.length;
            group.querySelector('.suggest-count').textContent = on === rows.length ? `${on}` : `${on} of ${rows.length}`;
            boxes.forEach((box, i) => { box.checked = rows[i].on; });
            updateSuggestApply(job);
        };
        all.onclick = (e) => {
            e.stopPropagation();
            const on = all.checked;
            rows.forEach(r => { r.on = on; });
            refresh();
        };
        group.ontoggle = () => { // rows are added when needed, so large libraries stay fast
            if (!group.open || boxes.length) return;
            rows.forEach(r => {
                const row = document.createElement('label');
                row.className = 'suggest-row';
                row.innerHTML = `<input type="checkbox"><span>${escapeHtml(r.file.name.replace(/\.[^/.]+$/, ''))}</span><small>${escapeHtml(r.reason)}</small>`;
                const box = row.querySelector('input');
                box.onchange = () => { r.on = box.checked; refresh(); };
                boxes.push(box);
                group.appendChild(row);
            });
            refresh();
        };
        list.appendChild(group);
        refresh();
    });
}

function updateSuggestApply(job) {
    const n = job.rows.filter(r => r.on).length;
    const button = document.getElementById('btn-suggest-apply');
    button.textContent = n ? `Add ${countOf(n, 'tag', 'tags')}` : 'Add tags';
    button.disabled = !n;
}

async function applySuggestions() {
    const job = suggestJob;
    const info = document.getElementById('suggest-info');
    const chosen = job?.rows.filter(r => r.on) || [];
    if (!chosen.length) return;
    document.getElementById('btn-suggest-apply').disabled = true;
    const backup = await window.yarnyAPI.safetyBackup('tags');
    if (suggestJob !== job) return;
    if (!backup.success) {
        info.textContent = `Nothing was added, because the backup could not be saved: ${backup.error}`;
        updateSuggestApply(job);
        return;
    }
    const newTags = addToTagLibrary([...new Set(chosen.map(r => r.tag))]);
    const added = chosen.filter(({ file, tag }) => {
        const tags = state.metadata.tags[file.path] ||= [];
        return !tags.includes(tag) && tags.push(tag);
    });
    job.undo = { added, newTags };
    document.getElementById('suggest-progress').classList.add('hidden');
    document.getElementById('btn-suggest-read').classList.add('hidden');
    afterTagReview();
    document.getElementById('suggest-list').innerHTML = '';
    info.textContent = `${countOf(added.length, 'tag', 'tags')} added to ${countOf(new Set(added.map(r => r.file.path)).size, 'pattern', 'patterns')}. Yarny saved a backup first.`;
    suggestButtons({ undo: true, close: 'Done' });
}

function undoSuggestions() {
    if (!suggestJob?.undo) return;
    const { added, newTags } = suggestJob.undo;
    suggestJob.undo = null;
    added.forEach(({ file, tag }) => {
        state.metadata.tags[file.path] = (state.metadata.tags[file.path] || []).filter(t => t !== tag);
    });
    state.tagLibrary = state.tagLibrary.filter(t => !newTags.some(n => n.id === t.id));
    saveTagLibrary();
    afterTagReview();
    document.getElementById('suggest-info').textContent = 'The added tags were removed again.';
    suggestButtons({ close: 'Close' });
}

function afterTagReview() {
    saveMetadata();
    renderSettingsTagList();
    renderBulkTagList();
    if (state.viewer.activeFile) renderViewerTags();
    renderGrid();
}

function closeTagReview() {
    suggestJob = null; // also stops reading
    document.getElementById('modal-suggest').classList.add('hidden');
}

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('btn-suggest-tags').addEventListener('click', () => openTagReview(state.files.slice()));
    document.getElementById('btn-bulk-suggest').addEventListener('click', () => {
        closeBulkTags();
        openTagReview(state.files.filter(f => multiSelectState.selectedPaths.has(f.path)));
    });
    document.getElementById('btn-suggest-apply').addEventListener('click', applySuggestions);
    document.getElementById('btn-suggest-read').addEventListener('click', readUnclearPatterns);
    document.getElementById('btn-suggest-undo').addEventListener('click', undoSuggestions);
    document.getElementById('btn-suggest-close').addEventListener('click', closeTagReview);
    document.getElementById('modal-suggest').addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTagReview(); });
});
