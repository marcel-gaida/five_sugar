/**
 * Yarny: notes, highlights and the line marker on web pages. The page draws them (page-marks.js), and they are saved here:
 *   state.metadata.pageNotes[path]:       [{ id, text, mark, url?, at }]   mark is true for a highlight
 *   state.metadata.progress[path].lines:  { page: { url?, at } }           one line marker for each page
 * url is only there on another page than the link itself, and `at` says which words are meant.
 * What a page answers is checked, because the page could change it.
 */

const LINE_ID = 'line';
const pageKey = (w) => (onLinkPage(w) ? '' : linkKey(currentAddress(w)));
const noteKey = (note) => (note.url ? linkKey(note.url) : '');
const isVideoPage = (w) => !!videoId(currentAddress(w));
const canMark = (w = web) => !!w?.ready && !w.failed && !!w.marking && !isVideoPage(w);
const askPage = (w, code) => runInPage(w, `window.__yarnyMarks.${code}`);

function cleanAt(at) {
    if (!at || typeof at !== 'object') return null;
    const text = (s, max) => (typeof s === 'string' ? s.slice(0, max) : '');
    const nth = Math.round(num(at.nth, 0, 1e4));
    if (at.img) {
        const place = { img: text(at.img, 200), nth, x: num(at.x, 0, 1), y: num(at.y, 0, 1) };
        return at.w ? { ...place, w: num(at.w, 0, 1), h: num(at.h, 0, 1) } : place;
    }
    if (!text(at.quote, 1000).trim()) return null;
    const words = { quote: text(at.quote, 1000), before: text(at.before, 60), after: text(at.after, 60), nth };
    return at.dx === undefined ? words : { ...words, dx: num(at.dx, -5000, 5000), dy: num(at.dy, -200, 200) };
}
const cleanRect = (r) => (r && typeof r === 'object' ? { x: num(r.x, -1e5, 1e5), y: num(r.y, -1e6, 1e6), w: num(r.w, 0, 1e5), h: num(r.h, 0, 1e6) } : null);

/** Called when a page is ready. Listens to it until another page comes. */
async function startWebMarks(w) {
    const job = w.marking = {};
    const mine = () => web === w && w.marking === job;
    w.missing = [];
    w.rect = null;
    try {
        await runInPage(w, `${YarnyPageMarks.source};0`);
        if (!mine()) return;
        renderNotes();
        const id = w.showNote;
        w.showNote = null;
        const note = id && notesOf(w.file.path).find(n => n.id === id);
        if (note) showWebNote(note);
        while (mine()) {
            const event = await askPage(w, 'next()');
            if (mine() && event && typeof event === 'object') onPageEvent(w, event);
        }
    } catch (e) { /* the page is gone, and the next one starts again */ }
}

function onPageEvent(w, event) {
    const path = w.file.path;
    if (event.type === 'open') {
        const note = notesOf(path).find(n => n.id === event.id);
        w.rect = cleanRect(event.rect);
        if (note) editNote(note);
    } else if (event.type === 'rect') {
        if (openNote?.id !== event.id) return;
        w.rect = cleanRect(event.rect);
        placeWebEditor();
    } else if (event.type === 'missing') {
        w.missing = Array.isArray(event.ids) ? event.ids.filter(id => typeof id === 'string') : [];
        renderNoteList();
        renderWebMarkStatus();
    } else if (event.type === 'line') {
        const at = cleanAt(event.at);
        if (at && !at.img) saveWebLine(w, at);
    } else if (event.type === 'new') {
        const at = cleanAt(event.at);
        if (!at || !isNoteMode()) return;
        const note = { id: crypto.randomUUID(), text: '', at };
        if (event.kind === 'mark') note.mark = true;
        if (pageKey(w)) note.url = currentAddress(w);
        (state.metadata.pageNotes[path] ||= []).push(note);
        setNoteMode(false);
        saveMetadata();
        showWebNote(note);
    } else if (event.type === 'nothing') {
        webMarkMessage('There is no text or picture to mark at this spot. Try right on a word.');
    } else if (event.type === 'cancel') setNoteMode(false);
}

/** Show the notes and the marker of this page. The text of a note is never sent to the page. */
function sendWebMarks() {
    const w = web;
    if (!w?.marking || !w.ready || w.failed) return;
    const path = w.file.path, key = pageKey(w);
    const list = isVideoPage(w) ? [] : notesOf(path).filter(n => n.at && noteKey(n) === key).map(n => ({ id: n.id, kind: n.mark ? 'mark' : 'pin', text: !!n.text, at: n.at }));
    const line = state.metadata.progress[path]?.lines?.[key];
    if (line?.at && !isVideoPage(w)) list.push({ id: LINE_ID, kind: 'line', at: line.at });
    const options = { open: openNote?.id || '', mono: document.documentElement.dataset.theme === 'mono' };
    w.missing = w.missing.filter(id => list.some(n => n.id === id));
    askPage(w, `set(${JSON.stringify(list)}, ${JSON.stringify(options)})`).catch(() => {});
}

