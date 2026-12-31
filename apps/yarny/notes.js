/**
 * Yarny: notes pinned to a spot on a page, and highlights. The PDF file itself is never changed.
 * Saved per pattern in state.metadata.pageNotes[path]: [{ id, page, x, y, w, h, text }]
 *   Positions are fractions of the page. A highlight has w and h, a pin does not. Notes on web pages are in web-marks.js.
 */

const NOTE_DRAG = 6; // pixels: a shorter drag is a click
let openNote = null; // the note in the editor
let noteSaveTimer = null;

const isHighlight = (note) => !!(note.w || note.mark);
const notesOf = (path) => state.metadata.pageNotes[path] || [];
const noteSearchText = (path) => notesOf(path).map(n => n.text).join(' ').toLowerCase();
const isNoteMode = () => document.getElementById('note-layer').classList.contains('adding');

function setNoteMode(on) {
    if (on && web && !canMark()) return;
    if (on) { stopThumbnailSelection(); closeNote(); }
    document.getElementById('note-layer').classList.toggle('adding', on);
    const btn = document.getElementById('btn-add-note');
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', String(on));
    const hint = document.getElementById('note-hint');
    hint.classList.toggle('hidden', !on);
    hint.textContent = web ? 'Click a word or a picture to pin a note, or drag over words to highlight them. Press Esc to stop.'
        : 'Click a spot to pin a note, or drag over a line to highlight it.';
    if (canMark()) askPage(web, `adding(${!!on})`).catch(() => {});
}

function renderNotes() {
    const layer = document.getElementById('note-layer');
    layer.innerHTML = '';
    const path = state.viewer.activeFile?.path;
    if (!path) return;
    if (web) { renderWebNotes(); return; }
    notesOf(path).filter(n => n.page === markerPage()).forEach(note => {
        const el = document.createElement('button');
        el.className = note.w ? 'note-mark' : 'note-pin';
        el.classList.toggle('has-text', !!note.text);
        el.dataset.id = note.id;
        el.style.left = `${note.x * 100}%`;
        el.style.top = `${note.y * 100}%`;
        if (note.w) {
            el.style.width = `${note.w * 100}%`;
            el.style.height = `${note.h * 100}%`;
        } else {
            el.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true"><path d="M6 8h12M6 12h12M6 16h7"/></svg>';
        }
        el.title = note.text || 'Highlight. Click to add a note or delete it.';
        el.setAttribute('aria-label', note.text ? `Note: ${note.text}` : 'Highlight');
        el.onclick = (e) => { e.stopPropagation(); editNote(note); };
        layer.appendChild(el);
    });
    if (openNote && !layer.querySelector(`[data-id="${openNote.id}"]`)) closeNote(); // another page is shown
    else if (openNote) placeEditor();
    renderNoteList();
}

/** All notes of the pattern, in the Project tab. */
function renderNoteList() {
    const path = state.viewer.activeFile?.path;
    const notes = path ? [...notesOf(path)].sort((a, b) => (a.page - b.page || a.y - b.y) || 0) : [];
    document.getElementById('page-notes').classList.toggle('hidden', !notes.length);
    const list = document.getElementById('page-note-list');
    list.innerHTML = '';
    notes.forEach(note => {
        const item = document.createElement('button');
        item.className = 'page-note';
        item.innerHTML = `<span>${escapeHtml(note.text || (note.at?.quote ? `"${note.at.quote.slice(0, 80)}"` : 'Highlight'))}</span>${noteWhere(note)}`;
        item.onclick = () => showNote(note);
        list.appendChild(item);
    });
}

/** The page of a note, or what is wrong with its place. */
function noteWhere(note) {
    const where = web ? (web.missing?.includes(note.id) ? 'Text not found' : note.url ? 'Other page' : '') : state.viewer.pdfDoc ? `Page ${note.page}` : '';
    return where && `<small>${where}</small>`;
}

function showNote(note) {
    if (web) { showWebNote(note); return; }
    const reveal = () => {
        const box = document.getElementById('viewer-content');
        const page = document.getElementById('page-wrap').getBoundingClientRect();
        box.scrollTop += page.top + note.y * page.height - box.getBoundingClientRect().top - box.clientHeight * 0.3;
        box.scrollLeft += page.left + note.x * page.width - box.getBoundingClientRect().left - box.clientWidth * 0.3;
        editNote(note);
    };
    if (!state.viewer.pdfDoc || state.viewer.pageNum === note.page) return reveal();
    state.viewer.pageNum = note.page;
    document.getElementById('page-num-input').value = note.page;
    renderPdfPage(reveal);
}

// ---- Editor ----------------------------------------------------------------

