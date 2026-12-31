/**
 * Yarny: named row counters with repeats, reminders and undo.
 * Saved per pattern in state.metadata.counters[path]:
 *   { activeId, items: [{ id, name, count, repeat, reminders: [{ id, row, every, text }] }] }
 */

const WHEEL_UNDO_WINDOW = 800; // one scroll burst is one undo step
const MAX_ROW = 99999;
let counterHistory = [];

const activeCounter = () => {
    const set = state.rowCounter.set;
    return set.items.find(c => c.id === set.activeId) || set.items[0];
};
const newCounter = (name, count = 0) => ({ id: crypto.randomUUID(), name, count, repeat: null, reminders: [] });

/** Where a count falls inside a repeat: row 11 of an 8-row repeat is repeat 2, row 3. */
function repeatPosition(count, repeat) {
    if (!repeat || count < 1) return null;
    return { round: Math.floor((count - 1) / repeat) + 1, row: ((count - 1) % repeat) + 1 };
}
function dueReminders(counter) {
    if (counter.count < 1) return [];
    return counter.reminders.filter(r => (r.every ? counter.count % r.row === 0 : counter.count === r.row));
}

/** Every change goes through here, so every change can be undone. */
function editCounters(change, source = 'edit') {
    const file = state.viewer.activeFile;
    if (!file || !state.rowCounter.set) return;
    const before = JSON.stringify(state.rowCounter.set);
    change(state.rowCounter.set);
    if (JSON.stringify(state.rowCounter.set) === before) return;

    const last = counterHistory[counterHistory.length - 1];
    const now = Date.now();
    if ((source === 'wheel' && last?.source === 'wheel' && now - last.time < WHEEL_UNDO_WINDOW) ||
        (source === 'type' && last?.source === 'type')) { // a typed number is one step, see endTyping
        last.time = now;
    } else {
        counterHistory.push({ before, source, time: now });
        if (counterHistory.length > 200) counterHistory.shift();
    }
    storeCounters(file.path);
    renderCounters();
    renderRowRounds(); // saved rows show the names of their counters
}

function storeCounters(path) {
    state.metadata.counters[path] = state.rowCounter.set;
    delete state.metadata.rowCounts[path]; // the single count is now part of the counters
    saveMetadata();
}

function undoCounter() {
    const last = counterHistory.pop();
    if (!last || !state.viewer.activeFile) return;
    state.rowCounter.set = JSON.parse(last.before);
    storeCounters(state.viewer.activeFile.path);
    renderCounters();
    renderRowRounds();
    if ('round' in last) restoreRound(last.round);
}

function changeRow(delta, source) {
    editCounters(() => {
        const c = activeCounter();
        c.count = Math.max(0, c.count + delta);
    }, source);
}
/** Typing a row in the save form sets the counter: both always show the same number. */
function typeRow(text) {
    const n = parseInt(text, 10);
    if (isNaN(n)) return; // empty while a new number is typed
    editCounters(() => { activeCounter().count = clamp(n, 0, MAX_ROW); }, 'type');
    showRowInput(); // also when the number was corrected and the count stays the same
}
function endTyping() {
    const last = counterHistory[counterHistory.length - 1];
    if (last?.source === 'type') last.source = 'typed';
    showRowInput(true);
}
function showRowInput(done = false) {
    const input = document.getElementById('row-input');
    const count = activeCounter().count;
    if (input.value === '' && document.activeElement === input && !done) return;
    if (parseInt(input.value, 10) !== count || done) input.value = count;
}
const incrementRow = (source) => changeRow(1, source);
const decrementRow = (source) => changeRow(-1, source);

function loadRowState() {
    const path = state.viewer.activeFile?.path;
    if (!path) return;
    counterHistory = [];
    const saved = state.metadata.counters[path];
    if (saved?.items?.length) {
        state.rowCounter.set = saved;
    } else {
        const first = newCounter('Main', state.metadata.rowCounts[path] || 0);
        state.rowCounter.set = { activeId: first.id, items: [first] };
    }
    renderCounters();
    renderRowRounds();
    const inUse = state.rowCounter.set.items.some(c => c.count > 0) ||
        (state.metadata.bookmarks[path] || []).some(b => b.isRowBookmark || b.isStitchBookmark);
    if (inUse) openSidePanel('counter');
    openContents(inUse);
}

