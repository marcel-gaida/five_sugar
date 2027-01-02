/**
 * KitchenKeeper: the ingredients and words of every recipe, so the search can look inside.
 * Read once per file and kept in the app's own cache. A changed file is read again.
 * Books are found through their contents list instead.
 */

const TEXT_VERSION = 1; // raise this to read all files again
const recipeTexts = new Map(); // path -> { key, content } for KitchenSearch
let readingTexts = false;
let readTextsAgain = false;

const textKey = (file) => `${TEXT_VERSION}|${file.size}|${file.modified}`;
const canReadText = (file) => file.type === 'html' || (file.type === 'pdf' && (file.size <= BIG_FILE || state.metadata.contents[file.path]?.pages <= BOOK_PAGES));
const NOT_RECIPE = 'script, style, noscript, template, nav, footer, #comments, .comments, .comment-list, .comments-area, :is(div, section, aside, ul):is([class*="related"], [class*="recirc"], [class*="recommend"])';

function openTextDB() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open('KitchenKeeperSearch', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('texts');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

const fromStore = (req) => new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
});

/** The words of a page as they are read, without menus, comments and other recipes. */
function wordsOfPage(doc) {
    const walker = doc.createTreeWalker(doc.body || doc, NodeFilter.SHOW_TEXT);
    const words = [];
    while (walker.nextNode()) {
        const text = walker.currentNode.nodeValue.trim();
        if (text && !walker.currentNode.parentElement?.closest(NOT_RECIPE)) words.push(text);
    }
    return words.join(' ');
}

async function readTextOf(file) {
    const data = await window.kvAPI.readFileBuffer(file.path);
    if (!data) return null;
    if (file.type === 'html') {
        const doc = new DOMParser().parseFromString(new TextDecoder().decode(data), 'text/html');
        return { ingredients: KitchenIngredients.fromDocument(doc), text: wordsOfPage(doc) };
    }
    const pdf = await openPdf(data);
    try {
        const ingredients = [];
        const text = [];
        for (let n = 1; n <= pdf.numPages && pdf.numPages <= BOOK_PAGES; n++) {
            const { items } = await pageText(await pdf.getPage(n));
            text.push(items.map(i => i.text).join(' '));
            if (pdf.numPages <= SHORT_PDF) ingredients.push(...KitchenIngredients.fromPage(items).items);
        }
        return { ingredients: KitchenIngredients.unique(ingredients), text: text.join(' ') };
    } finally {
        closePdfFile(pdf);
    }
}

/** Called after each look at the folder. One file at a time, so the app stays quick. */
async function indexTexts() {
    readTextsAgain = readingTexts;
    if (readingTexts) return;
    readingTexts = true;
    let fresh = 0;
    let db = null;
    try {
        db = await openTextDB();
        const store = (mode) => db.transaction('texts', mode).objectStore('texts');
        const files = state.files.filter(canReadText);
        const known = new Set(files.map(f => f.path));
        for (const path of await fromStore(store('readonly').getAllKeys())) if (!known.has(path)) store('readwrite').delete(path);
        for (const path of [...recipeTexts.keys()]) if (!known.has(path)) recipeTexts.delete(path);
        for (const file of files) {
            const key = textKey(file);
            if (recipeTexts.get(file.path)?.key === key) continue;
            try {
                let saved = await fromStore(store('readonly').get(file.path));
                if (saved?.key !== key) {
                    const read = await readTextOf(file);
                    if (!read) continue;
                    saved = { key, ...read };
                    store('readwrite').put(saved, file.path);
                }
                recipeTexts.set(file.path, { key, content: KitchenSearch.prepare(saved) });
                if (++fresh % 10 === 0) afterTexts();
            } catch (e) {
                console.warn('The text could not be read:', file.name, e);
                recipeTexts.set(file.path, { key, content: KitchenSearch.prepare() }); // not again until the next start
            }
        }
    } catch (e) {
        console.warn('The search inside recipes is not ready:', e);
    } finally {
        db?.close();
        readingTexts = false;
    }
    if (fresh) afterTexts();
    if (readTextsAgain) indexTexts();
}

/** Show what was found meanwhile. */
function afterTexts() {
    if (state.searchQuery.trim()) refreshFilteredGrid();
    if (!document.getElementById('modal-pantry').classList.contains('hidden')) renderPantry();
}

// ---- What can I cook with ... -------------------------------------------------------

const PANTRY_SHOWN = 30;

function renderPantry() {
    const wanted = KitchenSearch.splitWanted(document.getElementById('pantry-input').value);
    const box = document.getElementById('pantry-list');
    const info = document.getElementById('pantry-info');
    box.innerHTML = '';
    info.textContent = 'Separate the ingredients with commas.';
    if (!wanted.length) return;
    const found = state.files.filter(f => recipeTexts.has(f.path))
        .map(file => ({ file, used: KitchenSearch.uses(wanted, recipeTexts.get(file.path).content) }))
        .filter(r => r.used.length && r.used.length >= wanted.length / 2)
        .sort((a, b) => b.used.length - a.used.length || shownName(a.file).localeCompare(shownName(b.file), undefined, { numeric: true, sensitivity: 'base' }));
    info.textContent = readingTexts ? 'Your recipes are still being read. More may appear.' :
        found.length ? recipeCount(found.length) : `No recipe uses ${wanted.length > 1 ? 'enough of these' : 'this'}. Cookbooks, pictures and links are not included.`;
    for (const { file, used } of found.slice(0, PANTRY_SHOWN)) {
        const button = document.createElement('button');
        button.className = 'book-hit';
        const missing = wanted.filter(w => !used.includes(w));
        const place = wanted.length === 1 ? `Uses ${used[0]}` : `Uses ${used.length} of ${wanted.length}${missing.length ? `, not ${missing.join(' or ')}` : ''}`;
        button.innerHTML = `<img alt=""><span class="book-hit-text"><span class="book-hit-name">${escapeHtml(shownName(file))}</span><span class="book-hit-place">${escapeHtml(place)}</span></span>`;
        button.title = shownName(file);
        button.onclick = () => { closePantry(); openViewer(file); };
        smallCover(file.path, button.querySelector('img'));
        box.appendChild(button);
    }
}

const closePantry = () => document.getElementById('modal-pantry').classList.add('hidden');

document.addEventListener('DOMContentLoaded', () => {
    const on = (id, type, fn) => document.getElementById(id).addEventListener(type, fn);
    on('btn-pantry', 'click', () => {
        document.getElementById('modal-pantry').classList.remove('hidden');
        renderPantry();
        document.getElementById('pantry-input').select();
    });
    on('btn-pantry-close', 'click', closePantry);
    on('pantry-input', 'input', renderPantry);
    on('pantry-input', 'keydown', (e) => { if (e.key === 'Enter') document.querySelector('#pantry-list .book-hit')?.focus(); });
    on('modal-pantry', 'keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closePantry(); } });
});
