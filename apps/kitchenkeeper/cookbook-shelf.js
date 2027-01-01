/**
 * KitchenKeeper: several cookbooks. Choosing one, saving its draft, notes that changed in the library, and the questions the cookbook asks.
 * Changes are always kept in the data file, so nothing is lost when the app stops. "Save draft" sets the version that "Discard changes" goes back to.
 */

let savedBook = ''; // the open cookbook as it was when it was opened or saved
let navTab = 'sections';

const allBooks = () => state.metadata.cookbooks;
const bookChanged = () => JSON.stringify(myBook()) !== savedBook;

/** Keep a change, and show that the draft is not saved yet. */
function keepBook() {
    showSaveState();
    return saveMetadata();
}

function showSaveState() {
    const changed = bookChanged();
    bookEl('btn-cookbook-save').disabled = !changed;
    bookEl('btn-cookbook-save').textContent = changed ? 'Save draft' : 'Draft saved';
}

function rememberBook() {
    savedBook = JSON.stringify(myBook());
    showSaveState();
}

function saveDraft() {
    myBook().saved = Date.now();
    rememberBook();
    if (navTab === 'books') renderShelf();
    return saveMetadata();
}

/** Ask before the open cookbook is left. Returns false to stay. */
async function leaveBook() {
    if (!bookChanged()) return true;
    const answer = await askBook({
        title: `Save the changes to \u201c${myBook().title}\u201d?`,
        text: 'Discarding goes back to the last saved draft.',
        choices: [{ value: 'save', label: 'Save draft', main: true }, { value: 'discard', label: 'Discard changes' }, { value: '', label: 'Keep editing' }]
    });
    if (!answer) return false;
    if (answer === 'save') { await saveDraft(); return true; }
    allBooks()[allBooks().indexOf(myBook())] = JSON.parse(savedBook);
    await saveMetadata();
    return true;
}

// ---- Questions ------------------------------------------------------------------------

/**
 * A small window with a few answers. choices: [{ value, label, note, main }], list: one below the other. input: ask for a text, filled: what is in it at first. measures: offer the measures of the cookbook too.
 * Returns the value or the text, and null when it is closed.
 */
function askBook({ title, text = '', choices, list = false, input, filled = '', measures = false }) {
    const box = bookEl('book-dialog');
    if (box.open) return Promise.resolve(null);
    bookEl('book-dialog-title').textContent = title;
    bookEl('book-dialog-text').textContent = text;
    const field = bookEl('book-dialog-input');
    field.classList.toggle('hidden', !input);
    field.value = filled;
    field.placeholder = input || '';
    field.setAttribute('aria-label', input || '');
    bookEl('book-dialog-units').classList.toggle('hidden', !measures);
    const row = bookEl('book-dialog-choices');
    row.innerHTML = '';
    row.classList.toggle('list', list);
    return new Promise((done) => {
        const choose = (value) => {
            if (input && value && !field.value.trim()) { field.focus(); return; }
            box.close();
            done((input && value ? field.value.trim() : value) || null);
        };
        for (const { value, label, note, main } of choices) {
            const button = document.createElement('button');
            button.className = `btn ${main ? 'btn-primary' : 'btn-secondary'}`;
            button.append(Object.assign(document.createElement('span'), { textContent: label }));
            if (note) button.append(Object.assign(document.createElement('small'), { textContent: note }));
            button.onclick = () => choose(value);
            row.appendChild(button);
        }
        field.onkeydown = (e) => { if (e.key === 'Enter') choose('ok'); };
        box.onclose = () => { if (!box.open) done(null); }; // Escape
        box.showModal();
        if (filled) field.select();
        (input ? field : row.querySelector('.btn-primary') || row.firstChild).focus();
    });
}

// ---- The list of cookbooks ----------------------------------------------------------------

/** 'sections' of the open cookbook, or all 'books' */
function showNav(tab) {
    navTab = tab;
    for (const name of ['sections', 'books']) {
        bookEl(`btn-nav-${name}`).classList.toggle('active', name === tab);
        bookEl(`btn-nav-${name}`).setAttribute('aria-pressed', name === tab);
        bookEl(`nav-${name}`).classList.toggle('hidden', name !== tab);
    }
    if (tab === 'books') renderShelf();
}