// ---- Side panel (Contents, Counter and Project tabs) -----------------------

function openSidePanel(tab) {
    document.getElementById('row-counter-panel').classList.add('open');
    state.rowCounter.panel = tab;
    state.rowCounter.isOpen = tab === 'counter';
    ['contents', 'counter', 'project'].forEach(name => {
        document.getElementById(`side-tab-${name}`).classList.toggle('active', name === tab);
        document.getElementById(`side-tab-${name}`).setAttribute('aria-selected', String(name === tab));
        document.getElementById(`side-body-${name}`).classList.toggle('hidden', name !== tab);
    });
    if (tab === 'contents') renderContents();
    else if (tab === 'counter') { renderCounters(); renderRowRounds(); }
    else { renderProjectPanel(); autoReadMaterials(); }
    updateSideButtons();
}
function closeSidePanel() {
    document.getElementById('row-counter-panel').classList.remove('open');
    state.rowCounter.panel = null;
    state.rowCounter.isOpen = false;
    updateSideButtons();
}
function toggleSidePanel(tab) {
    if (state.rowCounter.panel === tab) closeSidePanel();
    else openSidePanel(tab);
}
function updateSideButtons() {
    document.getElementById('btn-toggle-contents').classList.toggle('active', state.rowCounter.panel === 'contents');
    document.getElementById('btn-toggle-row').classList.toggle('active', state.rowCounter.panel === 'counter');
    document.getElementById('btn-toggle-project').classList.toggle('active', state.rowCounter.panel === 'project');
    showRound(); // a reminder is shown in one place only
}

// ---- Rendering -------------------------------------------------------------

function renderCounters() {
    const set = state.rowCounter.set;
    if (!set) return;
    const counter = activeCounter();

    const tabs = document.getElementById('counter-tabs');
    tabs.innerHTML = '';
    set.items.forEach(c => {
        const chip = document.createElement('button');
        chip.className = 'choice-chip';
        chip.classList.toggle('active', c.id === counter.id);
        chip.setAttribute('aria-pressed', String(c.id === counter.id));
        chip.textContent = `${c.name} · ${c.count}`;
        chip.title = c.name;
        chip.onclick = () => {
            set.activeId = c.id;
            storeCounters(state.viewer.activeFile.path);
            renderCounters();
        };
        tabs.appendChild(chip);
    });
    const add = document.createElement('button');
    add.className = 'choice-chip choice-chip-add';
    add.textContent = '+ Add';
    add.title = 'Add a counter';
    add.onclick = () => {
        editCounters(s => {
            let n = s.items.length + 1;
            while (s.items.some(c => c.name === `Part ${n}`)) n++;
            const c = newCounter(`Part ${n}`);
            s.items.push(c);
            s.activeId = c.id;
        });
        document.getElementById('counter-options').open = true;
        document.getElementById('counter-name').select();
    };
    tabs.appendChild(add);

    const value = document.getElementById('row-count-value');
    const previous = value.textContent;
    value.textContent = counter.count;
    showRowInput();
    if (previous !== String(counter.count)) {
        value.classList.remove('bump');
        void value.offsetWidth;
        value.classList.add('bump');
        setTimeout(() => value.classList.remove('bump'), 120);
    }
    const pos = repeatPosition(counter.count, counter.repeat);
    document.getElementById('row-repeat').textContent = pos
        ? `Repeat ${pos.round}, row ${pos.row} of ${counter.repeat}`
        : (counter.repeat ? `Repeats every ${counter.repeat} rows` : '');

    const due = dueReminders(counter);
    const banner = document.getElementById('row-reminder');
    banner.textContent = due.map(r => r.text).join('\n');
    banner.classList.toggle('hidden', !due.length);

    showRound();

    document.getElementById('btn-row-undo').disabled = !counterHistory.length;
    document.getElementById('btn-row-reset').disabled = counter.count === 0;
    document.getElementById('btn-counter-delete').disabled = set.items.length < 2;
    const name = document.getElementById('counter-name');
    const repeat = document.getElementById('counter-repeat');
    if (document.activeElement !== name) name.value = counter.name;
    if (document.activeElement !== repeat) repeat.value = counter.repeat || '';
    document.getElementById('scroll-counts').checked = !!state.settings.scrollCounts;

    const list = document.getElementById('reminder-list');
    list.innerHTML = '';
    [...counter.reminders].sort((a, b) => a.row - b.row).forEach(r => {
        const item = document.createElement('div');
        item.className = 'reminder-item';
        const text = document.createElement('span');
        text.textContent = `${r.every ? 'Every' : 'Row'} ${r.row}${r.every ? ' rows' : ''}: ${r.text}`;
        const del = document.createElement('button');
        del.className = 'row-round-delete';
        del.textContent = '✕';
        del.title = 'Delete reminder';
        del.setAttribute('aria-label', 'Delete reminder');
        del.onclick = () => editCounters(() => {
            const c = activeCounter();
            c.reminders = c.reminders.filter(x => x.id !== r.id);
        });
        item.append(text, del);
        list.appendChild(item);
    });
}

