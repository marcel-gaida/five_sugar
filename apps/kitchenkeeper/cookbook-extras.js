/**
 * KitchenKeeper: the extra pages of a cookbook: a dedication, recipe tables (cookbook-tables.js) and an index. All are optional.
 */

const EXTRA_PAGES = [['-dedication', 'Dedication'], ['-tables', 'Recipe tables'], ['-index', 'Index']];
const isExtra = (id) => EXTRA_PAGES.some(([page]) => page === id);
let dedicationTimer = null;

function renderExtraNav() {
    const box = bookEl('cookbook-extras');
    const focused = box.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    box.innerHTML = '';
    for (const [id, name] of EXTRA_PAGES) {
        const on = id === '-index' ? myBook().index?.on : id === '-tables' ? myBook().tables : myBook().dedication?.trim();
        const row = document.createElement('div');
        row.className = `book-section${id === shownSection ? ' active' : ''}`;
        row.innerHTML = `<button class="book-section-name" data-id="${id}"><span>${name}</span><small>${on ? 'On' : 'Off'}</small></button>`;
        if (id === shownSection) row.firstChild.setAttribute('aria-current', 'true');
        row.firstChild.onclick = () => { shownSection = id; renderCookbook(); };
        box.appendChild(row);
    }
    if (focused) box.querySelector(`[data-id="${focused}"]`)?.focus();
}

/** Show the recipes, or one of the extra pages instead. */
function renderExtra() {
    bookEl('cookbook-main').classList.toggle('hidden', isExtra(shownSection));
    bookEl('cookbook-dedication').classList.toggle('hidden', shownSection !== '-dedication');
    bookEl('cookbook-index').classList.toggle('hidden', shownSection !== '-index');
    if (shownSection === '-dedication') {
        bookEl('dedication-text').value = myBook().dedication || '';
        drawDedication();
    }
    bookEl('cookbook-tables').classList.toggle('hidden', shownSection !== '-tables');
    if (shownSection === '-index') renderIndex();
    if (shownSection === '-tables') renderBookTables();
}

function drawDedication() {
    const text = myBook().dedication || '';
    const box = bookEl('dedication-page');
    if (!text.trim()) { box.innerHTML = '<p class="book-empty">The page is shown here. Without a text, the book has no dedication.</p>'; return; }
    drawOnePage({ dedication: text }, box, () => shownSection === '-dedication' && myBook().dedication === text);
}

function renderIndex() {
    const book = myBook();
    const { on, removed } = KitchenIndex.settingsOf(book);
    bookEl('index-on').checked = on;
    bookEl('index-edit').classList.toggle('hidden', !on);
    if (!on) return;
    const titles = new Map(book.recipes.map(r => [r.id, r.title]));
    const tag = (box, word, detail, label, sign, action) => {
        const button = document.createElement('button');
        button.className = 'index-word';
        button.title = detail;
        button.setAttribute('aria-label', `${label} ${word}`);
        button.append(word, Object.assign(document.createElement('span'), { textContent: sign }));
        button.onclick = () => { action(); changeBook(); box.querySelector('button')?.focus(); };
        box.appendChild(button);
    };
    const words = bookEl('index-words'), out = bookEl('index-out');
    words.innerHTML = out.innerHTML = '';
    const list = KitchenIndex.indexOf(book);
    for (const { word, recipes } of list) {
        const detail = recipes.length ? `Leads to: ${recipes.map(id => titles.get(id)).join(', ')}` : 'Not found in any recipe';
        tag(words, word, detail, 'Leave out', '\u00d7', () => KitchenIndex.removeWord(book, word));
    }
    if (!list.length) words.textContent = 'No words yet. Add one above, or add more recipes.';
    for (const word of removed) tag(out, word, 'Put it back', 'Put back', '+', () => KitchenIndex.restoreWord(book, word));
    bookEl('index-out-title').classList.toggle('hidden', !removed.length);
}

function addIndexWord() {
    const field = bookEl('index-new');
    const word = field.value.trim();
    if (!word) return;
    KitchenIndex.addWord(myBook(), word);
    field.value = '';
    changeBook();
    const found = KitchenIndex.indexOf(myBook()).find(w => KitchenIndex.keyOf(w.word) === KitchenIndex.keyOf(word));
    if (!found?.recipes.length) bookStatus(`\u201c${word}\u201d is not in any recipe, so it stays out of the book until one uses it.`);
    field.focus();
}

document.addEventListener('DOMContentLoaded', () => {
    const on = (id, type, fn) => bookEl(id).addEventListener(type, fn);
    on('dedication-text', 'input', (e) => {
        myBook().dedication = e.target.value;
        keepBook();
        clearTimeout(dedicationTimer);
        dedicationTimer = setTimeout(() => { renderExtraNav(); if (shownSection === '-dedication') drawDedication(); }, 500);
    });
    on('index-on', 'change', (e) => { myBook().index = { ...KitchenIndex.settingsOf(myBook()), on: e.target.checked }; changeBook(); });
    on('btn-index-add', 'click', addIndexWord);
    on('index-new', 'keydown', (e) => { if (e.key === 'Enter') addIndexWord(); });
});
