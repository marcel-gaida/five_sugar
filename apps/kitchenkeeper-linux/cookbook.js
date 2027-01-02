/**
 * KitchenKeeper: the personal cookbook: its sections, their recipes, the preview, and saving it as a PDF or an e-book.
 * The order and the texts are handled in cookbook-text.js, one recipe is edited in cookbook-editor.js.
 */

const bookEl = (id) => document.getElementById(id);
const myBook = () => state.metadata.cookbooks.find(b => b.id === state.metadata.cookbookId);
const BOOK_BIN = 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13';
const ALL = 'all', NONE = ''; // what is shown, besides the id of a section
let shownSection = ALL;
const checkedDrafts = new Set();
let lastChecked = null;
let draggedDrafts = [];
let draggedSection = -1;

const sectionById = (id) => myBook().sections.find(s => s.id === id) || null;
const draftById = (id) => myBook().recipes.find(r => r.id === id);
const shownDrafts = () => (shownSection === ALL ? KitchenCookbook.inBookOrder(myBook()) : KitchenCookbook.recipesIn(myBook(), sectionById(shownSection)));

function bookStatus(text) {
    bookEl('cookbook-status').textContent = text;
}

let draftFromRecipe = null; // the draft that was opened from the recipe behind the cookbook

function openCookbook() {
    draftFromRecipe = null;
    bookEl('cookbook-view').classList.remove('hidden');
    showOpenBook();
    showNav('sections');
    if (!state.settings.cookbookGuideSeen) showGuide();
}

/** Show the open cookbook as it is now. What changes from here on can be discarded. */
function showOpenBook() {
    if (shownSection !== ALL && shownSection !== NONE && !isExtra(shownSection) && !sectionById(shownSection)) shownSection = ALL;
    for (const draft of myBook().recipes) if (draft.noteFrom === undefined) draft.noteFrom = notesNow(draft) ?? undefined;
    rememberBook();
    bookEl('cookbook-title').value = myBook().title;
    bookEl('cookbook-author').value = myBook().author;
    showBookPart('list');
    bookStatus('');
    renderCookbook();
}

async function closeCookbook() {
    if (!await leaveBook()) return;
    hideCookbook();
    bookEl('btn-cookbook').focus();
}

function hideCookbook() {
    closeDraft();
    closePreview();
    bookEl('cookbook-view').classList.add('hidden');
    renderCookbookButtons();
    renderCookbookMarks();
}

/** "Save and close": from the editor straight back to the recipe it was opened from. */
async function saveAndClose() {
    saveDraft();
    hideCookbook();
    bookEl('btn-add-to-cookbook').focus();
    await saveMetadata();
}

/** 'list', 'edit' or 'preview' */
function showBookPart(part) {
    bookEl('cookbook-list').classList.toggle('hidden', part !== 'list');
    bookEl('cookbook-editor').classList.toggle('hidden', part !== 'edit');
    bookEl('cookbook-preview').classList.toggle('hidden', part !== 'preview');
    bookEl('cookbook-tools').classList.toggle('hidden', part !== 'list');
    bookEl('btn-cookbook-margins').setAttribute('aria-pressed', myBook().frame !== false);
    bookEl('btn-cookbook-back').classList.toggle('hidden', part === 'list');
    bookEl('btn-cookbook-close').classList.toggle('hidden', part !== 'list');
    bookEl('btn-cookbook-recipe').classList.toggle('hidden', part !== 'edit' || editedDraft !== draftFromRecipe);
    for (const id of ['preview-units', 'preview-size']) bookEl(id).classList.toggle('hidden', part !== 'preview');
    showBookChoices();
}

function changeBook() {
    bookStatus('');
    keepBook();
    renderCookbook();
}

// ---- Sections ----------------------------------------------------------------------

function renderCookbook() {
    for (const id of [...checkedDrafts]) if (!draftById(id)) checkedDrafts.delete(id);
    renderSections();
    renderExtraNav();
    renderExtra();
    renderDrafts();
    const empty = !myBook().recipes.length;
    for (const id of ['btn-cookbook-preview', 'btn-cookbook-export']) bookEl(id).disabled = empty;
}