function addReminder() {
    const rowEl = document.getElementById('reminder-row');
    const textEl = document.getElementById('reminder-text');
    const row = parseInt(rowEl.value, 10);
    const text = textEl.value.trim();
    if (!(row >= 1)) { rowEl.focus(); return; }
    if (!text) { textEl.focus(); return; }
    const every = document.getElementById('reminder-kind').value === 'every';
    editCounters(() => activeCounter().reminders.push({ id: crypto.randomUUID(), row, every, text }));
    rowEl.value = '';
    textEl.value = '';
    rowEl.focus();
}

// ---- Bookmarks that also hold a row count ----------------------------------

/** The row a bookmark was saved at. Up to 1.15.1 a round could be typed while the counter stayed at 0. */
function savedRow(b) {
    return (b.rowCount ?? b.stitchCount) || b.roundNum || (b.rowCount ?? b.stitchCount ?? null);
}

/** Go to a bookmark's place, and put its counter back to the saved row. */
function applyBookmark(b) {
    if (isLink(state.viewer.activeFile)) {
        goToPlace(b.posData);
    } else if (b.posData?.page && state.viewer.activeFile?.type === 'pdf') {
        state.viewer.pageNum = Math.min(b.posData.page, state.viewer.pdfDoc?.numPages || b.posData.page);
        renderPdfPage();
    } else if (b.posData?.scroll !== undefined) {
        document.getElementById('viewer-content').scrollTop = b.posData.scroll;
    }
    const count = savedRow(b);
    const isRow = b.isRowBookmark || b.isStitchBookmark;
    if (count == null || (!isRow && !count)) return; // a plain bookmark must not reset the counter
    editCounters(set => {
        const target = b.counterId ? set.items.find(c => c.id === b.counterId) : set.items[0];
        if (!target) return; // its counter was deleted
        target.count = count;
        set.activeId = target.id;
    });
    openSidePanel('counter');
}

/** The current place in the pattern, for a new bookmark. A web page has to be asked, so wait for it. */
function bookmarkPosition(now = false) {
    if (isLink(state.viewer.activeFile)) return linkBookmarkPosition(now);
    if (state.viewer.activeFile.type === 'pdf') {
        const page = state.viewer.pageNum;
        return { posData: { page }, posDesc: `Pg ${page}`, pos: page };
    }
    const scroll = document.getElementById('viewer-content').scrollTop;
    return { posData: { scroll }, posDesc: `Scroll ${Math.round(scroll)}px`, pos: Math.round(scroll) };
}

/** The order of the pattern. In a link, the saved page comes first, then the other pages one after the other. */
function sortBookmarks(list) {
    const pages = [undefined, ...new Set(list.map(b => b.posData?.url).filter(Boolean))];
    const page = b => pages.indexOf(b.posData?.url || undefined);
    return list.sort((a, b) => page(a) - page(b) || (a.pos ?? 0) - (b.pos ?? 0) || (a.roundNum || 0) - (b.roundNum || 0));
}

function refreshBookmarkViews(path) {
    saveMetadata();
    renderBookmarks();
    updateCardMeta(path);
    renderSidebarBookmarks();
    renderRowRounds();
    renderContinue();
}

// ---- Delete a bookmark or a note, with Undo ---------------------------------

const UNDO_TIME = 15000;
const bookmarkUndos = []; // deleted bookmarks and notes, and patterns marked as finished, latest last
let undoTimer = null;

