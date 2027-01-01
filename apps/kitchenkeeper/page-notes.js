/**
 * KitchenKeeper: highlights, and notes pinned to a spot. The recipe file itself is never changed.
 * Saved per file in state.metadata.pageNotes[path]:
 *   PDF or picture: { id, page, x, y, w?, h?, text }, in parts of the page. A highlight has w and h, a pin does not.
 *   Saved web page: { id, at: { quote, before, after }, pin?, text }. It belongs to words, so it fits any window width.
 */

const NOTE_DRAG = 6; // pixels: a shorter drag is a click
const NOTE_PIN = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true"><path d="M6 8h12M6 12h12M6 16h7"/></svg>';
const WEB_NOTE_STYLE = 'position:absolute;z-index:2147483000;margin:0;padding:0;border:0;box-sizing:border-box;cursor:pointer;';
let openNote = null;
let noteMode = false;
let noteScroll = ''; // where the page was when the note was opened

const notesOf = (path) => state.metadata.pageNotes[path] || [];
const isPin = (note) => note.at ? !!note.pin : !note.w;
const notePage = () => (state.viewer.pdfDoc ? state.viewer.pageNum : 1);
const shownPage = () => ['pdf-canvas', 'image-view'].map(id => document.getElementById(id)).find(e => !e.classList.contains('hidden'));

/** Where the words are in the text of a page, or -1. The text around them decides when they are there more than once. */
function locateQuote(text, { quote, before = '', after = '' }) {
    if (!quote?.trim()) return -1;
    let best = -1, found = -1;
    for (let i = text.indexOf(quote); i >= 0; i = text.indexOf(quote, i + 1)) {
        let score = 0;
        for (let n = 1; n <= before.length && text[i - n] === before[before.length - n]; n++) score++;
        for (let n = 0; n < after.length && text[i + quote.length + n] === after[n]; n++) score++;
        if (score > best) { best = score; found = i; }
    }
    return found;
}

function setNoteMode(on) {
    noteMode = on;
    if (on) { closeNote(); stopThumbPicker(); showOriginal(); }
    const button = document.getElementById('btn-add-note');
    button.classList.toggle('active', on);
    button.setAttribute('aria-pressed', String(on));
    document.getElementById('note-layer').classList.toggle('adding', on);
    document.getElementById('note-hint').classList.toggle('hidden', !on);
    document.getElementById('note-hint').textContent = state.viewer.activeFile?.type === 'html'
        ? 'Select words to highlight them, or click a word to pin a note there. Esc stops.'
        : 'Drag over a line to highlight it, or click a spot to pin a note there. Esc stops.';
}

function addNote(note) {
    const path = state.viewer.activeFile.path;
    (state.metadata.pageNotes[path] ||= []).push(note);
    setNoteMode(false);
    saveMetadata();
    renderNotes();
    editNote(note);
    updateCardMeta(path);
}

/** Draw the marks of the open page. */
function renderNotes() {
    const file = state.viewer.activeFile;
    const layer = document.getElementById('note-layer');
    layer.querySelectorAll('.note-mark, .note-pin').forEach(e => e.remove());
    const page = shownPage();
    layer.classList.toggle('hidden', !page);
    if (file && page) {
        Object.assign(layer.style, { left: page.offsetLeft + 'px', top: page.offsetTop + 'px', width: page.offsetWidth + 'px', height: page.offsetHeight + 'px' });
        for (const note of notesOf(file.path)) {
            if (note.at || note.page !== notePage()) continue;
            const mark = newMark(document, note);
            Object.assign(mark.style, { left: note.x * 100 + '%', top: note.y * 100 + '%', ...(note.w ? { width: note.w * 100 + '%', height: note.h * 100 + '%' } : {}) });
            layer.appendChild(mark);
        }
    }
    if (file?.type === 'html') renderWebNotes();
    renderNoteList();
}

