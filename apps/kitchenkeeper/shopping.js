/**
 * KitchenKeeper: the shopping list of a recipe, and one list for all recipes together.
 * Saved per recipe in state.metadata.shoppingLists[path]. Items without a recipe are under OWN_ITEMS.
 */

const OWN_ITEMS = '';
let shopScope = 'one'; // or 'all'

const showsAll = () => shopScope === 'all' || !state.viewer.activeFile;

function openShoppingList(scope = 'one') {
    shopScope = scope;
    loadShoppingList();
    state.shoppingList.isOpen = true;
    document.getElementById('shopping-list-panel').classList.add('open');
    closeFoundIngredients();
    renderShoppingList();
}

function closeShoppingList() {
    state.shoppingList.isOpen = false;
    document.getElementById('shopping-list-panel').classList.remove('open');
}

function toggleShoppingList() {
    state.shoppingList.isOpen ? closeShoppingList() : openShoppingList();
}

// ---- All recipes together --------------------------------------------------------

function recipeOfList(path) {
    if (path === OWN_ITEMS) return 'Other';
    const file = state.files.find(f => f.path === path);
    return file ? shownName(file).replace(/\.(?:html?|pdf|epub|docx|jpe?g|png|webp|url)$/i, '') : path.split(/[\\/]/).pop().replace(/\.[^/.]+$/, '');
}

