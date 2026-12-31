/**
 * Yarny: the Contents tab for books and magazines, and finding their patterns from the main search.
 * Saved per file in state.metadata.contents[path]:
 *   { v, size, pages, auto: [{ title, page, level }], own: [{ title, page }] }
 * `auto` is made by book-index.js, `own` holds the pages the user added.
 */

const INDEX_VERSION = 1; // raise this to make all lists again
const BIG_FILE = 10 * 1024 * 1024; // only PDFs this large are looked at before they are opened
const HITS_SHOWN = 6;
const contentsJobs = new Map(); // path -> promise while a list is being made
let chosenEntry = null; // the last clicked entry, when several are on one page
let allHitsFor = null; // the search for which every result is shown

/** All entries in reading order. Own pages are placed under the chapter they belong to. */
function contentsOf(path) {
    const saved = state.metadata.contents[path];
    if (!saved) return [];
    const list = (saved.auto || []).map(e => ({ ...e }));
    (saved.own || []).forEach((e) => {
        let at = list.findIndex(x => x.page > e.page);
        if (at < 0) at = list.length;
        list.splice(at, 0, { ...e, own: true, level: list[at]?.level || list[at - 1]?.level || 0 });
    });
    return list;
}

/** The entries above this one: its chapter, and the pattern it is a part of. */
function parentsOf(list, index) {
    const parents = [];
    let level = list[index].level;
    for (let i = index - 1; i >= 0 && level > 0; i--) {
        if (list[i].level < level) { parents.unshift(i); level = list[i].level; }
    }
    return parents;
}

// ---- Making the list ---------------------------------------------------------

async function outlineOf(pdf) {
    const entries = [];
    const add = async (items, level) => {
        for (const item of items || []) {
            let page = null;
            try {
                const dest = typeof item.dest === 'string' ? await pdf.getDestination(item.dest) : item.dest;
                const target = dest?.[0];
                page = Number.isInteger(target) ? target + 1 : target ? await pdf.getPageIndex(target) + 1 : null;
            } catch (e) { /* a broken link, leave it out */ }
            if (page) entries.push({ title: item.title || '', page, level });
            await add(item.items, page ? level + 1 : level);
        }
    };
    await add(await pdf.getOutline(), 0);
    return entries;
}

async function readContents(pdf) {
    const outline = await outlineOf(pdf);
    const long = YarnyBooks.longChapters(outline, pdf.numPages);
    const pages = [];
    for (let n = 1; n <= pdf.numPages; n++) {
        if (outline.length >= 3 && !long.some(c => n >= c.from && n <= c.to)) continue;
        const page = await pdf.getPage(n);
        pages.push(await pageText(page));
    }
    return YarnyBooks.buildIndex({ numPages: pdf.numPages, outline, pages });
}

function needsContents(file) {
    const saved = state.metadata.contents[file.path];
    return file.type === 'pdf' && (saved?.v !== INDEX_VERSION || (!!file.size && saved.size !== file.size));
}

/** Make the list for one file. Single patterns are only noted, unless `always` is set. */
async function makeContents(file, pdf, always = false) {
    const { path } = file;
    await contentsJobs.get(path)?.catch(() => {});
    if (!always && !needsContents(file)) return;
    const job = (async () => {
        // A short e-book can still hold several patterns, its chapters tell.
        const chapters = file.doc === 'epub' && (await pdf.getOutline())?.length > 1;
        const auto = always || chapters || pdf.numPages > BOOK_PAGES ? await readContents(pdf) : [];
        if (!state.files.some(f => f.path === path)) return; // moved or renamed meanwhile
        const own = state.metadata.contents[path]?.own;
        state.metadata.contents[path] = { v: INDEX_VERSION, size: file.size, pages: pdf.numPages, auto, ...(own?.length ? { own } : {}) };
        saveMetadata();
    })();
    contentsJobs.set(path, job);
    try { await job; } finally { if (contentsJobs.get(path) === job) contentsJobs.delete(path); }
}

