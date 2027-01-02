/**
 * KitchenKeeper: the recipe table, for recipes of a cookbook and recipes that were written here.
 * It is docked in the panel of an open recipe, as its third view, or it is a window over the cookbook.
 * The table is made from the ingredients and steps (recipe-table.js). Only a table that was corrected by hand is kept:
 * draft.table for a recipe of a cookbook, state.metadata.cooking[path].table for one that was written here.
 */

let tableNow = null; // { table, changed, recipe, book, path, from, docked, zoomed, factor, units } of the open table
let tableCell = null; // the id of the box that is being edited, p and the number of a line of the preparation, or t and the id of the last step for the name of a table

const TABLE_PAGE = { width: 940, height: 670 }; // what fits on a landscape page, in CSS pixels, for Letter and A4
const TABLE_SMALLEST = 0.6; // smaller is hard to read, so a longer table gets a second page

const tableEl = (id) => document.getElementById(`table-${id}`);

/** What is open in the library, when its ingredients and steps are known for sure. */
function tableRecipe() {
    const file = state.viewer.activeFile;
    if (!file) return null;
    const draft = layoutDraft();
    if (draft) return { recipe: draft, book: allBooks().find(b => b.recipes.includes(draft)) };
    const isReady = !document.getElementById('btn-edit-recipe').classList.contains('hidden'); // the page is open, and it was written here
    const own = isReady && file.type === 'html' && KitchenOwnRecipe.readPage(document.getElementById('html-view').contentDocument)?.recipe;
    return own ? { recipe: own, path: file.path } : null;
}