/** [{ path, name, items }] of every list with something in it. Items without a recipe come last. */
const allLists = () => Object.entries(state.metadata.shoppingLists).filter(([, items]) => Array.isArray(items) && items.length)
    .map(([path, items]) => ({ path, name: recipeOfList(path), items }))
    .sort((a, b) => !a.path - !b.path || a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

/** [{ title, rows: [{ text, checked, from, refs: [{ path, item }] }] }] as it is shown, copied and sent. */
function shoppingGroups() {
    const open = state.viewer.activeFile?.path;
    const row = (path) => (item) => ({ text: item.text, checked: item.checked, refs: [{ path, item }] });
    const uncheckedFirst = (rows) => rows.sort((a, b) => !!a.checked - !!b.checked);
    if (!showsAll()) return [{ title: '', rows: uncheckedFirst(KitchenShopping.gather(state.shoppingList.items.map(row(open)))) }];
    const lists = allLists();
    if (state.settings.shopGroup !== 'sum') return lists.map(({ path, name, items }) => ({ title: name, path, rows: uncheckedFirst(KitchenShopping.gather(items.map(row(path)))) }));
    const rows = KitchenSum.combine(lists.flatMap(({ path, name, items }) => items.map(item => ({ text: item.text, checked: item.checked, name, ref: { path, item } }))), KA_INGREDIENTS)
        .map(r => ({ text: r.text, checked: r.checked, refs: r.items.map(i => i.ref), from: [...new Set(r.items.map(i => i.name))].join(', ') }));
    return rows.length ? [{ title: '', rows }] : [];
}

function removeShoppingItems(refs) {
    for (const { path, item } of refs) {
        const left = (state.metadata.shoppingLists[path] || []).filter(i => i !== item);
        if (left.length) state.metadata.shoppingLists[path] = left;
        else delete state.metadata.shoppingLists[path];
    }
    loadShoppingList();
    saveMetadata();
    renderShoppingList();
}

function loadShoppingList() {
    if (!state.viewer.activeFile) {
        state.shoppingList.items = [];
        return;
    }
    const path = state.viewer.activeFile.path;
    state.shoppingList.items = state.metadata.shoppingLists?.[path] || [];
}

function saveShoppingList() {
    if (!state.viewer.activeFile) return;
    const path = state.viewer.activeFile.path;
    if (!state.metadata.shoppingLists) state.metadata.shoppingLists = {};
    state.metadata.shoppingLists[path] = state.shoppingList.items;
    saveMetadata();
}

function renderShoppingList() {
    const list = document.getElementById('shop-items-list');
    const empty = document.getElementById('shop-empty-state');
    const emptyText = document.getElementById('shop-empty-text');
    const exportBtn = document.getElementById('btn-shop-export');
    const emailBtn = document.getElementById('btn-shop-email');
    const copyBtn = document.getElementById('btn-shop-copy');
    if (!list) return;

    const activeFilterBtn = document.querySelector('.shop-filter-btn.active');
    const filter = activeFilterBtn ? activeFilterBtn.dataset.filter : 'all';

    const all = showsAll();
    const show = (id, on) => document.getElementById(id).classList.toggle('hidden', !on);
    show('shop-scope', !!state.viewer.activeFile);
    show('shop-group', all);
    show('shop-filter', !all);
    show('btn-shop-load', !all);
    if (all) closeFoundIngredients();
    document.querySelectorAll('.shop-tab').forEach((b) => {
        const on = b.dataset.scope ? (b.dataset.scope === 'all') === all : (b.dataset.group === 'sum') === (state.settings.shopGroup === 'sum');
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
    });

    let groups = shoppingGroups();
    const hasItems = groups.some(g => g.rows.length);
    if (filter === 'checked' && !all) groups = groups.map(g => ({ ...g, rows: g.rows.filter(r => r.checked) }));

    list.innerHTML = '';

    if (!groups.some(g => g.rows.length)) {
        if (!hasItems) {
            emptyText.innerHTML = all ? 'Nothing to buy yet.<br>Open a recipe and load its ingredients, or add something here.' : 'Your list is empty.<br>Add ingredients as you read.';
        } else {
            emptyText.innerHTML = 'No checked items yet.';
        }
        empty.classList.remove('hidden');
    } else {
        empty.classList.add('hidden');
    }

    // Disable actions if no items
    if (exportBtn) exportBtn.disabled = !hasItems;
    if (emailBtn) emailBtn.disabled = !hasItems;
    if (copyBtn) copyBtn.disabled = !hasItems;

    groups.forEach(({ title, path, rows }) => {
        if (title) {
            const file = state.files.find(f => f.path === path);
            const head = document.createElement(file ? 'button' : 'div');
            head.className = 'shop-recipe';
            head.textContent = title;
            if (file) {
                head.title = 'Open this recipe';
                head.onclick = () => { closeShoppingList(); if (state.viewer.activeFile !== file) openViewer(file); };
            }
            list.appendChild(head);
        }
        rows.forEach(row => list.appendChild(shoppingRow(row)));
    });
}

function shoppingRow({ text, checked, from, refs }) {
        const el = document.createElement('div');
        el.className = `shop-item${checked ? ' checked' : ''}`;
        el.innerHTML = `
            <input type="checkbox" ${checked ? 'checked' : ''} aria-label="${escapeHtml(text)}"/>
            <span class="shop-item-text">${escapeHtml(text)}${from ? `<small>${escapeHtml(from)}</small>` : ''}</span>
            <button class="shop-item-delete" title="Remove" aria-label="Remove ${escapeHtml(text)}">&times;</button>
        `;

        el.querySelector('input[type="checkbox"]').addEventListener('change', () => {
            refs.forEach(({ item }) => { item.checked = !checked; });
            saveMetadata();
            renderShoppingList();
        });

        el.querySelector('.shop-item-delete').addEventListener('click', () => removeShoppingItems(refs));
        return el;
}

function addShoppingItem() {
    const input = document.getElementById('shop-item-input');
    const text = input.value.trim();
    if (!text) return;

    const item = { id: crypto.randomUUID(), text, checked: false };
    input.value = '';
    if (showsAll()) {
        (state.metadata.shoppingLists[OWN_ITEMS] ||= []).push(item);
        saveMetadata();
    } else {
        state.shoppingList.items.push(item);
        saveShoppingList();
    }
    renderShoppingList();
    input.focus();
}

function clearAllItems() {
    removeShoppingItems(shoppingGroups().flatMap(g => g.rows.flatMap(r => r.refs)));
}

/** The list as text, one line for each item. */
const shoppingText = (mark) => shoppingGroups().filter(g => g.rows.length)
    .map(g => (g.title ? g.title + '\n' : '') + g.rows.map(r => `${mark(r.checked)} ${r.text}`).join('\n')).join('\n\n');
const shoppingTitle = () => showsAll() ? 'Shopping List' : `Shopping List: ${state.viewer.activeFile.name.replace(/\.[^/.]+$/, '')}`;

function copyShoppingList() {
    const text = shoppingText(checked => checked ? '✓' : '•');
    if (!text) return;

    navigator.clipboard.writeText(text).then(() => {
        const btn = document.getElementById('btn-shop-copy');
        const original = btn.innerHTML;
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.innerHTML = original; }, 1800);
    });
}

function exportShoppingList() {
    const list = shoppingText(checked => `[${checked ? 'x' : ' '}]`);
    if (!list) return;
    const fileName = showsAll() ? 'Shopping list' : state.viewer.activeFile.name.replace(/\.[^/.]+$/, '');
    const text = `${shoppingTitle()}\n\n${list}`;

    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName}.txt`;
    a.click();
    URL.revokeObjectURL(url);
}

function emailShoppingList() {
    const list = shoppingText(checked => checked ? '✓' : '•');
    if (!list) return;

    let subjectStr = shoppingTitle();
    if (!showsAll() && state.viewer.activeFile.type === 'pdf' && state.viewer.pdfDoc && state.viewer.pdfDoc.numPages > 1) {
        subjectStr += ` (Page ${state.viewer.pageNum})`;
    }

    const subject = encodeURIComponent(subjectStr);
    const body = encodeURIComponent(
        `${subjectStr}\n\n${list}`
    );

    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&su=${subject}&body=${body}`;
    window.open(gmailUrl, '_blank');
}

