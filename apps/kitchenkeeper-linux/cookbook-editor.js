/**
 * KitchenKeeper: one recipe of the personal cookbook. Left is the text of the original, right are the parts of the recipe.
 * Lines of the original can be marked as ingredients, instructions and so on. The original file is never changed.
 */

const PART_NAMES = { title: 'Name', yield: 'Yield', intro: 'Introduction', ingredients: 'Ingredients', steps: 'Instructions', note: 'Note', author: 'Author', site: 'Source', prep: 'Prep time', cook: 'Cook time', total: 'Total time' };
const DRAFT_INPUTS = ['title', 'yield', 'intro', 'ingredients', 'steps', 'note', 'author', 'authorLink', 'site', 'link', 'prep', 'cook', 'total'];
let editedDraft = null;
let sourceLinesNow = []; // the lines of the original
let markedLines = new Set(); // places in sourceLinesNow
let lineAnchor = 0;
let layoutTimer = null;

const draftFile = (draft) => state.files.find(f => f.path === draft.path);
const isOpenDraft = (draft) => editedDraft === draft && !bookEl('cookbook-editor').classList.contains('hidden');

function openDraft(draft) {
    editedDraft = draft;
    showBookPart('edit');
    bookStatus('');
    fillDraft();
    showDraftTab('text');
    showDraftSide('fields');
    bookEl('draft-from').textContent = draftFile(draft) ? `${shownName(draftFile(draft))}${draft.page ? `, page ${draft.page}${draft.to > draft.page ? ` to ${draft.to}` : ''}` : ''}` : '';
    bookEl('draft-title').focus();
    readOriginal();
}

function closeDraft() {
    if (!editedDraft) return;
    clearTimeout(layoutTimer);
    setIndexMode(false);
    editedDraft = null;
    sourceLinesNow = [];
    bookEl('draft-pages').innerHTML = bookEl('draft-lines').innerHTML = bookEl('draft-layout').innerHTML = '';
    keepBook();
}

function fillDraft() {
    for (const key of DRAFT_INPUTS) bookEl(`draft-${key}`).value = editedDraft[key] || '';
    showDraftNeeds();
}

/** For how much the recipe is in this cookbook. Changing it rewrites the ingredients and the yield, see cookbook-servings.js. */
function renderAmounts() {
    const { factorOf, madeNow, stepsWithAmounts, unchanged } = KitchenServings;
    const factor = factorOf(editedDraft), made = madeNow(editedDraft);
    bookEl('draft-amounts').classList.toggle('hidden', !(editedDraft.ingredients || '').trim());
    for (const button of document.querySelectorAll('#draft-amounts [data-factor]')) {
        const on = Math.abs(Number(button.dataset.factor) - factor) < 0.001;
        button.classList.toggle('active', on);
        button.setAttribute('aria-pressed', String(on));
    }
    bookEl('amounts-label').textContent = made ? 'Makes' : 'Times';
    bookEl('amounts-unit').textContent = made?.unit || '';
    bookEl('amounts-number').value = made ? made.number : Math.round(factor * 100) / 100;
    const steps = stepsWithAmounts(editedDraft), same = unchanged(editedDraft);
    bookEl('amounts-note').textContent = factor === 1 ? 'Changes the ingredients and the yield in this cookbook.' : [
        steps.length ? `The instructions are not changed. Please check the amounts in step ${steps.join(', ').replace(/, (\d+)$/, ' and $1')}.` : 'The instructions are not changed. Please check their times and pan sizes.',
        same && `${same === 1 ? 'One ingredient stays' : `${same} ingredients stay`} as written.`].filter(Boolean).join(' ');
}

function changeAmounts(factor) {
    if (factor > 0 && factor <= 100) {
        KitchenServings.setFactor(editedDraft, factor);
        keepBook();
        showUsed();
        showIndexMarks();
    }
    fillDraft();
}

/** What is missing, and whether there are newer notes in the library. */
function showDraftNeeds() {
    renderAmounts();
    bookEl('draft-needs-source').classList.toggle('hidden', KitchenCookbook.hasSource(editedDraft));
    bookEl('draft-new-notes').classList.toggle('hidden', !hasNewNotes(editedDraft));
}

// ---- The original ---------------------------------------------------------------------