/** A short number for a text, to see later whether it was changed. */
const textNumber = (text) => [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

function openTable(source) {
    if (!source.docked) undockTable();
    const { recipe, path, factor = 1, units = '' } = source; // other amounts and measures are only shown, never kept
    const convert = units ? converterOf(source) : (text) => text;
    const saved = path ? cookingOf(path).table : recipe.table;
    const from = recipeNumber(recipe);
    tableNow = { ...source, factor, units, convert, from, changed: !!saved, table: saved ? structuredClone(saved) : KitchenTable.fromRecipe(recipe) };
    tableEl('view').classList.remove('hidden');
    tableEl('title').textContent = recipe.title;
    const site = recipe.site || (/^https?:/.test(recipe.link || '') && !recipe.author ? new URL(recipe.link).hostname.replace(/^www\./, '') : '');
    const author = recipe.author ? `Author: ${recipe.author}${site && site !== recipe.author ? ` (${site})` : ''}` : site && `Source: ${site}`;
    tableEl('info').textContent = [recipe.yield && `Yield: ${convert(KitchenRecipe.scaleYield(recipe.yield, factor), true)}`, recipe.total && `Total time: ${recipe.total}`, author,
        factor !== 1 && `The ingredients are for ${factorText(factor)}. ${STEPS_STAY}`, units && UNITS_NOTE].filter(Boolean).join(' \u00b7 ');
    renderTableChecked();
    renderTable();
    tableEl('area').scrollTop = 0;
    if (!source.docked) document.getElementById('btn-table-print').focus();
}

function closeTable() {
    const { back } = tableNow;
    tableEl('view').classList.add('hidden');
    tableNow = null;
    renderLayoutSwitch(); // the recipe behind the cookbook may show its table
    if (back) { back(); return; }
    if (!bookEl('draft-layout').classList.contains('hidden')) drawLayout();
    document.getElementById('btn-draft-table').focus();
}

/** Show the table in the panel of the open recipe. */
function dockTable(source) {
    if (tableNow && !tableNow.docked) return; // the window is open, see closeTable
    const key = JSON.stringify([source.path, source.factor, source.units, { ...source.recipe, table: null, showLayout: null }]);
    if (tableNow?.key === key) return;
    if (!tableNow) coverOriginal(true);
    document.getElementById('viewer-body').appendChild(tableEl('view'));
    tableEl('view').classList.add('docked');
    openTable({ ...source, key, docked: true });
    zoomTable(0);
}

function undockTable() {
    if (!tableNow?.docked) return;
    if (tableEl('edit').open) closeTableCell();
    tableNow = null;
    tableEl('view').classList.add('hidden');
    tableEl('view').classList.remove('docked');
    document.body.appendChild(tableEl('view'));
    coverOriginal(false);
    showZoom(state.viewer.zoom);
}

/** The zoom buttons of the panel. 0 is the size that fits the width. */
function zoomTable(delta) {
    const area = tableEl('area');
    const set = (zoom) => { tableNow.zoom = zoom; area.style.setProperty('--zoom', zoom); };
    tableNow.zoomed = delta !== 0;
    if (delta) set(Math.max(0.25, Math.min(4, tableNow.zoom + delta)));
    else for (let zoom = 1; zoom >= TABLE_SMALLEST - 0.01; zoom -= 0.05) {
        set(zoom);
        if (area.scrollWidth <= area.clientWidth) break;
    }
    showZoom(tableNow.zoom);
}

function renderTable() {
    const { table, changed, from, factor, convert } = tableNow;
    const { blocks, loose } = KitchenTable.layout(table);
    const sheet = tableEl('blocks');
    sheet.innerHTML = '';
    const cell = (row, node, rows = 1, columns = 1) => {
        const td = row.insertCell();
        td.rowSpan = rows;
        td.colSpan = columns;
        if (!node) return;
        td.textContent = /^[sp]/.test(node.id) ? convert(node.text, true) : convert(KitchenRecipe.scaleLine(node.text, factor));
        td.className = node.id[0] === 's' ? 'table-step' : 'table-row';
        td.dataset.id = node.id;
        td.tabIndex = 0;
    };
    if (table.prep.length) {
        const prep = sheet.appendChild(document.createElement('table'));
        table.prep.forEach((text, i) => cell(prep.insertRow(), { id: `p${i}`, text }));
    }
    for (const block of blocks) {
        // A table gets a name when there are several, or when its name was taken away.
        if (block.title || blocks.length > 1 || KitchenTable.find(table, block.id).title === '') {
            const name = sheet.appendChild(document.createElement('h2'));
            name.textContent = block.title || 'Add a name';
            name.className = block.title ? '' : 'table-unnamed';
            name.dataset.id = `t${block.id}`;
            name.tabIndex = 0;
            name.title = 'Click to rename';
        }
        const grid = sheet.appendChild(document.createElement('table'));
        for (const line of block.lines) {
            const row = grid.insertRow();
            for (const { node, rows, columns } of line) cell(row, node, rows, columns);
        }
    }
    if (loose.length) {
        sheet.appendChild(document.createElement('h2')).textContent = blocks.length ? 'Not in a step' : 'Ingredients';
        const grid = sheet.appendChild(document.createElement('table'));
        for (const node of loose) cell(grid.insertRow(), node);
    }
    const isOld = changed && table.from !== from;
    const isEmpty = !table.rows.length && !table.steps.length && !table.prep.length;
    tableEl('message').textContent = isEmpty ? 'This recipe has no ingredients and steps yet. Mark them in the cookbook first.'
        : isOld ? 'The recipe was changed after you corrected this table. \u201cMake again\u201d reads it anew.'
            : loose.length && blocks.length ? `${loose.length === 1 ? 'One ingredient was' : `${loose.length} ingredients were`} not found in the steps. Click ${loose.length === 1 ? 'it' : 'one'} to choose where it goes.`
                : 'Read from left to right. Click a box or a name to correct it.';
    tableEl('sheet').classList.toggle('hidden', isEmpty);
    document.getElementById('btn-table-again').classList.toggle('hidden', !changed);
    for (const id of ['btn-table-print', 'btn-table-pdf', 'btn-table-add']) document.getElementById(id).disabled = isEmpty;
}

/** Keep the table after a correction. */
function keepTable() {
    const { table, recipe, path, from } = tableNow;
    table.from = from;
    tableNow.changed = true;
    const saved = structuredClone(table);
    if (path) editCooking(path, { table: saved });
    else recipe.table = saved;
    saveMetadata();
    renderTable();
}

async function makeTableAgain() {
    const answer = await askBook({
        title: 'Make the table again?',
        text: 'Your corrections are removed, and the table is made new from the ingredients and steps.',
        choices: [{ value: 'again', label: 'Make again', main: true }, { value: '', label: 'Cancel' }]
    });
    if (!answer || !tableNow) return;
    if (tableNow.path) editCooking(tableNow.path, { table: null });
    else { delete tableNow.recipe.table; delete tableNow.recipe.tableChecked; }
    saveMetadata();
    renderTableChecked();
    tableNow.changed = false;
    tableNow.table = KitchenTable.fromRecipe(tableNow.recipe);
    renderTable();
}

// ---- Correcting a box ----------------------------------------------------------------------

function editTableCell(id) {
    const { table } = tableNow;
    const isPrep = id[0] === 'p', isStep = id[0] === 's', isName = id[0] === 't';
    const node = isName ? { text: KitchenTable.find(table, id.slice(1))?.title || '' } : isPrep ? { text: table.prep[Number(id.slice(1))] } : KitchenTable.find(table, id);
    if (!node || node.text === undefined) return;
    tableCell = id;
    tableEl('edit-title').textContent = isName ? 'Name of this table' : isPrep ? 'Preparation' : isStep ? 'Step' : tableNow.factor === 1 && !tableNow.units ? 'Ingredient' : 'Ingredient, as written in the recipe';
    tableEl('edit-text').value = node.text;
    tableEl('edit-where').classList.toggle('hidden', isPrep || isName);
    for (const button of ['btn-table-step-after', 'btn-table-row-here']) document.getElementById(button).classList.toggle('hidden', isPrep || isName);
    document.getElementById('btn-table-row-here').textContent = isStep ? 'Add ingredient' : 'Add ingredient below';
    if (!isPrep && !isName) {
        const none = new Option(isStep ? 'Nothing, it is the last step' : 'Not in a step', '');
        const steps = KitchenTable.targets(table, id).map(s => new Option(KitchenTable.describe(table, s), s.id));
        tableEl('edit-into').replaceChildren(none, ...steps);
        tableEl('edit-into').value = node.into;
    }
    if (!tableEl('edit').open) tableEl('edit').showModal();
    tableEl('edit-text').focus();
    tableEl('edit-text').select();
}

/** Take over what was typed. Returns false when nothing is left of the text, so the box stays as it was. */
function keepTableCell() {
    if (!tableCell || !tableNow) return false;
    const { table } = tableNow;
    const text = tableEl('edit-text').value.replace(/\s+/g, ' ').trim();
    if (!text && tableCell[0] !== 't') return false;
    let isNew = false;
    if (tableCell[0] === 't') {
        const step = KitchenTable.find(table, tableCell.slice(1));
        isNew = (step.title || '') !== text;
        step.title = text;
    } else if (tableCell[0] === 'p') {
        const i = Number(tableCell.slice(1));
        isNew = table.prep[i] !== text;
        table.prep[i] = text;
    } else {
        const node = KitchenTable.find(table, tableCell);
        const into = tableEl('edit-into').value;
        isNew = node.text !== text || node.into !== into;
        node.text = text;
        node.into = into;
    }
    if (isNew) keepTable();
    return true;
}

function closeTableCell() {
    const id = tableCell;
    tableCell = null;
    if (tableEl('edit').open) tableEl('edit').close();
    tableEl('blocks').querySelector(`[data-id="${id}"]`)?.focus();
}

/** A new box next to the one that is open. It opens right away to be named. */
function addTableCell(add) {
    keepTableCell();
    const node = add(tableNow.table, tableCell);
    keepTable();
    editTableCell(node.id);
}

// ---- Printing ------------------------------------------------------------------------------

/** Small enough for one page, when it is still good to read. */
function fitTable() {
    const sheet = tableEl('sheet');
    let fit = 1;
    sheet.classList.add('measuring');
    for (; fit > TABLE_SMALLEST; fit -= 0.05) {
        sheet.style.width = `${TABLE_PAGE.width / fit}px`;
        if (sheet.scrollWidth * fit <= TABLE_PAGE.width + 1 && sheet.offsetHeight * fit <= TABLE_PAGE.height) break;
    }
    sheet.classList.remove('measuring');
    sheet.style.width = '';
    sheet.style.setProperty('--fit', Math.max(fit, TABLE_SMALLEST).toFixed(2));
}

/** Only windows are printed, so a table in the panel is copied for the printer. */
async function withTableOnPaper(print) {
    fitTable();
    const box = document.getElementById('print-pages');
    if (tableNow.docked) box.appendChild(tableEl('sheet').cloneNode(true));
    try { return await print(); }
    finally { box.innerHTML = ''; }
}

/** Like the cookbook, a table is only given out with an author or a source. */
async function tableIsNamed() {
    const { recipe, book, path } = tableNow;
    if (path ? KitchenOwnRecipe.hasSource(recipe) : KitchenCookbook.hasSource(recipe)) return true;
    if (book) {
        if (await askForSource(book, recipe) && !tableNow?.docked) { tableEl('view').classList.add('hidden'); tableNow = null; }
    } else tableEl('message').textContent = 'The recipe needs an author or a source first. Use \u201cFile\u201d and \u201cEdit Recipe\u201d to enter it.';
    return false;
}

async function printTable() {
    if (!await tableIsNamed() || !await askForCoffee('Print', 'Your table is ready to be printed.')) return;
    const res = await withTableOnPaper(() => window.kvAPI.printRecipe(true));
    if (!res.success && !res.canceled) alert('The table could not be printed. ' + res.error);
}

async function saveTablePdf() {
    if (!await tableIsNamed() || !await askForCoffee('Save as PDF', 'Your table is ready to be saved.')) return;
    const name = `${tableNow.recipe.title} - recipe table`;
    const res = await withTableOnPaper(() => window.kvAPI.saveRecipePdf(name, true));
    if (res.canceled) return;
    if (!res.success) { alert('The PDF could not be saved. It may be open in another program.\n\n' + res.error); return; }
    const button = document.getElementById('btn-table-pdf');
    button.textContent = 'Saved';
    setTimeout(() => { button.textContent = 'Save as PDF'; }, 1800);
}

document.addEventListener('DOMContentLoaded', () => {
    const on = (id, type, fn) => document.getElementById(id).addEventListener(type, fn);
    on('btn-draft-table', 'click', () => openTable({ recipe: editedDraft, book: myBook() }));
    on('btn-table-close', 'click', closeTable);
    on('btn-table-print', 'click', printTable);
    on('btn-table-pdf', 'click', saveTablePdf);
    on('btn-table-again', 'click', makeTableAgain);
    on('btn-table-add', 'click', () => {
        const step = KitchenTable.addStep(tableNow.table);
        keepTable();
        editTableCell(step.id);
    });
    on('table-view', 'keydown', (e) => { if (e.key === 'Escape' && !tableNow?.docked) { e.stopPropagation(); closeTable(); } });
    // The panel can get wider or narrower.
    new ResizeObserver(() => { if (tableNow?.docked && !tableNow.zoomed) zoomTable(0); }).observe(tableEl('area'));
    on('table-blocks', 'click', (e) => { const td = e.target.closest('[data-id]'); if (td) editTableCell(td.dataset.id); });
    on('table-blocks', 'keydown', (e) => {
        if (!e.target.dataset.id || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        editTableCell(e.target.dataset.id);
    });
    on('btn-table-done', 'click', () => { keepTableCell(); closeTableCell(); });
    on('btn-table-step-after', 'click', () => addTableCell(KitchenTable.addStep));
    on('btn-table-row-here', 'click', () => addTableCell(KitchenTable.addRow));
    on('btn-table-remove', 'click', () => {
        if (tableCell[0] === 't') KitchenTable.find(tableNow.table, tableCell.slice(1)).title = '';
        else if (tableCell[0] === 'p') tableNow.table.prep.splice(Number(tableCell.slice(1)), 1);
        else KitchenTable.remove(tableNow.table, tableCell);
        keepTable();
        closeTableCell();
    });
    // Escape or a click next to it: nothing is changed.
    on('table-edit', 'close', () => { if (tableCell) closeTableCell(); });
    on('table-edit', 'mousedown', (e) => { if (e.target === tableEl('edit')) closeTableCell(); });
    on('table-edit', 'keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && e.target === tableEl('edit-text')) { e.preventDefault(); keepTableCell(); closeTableCell(); }
    });
});