function newMark(doc, note) {
    const mark = doc.createElement('button');
    mark.className = isPin(note) ? 'note-pin' : `note-mark${note.text ? ' has-text' : ''}`;
    mark.dataset.note = note.id;
    mark.title = note.text || 'Highlight. Click to add a note or delete it.';
    mark.setAttribute('aria-label', note.text ? `Note: ${note.text}` : 'Highlight');
    if (isPin(note)) mark.innerHTML = NOTE_PIN;
    mark.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); editNote(note); });
    return mark;
}

/** All notes of the recipe, in the annotation panel. */
function renderNoteList() {
    const file = state.viewer.activeFile;
    const notes = file ? [...notesOf(file.path)].sort((a, b) => (a.page - b.page || a.y - b.y) || 0) : [];
    document.getElementById('page-notes').classList.toggle('hidden', !notes.length);
    const list = document.getElementById('page-notes-list');
    list.innerHTML = '';
    for (const note of notes) {
        const row = document.createElement('button');
        row.innerHTML = `<span>${escapeHtml(note.text || (note.at ? `\u201c${note.at.quote.trim().slice(0, 80)}\u201d` : 'Highlight'))}</span>${state.viewer.pdfDoc ? `<small>Page ${escapeHtml(note.page)}</small>` : ''}`;
        row.onclick = () => showNote(note);
        list.appendChild(row);
    }
}

async function showNote(note) {
    if (!note.at && note.page !== notePage()) {
        goToPage(note.page);
        await new Promise(r => setTimeout(r, 400));
    }
    showOriginal();
    const mark = findMark(note);
    if (!mark) { alert('The words of this note are not on the page any more.'); return; }
    const box = viewerScroller();
    const top = note.at ? 0 : box.getBoundingClientRect().top;
    box.scrollTop += mark.getBoundingClientRect().top - top - box.clientHeight / 3;
    setTimeout(() => editNote(note), 100);
}

const scrollPlace = () => [document.getElementById('viewer-canvas-container').scrollTop, document.getElementById('html-view').contentDocument?.defaultView?.scrollY || 0].join();
/** Scrolling away closes the note. Hiding the hint line can move the page a little too, before the note opens. */
const closeOnScroll = () => { if (openNote && scrollPlace() !== noteScroll) closeNote(); };
const findMark = (note) => [document, document.getElementById('html-view').contentDocument].map(d => d?.querySelector(`[data-note="${note.id}"]`)).find(Boolean);

// ---- Editor --------------------------------------------------------------------

function editNote(note) {
    closeNote();
    const mark = findMark(note);
    if (!mark) return;
    openNote = note;
    const editor = document.getElementById('note-editor');
    const text = document.getElementById('note-text');
    text.value = note.text || '';
    editor.classList.remove('hidden');
    const area = document.getElementById('viewer-body').getBoundingClientRect();
    const frame = note.at ? document.getElementById('html-view').getBoundingClientRect() : { left: 0, top: 0 };
    const r = mark.getBoundingClientRect();
    const left = frame.left + r.left - area.left, top = frame.top + r.top - area.top, below = top + r.height + 8;
    const fits = below + editor.offsetHeight < area.height;
    editor.style.left = Math.max(8, Math.min(left, area.width - editor.offsetWidth - 8)) + 'px';
    editor.style.top = Math.max(8, fits ? below : top - editor.offsetHeight - 8) + 'px';
    text.focus({ preventScroll: true });
    noteScroll = scrollPlace();
}

/** An empty pin says nothing, so it is removed. An empty highlight stays. */
function closeNote() {
    if (!openNote) return;
    const note = openNote;
    openNote = null;
    document.getElementById('note-editor').classList.add('hidden');
    if (isPin(note) && !note.text) removeNote(note);
    else renderNotes();
}