/** What to read again for this recipe. */
function wantOf(draft) {
    if (!draft.page) return {};
    const entry = draft.entry && contentsOf(draft.path).find(e => e.page === draft.page && e.title === draft.entry);
    return entry ? { entry } : { page: draft.page, to: draft.to };
}

/** Show the text and the pages. to: read up to this page. again: replace what is in the fields. */
async function readOriginal({ to, again } = {}) {
    const draft = editedDraft;
    const file = draftFile(draft);
    const pages = bookEl('draft-pages'), box = bookEl('draft-lines');
    sourceLinesNow = [];
    markedLines = new Set();
    pages.innerHTML = box.innerHTML = '';
    for (const id of ['btn-draft-page', 'btn-draft-more']) bookEl(id).classList.add('hidden');
    bookEl('btn-draft-again').disabled = !file;
    const say = (text) => { box.innerHTML = ''; box.appendChild(Object.assign(document.createElement('p'), { className: 'book-empty', textContent: text })); };
    if (!file) { say('The original is not in your library anymore. Your cookbook keeps its own copy, so nothing is lost.'); return; }
    say('Reading the original\u2026');
    try {
        const want = wantOf(draft);
        if (to) want.to = to;
        else if (want.entry && draft.more) want.to = draft.to;
        const { found, book } = await readForCookbook(file, want, async (pdf, now) => {
            if (!isOpenDraft(draft)) return;
            bookEl('btn-draft-more').classList.toggle('hidden', !draft.page || now.pages[1] >= pdf.numPages);
            bookEl('btn-draft-more').dataset.to = now.pages[1] + 1;
            for (let n = now.pages[0]; n <= now.pages[1]; n++) {
                const canvas = document.createElement('canvas');
                canvas.setAttribute('role', 'img');
                canvas.setAttribute('aria-label', `Page ${n}`);
                await drawPdfPage(pdf, n, canvas, 1100);
                if (!isOpenDraft(draft)) return;
                pages.appendChild(canvas);
            }
        });
        if (!isOpenDraft(draft)) return;
        if (book) { say('The original is a whole book now, so its text is not shown here.'); return; }
        if (file.type === 'image') {
            const data = await window.kvAPI.readFileBuffer(file.path);
            const img = document.createElement('img');
            img.alt = 'The original';
            img.onload = () => URL.revokeObjectURL(img.src);
            img.src = URL.createObjectURL(new Blob([data]));
            pages.replaceChildren(img);
        }
        if (to) { draft.to = found.pages[1]; draft.more = true; keepBook(); }
        if (again) {
            for (const key of [...KitchenCookbook.FIELDS, 'authorLink', 'link']) draft[key] = found[key] || '';
            delete draft.amounts;
            draft.steps = KitchenCookbook.withoutName(draft.steps, draft.title);
            draft.noteFrom = ownNotes(draft.path, want.entry, draft.page ? found.pages : null);
            draft.note = [found.note, draft.noteFrom].filter(Boolean).join('\n');
            fillDraft();
            keepBook();
        }
        sourceLinesNow = found.lines;
        bookEl('btn-draft-page').classList.toggle('hidden', !pages.children.length);
        if (!sourceLinesNow.length) say(isLink(file) ? 'This is a link, so its text can only be read while it is open. Open the link and add it from there, or type the recipe on the right.' : `${orNoReader(file, 'No text was found.')} You can type the recipe on the right.`);
        else renderLines();
    } catch (e) {
        console.error('Reading the original failed:', e);
        if (isOpenDraft(draft)) say('The original could not be read. Your cookbook keeps its own copy, so nothing is lost.');
    }
}

function renderLines() {
    const box = bookEl('draft-lines');
    box.innerHTML = '';
    let page = 0;
    sourceLinesNow.forEach((line, i) => {
        if (line.page && line.page !== page) {
            page = line.page;
            if (editedDraft.page || sourceLinesNow.some(l => l.page > 1)) box.appendChild(Object.assign(document.createElement('h4'), { textContent: `Page ${page}` }));
        }
        const row = document.createElement('div');
        row.className = 'draft-line';
        row.dataset.index = i;
        row.setAttribute('role', 'option');
        row.tabIndex = i === 0 ? 0 : -1;
        row.append(Object.assign(document.createElement('span'), { textContent: line.text }), document.createElement('small'));
        box.appendChild(row);
    });
    showUsed();
    showIndexMarks();
}