function renderShelf() {
    const box = bookEl('cookbook-shelf');
    box.innerHTML = '';
    for (const book of allBooks()) {
        const open = book === myBook();
        const row = document.createElement('div');
        row.className = `book-section${open ? ' active' : ''}`;
        const saved = book.saved ? ` \u00b7 saved ${new Date(book.saved).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : '';
        row.innerHTML = `<button class="book-section-name book-of-shelf"><span>${escapeHtml(book.title)}</span><small>${recipeCount(book.recipes.length)}${saved}</small></button>`;
        if (open) row.firstChild.setAttribute('aria-current', 'true');
        row.firstChild.onclick = () => switchBook(book);
        bookTool(row, 'Duplicate', book.title, 'M9 9h11v11H9zM15 9V4H4v11h5', () => duplicateBook(book));
        bookTool(row, 'Delete', book.title, BOOK_BIN, () => deleteBook(book));
        box.appendChild(row);
    }
}

/** Make a cookbook the open one, without a question. */
function useBook(book) {
    state.metadata.cookbookId = book.id;
    shownSection = ALL;
    checkedDrafts.clear();
}

async function switchBook({ id }) { // by id, discarding can replace the open one
    if (id !== myBook().id) {
        if (!await leaveBook()) return;
        useBook(allBooks().find(b => b.id === id));
        showOpenBook();
        saveMetadata();
    }
    showNav('sections');
}

/** Ask for a title and put an empty cookbook on the shelf. Returns it, or null. */
async function makeBook() {
    const title = await askBook({ title: 'New cookbook', input: 'Title of the cookbook', choices: [{ value: 'ok', label: 'Create', main: true }, { value: '', label: 'Cancel' }] });
    if (!title) return null;
    const book = KitchenCookbook.normalizeCookbook({ title, author: myBook().author }, () => crypto.randomUUID());
    allBooks().push(book);
    return book;
}

async function newBook() {
    if (!await leaveBook()) return;
    const book = await makeBook();
    if (book) useBook(book);
    showOpenBook();
    if (book) { await saveMetadata(); showNav('sections'); }
    else renderShelf();
}

/** A copy with its sections, recipes and settings, below the original. The open cookbook stays open. */
async function duplicateBook(book) {
    const title = await askBook({
        title: `Duplicate \u201c${book.title}\u201d`, text: 'The copy is a cookbook of its own. Changes in one do not change the other.', input: 'Title of the copy', filled: `${book.title} (copy)`,
        choices: [{ value: 'ok', label: 'Duplicate', main: true }, { value: '', label: 'Cancel' }]
    });
    if (!title) return;
    const copy = { ...structuredClone(book), id: crypto.randomUUID(), title, saved: Date.now() };
    allBooks().splice(allBooks().indexOf(book) + 1, 0, copy);
    renderShelf();
    await saveMetadata();
}

async function deleteBook(book) {
    if (!confirm(`Delete the cookbook \u201c${book.title}\u201d with its ${recipeCount(book.recipes.length)}? The recipes in your library stay.`)) return;
    const wasOpen = book === myBook();
    allBooks().splice(allBooks().indexOf(book), 1);
    KitchenCookbook.normalizeShelf(state.metadata, () => crypto.randomUUID()); // there is always one
    if (wasOpen) { useBook(myBook()); showOpenBook(); }
    renderShelf();
    await saveMetadata();
}

// ---- Adding to one of several --------------------------------------------------------------

/** Which cookbook a recipe goes to. Only asks when there are several. */
async function chooseBook(title, has = () => false) {
    if (allBooks().length === 1) return myBook();
    const answer = await askBook({
        title, list: true,
        choices: [...allBooks().map(b => ({ value: b.id, label: b.title, note: has(b) ? 'Already in it, open it' : recipeCount(b.recipes.length) })), { value: '-new', label: 'New cookbook\u2026' }]
    });
    return answer === '-new' ? makeBook() : allBooks().find(b => b.id === answer) || null;
}

/** The recipe as it is in another cookbook, with everything that was corrected there. */
function draftFromOther(book, path, want) {
    for (const other of allBooks()) {
        const draft = other !== book && inCookbook(path, want, other);
        if (draft) return { draft: { ...structuredClone(draft), id: crypto.randomUUID(), section: '' }, from: other.title };
    }
    return null;
}

// ---- Notes that changed in the library -------------------------------------------------------

/** The notes in the library, or null when the recipe is not there. */
function notesNow(draft) {
    if (!draftFile(draft)) return null;
    return ownNotes(draft.path, wantOf(draft).entry, draft.page ? [draft.page, draft.to || draft.page] : null);
}

const hasNewNotes = (draft) => {
    const now = notesNow(draft);
    return !!now && draft.noteFrom !== undefined && now !== draft.noteFrom;
};

/** take: add the lines that are not in the cookbook yet. Otherwise the cookbook stays as it is. */
function settleNotes(draft, take) {
    const now = notesNow(draft);
    const mine = draft.note || '';
    if (take && mine === draft.noteFrom) draft.note = now;
    else if (take) draft.note = [mine, ...now.split('\n').filter(t => !mine.split('\n').includes(t))].filter(Boolean).join('\n');
    draft.noteFrom = now;
}

// ---- Guide -------------------------------------------------------------------------------------

function showGuide() {
    if (!bookEl('book-guide').open) bookEl('book-guide').showModal();
}

document.addEventListener('DOMContentLoaded', () => {
    const on = (id, type, fn) => bookEl(id).addEventListener(type, fn);
    on('btn-cookbook-save', 'click', async () => { await saveDraft(); bookStatus('Draft saved.'); });
    on('btn-nav-sections', 'click', () => showNav('sections'));
    on('btn-nav-books', 'click', () => showNav('books'));
    on('btn-book-new', 'click', newBook);
    on('btn-cookbook-help', 'click', showGuide);
    on('btn-guide-close', 'click', () => bookEl('book-guide').close());
    on('book-guide', 'close', () => {
        if (state.settings.cookbookGuideSeen) return;
        state.settings.cookbookGuideSeen = true;
        saveSettings();
    });
    for (const id of ['book-guide', 'book-dialog']) on(id, 'keydown', (e) => e.stopPropagation()); // the recipe behind it would turn its pages
});
