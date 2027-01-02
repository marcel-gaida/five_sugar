/**
 * KitchenKeeper: an open recipe in the layout of the cookbook or as a table, in place of the original.
 * Both lie over the original, which stays open with its place, notes and tags. The choice is kept with the recipe:
 * draft.showLayout (true or 'table') in a cookbook, state.metadata.cooking[path].view for one that was written here.
 */

const LAYOUT_ZOOM = 1; // as wide as the panel, smaller is hard to read
let layoutShown = null; // { key, id, pdf } of the recipe that is shown in the cookbook layout
let layoutZoom = LAYOUT_ZOOM;
let layoutPassed = ''; // the id of a recipe that shows the original for now, because something there is needed

/** The recipe of a cookbook that belongs to what is open, first from the cookbook that is open. */
function layoutDraft() {
    const file = state.viewer.activeFile;
    if (!file) return null;
    const want = wantedNow();
    const books = [myBook(), ...allBooks().filter(b => b !== myBook())];
    const inside = (r) => r.path === file.path && r.page <= want.page && want.page <= (r.to || r.page);
    return books.map(b => inCookbook(file.path, want, b)).find(Boolean)
        || (want.page && books.flatMap(b => b.recipes).find(inside)) || null; // a later page of the recipe
}

/** How much of a file is in the cookbooks: all of it (whole), or some recipes of a book (part, their number). */
function cookbookUse(path) {
    const books = allBooks().filter(b => b.recipes.some(r => r.path === path));
    const mine = books.flatMap(b => b.recipes).filter(r => r.path === path);
    const part = new Set(mine.filter(r => r.page).map(r => `${r.page} ${r.entry || ''}`)).size;
    const whole = mine.some(r => !r.page);
    const where = books.map(b => `\u201c${b.title}\u201d`).join(', ');
    return { whole, part, text: whole ? `In your cookbook ${where}` : `${part} ${part === 1 ? 'recipe' : 'recipes'} of this book in your cookbook ${where}` };
}

/** The marks on the cards, after recipes were added to a cookbook or taken out. */
function renderCookbookMarks() {
    for (const card of document.querySelectorAll('.file-card[data-path]')) {
        const box = card.querySelector('.card-badges');
        if (box) box.innerHTML = cardBadges(card.dataset.path);
    }
}

const LAYOUT_TITLES = { original: 'Show the original recipe', cookbook: 'Show the recipe in the layout of your cookbook', table: 'Show the whole recipe as one table, to read or print' };
const LAYOUT_NAMES = { cookbook: 'the cookbook version of this recipe', table: 'this recipe as a table' };
const notPrepared = (name) => `To view ${LAYOUT_NAMES[name]}, please prepare it for your cookbook first, with the \u201cCookbook\u201d button below the recipe.`;

/** Show the switch and the right one of the three. What the recipe is not prepared for is greyed out. Called whenever another recipe or page is open. */
function renderLayoutSwitch() {
    const source = tableRecipe();
    const draft = source && !source.path ? source.recipe : null;
    const chosen = !source || layoutPassed === (source.path || draft.id) ? '' : draft ? draft.showLayout : cookingOf(source.path).view;
    const view = chosen === 'table' ? 'table' : chosen === true && draft ? 'cookbook' : 'original';
    document.getElementById('recipe-layout').classList.toggle('hidden', !state.viewer.activeFile);
    document.getElementById('btn-print-cookbook-page').classList.toggle('hidden', !draft);
    for (const name of ['original', 'cookbook', 'table']) {
        const button = document.getElementById(`btn-layout-${name}`);
        button.classList.toggle('active', name === view);
        button.setAttribute('aria-pressed', name === view);
        const ready = name === 'original' || (name === 'cookbook' ? !!draft : !!source);
        button.setAttribute('aria-disabled', String(!ready)); // still clickable, to say what is missing
        button.title = ready ? LAYOUT_TITLES[name] : notPrepared(name);
    }
    if (view !== 'cookbook') closeLayout();
    if (view !== 'table') undockTable();
    renderScale(source, view);
    if (view === 'cookbook') openLayout(scaledRecipe(source));
    if (view === 'table') dockTable({ ...source, factor: factorOf(source), units: unitsOf(source).to });
}

/** view: false for the original, true for the layout of the cookbook, or 'table'. */
function chooseLayout(view) {
    const source = tableRecipe();
    if (!source) return;
    layoutPassed = '';
    if (source.path) editCooking(source.path, { view });
    else if (view) source.recipe.showLayout = view;
    else delete source.recipe.showLayout;
    saveMetadata();
    renderLayoutSwitch();
}