/** Write next to each line what it is used for, and show which ones are marked. */
function showUsed() {
    const draft = editedDraft && KitchenServings.asWritten(editedDraft);
    for (const row of document.querySelectorAll('.draft-line')) {
        const i = Number(row.dataset.index);
        const part = KitchenCookbook.usedIn(draft, sourceLinesNow[i].text, sourceLinesNow, i);
        row.lastChild.textContent = PART_NAMES[part] || '';
        row.classList.toggle('used', !!part);
        row.classList.toggle('marked', markedLines.has(i));
        row.setAttribute('aria-selected', markedLines.has(i));
    }
    for (const button of document.querySelectorAll('#draft-labels button[data-part]')) button.disabled = !markedLines.size;
}

function markRange(from, to, keep) {
    if (!keep) markedLines = new Set();
    for (let i = Math.min(from, to); i <= Math.max(from, to); i++) markedLines.add(i);
    showUsed();
}

/** Words that are selected inside one line, or null. */
function selectedWords() {
    const selection = getSelection();
    const text = selection.toString().trim();
    if (!text || selection.isCollapsed) return null;
    const row = (n) => (n.nodeType === 1 ? n : n.parentElement)?.closest?.('.draft-line');
    const line = row(selection.anchorNode);
    if (!line || line !== row(selection.focusNode)) return null;
    return { at: Number(line.dataset.index), text };
}

/** Use the marked lines as a part of the recipe. field '' leaves them out. */
function useLines(field) {
    if (indexMode) setIndexMode(false);
    const words = selectedWords();
    const places = [...markedLines].sort((a, b) => a - b);
    if (!words && !places.length) return;
    const chosen = words ? [{ text: words.text, para: true }] : places.map(i => sourceLinesNow[i]);
    KitchenServings.whileAsWritten(editedDraft, () => {
        if (field) KitchenCookbook.assign(editedDraft, field, chosen, sourceLinesNow, words ? words.at : places[0]);
        else KitchenCookbook.takeOut(editedDraft, chosen, sourceLinesNow);
    });
    getSelection().removeAllRanges();
    markedLines = new Set();
    fillDraft();
    keepBook();
    showUsed();
    showIndexMarks();
    document.querySelector(`.draft-line[data-index="${Math.min(sourceLinesNow.length - 1, (words ? words.at : places[places.length - 1]) + 1)}"]`)?.focus();
}