function removeBookmark(path, bookmark) {
    const list = state.metadata.bookmarks[path] || [];
    const at = list.indexOf(bookmark);
    if (at < 0) return;
    list.splice(at, 1);
    bookmarkUndos.push({ path, bookmark, at });
    refreshBookmarkViews(path);
    showBookmarkUndo();
}

/** Brings back what was deleted last. Earlier ones can be brought back after it. */
function undoBookmark() {
    const last = bookmarkUndos.pop();
    if (!last) return;
    if (last.finished) {
        setStatus(last.path, last.status);
        showBookmarkUndo(`"${last.finished}" is not finished anymore.`);
        return;
    }
    if (last.note) {
        (state.metadata.pageNotes[last.path] ||= []).splice(last.at, 0, last.note);
        saveMetadata();
        renderNotes();
        showBookmarkUndo('The note is back.');
        return;
    }
    (state.metadata.bookmarks[last.path] ||= []).splice(last.at, 0, last.bookmark);
    refreshBookmarkViews(last.path);
    showBookmarkUndo(`"${last.bookmark.label}" is back.`);
}

function showBookmarkUndo(undone = '') {
    const last = bookmarkUndos[bookmarkUndos.length - 1];
    document.getElementById('undo-text').textContent =
        [undone, last && (last.finished ? `"${last.finished}" is finished.` : last.note ? 'The note was deleted.' : `Bookmark "${last.bookmark.label}" was deleted.`)].filter(Boolean).join(' ');
    document.getElementById('btn-undo-bookmark').classList.toggle('hidden', !last);
    document.getElementById('undo-message').classList.remove('hidden');
    startUndoTimer(last ? UNDO_TIME : 4000);
}

function startUndoTimer(time = UNDO_TIME) {
    clearTimeout(undoTimer);
    undoTimer = setTimeout(hideBookmarkUndo, time);
}

function hideBookmarkUndo() {
    clearTimeout(undoTimer);
    bookmarkUndos.length = 0;
    document.getElementById('undo-message').classList.add('hidden');
}

let savingRound = false; // pressing Enter twice must not save twice

async function saveRowRound() {
    if (!state.viewer.activeFile || savingRound) return;
    const path = state.viewer.activeFile.path;
    const noteInput = document.getElementById('row-note-input');
    endTyping();
    const { id: counterId, count } = activeCounter(); // the counter may go on while the page is asked
    const roundNum = count || null;
    const note = noteInput.value.trim();
    if (roundNum === null && !note) { // nothing to save yet
        document.getElementById('row-input').select();
        return;
    }
    savingRound = true;
    const position = await bookmarkPosition(true);
    savingRound = false;
    if (state.viewer.activeFile?.path !== path) return;

    const label = roundNum === null ? note : `Round ${roundNum}${note ? `: ${note}` : ''}`;
    // Saving the same round and note of the same counter again replaces the earlier one.
    const others = (state.metadata.bookmarks[path] || []).filter(b => !(
        roundNum !== null && (b.isRowBookmark || b.isStitchBookmark) && b.roundNum === roundNum && b.label === label &&
        (b.counterId || state.rowCounter.set.items[0].id) === counterId
    ));
    state.metadata.bookmarks[path] = sortBookmarks([...others, {
        id: crypto.randomUUID(), label, ...position,
        rowCount: count, counterId, roundNum, isRowBookmark: true
    }]);

    storeCounters(path); // keeps the counter id the bookmark points to
    refreshBookmarkViews(path);
    noteInput.value = '';
}

function renderRowRounds() {
    const list = document.getElementById('row-rounds-list');
    list.innerHTML = '';
    const path = state.viewer.activeFile?.path;
    if (!path) return;
    const items = state.rowCounter.set?.items || [];

    (state.metadata.bookmarks[path] || []).filter(b => b.isRowBookmark || b.isStitchBookmark).forEach(b => {
        const item = document.createElement('div');
        item.className = 'row-round-item';
        const counterName = items.length > 1 ? items.find(c => c.id === b.counterId)?.name : '';
        const meta = [
            counterName, `Row ${savedRow(b) ?? 0}`,
            b.posData?.page ? `page ${b.posData.page}` : isLink(state.viewer.activeFile) ? bookmarkPlace(b) : ''
        ].filter(Boolean).join(' · ');
        item.innerHTML = `
            <div class="row-round-item-text">
                <span class="row-round-label">${escapeHtml(b.label)}</span>
                <span class="row-round-meta">${escapeHtml(meta)}</span>
            </div>
            <button class="row-round-delete" title="Delete" aria-label="Delete saved row">✕</button>
        `;
        item.addEventListener('click', () => applyBookmark(b));
        item.querySelector('.row-round-delete').addEventListener('click', (e) => {
            e.stopPropagation();
            removeBookmark(path, b);
        });
        list.appendChild(item);
    });
}