function removeNote(note) {
    const path = Object.keys(state.metadata.pageNotes).find(p => notesOf(p).includes(note));
    openNote = null;
    document.getElementById('note-editor').classList.add('hidden');
    if (!path) return;
    state.metadata.pageNotes[path] = notesOf(path).filter(n => n !== note);
    if (!state.metadata.pageNotes[path].length) delete state.metadata.pageNotes[path];
    saveMetadata();
    renderNotes();
    updateCardMeta(path);
}

// ---- Saved web pages -------------------------------------------------------------

/** The text of the page, and where each piece of it is. */
function webText(doc) {
    const pieces = [];
    let text = '';
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.parentElement.closest('script, style, noscript, textarea, .kk-notes, .kk-player, .kk-player-note')) continue;
        pieces.push({ node, from: text.length });
        text += node.data;
    }
    return { text, pieces };
}

function offsetOf({ pieces }, node, offset) {
    const piece = pieces.find(p => p.node === node);
    if (piece) return piece.from + offset;
    // The end of a selection can be an element: take the first text after it.
    const range = node.ownerDocument.createRange();
    range.setStart(node, offset);
    const next = pieces.find(p => range.comparePoint(p.node, 0) >= 0);
    return next ? next.from : -1;
}

function boxesOf(doc, page, from, to) {
    const boxes = [];
    for (const { node, from: start } of page.pieces) {
        const a = Math.max(from, start), b = Math.min(to, start + node.length);
        if (a >= b) continue;
        const range = doc.createRange();
        range.setStart(node, a - start);
        range.setEnd(node, b - start);
        boxes.push(...[...range.getClientRects()].filter(r => r.width > 1 && r.height > 1));
    }
    return boxes;
}

function renderWebNotes() {
    const doc = document.getElementById('html-view').contentDocument;
    if (!doc?.body) return;
    doc.querySelector('.kk-notes')?.remove();
    const notes = notesOf(state.viewer.activeFile.path).filter(n => n.at);
    if (!notes.length) return;
    const page = webText(doc);
    const layer = doc.createElement('div');
    layer.className = 'kk-notes';
    layer.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;';
    const { scrollX, scrollY } = doc.defaultView;
    for (const note of notes) {
        const from = locateQuote(page.text, note.at);
        if (from < 0) continue;
        const boxes = boxesOf(doc, page, from, from + note.at.quote.length);
        for (const r of isPin(note) ? boxes.slice(0, 1) : boxes) {
            const mark = newMark(doc, note);
            mark.style.cssText = WEB_NOTE_STYLE + (isPin(note)
                ? `left:${Math.max(2, r.left + scrollX - 28)}px;top:${r.top + scrollY - 3}px;width:26px;height:26px;display:grid;place-items:center;border:1px solid #7a5c00;border-radius:8px 8px 2px 8px;background:#ffe27a;color:#3d2e00;`
                : `left:${r.left + scrollX}px;top:${r.top + scrollY}px;width:${r.width}px;height:${r.height}px;background:#ffd633;mix-blend-mode:multiply;border-radius:2px;${note.text ? 'border-bottom:2px solid #a67c00;' : ''}`);
            layer.appendChild(mark);
        }
    }
    doc.documentElement.appendChild(layer);
}