/** Buttons, marks and messages for the open page. */
function renderWebNotes() {
    const on = canMark();
    document.getElementById('btn-toggle-marker').disabled = !on;
    document.getElementById('btn-add-note').disabled = !on;
    sendWebMarks();
    renderWebLineButton();
    renderWebMarkStatus();
    if (openNote) placeWebEditor();
    renderNoteList();
}

let webMarkTimer = null;
function webMarkMessage(text) {
    clearTimeout(webMarkTimer);
    document.getElementById('web-mark-status').textContent = text;
    document.getElementById('web-mark-status').classList.toggle('hidden', !text);
    if (text) webMarkTimer = setTimeout(renderWebMarkStatus, 5000);
}

/** Tell when a page was changed and a mark has lost its place. */
function renderWebMarkStatus() {
    clearTimeout(webMarkTimer);
    const missing = (canMark() && web.missing) || [];
    const notes = missing.filter(id => id !== LINE_ID).length;
    const text = [
        missing.includes(LINE_ID) && 'The line with your line marker was changed on this page. Click Line marker to place it again.',
        notes && `The text of ${notes === 1 ? 'a note' : `${notes} notes`} is no longer on this page. ${notes === 1 ? 'The note is' : 'The notes are'} still in the Project tab.`
    ].filter(Boolean).join(' ');
    document.getElementById('web-mark-status').textContent = text;
    document.getElementById('web-mark-status').classList.toggle('hidden', !text);
}

// ---- Line marker --------------------------------------------------------------

const webLine = () => (web ? state.metadata.progress[web.file.path]?.lines?.[pageKey(web)] : null);

function renderWebLineButton() {
    const btn = document.getElementById('btn-toggle-marker');
    const on = canMark() && !!webLine() && !web.missing.includes(LINE_ID);
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.title = on ? 'Remove the line marker from this page' : 'Add a line marker to this page';
}

function saveWebLine(w, at) {
    const key = pageKey(w), saved = progressFor(w.file.path);
    (saved.lines ||= {})[key] = key ? { url: currentAddress(w), at } : { at };
    saveMetadata();
}

async function toggleWebLine() {
    const w = web;
    if (!canMark(w)) return;
    const saved = progressFor(w.file.path);
    if (webLine() && !w.missing.includes(LINE_ID)) {
        delete saved.lines[pageKey(w)];
        if (!Object.keys(saved.lines).length) delete saved.lines;
        saveMetadata();
    } else {
        const at = cleanAt(await askPage(w, 'lineHere()').catch(() => null));
        if (web !== w || !canMark(w)) return;
        if (!at) { webMarkMessage('There is no text on this part of the page. Scroll to your row and try again.'); return; }
        w.missing = w.missing.filter(id => id !== LINE_ID);
        saveWebLine(w, at);
    }
    renderWebNotes();
}

// ---- Notes --------------------------------------------------------------------

/** Go to a note, also on another page, and open it. */
async function showWebNote(note) {
    const w = web;
    if (!w) return;
    if (!canMark(w) || noteKey(note) !== pageKey(w)) {
        w.showNote = note.id;
        w.place = null;
        showLink(w, note.url || w.file.url);
        return;
    }
    sendWebMarks();
    const rect = cleanRect(await askPage(w, `reveal(${JSON.stringify(note.id)})`).catch(() => null));
    if (web !== w || !notesOf(w.file.path).includes(note)) return;
    w.rect = rect;
    editNote(note);
}

/** Next to the words, or at the top when they are not on the screen any more. */
function placeWebEditor() {
    const editor = document.getElementById('note-editor');
    const box = document.getElementById('link-view');
    const zoom = state.viewer.zoom, r = web?.rect;
    const high = box.clientHeight - editor.offsetHeight - 8;
    let left = 16, top = 16;
    if (r) {
        const bottom = (r.y + r.h) * zoom + 8, above = r.y * zoom - 8 - editor.offsetHeight;
        left = r.x * zoom;
        top = bottom <= high || above < 8 ? bottom : above;
    }
    editor.style.left = `${clamp(left, 8, Math.max(8, box.clientWidth - editor.offsetWidth - 24))}px`;
    editor.style.top = `${clamp(top, 8, Math.max(8, high))}px`;
}

document.addEventListener('DOMContentLoaded', () => {
    new MutationObserver(sendWebMarks).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    window.addEventListener('resize', () => { if (web && openNote) placeWebEditor(); });
});