function renderSections() {
    const box = bookEl('cookbook-sections');
    const hadFocus = box.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    box.innerHTML = '';
    const row = (id, name, count, section) => {
        const div = document.createElement('div');
        div.className = `book-section${id === shownSection ? ' active' : ''}`;
        div.innerHTML = `<button class="book-section-name" data-id="${escapeHtml(id)}"><span>${escapeHtml(name)}</span><small>${count}</small></button>`;
        const main = div.firstChild;
        if (id === shownSection) main.setAttribute('aria-current', 'true');
        main.onclick = () => { shownSection = id; lastChecked = null; renderCookbook(); };
        if (id !== ALL) acceptDrafts(div, () => placeDrafts(draggedDrafts, section));
        if (section) {
            const index = myBook().sections.indexOf(section);
            main.title = 'Drag to change the order, or press Alt and an arrow key';
            div.draggable = true;
            div.ondragstart = (e) => { draggedSection = index; e.dataTransfer.effectAllowed = 'move'; };
            div.ondragend = () => { draggedSection = -1; };
            main.onkeydown = (e) => {
                if (!e.altKey || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
                e.preventDefault();
                if (KitchenCookbook.moveItem(myBook().sections, index, index + (e.key === 'ArrowUp' ? -1 : 1))) changeBook();
            };
            bookTool(div, 'Rename', name, 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', () => nameSection(div, section));
            bookTool(div, 'Delete', name, BOOK_BIN, () => deleteSection(section));
        }
        box.appendChild(div);
    };
    const count = (section) => KitchenCookbook.recipesIn(myBook(), section).length;
    row(ALL, 'All recipes', myBook().recipes.length);
    myBook().sections.forEach(s => row(s.id, s.name, count(s), s));
    row(NONE, 'No section', count(null), null);
    if (hadFocus !== null) [...box.querySelectorAll('.book-section-name')].find(b => b.dataset.id === hadFocus)?.focus();
}

/** A small symbol at the end of a row. */
function bookTool(row, label, name, path, action) {
    const button = document.createElement('button');
    button.className = 'book-tool';
    button.title = label;
    button.setAttribute('aria-label', `${label} ${name}`);
    button.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
    button.onclick = action;
    row.appendChild(button);
}

/** Type the name right in the list. section: null for a new one. then(section) runs once it exists. */
function nameSection(row, section, then) {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'book-section-input';
    input.maxLength = 60;
    input.value = section?.name || '';
    input.placeholder = 'Name of the section';
    input.setAttribute('aria-label', 'Name of the section');
    row.draggable = false;
    row.replaceChildren(input);
    let done = false;
    const finish = (save) => {
        if (done) return;
        done = true;
        const name = input.value.trim();
        if (save && name && section) section.name = name;
        else if (save && name) {
            section = { id: crypto.randomUUID(), name, sort: 'name' };
            myBook().sections.push(section);
            if (!then) shownSection = section.id;
        }
        then?.(save && name ? section : null);
        if (save && name) changeBook();
        else renderCookbook();
    };
    input.onkeydown = (e) => {
        if (e.key === 'Enter') finish(true);
        else if (e.key === 'Escape') { e.stopPropagation(); finish(false); }
    };
    input.onblur = () => finish(true);
    input.focus();
    input.select();
}

function newSection(then) {
    showNav('sections');
    const row = document.createElement('div');
    row.className = 'book-section';
    bookEl('cookbook-sections').insertBefore(row, bookEl('cookbook-sections').lastChild);
    nameSection(row, null, then);
}

function deleteSection(section) {
    const count = KitchenCookbook.recipesIn(myBook(), section).length;
    if (count && !confirm(`Delete the section \u201c${section.name}\u201d? Its ${recipeCount(count)} will be moved to \u201cNo section\u201d.`)) return;
    KitchenCookbook.recipesIn(myBook(), section).forEach((r) => { r.section = ''; });
    myBook().sections.splice(myBook().sections.indexOf(section), 1);
    if (shownSection === section.id) shownSection = ALL;
    changeBook();
}

/** Recipes or a section can be dropped here. */
function acceptDrafts(div, drop) {
    const wanted = () => draggedDrafts.length || (draggedSection >= 0 && div.draggable);
    div.ondragover = (e) => { if (wanted()) { e.preventDefault(); div.classList.add('drop'); } };
    div.ondragleave = () => div.classList.remove('drop');
    div.ondrop = (e) => {
        e.preventDefault();
        div.classList.remove('drop');
        if (draggedDrafts.length) { drop(); return; }
        const to = myBook().sections.findIndex(s => s.id === div.firstChild.dataset.id);
        if (KitchenCookbook.moveItem(myBook().sections, draggedSection, to)) changeBook();
    };
}

function placeDrafts(ids, section, before, own) {
    KitchenCookbook.placeRecipes(myBook(), ids, section, before, own);
    draggedDrafts = [];
    changeBook();
}

// ---- Recipes ------------------------------------------------------------------------

function renderDrafts() {
    const section = sectionById(shownSection);
    const list = shownDrafts();
    const box = bookEl('cookbook-recipes');
    const focused = box.contains(document.activeElement) ? document.activeElement.closest('.book-recipe')?.dataset.id : null;
    bookEl('cookbook-shown').textContent = section?.name || (shownSection === ALL ? 'All recipes' : 'No section');
    bookEl('cookbook-sort').classList.toggle('hidden', !section);
    if (section) for (const kind of ['name', 'own']) {
        const on = (section.sort === 'own') === (kind === 'own');
        bookEl(`btn-book-sort-${kind}`).classList.toggle('active', on);
        bookEl(`btn-book-sort-${kind}`).setAttribute('aria-pressed', on);
    }
    box.innerHTML = '';
    for (const draft of list) box.appendChild(draftRow(draft, section, list));
    if (!list.length) {
        const text = document.createElement('p');
        text.className = 'book-empty';
        text.textContent = !myBook().recipes.length
            ? 'Your cookbook is empty. Select recipes in your library and choose \u201cAdd to cookbook\u201d, or open a recipe and add it from there. In a book, choose the recipe in its contents first.'
            : 'No recipes here yet. Go to \u201cAll recipes\u201d and choose this section next to the name of a recipe, or drag recipes onto this section in the list on the left.';
        box.appendChild(text);
    }
    if (focused) box.querySelector(`[data-id="${focused}"] .book-recipe-name`)?.focus();
    renderChecked();
}

function draftRow(draft, section, list) {
    const row = document.createElement('div');
    row.className = 'book-recipe';
    row.dataset.id = draft.id;
    row.draggable = true;
    const place = KitchenCookbook.sectionOf(myBook(), draft);
    const source = [...new Set([draft.author, draft.site || KitchenCookbook.hostOf(draft.link)])].filter(Boolean).join(', ');
    const problems = KitchenCookbook.problemsOf(draft).join(', ');
    row.innerHTML = `
        <input type="checkbox" aria-label="Select ${escapeHtml(draft.title)}">
        <svg class="book-grip" viewBox="0 0 10 16" width="10" height="16" fill="currentColor" aria-hidden="true"><circle cx="2" cy="3" r="1.3"/><circle cx="8" cy="3" r="1.3"/><circle cx="2" cy="8" r="1.3"/><circle cx="8" cy="8" r="1.3"/><circle cx="2" cy="13" r="1.3"/><circle cx="8" cy="13" r="1.3"/></svg>
        <div class="book-recipe-text">
            <div><button class="book-recipe-name">${escapeHtml(draft.title)}</button><label class="book-chip${place ? '' : ' none'}" title="Choose the section"><select aria-label="Section of ${escapeHtml(draft.title)}">${sectionOptions(place?.id || '-none')}</select></label></div>
            ${source ? `<small>${escapeHtml(source)}</small>` : ''}
        </div>
        ${hasNewNotes(draft) ? '<span class="book-news" title="You changed your notes in the library. Open the recipe to add them.">New notes</span>' : ''}
        ${problems ? `<span class="book-problem">${escapeHtml(problems)}</span>` : ''}`;
    const box = row.querySelector('input'), name = row.querySelector('.book-recipe-name');
    box.checked = checkedDrafts.has(draft.id);
    box.onclick = (e) => {
        const from = list.findIndex(r => r.id === lastChecked), to = list.indexOf(draft);
        const range = e.shiftKey && from >= 0 ? list.slice(Math.min(from, to), Math.max(from, to) + 1) : [draft];
        range.forEach(r => (box.checked ? checkedDrafts.add(r.id) : checkedDrafts.delete(r.id)));
        lastChecked = draft.id;
        renderChecked();
    };
    row.querySelector('select').onchange = (e) => moveDrafts([draft.id], e.target.value);
    name.title = section ? 'Open. Drag to change the order, or press Alt and an arrow key.' : 'Open';
    name.onclick = () => openDraft(draft);
    name.onkeydown = (e) => {
        if (!section || !e.altKey || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
        e.preventDefault();
        const at = list.indexOf(draft);
        if (e.key === 'ArrowUp' ? at === 0 : at === list.length - 1) return;
        placeDrafts([draft.id], section, list[e.key === 'ArrowUp' ? at - 1 : at + 2]?.id, true);
    };
    row.ondragstart = (e) => {
        draggedDrafts = checkedDrafts.has(draft.id) ? [...checkedDrafts] : [draft.id];
        e.dataTransfer.effectAllowed = 'move';
        row.classList.add('dragging');
        // Not right away, a drag ends when the page changes under it.
        setTimeout(() => { showNav('sections'); bookEl('nav-sections').classList.add('waiting'); });
    };
    row.ondragend = () => { draggedDrafts = []; row.classList.remove('dragging'); setTimeout(() => bookEl('nav-sections').classList.remove('waiting')); };
    if (section) {
        const below = (e) => e.clientY > row.getBoundingClientRect().top + row.offsetHeight / 2;
        const clear = () => row.classList.remove('drop-above', 'drop-below');
        row.ondragover = (e) => {
            if (!draggedDrafts.length) return;
            e.preventDefault();
            clear();
            row.classList.add(below(e) ? 'drop-below' : 'drop-above');
        };
        row.ondragleave = clear;
        row.ondrop = (e) => {
            e.preventDefault();
            const ids = draggedDrafts;
            // The next one that is not moved itself
            const before = list.slice(list.indexOf(draft) + (below(e) ? 1 : 0)).find(r => !ids.includes(r.id));
            if (ids.length) placeDrafts(ids, section, before?.id, true);
        };
    }
    return row;
}

const sectionOptions = (chosen) => [...myBook().sections.map(s => [s.id, s.name]), ['-none', 'No section'], ['-new', 'New section\u2026']]
    .map(([id, name]) => `<option value="${escapeHtml(id)}"${id === chosen ? ' selected' : ''}>${escapeHtml(name)}</option>`).join('');

/** Everything that depends on the ticked recipes. */
function renderChecked() {
    const list = shownDrafts();
    for (const row of document.querySelectorAll('.book-recipe')) {
        row.querySelector('input').checked = checkedDrafts.has(row.dataset.id);
        row.classList.toggle('checked', checkedDrafts.has(row.dataset.id));
    }
    const all = bookEl('cookbook-check-all');
    const count = list.filter(r => checkedDrafts.has(r.id)).length;
    all.checked = !!count && count === list.length;
    all.indeterminate = !!count && count < list.length;
    all.disabled = !list.length;
    bookEl('cookbook-count').textContent = checkedDrafts.size ? `${checkedDrafts.size} selected` : recipeCount(list.length);
    const select = bookEl('cookbook-assign');
    select.innerHTML = `<option value="">Move to section\u2026</option>${sectionOptions()}`;
    for (const id of ['cookbook-assign', 'btn-cookbook-remove']) bookEl(id).classList.toggle('hidden', !checkedDrafts.size);
    bookEl('cookbook-hint').classList.toggle('hidden', !!checkedDrafts.size || !list.length);
}

/** value: a section, '-none' or '-new' */
function moveDrafts(ids, value) {
    if (!value || !ids.length) return;
    const put = (section) => {
        if (section === undefined) return;
        KitchenCookbook.placeRecipes(myBook(), ids, section);
        checkedDrafts.clear();
    };
    if (value === '-new') { renderDrafts(); newSection(section => put(section || undefined)); return; }
    put(value === '-none' ? null : sectionById(value));
    changeBook();
}

function removeChecked() {
    if (!confirm(`Take ${recipeCount(checkedDrafts.size)} out of \u201c${myBook().title}\u201d? The original files stay. Changes made for the cookbook are lost.`)) return;
    myBook().recipes = myBook().recipes.filter(r => !checkedDrafts.has(r.id));
    checkedDrafts.clear();
    changeBook();
}

// ---- Adding ----------------------------------------------------------------------------

const inCookbook = (path, want = {}, book = myBook()) => book.recipes.find(r => r.path === path && (r.entry || '') === (want.entry?.title || '') && (r.page || 0) === (want.entry?.page || want.page || 0));

/** What "Add to cookbook" means for the open recipe: a recipe of a book, one page of it, or the whole file. */
function wantedNow() {
    const file = state.viewer.activeFile;
    const pdf = state.viewer.pdfDoc;
    if (!file || !pdf || !(pdf.numPages > BOOK_PAGES || contentsOf(file.path).length > 1)) return {};
    return contentsOpen && shownEntry?.path === file.path ? { entry: shownEntry.entry } : { page: state.viewer.pageNum };
}

/** The buttons next to an open recipe. */
function renderCookbookButtons() {
    const file = state.viewer.activeFile;
    if (!file) return;
    const label = (id, want, add) => {
        const there = allBooks().some(b => inCookbook(file.path, want, b));
        bookEl(id).lastElementChild.textContent = there ? 'In cookbook' : add;
        bookEl(id).classList.toggle('active', there);
    };
    label('btn-add-to-cookbook', wantedNow(), 'Cookbook');
    if (shownEntry?.path === file.path) label('btn-entry-cookbook', { entry: shownEntry.entry }, 'Add to my cookbook');
    renderLayoutSwitch();
}

/** Add the open recipe and show it. One that is already there is only opened. */
async function addOpenRecipe(want, button) {
    const file = state.viewer.activeFile;
    if (!file || button.disabled) return;
    const book = await chooseBook('Add to which cookbook?', b => inCookbook(file.path, want, b));
    if (!book || state.viewer.activeFile !== file) return;
    let draft = inCookbook(file.path, want, book);
    const other = draft ? null : draftFromOther(book, file.path, want);
    if (other) {
        draft = other.draft;
        book.recipes.push(draft);
        saveMetadata();
    } else if (!draft) {
        const label = button.lastElementChild;
        const was = label.textContent;
        button.disabled = true;
        label.textContent = 'Reading\u2026';
        try {
            const { found } = await readForCookbook(file, want);
            draft = newDraft(file, want, found);
            book.recipes.push(draft);
            saveMetadata();
        } catch (e) {
            console.error('Adding to the cookbook failed:', e);
            alert('This recipe could not be added. ' + e.message);
        } finally {
            button.disabled = false;
            label.textContent = was;
        }
        renderCookbookButtons();
        if (!draft || state.viewer.activeFile !== file) return;
    }
    if (book !== myBook()) useBook(book);
    openCookbook();
    draftFromRecipe = draft;
    openDraft(draft);
    if (other) bookStatus(`Copied from \u201c${other.from}\u201d with your changes there. \u201cStart over\u201d reads the original instead.`);
}

/** Add all recipes that are selected in the library, then show them ready to be put into a section. */
async function addSelected() {
    const button = bookEl('btn-bulk-cookbook');
    const files = [...state.selection].map(path => state.files.find(f => f.path === path)).filter(Boolean);
    if (!files.length || button.disabled) return;
    const target = await chooseBook(`Add ${recipeCount(files.length)} to which cookbook?`);
    if (!target) return;
    const books = [], failed = [], added = [], copied = new Set();
    let known = 0;
    button.disabled = true;
    for (const [i, file] of files.entries()) {
        button.textContent = `Reading ${i + 1} of ${files.length}`;
        if (inCookbook(file.path, {}, target)) { known++; continue; }
        const other = draftFromOther(target, file.path, {});
        if (other) { target.recipes.push(other.draft); added.push(other.draft.id); copied.add(other.from); continue; }
        try {
            const { found, book } = await readForCookbook(file);
            if (book) { books.push(recipeName(file)); continue; }
            const draft = newDraft(file, {}, found);
            target.recipes.push(draft);
            added.push(draft.id);
        } catch (e) {
            console.error('Adding to the cookbook failed:', file.name, e);
            failed.push(recipeName(file));
        }
    }
    button.disabled = false;
    button.textContent = 'Add to cookbook';
    if (added.length) await saveMetadata();
    state.selection.clear();
    renderGrid();
    useBook(target);
    added.forEach(id => checkedDrafts.add(id));
    shownSection = added.length ? NONE : ALL;
    openCookbook();
    bookStatus([
        added.length ? `${recipeCount(added.length)} added. Choose a section for ${added.length === 1 ? 'it' : 'them'}.` : '',
        known ? `${recipeCount(known)} already in this cookbook.` : '',
        copied.size ? `Recipes that were in \u201c${[...copied].join('\u201d, \u201c')}\u201d were copied with your changes there.` : '',
        books.length ? `Not added, because it is a whole book: ${books.join(', ')}. Open it, go to a recipe and choose \u201cCookbook\u201d.` : '',
        failed.length ? `Could not be read: ${failed.join(', ')}.` : ''
    ].filter(Boolean).join(' '));
}

// ---- Preview and saving --------------------------------------------------------------------

let previewPdf = null;
let previewWatch = null;
let bookBusy = false;

/** Draw a page of a PDF. width in pixels of the screen. */
async function drawPdfPage(pdf, number, canvas, width, intent = 'display') {
    const page = await pdf.getPage(number);
    const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvasContext: canvas.getContext('2d'), viewport, intent }).promise;
}

/** The finished book, with US or metric measures added when that was chosen. */
function finishedBook() {
    const book = KitchenCookbook.bookParts(myBook());
    const parts = book.parts.map(p => ({ ...p, recipes: p.recipes.map(finishedRecipe) }));
    return { ...book, parts };
}

/** Choices for the whole cookbook. units: '' as written, 'us' or 'metric' to add these. size: '' for US Letter, 'a4' or '6x9'. */
const BOOK_CHOICES = [['units', 'bookUnits', '[data-book-units]'], ['size', 'bookSize', '[data-book-size]']];

function showBookChoices() {
    for (const [key, name, buttons] of BOOK_CHOICES) for (const button of document.querySelectorAll(buttons)) {
        const on = button.dataset[name] === (myBook()[key] || '');
        button.classList.toggle('active', on);
        button.setAttribute('aria-pressed', String(on));
    }
}

async function chooseForBook(key, value, button) {
    if (bookBusy || value === (myBook()[key] || '')) return;
    if (value) myBook()[key] = value;
    else delete myBook()[key];
    keepBook();
    showBookChoices();
    await remakePreview(button);
}

/** Make the pages again after a change, and stay at the same place. Does nothing when they are not shown. */
async function remakePreview(button) {
    const preview = bookEl('cookbook-preview');
    if (preview.classList.contains('hidden')) return false;
    const place = preview.scrollTop;
    await whileBusy(button, 'Making the pages\u2026', showPreview);
    preview.scrollTop = place;
    button.focus();
    return true;
}

async function makeBookPdf() {
    const res = await window.kvAPI.cookbookPdf(finishedBook());
    if (!res.success) throw new Error(res.error);
    return res.data;
}

/** Run something that takes a moment, one at a time. */
async function whileBusy(button, text, work) {
    if (bookBusy) return;
    bookBusy = true;
    const was = button.textContent;
    button.textContent = text;
    bookStatus('');
    try {
        await work();
    } catch (e) {
        console.error('Making the cookbook failed:', e);
        bookStatus(`The cookbook could not be made. ${e.message}`);
    } finally {
        bookBusy = false;
        button.textContent = was;
    }
}

function closePreview() {
    previewWatch?.disconnect();
    closePdfFile(previewPdf);
    previewPdf = previewWatch = null;
    bookEl('cookbook-preview').innerHTML = '';
}

/** The finished pages, exactly as they are saved. */
async function showPreview() {
    const pdf = await openPdf(await makeBookPdf());
    if (bookEl('cookbook-view').classList.contains('hidden')) { closePdfFile(pdf); return; }
    closePreview();
    previewPdf = pdf;
    showBookPart('preview');
    const box = bookEl('cookbook-preview');
    const { width, height } = (await pdf.getPage(1)).getViewport({ scale: 1 });
    if (previewPdf !== pdf) return;
    // Pages are drawn when they come into view.
    previewWatch = new IntersectionObserver((seen) => {
        for (const { isIntersecting, target } of seen) {
            if (!isIntersecting) continue;
            previewWatch.unobserve(target);
            drawPdfPage(pdf, Number(target.dataset.page), target, target.clientWidth * devicePixelRatio).catch(() => {});
        }
    }, { root: box, rootMargin: '600px' });
    for (let n = 1; n <= pdf.numPages; n++) {
        const canvas = document.createElement('canvas');
        canvas.dataset.page = n;
        canvas.style.aspectRatio = `${width} / ${height}`;
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', `Page ${n} of ${pdf.numPages}`);
        box.appendChild(canvas);
        previewWatch.observe(canvas);
    }
    bookEl('btn-cookbook-back').focus();
}

/** Turn the thin line around the pages on or off, for the whole book. A page on the screen is made again. */
async function toggleMargins() {
    if (bookBusy) return;
    const button = bookEl('btn-cookbook-margins');
    const on = myBook().frame === false;
    if (on) delete myBook().frame;
    else myBook().frame = false;
    button.setAttribute('aria-pressed', on);
    keepBook();
    if (await remakePreview(button)) return;
    if (!bookEl('cookbook-editor').classList.contains('hidden')) {
        if (!bookEl('draft-layout').classList.contains('hidden')) drawLayout();
    } else if (shownSection === '-dedication') drawDedication();
}

/** Every recipe needs an author or a source, then the kind of file is chosen. */
async function exportBook() {
    const missing = KitchenCookbook.inBookOrder(myBook()).filter(r => !KitchenCookbook.hasSource(r));
    if (missing.length) {
        const names = missing.slice(0, 10).map(r => `\u2022 ${r.title}`).join('\n') + (missing.length > 10 ? `\n\u2022 and ${missing.length - 10} more` : '');
        const answer = await askBook({
            title: missing.length > 1 ? 'Who are these recipes from?' : 'Who is this recipe from?',
            text: `${names}\n\nEach recipe needs an author or a source before the cookbook can be exported. For a recipe of your own, enter your name as the author.`,
            choices: [{ value: 'open', label: missing.length > 1 ? 'Open the first one' : 'Open the recipe', main: true }, { value: '', label: 'Cancel' }]
        });
        if (answer) { openDraft(missing[0]); bookEl('draft-author').focus(); }
        return;
    }
    if (!await tablesAreChecked()) return;
    const kind = await askBook({
        title: 'Export cookbook', list: true, measures: true,
        choices: [{ value: 'pdf', label: 'PDF', note: 'To print, or to read on a screen' }, { value: 'epub', label: 'EPUB', note: 'For e-readers and phones' }]
    });
    if (kind && await askForCoffee(`Save as ${kind.toUpperCase()}`, 'Your cookbook is ready to be saved.')) await whileBusy(bookEl('btn-cookbook-export'), 'Making the book\u2026', () => saveBook(kind));
}

/** Before something is saved or printed: KitchenKeeper is free, and a coffee is welcome. True to go on. label: what the button does. */
async function askForCoffee(label, ready) {
    const save = { value: 'save', label, main: true };
    const answer = await askBook({
        title: 'Enjoying KitchenKeeper?',
        text: 'Everything in KitchenKeeper is free. If you enjoy it, please consider buying me a coffee.',
        choices: [save, { value: 'coffee', label: 'Buy me a coffee' }]
    });
    if (answer !== 'coffee') return answer === 'save';
    window.kvAPI.openExternal('https://buymeacoffee.com/gaidamarcel');
    // The page opens in the browser, so the work waits here until the user is back.
    return await askBook({ title: 'Thank you', text: `The page has opened in your browser. ${ready}`, choices: [save] }) === 'save';
}

async function saveBook(kind) {
    const data = await makeBookPdf();
    let cover = null;
    if (kind === 'epub') {
        const pdf = await openPdf(data);
        try {
            const canvas = document.createElement('canvas');
            await drawPdfPage(pdf, 1, canvas, 1200);
            const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.92));
            cover = new Uint8Array(await blob.arrayBuffer());
        } finally { closePdfFile(pdf); }
    }
    const res = await window.kvAPI.saveCookbook(kind, finishedBook(), kind === 'epub' ? cover : data);
    if (res.canceled) return;
    bookStatus(res.success ? `Saved as ${res.path}` : `The file could not be saved. It may be open in another program. ${res.error}`);
}