/** A click on one of the views. One that is greyed out says what to do, and offers it. */
async function pickLayout(name) {
    if (document.getElementById(`btn-layout-${name}`).getAttribute('aria-disabled') !== 'true') {
        chooseLayout(name === 'table' ? 'table' : name === 'cookbook');
        return;
    }
    const file = state.viewer.activeFile;
    const answer = await askBook({
        title: 'Not prepared yet', text: notPrepared(name),
        choices: [{ value: 'add', label: 'Prepare it now', main: true }, { value: '', label: 'Cancel' }]
    });
    if (answer && file && state.viewer.activeFile === file) addOpenRecipe(wantedNow(), document.getElementById('btn-add-to-cookbook'));
}

/** For notes, bookmarks and thumbnails, which are places in the original. The choice for the recipe stays. */
function showOriginal() {
    if (!layoutShown && !tableNow?.docked) return;
    layoutPassed = layoutShown ? layoutShown.id : tableNow.path || tableNow.recipe.id;
    renderLayoutSwitch();
}

/** The original is covered by another view, or to be seen again. */
function coverOriginal(on) {
    if (on) { closeNote(); setNoteMode(false); stopThumbPicker(); closeVideo(); }
    document.getElementById('viewer-panel').classList.toggle('in-layout', on);
    document.getElementById('viewer-canvas-container').inert = on;
}

function showZoom(zoom) {
    document.getElementById('btn-zoom-reset').textContent = Math.round(zoom * 100) + '%';
}

async function openLayout(draft) {
    const box = document.getElementById('layout-view');
    const size = bookOfDraft(draft)?.size;
    const key = JSON.stringify([draft, size]);
    if (layoutShown?.key === key) return;
    if (!layoutShown) coverOriginal(true);
    if (layoutShown?.id !== draft.id) { layoutZoom = LAYOUT_ZOOM; box.scrollTop = 0; }
    closePdfFile(layoutShown?.pdf);
    const mine = layoutShown = { key, id: draft.id, pdf: null };
    box.classList.remove('hidden');
    box.innerHTML = '<p class="book-empty" role="status">Making the page\u2026</p>';
    showZoom(layoutZoom);
    try {
        const res = await window.kvAPI.cookbookRecipe(draft, false, size); // no printing margins on the screen
        if (!res.success) throw new Error(res.error);
        if (layoutShown !== mine) return;
        const pdf = await openPdf(res.data);
        if (layoutShown !== mine) { closePdfFile(pdf); return; }
        mine.pdf = pdf;
        const pages = Array.from({ length: pdf.numPages }, (_, i) => {
            const canvas = document.createElement('canvas');
            canvas.setAttribute('role', 'img');
            canvas.setAttribute('aria-label', `${draft.title}, page ${i + 1} of ${pdf.numPages}`);
            return canvas;
        });
        box.replaceChildren(...pages);
        await drawLayoutPages();
    } catch (e) {
        if (layoutShown !== mine) return;
        console.error('Making the page failed:', e);
        box.innerHTML = '<p class="book-empty" role="status">The page could not be made. \u201cOriginal\u201d shows your recipe.</p>';
    }
}

/** Draw the pages in the size they have on the screen. */
async function drawLayoutPages() {
    const mine = layoutShown;
    const box = document.getElementById('layout-view');
    box.style.setProperty('--zoom', layoutZoom);
    if (!mine?.pdf) return;
    for (const [i, canvas] of [...box.querySelectorAll('canvas')].entries()) {
        const width = Math.round(canvas.clientWidth * devicePixelRatio);
        if (!width || canvas.width === width) continue;
        // Drawn aside first, so the page does not flash.
        const fresh = document.createElement('canvas');
        await drawPdfPage(mine.pdf, i + 1, fresh, width);
        if (layoutShown !== mine) return;
        canvas.width = fresh.width;
        canvas.height = fresh.height;
        canvas.getContext('2d').drawImage(fresh, 0, 0);
    }
}

/** The zoom buttons while the cookbook layout or the table is shown. Returns false for the original. */
function zoomLayout(delta) {
    if (tableNow?.docked) { zoomTable(delta); return true; }
    if (!layoutShown) return false;
    const box = document.getElementById('layout-view');
    const place = box.scrollTop / box.scrollHeight;
    layoutZoom = delta === 0 ? LAYOUT_ZOOM : Math.max(0.25, Math.min(4, layoutZoom + delta));
    showZoom(layoutZoom);
    drawLayoutPages().catch(() => {});
    box.scrollTop = place * box.scrollHeight;
    return true;
}