// ---- Ingredients from the open recipe

function closeFoundIngredients() {
    document.getElementById('shop-found').classList.add('hidden');
}

async function loadIngredients() {
    const file = state.viewer.activeFile;
    if (!file) return;
    const pdf = state.viewer.pdfDoc;
    let found = { items: [] }, failed = false;
    const title = document.getElementById('shop-found-title');
    document.getElementById('shop-found-list').innerHTML = '';
    document.getElementById('btn-found-add').classList.add('hidden');
    // Only pictures and scans take long enough to see this.
    const slow = setTimeout(() => {
        title.textContent = 'Reading the recipe\u2026';
        document.getElementById('shop-found').classList.remove('hidden');
    }, 300);
    try {
        found = await readIngredients();
    } catch (e) {
        failed = true;
        console.error('Reading the ingredients failed:', e);
    }
    clearTimeout(slow);
    if (state.viewer.activeFile !== file) return;
    const factor = chosenFactor();
    const convert = openConverter();
    const twice = KitchenShopping.listedTwice(found.items, found.itemParts);
    found.items = found.items.filter((_, i) => !twice.has(i)).map(t => convert(KitchenRecipe.scaleLine(t, factor)));

    const items = KitchenShopping.gather(KitchenShopping.missing(found.items, state.shoppingList.items).map(text => ({ text, refs: [text] })));
    const place = found.page ? ` on page ${found.page}` : '';
    title.textContent = items.length ? `Found${place}${factor !== 1 ? ', in the amounts you chose' : ''}. Untick what you don\u2019t need.${found.picture ? ' This was read from a picture, so compare the amounts.' : ''}`
        : found.items.length ? `The ingredients${place} are already in your list.`
        : failed ? 'This recipe can\u2019t be read.'
        : file.type === 'image' ? 'No ingredients found in this picture.'
        : pdf && pdf.numPages > 6 ? 'No ingredients found here. Go to the page with the ingredients and try again.'
        : 'No ingredients found in this recipe.';
    const list = document.getElementById('shop-found-list');
    list.innerHTML = '';
    items.forEach(({ text, refs }) => {
        const row = document.createElement('label');
        row.lines = refs;
        row.innerHTML = `<input type="checkbox" checked><span>${escapeHtml(text)}</span>`;
        list.appendChild(row);
    });
    document.getElementById('btn-found-add').classList.toggle('hidden', !items.length);
    document.getElementById('btn-found-cancel').textContent = items.length ? 'Cancel' : 'Close';
    document.getElementById('shop-found').classList.remove('hidden');
}

function addFoundIngredients() {
    document.querySelectorAll('#shop-found-list label').forEach((row) => {
        if (!row.querySelector('input').checked) return;
        for (const text of row.lines) state.shoppingList.items.push({ id: crypto.randomUUID(), text, checked: false });
    });
    closeFoundIngredients();
    saveShoppingList();
    renderShoppingList();
}

document.getElementById('btn-shop-load')?.addEventListener('click', loadIngredients);

document.getElementById('btn-found-add')?.addEventListener('click', addFoundIngredients);

document.getElementById('btn-found-cancel')?.addEventListener('click', closeFoundIngredients);

document.getElementById('btn-toggle-shopping')?.addEventListener('click', toggleShoppingList);

document.getElementById('btn-all-shopping')?.addEventListener('click', () => state.shoppingList.isOpen ? closeShoppingList() : openShoppingList('all'));

document.querySelectorAll('.shop-tab').forEach(btn => btn.addEventListener('click', () => {
    if (btn.dataset.scope) shopScope = btn.dataset.scope;
    else { state.settings.shopGroup = btn.dataset.group; saveSettings(); }
    renderShoppingList();
}));

document.getElementById('shopping-list-panel')?.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); closeShoppingList(); }
});

document.getElementById('btn-close-shopping')?.addEventListener('click', closeShoppingList);

document.getElementById('btn-shop-add')?.addEventListener('click', addShoppingItem);

document.getElementById('shop-item-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') addShoppingItem();
});

document.getElementById('btn-shop-clear-all')?.addEventListener('click', () => {
    if (confirm(showsAll() ? 'Clear the shopping lists of all recipes?' : 'Clear the shopping list of this recipe?')) {
        clearAllItems();
    }
});

document.querySelectorAll('.shop-filter-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.shop-filter-btn').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        renderShoppingList();
    });
});

document.getElementById('btn-shop-copy')?.addEventListener('click', copyShoppingList);

document.getElementById('btn-shop-export')?.addEventListener('click', exportShoppingList);

document.getElementById('btn-shop-email')?.addEventListener('click', emailShoppingList);