let indexingBooks = false;
/** Look through e-books and large files once, one at a time, so the main search knows their patterns. */
async function indexBooks() {
    if (indexingBooks) return;
    indexingBooks = true;
    try {
        for (const file of [...state.files]) {
            if (!(file.size > BIG_FILE || file.doc === 'epub') || !needsContents(file)) continue;
            let pdf = null;
            try {
                const data = await window.yarnyAPI.readFileBuffer(file.path);
                if (!data) continue;
                pdf = await pdfjsLib.getDocument({ data, isEvalSupported: false }).promise;
                await makeContents(file, pdf);
                if (state.searchQuery) renderGrid();
            } catch (e) {
                console.warn('No list could be made for', file.name, e);
            } finally {
                pdf?.destroy();
            }
        }
    } finally {
        indexingBooks = false;
    }
}

// ---- Contents tab --------------------------------------------------------------

/** Called when a pattern has opened. Books show their contents unless the counter is in use. */
async function openContents(counterInUse) {
    const file = state.viewer.activeFile;
    const pdf = state.viewer.pdfDoc;
    if (!pdf) return;
    const isCurrent = () => state.viewer.activeFile === file && state.viewer.pdfDoc === pdf;
    try {
        await makeContents(file, pdf);
    } catch (e) {
        if (!isCurrent()) return; // closed meanwhile
        console.warn('No list could be made for', file.name, e);
    }
    if (!isCurrent()) return;
    renderContents();
    const wanted = state.settings.bookContents !== false && isBook() && contentsOf(file.path).length;
    if (wanted && !counterInUse && !state.rowCounter.panel) openSidePanel('contents');
}

/** Remember whether the user wants the list to open by itself. */
function rememberContents(open) {
    if ((state.settings.bookContents !== false) === open) return;
    state.settings.bookContents = open;
    saveSettings();
}

/** Contents only makes sense for PDF files. */
function showContentsControls() {
    const pdf = state.viewer.activeFile?.type === 'pdf';
    document.getElementById('btn-toggle-contents').classList.toggle('hidden', !pdf);
    document.getElementById('side-tab-contents').classList.toggle('hidden', !pdf);
    document.getElementById('contents-find').value = '';
    showAddEntry(false);
    chosenEntry = null;
}

function renderContents() {
    const file = state.viewer.activeFile;
    if (!file || state.rowCounter.panel !== 'contents') return;
    const list = contentsOf(file.path);
    const query = document.getElementById('contents-find').value.trim().toLowerCase();
    const shown = new Set();
    let hits = 0;
    list.forEach((e, i) => {
        if (!e.title.toLowerCase().includes(query)) return;
        hits++;
        shown.add(i);
        if (query) parentsOf(list, i).forEach(p => shown.add(p));
    });

    const box = document.getElementById('contents-list');
    box.innerHTML = '';
    list.forEach((e, i) => {
        if (!shown.has(i)) return;
        const row = document.createElement('div');
        row.className = `contents-row level-${Math.min(e.level, 3)}`;
        row.classList.toggle('chapter', e.level === 0 && list[i + 1]?.level > 0);
        const go = document.createElement('button');
        go.className = 'contents-entry';
        go.dataset.index = i;
        go.dataset.page = e.page;
        go.innerHTML = `<span>${markText(e.title, query)}</span><small>${e.page}</small>`;
        go.onclick = () => {
            chosenEntry = { index: i, page: e.page };
            goToPage(e.page);
        };
        row.appendChild(go);
        if (e.own) {
            const remove = document.createElement('button');
            remove.className = 'row-round-delete';
            remove.textContent = '✕';
            remove.title = 'Remove this page from the list';
            remove.setAttribute('aria-label', `Remove ${e.title} from the list`);
            remove.onclick = () => removeOwnEntry(file.path, e);
            row.appendChild(remove);
        }
        box.appendChild(row);
    });

    const busy = contentsJobs.has(file.path);
    const found = list.some(e => !e.own);
    document.getElementById('contents-find').classList.toggle('hidden', list.length < 8);
    document.getElementById('btn-contents-make').classList.toggle('hidden', busy || found);
    document.getElementById('contents-status').textContent = busy ? 'Making the list...'
        : query && !hits ? 'Nothing in the list matches.'
        : found ? ''
        : isBook() ? 'No list could be made from this file. You can add pages yourself.'
        : 'This looks like a single pattern. If it holds several, Yarny can look for them, or you can add pages yourself.';
    markCurrentEntry();
}