function closeLayout() {
    if (!layoutShown) return;
    closePdfFile(layoutShown.pdf);
    layoutShown = null;
    coverOriginal(false);
    document.getElementById('layout-view').classList.add('hidden');
    document.getElementById('layout-view').innerHTML = '';
    showZoom(state.viewer.zoom);
}

// ---- Printing one recipe ------------------------------------------------------------------

const bookOfDraft = (draft) => allBooks().find(b => b.recipes.some(r => r.id === draft.id)); // also for a copy with other amounts
const PRINT_WIDTH = 2550; // 8.5 inches with 300 dots per inch
let pagePrinting = false;

/** Print one recipe as it is in its cookbook, or as it is shown now, with other amounts and measures. Like the whole book, it needs an author or a source. */
async function printCookbookPage(draft, shown = withBookTable(draft, draft)) {
    const book = allBooks().find(b => b.recipes.includes(draft));
    if (!book || pagePrinting) return;
    pagePrinting = true;
    try {
        if (!KitchenCookbook.hasSource(draft)) { await askForSource(book, draft); return; }
        if (!await askForCoffee('Print', 'Your page is ready to be printed.')) return;
        await printPages(shown, book.frame !== false, book.size);
    } catch (e) {
        console.error('Printing the page failed:', e);
        alert('The page could not be printed. ' + e.message);
    } finally { pagePrinting = false; }
}

/** True when the recipe was opened to enter it. */
async function askForSource(book, draft) {
    const answer = await askBook({
        title: 'Who is this recipe from?',
        text: 'The recipe needs an author or a source before it can be printed. For a recipe of your own, enter your name as the author.',
        choices: [{ value: 'open', label: 'Enter it now', main: true }, { value: '', label: 'Cancel' }]
    });
    if (!answer) return false;
    if (isOpenDraft(draft)) showDraftSide('fields');
    else {
        if (book !== myBook()) { useBook(book); saveMetadata(); }
        openCookbook();
        draftFromRecipe = draft;
        openDraft(draft);
    }
    bookEl('draft-author').focus();
    return true;
}

/** The pages are put on paper as pictures, so they look exactly like the page in the cookbook. */
async function printPages(draft, frame, size) {
    const made = await window.kvAPI.cookbookRecipe(draft, frame, size);
    if (!made.success) throw new Error(made.error);
    const box = document.getElementById('print-pages');
    const whole = Object.assign(document.createElement('style'), { textContent: '@page { margin: 0 }' });
    const pdf = await openPdf(made.data);
    try {
        for (let n = 1; n <= pdf.numPages; n++) {
            const canvas = document.createElement('canvas');
            await drawPdfPage(pdf, n, canvas, PRINT_WIDTH, 'print'); // goes on while another window covers this one
            const blob = await new Promise(done => canvas.toBlob(done));
            const img = Object.assign(new Image(), { alt: '', src: URL.createObjectURL(blob) });
            if (size === '6x9') Object.assign(img.style, { maxWidth: '6in', maxHeight: '9in', margin: '0 auto' }); // in its real size, not blown up to the paper
            box.appendChild(img);
            await img.decode();
        }
        document.head.appendChild(whole);
        const res = await window.kvAPI.printRecipe();
        if (!res.success && !res.canceled) throw new Error(res.error);
    } finally {
        closePdfFile(pdf);
        whole.remove();
        for (const img of box.children) URL.revokeObjectURL(img.src);
        box.innerHTML = '';
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const on = (id, type, fn) => document.getElementById(id).addEventListener(type, fn);
    for (const name of ['original', 'cookbook', 'table']) on(`btn-layout-${name}`, 'click', () => pickLayout(name));
    on('btn-print-cookbook-page', 'click', () => { const draft = layoutDraft(); if (draft) printCookbookPage(draft, scaledRecipe({ recipe: draft })); });
    on('btn-draft-print', 'click', () => printCookbookPage(editedDraft));
    // The panel can get wider or narrower.
    let timer = null;
    new ResizeObserver(() => {
        clearTimeout(timer);
        timer = setTimeout(() => drawLayoutPages().catch(() => {}), 150);
    }).observe(document.getElementById('layout-view'));
});
