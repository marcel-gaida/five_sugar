/**
 * KitchenKeeper: recipe tables as extra pages of a cookbook. They are optional: book.tables for the cookbook,
 * draft.inTables for each recipe. draft.tableChecked is the number of the text that the user compared the table with.
 */

const recipeNumber = (recipe) => textNumber(`${recipe.ingredients || ''}\n${recipe.steps || ''}`);
const canHaveTable = (draft) => !!(draft.ingredients || '').trim() && !!(draft.steps || '').trim();
const showsTable = (book, draft) => !!(book?.tables && draft.inTables && canHaveTable(draft));
const tableIsChecked = (draft) => draft.tableChecked === recipeNumber(draft);
const uncheckedTables = () => KitchenCookbook.inBookOrder(myBook()).filter(r => showsTable(myBook(), r) && !tableIsChecked(r));

/** The button in the table window. The check can be taken back, because the recipe or the table may change. */
function renderTableChecked() {
    const button = bookEl('btn-table-checked');
    button.classList.toggle('hidden', !!tableNow.docked || !tableNow.book?.tables);
    const isChecked = tableIsChecked(tableNow.recipe);
    button.textContent = isChecked ? 'Mark as not checked' : 'Mark as checked';
    button.title = isChecked ? 'You want to compare the table with the recipe again' : 'You compared the table with the recipe';
}

/** The recipe as it goes to the page, with its table when the cookbook wants one. change(text, isStep): other amounts or measures. */
function withBookTable(page, draft, change) {
    if (!showsTable(bookOfDraft(draft), draft)) return page;
    return { ...page, bookTable: KitchenTable.forBook(draft, change) };
}

/** A recipe with the measures and the table of the finished cookbook. */
function finishedRecipe(draft) {
    const { units } = myBook();
    const system = KitchenUnits.systemOf(draft);
    const change = units && units !== system.native ? (text, isStep) => KitchenUnits.convert(text, { ...system, to: units, table: KA_INGREDIENTS }, isStep) : undefined;
    return withBookTable(KitchenUnits.withMeasures(draft, units, KA_INGREDIENTS), draft, change);
}

function renderBookTables() {
    const book = myBook();
    bookEl('tables-on').checked = !!book.tables;
    bookEl('tables-edit').classList.toggle('hidden', !book.tables);
    if (!book.tables) return;
    const drafts = KitchenCookbook.inBookOrder(book), able = drafts.filter(canHaveTable);
    const chosen = able.filter(r => r.inTables).length;
    const all = bookEl('tables-all');
    all.checked = chosen > 0 && chosen === able.length;
    all.indeterminate = chosen > 0 && chosen < able.length;
    all.disabled = !able.length;
    bookEl('tables-list').replaceChildren(...drafts.map(draft => {
        const row = document.createElement('div');
        row.className = 'tables-row';
        row.dataset.id = draft.id;
        row.innerHTML = '<label class="book-check"><input type="checkbox"><span></span></label><small></small><button class="btn btn-secondary" title="Mark as not checked">Uncheck</button><button class="btn btn-secondary">Open table</button>';
        const [label, state, uncheck, button] = row.children;
        const box = label.firstChild, able = canHaveTable(draft);
        label.lastChild.textContent = draft.title;
        box.checked = able && !!draft.inTables;
        box.disabled = button.disabled = !able;
        const isChecked = able && tableIsChecked(draft);
        state.textContent = !able ? 'No ingredients or instructions' : isChecked ? 'Checked' : 'Not checked';
        state.classList.toggle('open', able && !isChecked);
        uncheck.classList.toggle('hidden', !isChecked);
        uncheck.setAttribute('aria-label', `Mark the table of ${draft.title} as not checked`);
        uncheck.onclick = () => { delete draft.tableChecked; changeBook(); bookEl('tables-list').querySelector(`[data-id="${draft.id}"] button:last-child`).focus(); };
        box.onchange = () => { putInTables([draft], box.checked); bookEl('tables-list').querySelector(`[data-id="${draft.id}"] input`).focus(); };
        button.setAttribute('aria-label', `Open the table of ${draft.title}`);
        button.onclick = () => openTable({
            recipe: draft, book,
            back: () => { renderBookTables(); bookEl('tables-list').querySelector(`[data-id="${draft.id}"] button:last-child`)?.focus(); }
        });
        return row;
    }));
}

function putInTables(drafts, on) {
    for (const draft of drafts) if (on) draft.inTables = true; else delete draft.inTables;
    changeBook();
}

/** Before the cookbook is saved: tables are made by simple rules, so somebody has to look at them. True to go on. */
async function tablesAreChecked() {
    const open = uncheckedTables();
    if (!open.length) return true;
    const names = open.slice(0, 10).map(r => `\u2022 ${r.title}`).join('\n') + (open.length > 10 ? `\n\u2022 and ${open.length - 10} more` : '');
    const answer = await askBook({
        title: open.length > 1 ? 'Have you checked these recipe tables?' : 'Have you checked this recipe table?',
        text: `${names}\n\nRecipe tables are made automatically and can be wrong. Please compare them with the recipe before you export.`,
        choices: [{ value: 'check', label: open.length > 1 ? 'Check them' : 'Check it', main: true }, { value: 'go', label: 'Export anyway' }, { value: '', label: 'Cancel' }]
    });
    if (answer === 'check') {
        shownSection = '-tables';
        renderCookbook();
        bookEl('tables-list').querySelector(`[data-id="${open[0].id}"] button:last-child`)?.focus();
    }
    return answer === 'go';
}

document.addEventListener('DOMContentLoaded', () => {
    bookEl('tables-on').addEventListener('change', (e) => {
        if (e.target.checked) myBook().tables = true; else delete myBook().tables;
        changeBook();
    });
    bookEl('tables-all').addEventListener('change', (e) => putInTables(myBook().recipes.filter(canHaveTable), e.target.checked));
    bookEl('btn-table-checked').addEventListener('click', () => {
        if (tableIsChecked(tableNow.recipe)) {
            delete tableNow.recipe.tableChecked;
            keepBook();
            renderTableChecked(); // the table stays open to look at it
            return;
        }
        tableNow.recipe.tableChecked = tableNow.from;
        keepBook();
        closeTable();
    });
});