function lineKeys(e) {
    const row = e.target.closest('.draft-line');
    if (!row) return;
    const i = Number(row.dataset.index);
    if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (markedLines.has(i)) markedLines.delete(i); else markedLines.add(i);
        lineAnchor = i;
        showUsed();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const to = Math.max(0, Math.min(sourceLinesNow.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
        document.querySelector(`.draft-line[data-index="${to}"]`).focus();
        if (e.shiftKey) markRange(lineAnchor, to); else lineAnchor = to;
    } else if (e.key.toLowerCase() === 'a' && e.ctrlKey) {
        e.preventDefault();
        markRange(0, sourceLinesNow.length - 1);
    }
}

/** A click marks one line, dragging over several marks them all, and words inside a line can be selected. */
function linesReleased(e) {
    if (indexMode) { indexReleased(e); return; }
    const row = e.target.closest?.('.draft-line');
    const selection = getSelection();
    const lineOf = (n) => (n?.nodeType === 1 ? n : n?.parentElement)?.closest?.('.draft-line');
    if (!selection.isCollapsed) {
        const [a, b] = [lineOf(selection.anchorNode), lineOf(selection.focusNode)];
        if (a && b && a !== b) {
            selection.removeAllRanges();
            markRange(Number(a.dataset.index), Number(b.dataset.index), e.ctrlKey);
            lineAnchor = Number(a.dataset.index);
            return;
        }
        if (a && a === b) { markRange(Number(a.dataset.index), Number(a.dataset.index)); return; }
    }
    if (!row) return;
    const i = Number(row.dataset.index);
    if (e.shiftKey) { selection.removeAllRanges(); markRange(lineAnchor, i); return; }
    if (markedLines.has(i)) markedLines.delete(i); else markedLines.add(i);
    lineAnchor = i;
    showUsed();
}

// ---- Tabs --------------------------------------------------------------------------------

function chooseTab(names, name) {
    for (const [tab, panel] of names) {
        const on = tab === name;
        bookEl(tab).classList.toggle('active', on);
        bookEl(tab).setAttribute('aria-pressed', on);
        bookEl(panel).classList.toggle('hidden', !on);
    }
}

function showDraftTab(name) {
    chooseTab([['btn-draft-text', 'draft-text'], ['btn-draft-page', 'draft-pages']], `btn-draft-${name}`);
}

/** 'fields', or 'layout' for the page as it will be in the book. */
function showDraftSide(name) {
    chooseTab([['btn-draft-fields', 'draft-fields'], ['btn-draft-layout', 'draft-layout']], `btn-draft-${name}`);
    if (name === 'layout') drawLayout();
}

function drawLayout() {
    const draft = editedDraft;
    return drawOnePage(withBookTable(draft, draft), bookEl('draft-layout'), () => isOpenDraft(draft));
}

/** Show a recipe or the dedication as it will be in the book. wanted() is false when something else is shown by then. */
async function drawOnePage(part, box, wanted) {
    if (!box.children.length) box.innerHTML = '<p class="book-empty">Making the page\u2026</p>';
    const frame = myBook().frame !== false;
    try {
        const res = await window.kvAPI.cookbookRecipe(part, frame, myBook().size);
        if (!res.success) throw new Error(res.error);
        const pdf = await openPdf(res.data);
        try {
            const pages = [];
            for (let n = 1; n <= pdf.numPages; n++) {
                const canvas = document.createElement('canvas');
                canvas.setAttribute('role', 'img');
                canvas.setAttribute('aria-label', `Page ${n}`);
                await drawPdfPage(pdf, n, canvas, Math.max(600, box.clientWidth) * devicePixelRatio);
                pages.push(canvas);
            }
            if (wanted() && frame === (myBook().frame !== false)) box.replaceChildren(...pages);
        } finally { closePdfFile(pdf); }
    } catch (e) {
        console.error('Making the page failed:', e);
        if (wanted()) box.innerHTML = '<p class="book-empty">The page could not be made.</p>';
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const on = (id, type, fn) => bookEl(id).addEventListener(type, fn);
    for (const key of DRAFT_INPUTS) {
        on(`draft-${key}`, 'input', (e) => {
            editedDraft[key] = e.target.value;
            showDraftNeeds();
            showSaveState();
            clearTimeout(layoutTimer);
            layoutTimer = setTimeout(() => { if (editedDraft) { keepBook(); showUsed(); showIndexMarks(); } }, 600);
        });
    }
    for (const button of document.querySelectorAll('#draft-amounts [data-factor]')) button.addEventListener('click', () => changeAmounts(Number(button.dataset.factor)));
    on('amounts-number', 'change', (e) => {
        const made = KitchenServings.madeNow(editedDraft), number = Number(e.target.value);
        changeAmounts(made ? KitchenServings.factorOf(editedDraft) * number / made.number : number);
    });
    on('draft-title', 'change', (e) => {
        if (editedDraft && !e.target.value.trim()) e.target.value = editedDraft.title = editedDraft.entry || KitchenCookbook.titleOf(editedDraft.path);
    });
    for (const button of document.querySelectorAll('#draft-labels button[data-part]')) {
        button.addEventListener('mousedown', (e) => e.preventDefault()); // keeps the selected words
        button.addEventListener('click', () => useLines(button.dataset.part));
    }
    on('draft-lines', 'mouseup', linesReleased);
    on('draft-lines', 'mousedown', (e) => { if (e.shiftKey) e.preventDefault(); });
    on('draft-lines', 'keydown', lineKeys);
    for (const [id, take] of [['btn-notes-add', true], ['btn-notes-ignore', false]]) on(id, 'click', () => { settleNotes(editedDraft, take); fillDraft(); keepBook(); showUsed(); });
    on('btn-draft-text', 'click', () => showDraftTab('text'));
    on('btn-draft-page', 'click', () => showDraftTab('page'));
    on('btn-draft-fields', 'click', () => showDraftSide('fields'));
    on('btn-draft-layout', 'click', () => showDraftSide('layout'));
    on('btn-draft-more', 'click', (e) => readOriginal({ to: Number(e.currentTarget.dataset.to) }));
    on('btn-draft-again', 'click', () => {
        if (confirm('Read the original again? Everything on the right except the name is replaced.')) readOriginal({ again: true });
    });
});