/** Highlight the pattern that the open page belongs to. */
function markCurrentEntry() {
    if (state.rowCounter.panel !== 'contents') return;
    const page = state.viewer.pageNum;
    const entries = [...document.querySelectorAll('.contents-entry')];
    const before = entries.filter(e => Number(e.dataset.page) <= page);
    let current = before[before.length - 1];
    if (current && Number(current.dataset.page) === page) {
        // Several start on this page: take the first, but a pattern rather than its chapter.
        const here = before.filter(e => Number(e.dataset.page) === page);
        current = here.find(e => !e.parentElement.classList.contains('chapter')) || here[0];
        if (chosenEntry?.page === page) current = here.find(e => Number(e.dataset.index) === chosenEntry.index) || current;
    }
    entries.forEach((e) => {
        e.classList.toggle('active', e === current);
        if (e === current) e.setAttribute('aria-current', 'true');
        else e.removeAttribute('aria-current');
    });
    if (!current) return;
    // Scroll only the list. scrollIntoView could also move the panels.
    const box = document.getElementById('contents-list');
    const row = current.getBoundingClientRect(), view = box.getBoundingClientRect();
    if (row.top < view.top || row.bottom > view.bottom) box.scrollTop += row.top - view.top - view.height / 3;
}

function goToPage(page) {
    const pages = state.viewer.pdfDoc?.numPages;
    if (!pages) return;
    state.viewer.pageNum = Math.min(Math.max(1, page), pages);
    renderPdfPage(() => { document.getElementById('viewer-content').scrollTop = 0; });
}

function showAddEntry(open) {
    document.getElementById('contents-add-form').classList.toggle('hidden', !open);
    document.getElementById('btn-contents-add').classList.toggle('hidden', open);
    if (!open) return;
    const title = document.getElementById('contents-add-title');
    title.value = '';
    title.focus();
}

function saveOwnEntry() {
    const input = document.getElementById('contents-add-title');
    const title = input.value.trim();
    const path = state.viewer.activeFile?.path;
    if (!path) return;
    if (!title) { input.focus(); return; }
    const saved = state.metadata.contents[path] ||= {};
    saved.own = [...(saved.own || []), { title, page: state.viewer.pageNum }].sort((a, b) => a.page - b.page);
    chosenEntry = null;
    saveMetadata();
    showAddEntry(false);
    document.getElementById('contents-find').value = '';
    renderContents();
}

function removeOwnEntry(path, entry) {
    const saved = state.metadata.contents[path];
    const at = saved?.own?.findIndex(e => e.title === entry.title && e.page === entry.page) ?? -1;
    if (at < 0) return;
    saved.own.splice(at, 1);
    if (!saved.own.length) delete saved.own;
    chosenEntry = null;
    saveMetadata();
    renderContents();
}

/** For shorter files that hold several patterns. */
async function lookForPatterns() {
    const file = state.viewer.activeFile;
    const pdf = state.viewer.pdfDoc;
    if (!pdf) return;
    const isCurrent = () => state.viewer.pdfDoc === pdf;
    const status = document.getElementById('contents-status');
    const button = document.getElementById('btn-contents-make');
    button.classList.add('hidden');
    status.textContent = 'Looking for patterns...';
    try {
        await makeContents(file, pdf, true);
    } catch (e) {
        if (isCurrent()) console.warn('No list could be made for', file.name, e);
    }
    if (!isCurrent()) return;
    renderContents();
    if (!contentsOf(file.path).some(e => !e.own)) {
        status.textContent = 'No list of patterns was found. You can add pages yourself.';
        button.classList.add('hidden');
    }
}

// ---- Main search ---------------------------------------------------------------

/** Escaped text with the searched part marked. */
function markText(text, query) {
    const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
    if (at < 0) return escapeHtml(text);
    const end = at + query.length;
    return `${escapeHtml(text.slice(0, at))}<mark>${escapeHtml(text.slice(at, end))}</mark>${escapeHtml(text.slice(end))}`;
}