/** Back to the list, from a recipe or the preview. */
function backToBook() {
    const id = editedDraft?.id;
    closeDraft();
    closePreview();
    showBookPart('list');
    renderCookbook();
    (document.querySelector(`.book-recipe[data-id="${id}"] .book-recipe-name`) || bookEl('btn-cookbook-preview')).focus();
}

document.addEventListener('DOMContentLoaded', () => {
    const on = (id, type, fn) => bookEl(id).addEventListener(type, fn);
    on('btn-cookbook', 'click', openCookbook);
    on('btn-bulk-cookbook', 'click', addSelected);
    on('btn-add-to-cookbook', 'click', (e) => addOpenRecipe(wantedNow(), e.currentTarget));
    on('btn-entry-cookbook', 'click', (e) => addOpenRecipe({ entry: shownEntry.entry }, e.currentTarget));
    on('btn-cookbook-close', 'click', closeCookbook);
    on('btn-cookbook-back', 'click', backToBook);
    on('btn-cookbook-recipe', 'click', saveAndClose);
    for (const [key, name, buttons] of BOOK_CHOICES) for (const button of document.querySelectorAll(buttons)) button.addEventListener('click', () => chooseForBook(key, button.dataset[name], button));
    on('cookbook-title', 'change', (e) => { myBook().title = e.target.value.trim() || 'My Cookbook'; e.target.value = myBook().title; keepBook(); });
    on('cookbook-author', 'change', (e) => { myBook().author = e.target.value.trim(); keepBook(); });
    on('btn-section-new', 'click', () => newSection());
    on('cookbook-check-all', 'change', (e) => {
        shownDrafts().forEach(r => (e.target.checked ? checkedDrafts.add(r.id) : checkedDrafts.delete(r.id)));
        renderChecked();
    });
    on('cookbook-assign', 'change', (e) => moveDrafts([...checkedDrafts], e.target.value));
    on('btn-cookbook-remove', 'click', removeChecked);
    on('btn-book-sort-name', 'click', () => { KitchenCookbook.sortSection(myBook(), sectionById(shownSection), 'name'); changeBook(); });
    on('btn-book-sort-own', 'click', () => { KitchenCookbook.sortSection(myBook(), sectionById(shownSection), 'own'); changeBook(); });
    on('btn-cookbook-preview', 'click', (e) => whileBusy(e.currentTarget, 'Making the pages\u2026', showPreview));
    on('btn-cookbook-export', 'click', exportBook);
    on('btn-cookbook-margins', 'click', toggleMargins);
    on('cookbook-view', 'keydown', (e) => {
        e.stopPropagation(); // the recipe behind it would turn its pages
        if (e.key !== 'Escape' || e.target.tagName === 'SELECT') return;
        e.preventDefault(); // the same key would close the question again
        if (bookEl('cookbook-list').classList.contains('hidden')) backToBook();
        else closeCookbook();
    });
});