/** Called when a saved web page has loaded. */
function startWebNotes(iframe) {
    const doc = iframe.contentDocument;
    const view = doc.defaultView;
    doc.addEventListener('mouseup', () => {
        if (!noteMode) return;
        // The selection is complete right after the event.
        setTimeout(() => {
            const page = webText(doc);
            const selection = view.getSelection();
            if (!selection.rangeCount) return;
            const range = selection.getRangeAt(0);
            let from = offsetOf(page, range.startContainer, range.startOffset);
            let to = offsetOf(page, range.endContainer, range.endOffset);
            const pin = selection.isCollapsed;
            if (from < 0) return;
            if (pin) { // the word that was clicked, and what follows, so it is found again
                while (from > 0 && /\S/.test(page.text[from - 1])) from--;
                to = Math.min(page.text.length, from + 40);
            }
            const quote = page.text.slice(from, to);
            selection.removeAllRanges();
            if (!quote.trim()) return;
            const at = { quote, before: page.text.slice(Math.max(0, from - 60), from), after: page.text.slice(to, to + 60) };
            addNote({ id: crypto.randomUUID(), at, ...(pin ? { pin: true } : {}), text: '' });
        });
    });
    doc.addEventListener('mousedown', () => { if (openNote) closeNote(); });
    doc.addEventListener('keydown', (e) => { if (e.key === 'Escape') setNoteMode(false); });
    doc.addEventListener('scroll', closeOnScroll, { passive: true });
    doc.addEventListener('load', () => renderNotes(), true); // pictures push the text down
    view.addEventListener('resize', () => renderNotes());
    setTimeout(() => { if (iframe.contentDocument === doc) renderNotes(); }, 700); // old pages are tidied after 500 ms
    renderNotes();
}

// ---- PDFs and pictures -------------------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {
    const layer = document.getElementById('note-layer');
    const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
    let drag = null;

    const point = (e) => {
        const r = layer.getBoundingClientRect();
        return { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1), r };
    };
    const isDrag = (e) => Math.hypot(e.clientX - drag.x, e.clientY - drag.y) >= NOTE_DRAG;
    /** A nearly flat stroke along a line still gets a visible height. */
    const area = (a, b) => {
        const w = Math.max(Math.abs(a.x - b.x), 12 / a.r.width), h = Math.max(Math.abs(a.y - b.y), 14 / a.r.height);
        return { x: clamp(Math.min(a.x, b.x), 0, 1 - w), y: clamp((a.y + b.y - h) / 2, 0, 1 - h), w, h };
    };
    layer.addEventListener('pointerdown', (e) => {
        if (!noteMode || e.button !== 0) return;
        e.preventDefault();
        const box = document.createElement('div');
        box.className = 'note-mark hidden';
        layer.appendChild(box);
        drag = { start: point(e), x: e.clientX, y: e.clientY, box };
        layer.setPointerCapture(e.pointerId);
    });
    layer.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const a = area(drag.start, point(e));
        drag.box.classList.toggle('hidden', !isDrag(e));
        Object.assign(drag.box.style, { left: a.x * 100 + '%', top: a.y * 100 + '%', width: a.w * 100 + '%', height: a.h * 100 + '%' });
    });
    layer.addEventListener('pointerup', (e) => {
        if (!drag) return;
        const { start, box } = drag;
        const place = isDrag(e) ? area(start, point(e)) : { x: start.x, y: start.y };
        box.remove();
        drag = null;
        addNote({ id: crypto.randomUUID(), page: notePage(), ...place, text: '' });
    });
    layer.addEventListener('pointercancel', () => { drag?.box.remove(); drag = null; });

    const text = document.getElementById('note-text');
    document.getElementById('btn-add-note').addEventListener('click', () => setNoteMode(!noteMode));
    document.getElementById('btn-note-done').addEventListener('click', closeNote);
    document.getElementById('btn-note-delete').addEventListener('click', () => removeNote(openNote));
    text.addEventListener('input', () => {
        if (!openNote) return;
        openNote.text = text.value.trim();
        saveMetadata();
    });
    text.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' || (e.key === 'Enter' && e.ctrlKey)) { e.stopPropagation(); closeNote(); }
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && noteMode) setNoteMode(false); });
    document.getElementById('viewer-canvas-container').addEventListener('scroll', closeOnScroll, { passive: true });
    // The page changes its size with the zoom and the window.
    const sizes = new ResizeObserver(() => { if (state.viewer.activeFile && !openNote) renderNotes(); });
    ['pdf-canvas', 'image-view', 'viewer-canvas-container'].forEach(id => sizes.observe(document.getElementById(id)));
});