// ---- Controls --------------------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {
    const on = (id, event, fn) => document.getElementById(id).addEventListener(event, fn);
    const isTyping = (e) => ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName);

    on('btn-toggle-row', 'click', () => toggleSidePanel('counter'));
    on('btn-toggle-project', 'click', () => toggleSidePanel('project'));
    on('side-tab-counter', 'click', () => openSidePanel('counter'));
    on('side-tab-project', 'click', () => openSidePanel('project'));
    on('btn-close-row', 'click', () => {
        if (state.rowCounter.panel === 'contents') rememberContents(false);
        closeSidePanel();
    });

    on('btn-row-inc', 'click', () => incrementRow());
    on('btn-row-dec', 'click', () => decrementRow());
    on('btn-row-undo', 'click', undoCounter);
    on('btn-row-reset', 'click', () => editCounters(() => { activeCounter().count = 0; }));

    on('counter-name', 'change', (e) => {
        const name = e.target.value.trim();
        if (name) editCounters(() => { activeCounter().name = name; });
        else e.target.value = activeCounter().name;
    });
    on('counter-repeat', 'change', (e) => {
        const n = parseInt(e.target.value, 10);
        editCounters(() => { activeCounter().repeat = n >= 2 ? n : null; });
        e.target.value = activeCounter().repeat || '';
    });
    ['counter-name', 'counter-repeat'].forEach(id => on(id, 'keydown', (e) => {
        if (e.key === 'Enter') e.target.blur();
    }));
    on('btn-counter-delete', 'click', () => editCounters(set => {
        if (set.items.length < 2) return;
        const i = set.items.findIndex(c => c.id === activeCounter().id);
        set.items.splice(i, 1);
        set.activeId = set.items[Math.max(0, i - 1)].id;
    }));
    on('scroll-counts', 'change', (e) => {
        state.settings.scrollCounts = e.target.checked;
        saveSettings();
    });
    on('btn-add-reminder', 'click', addReminder);
    on('reminder-text', 'keydown', (e) => { if (e.key === 'Enter') addReminder(); });
    on('row-input', 'input', (e) => typeRow(e.target.value));
    on('row-input', 'blur', () => { if (state.rowCounter.set) endTyping(); });
    on('btn-row-save', 'click', saveRowRound);
    ['row-input', 'row-note-input'].forEach(id => on(id, 'keydown', (e) => {
        if (e.key === 'Enter') saveRowRound();
    }));

    document.addEventListener('keydown', (e) => {
        if (!state.rowCounter.isOpen || isTyping(e)) return;
        if (e.key === 'ArrowUp') { e.preventDefault(); incrementRow(); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); decrementRow(); }
        else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
            e.preventDefault();
            undoCounter();
        }
    });

    const message = document.getElementById('undo-message');
    document.getElementById('btn-undo-bookmark').addEventListener('click', undoBookmark);
    document.getElementById('btn-undo-close').addEventListener('click', hideBookmarkUndo);
    message.addEventListener('mouseenter', () => clearTimeout(undoTimer)); // no hurry while pointing at it
    message.addEventListener('mouseleave', () => startUndoTimer());

    // The wheel always counts over the big number, and over the pattern only when turned on.
    document.addEventListener('wheel', (e) => {
        if (!state.rowCounter.isOpen || e.deltaY === 0) return;
        const overNumber = e.target.closest('.row-display-area');
        const overPattern = state.settings.scrollCounts && e.target.closest('#viewer-content');
        if (!overNumber && !overPattern) return;
        e.preventDefault();
        if (e.deltaY < 0) incrementRow('wheel');
        else decrementRow('wheel');
    }, { passive: false });
});