function editNote(note) {
    closeNote();
    if (!notesOf(state.viewer.activeFile?.path).includes(note)) return;
    openNote = note;
    const text = document.getElementById('note-text');
    text.value = note.text || '';
    document.getElementById('note-editor').classList.remove('hidden');
    renderNotes();
    text.focus({ preventScroll: true });
    if (!web) document.getElementById('note-editor').scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/** Below the note, or above it near the end of the page. */
function placeEditor() {
    const editor = document.getElementById('note-editor');
    const wrap = document.getElementById('page-wrap');
    const x = openNote.x * wrap.clientWidth;
    const top = openNote.y * wrap.clientHeight - (openNote.w ? 0 : 13);
    const bottom = top + (openNote.w ? openNote.h * wrap.clientHeight : 26);
    const above = bottom + 8 + editor.offsetHeight > wrap.clientHeight && top - 8 - editor.offsetHeight >= 0;
    editor.style.left = `${clamp(x - 13, 0, Math.max(0, wrap.clientWidth - editor.offsetWidth))}px`;
    editor.style.top = `${above ? top - 8 - editor.offsetHeight : bottom + 8}px`;
}

/** An empty pin says nothing, so it is taken away again. An empty highlight stays. */
function closeNote() {
    const note = openNote;
    if (!note) return;
    openNote = null;
    clearTimeout(noteSaveTimer);
    document.getElementById('note-editor').classList.add('hidden');
    const path = state.viewer.activeFile?.path;
    if (path && !isHighlight(note) && !note.text) dropNote(path, note);
    saveMetadata();
    renderNotes();
}

function dropNote(path, note) {
    const list = notesOf(path);
    const at = list.indexOf(note);
    if (at < 0) return -1;
    list.splice(at, 1);
    if (!list.length) delete state.metadata.pageNotes[path];
    return at;
}

function deleteNote() {
    const path = state.viewer.activeFile?.path;
    const note = openNote;
    if (!path || !note) return;
    openNote = null;
    clearTimeout(noteSaveTimer);
    document.getElementById('note-editor').classList.add('hidden');
    const at = dropNote(path, note);
    if (at >= 0 && (note.text || isHighlight(note))) {
        bookmarkUndos.push({ path, note, at });
        showBookmarkUndo();
    }
    saveMetadata();
    renderNotes();
}

document.addEventListener('DOMContentLoaded', () => {
    const layer = document.getElementById('note-layer');
    const text = document.getElementById('note-text');
    let drag = null;

    const point = (e) => {
        const r = layer.getBoundingClientRect();
        return { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1), r };
    };
    const area = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });

    layer.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || !isNoteMode() || !progressReady) return;
        e.preventDefault();
        const box = document.createElement('div');
        box.className = 'note-mark drawing hidden';
        layer.appendChild(box);
        drag = { start: point(e), x: e.clientX, y: e.clientY, box };
        layer.setPointerCapture(e.pointerId);
    });
    const isDrag = (e) => Math.hypot(e.clientX - drag.x, e.clientY - drag.y) >= NOTE_DRAG;
    layer.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const a = area(drag.start, point(e));
        drag.box.classList.toggle('hidden', !isDrag(e));
        Object.assign(drag.box.style, { left: `${a.x * 100}%`, top: `${a.y * 100}%`, width: `${a.w * 100}%`, height: `${a.h * 100}%` });
    });
    layer.addEventListener('pointerup', (e) => {
        if (!drag) return;
        const { start } = drag;
        const end = point(e);
        const note = { id: crypto.randomUUID(), page: markerPage(), text: '' };
        if (isDrag(e)) {
            const a = area(start, end);
            // A nearly flat stroke along a line still gets a visible height.
            const h = Math.max(a.h, 12 / start.r.height), w = Math.max(a.w, 12 / start.r.width);
            Object.assign(note, { x: Math.min(a.x, 1 - w), y: clamp(a.y - (h - a.h) / 2, 0, 1 - h), w, h });
        } else {
            Object.assign(note, { x: clamp(start.x, 13 / start.r.width, 1 - 13 / start.r.width), y: clamp(start.y, 13 / start.r.height, 1 - 13 / start.r.height) });
        }
        drag.box.remove();
        drag = null;
        (state.metadata.pageNotes[state.viewer.activeFile.path] ||= []).push(note);
        setNoteMode(false);
        saveMetadata();
        editNote(note);
    });
    layer.addEventListener('pointercancel', () => { drag?.box.remove(); drag = null; });

    document.getElementById('btn-add-note').addEventListener('click', () => setNoteMode(!isNoteMode()));
    document.getElementById('btn-note-done').addEventListener('click', closeNote);
    document.getElementById('btn-note-delete').addEventListener('click', deleteNote);
    text.addEventListener('input', () => {
        if (!openNote) return;
        openNote.text = text.value.trim();
        clearTimeout(noteSaveTimer);
        noteSaveTimer = setTimeout(() => { saveMetadata(); renderNoteList(); }, 400);
    });
    text.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' || (e.key === 'Enter' && e.ctrlKey)) { e.stopPropagation(); closeNote(); }
    });
});