/** Entries of one file that match the search. Parts are left out when their pattern matches too. */
function contentsHits(path, query) {
    const q = query.trim().toLowerCase();
    if (q.length < 2 || !state.metadata.contents[path]) return [];
    const list = contentsOf(path);
    const matches = (i) => list[i].title.toLowerCase().includes(q);
    return list.map((e, i) => ({ ...e, i })).filter(e => matches(e.i))
        .map(e => ({ ...e, parents: parentsOf(list, e.i) }))
        .filter(e => !e.parents.some(matches))
        .map(e => ({ title: e.title, page: e.page, section: e.parents.map(p => list[p].title).join(', ') }));
}

/** "In your books": patterns inside books that match the search, above the other results. */
function renderBookHits(files) {
    const query = state.searchQuery.trim();
    const q = query.toLowerCase();
    // Whole patterns come before entries such as "Dragon Tail" in a chapter of parts.
    const rank = ({ title, section }) => (title.toLowerCase() === q ? 0 : title.toLowerCase().startsWith(q) ? 1 : 2) +
        (/\bparts\b/i.test(section) ? 3 : 0);
    const hits = files.flatMap(file => contentsHits(file.path, query).map(h => ({ ...h, file })))
        .sort((a, b) => rank(a) - rank(b) || byName(a.title, b.title));
    document.getElementById('book-hits').classList.toggle('hidden', !hits.length);
    const box = document.getElementById('book-hits-list');
    box.innerHTML = '';
    const all = allHitsFor === query;
    hits.slice(0, all ? hits.length : HITS_SHOWN).forEach((h) => {
        const button = document.createElement('button');
        button.className = 'book-hit';
        const book = h.file.name.replace(/\.[^/.]+$/, '');
        const place = [`Page ${h.page}`, h.section].filter(Boolean).join(' · ');
        button.title = `${h.title}\n${book}\n${place}`;
        button.innerHTML = `
            <img alt="">${fileCoverHtml(h.file)}
            <span class="continue-text">
                <span class="continue-name">${markText(h.title, query)}</span>
                <span class="continue-place">${escapeHtml(book)}</span>
                <span class="continue-place">${escapeHtml(place)}</span>
            </span>`;
        button.onclick = () => openAtPage(h.file, h.page);
        const img = button.querySelector('img');
        const custom = state.metadata.customThumbnails[h.file.path];
        if (custom) img.src = custom;
        else getCachedThumb(h.file.path).then(src => { if (src) img.src = src; }).catch(() => {});
        box.appendChild(button);
    });
    const more = document.getElementById('btn-book-hits-all');
    more.classList.toggle('hidden', all || hits.length <= HITS_SHOWN);
    more.textContent = `Show all ${hits.length}`;
}

function openAtPage(file, page) {
    if (state.viewer.activeFile) closeViewer();
    Object.assign(progressFor(file.path), { page, x: 0, y: 0 });
    openViewer(file);
}

document.addEventListener('DOMContentLoaded', () => {
    const on = (id, type, fn) => document.getElementById(id).addEventListener(type, fn);
    on('btn-toggle-contents', 'click', () => {
        toggleSidePanel('contents');
        rememberContents(state.rowCounter.panel === 'contents');
    });
    on('side-tab-contents', 'click', () => {
        openSidePanel('contents');
        rememberContents(true);
    });
    on('contents-find', 'input', renderContents);
    on('contents-find', 'keydown', (e) => {
        if (e.key === 'Enter') document.querySelector('.contents-entry:has(mark)')?.click();
    });
    on('btn-contents-make', 'click', lookForPatterns);
    on('btn-contents-add', 'click', () => showAddEntry(true));
    on('btn-contents-save', 'click', saveOwnEntry);
    on('btn-contents-cancel', 'click', () => showAddEntry(false));
    on('contents-add-title', 'keydown', (e) => {
        if (e.key === 'Enter') saveOwnEntry();
        else if (e.key === 'Escape') { e.stopPropagation(); showAddEntry(false); }
    });
    on('btn-book-hits-all', 'click', () => {
        allHitsFor = state.searchQuery.trim();
        renderBookHits(getFilteredFiles());
    });
});
