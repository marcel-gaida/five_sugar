/**
 * KitchenKeeper: half, double, triple or any amount of an open recipe, and US or metric measures next to its own,
 * when its ingredients are known for sure:
 * recipes in a cookbook and recipes that were written here. See tableRecipe in table-view.js.
 * Nothing in the recipe is changed. Cooking, printing and the shopping list use the choice too.
 * The amount is kept until the app closes. The measures are kept for each recipe: draft.units, or state.metadata.cooking[path].units.
 */

const recipeFactors = new Map(); // path of a recipe that was written here, or id of one in a cookbook, to its factor
const factorKey = (source) => source && (source.path || source.recipe.id);
const factorOf = (source) => recipeFactors.get(factorKey(source)) || 1;

/** The amount chosen for the open recipe. other: for a recipe without known ingredients. */
function openFactor(other) {
    const source = tableRecipe();
    return source ? factorOf(source) : other;
}

/** Called from the row above the recipe, from cooking and from printing. */
function keepFactor(factor) {
    const source = tableRecipe();
    if (!source) return;
    if (factor === 1) recipeFactors.delete(factorKey(source));
    else recipeFactors.set(factorKey(source), factor);
    renderLayoutSwitch();
}

/** { lang, native, to } of a recipe. to is empty while it is shown in its own measures. */
function unitsOf(source) {
    const system = KitchenUnits.systemOf(source.recipe);
    const chosen = source.path ? cookingOf(source.path).units : source.recipe.units;
    return { ...system, to: chosen && chosen !== system.native ? chosen : '' };
}

/** What puts the other measures into a text: (text, isStep) => text. In steps that is temperatures and sizes only. */
function converterOf(source) {
    const units = source && { ...unitsOf(source), table: KA_INGREDIENTS };
    return units?.to ? (text, isStep) => KitchenUnits.convert(text, units, isStep) : (text) => text;
}
const openConverter = () => converterOf(tableRecipe());

const UNITS_NOTE = 'Converted amounts are rounded.';
const eachLine = (text, change) => String(text || '').split('\n').map(line => /:\s*$/.test(line) ? line : change(line.trim())).join('\n');
const factorText = (factor) => factor === 0.5 ? 'half the recipe' : `${KitchenRecipe.showNumber(factor)} times the recipe`;
const STEPS_STAY = 'Amounts, times and pan sizes in the steps are for the original recipe.';

/** A copy of the recipe with other amounts and measures, for the page of the cookbook. It says so below the steps. */
function scaledRecipe(source) {
    const { recipe } = source;
    const factor = factorOf(source), isConverted = !!unitsOf(source).to, convert = converterOf(source);
    const table = (text, isStep) => convert(isStep ? text : KitchenRecipe.scaleLine(text, factor), isStep);
    if (factor === 1 && !isConverted) return withBookTable(recipe, recipe);
    return withBookTable({
        ...recipe,
        yield: convert(KitchenRecipe.scaleYield(recipe.yield, factor), true),
        ingredients: eachLine(recipe.ingredients, line => convert(KitchenRecipe.scaleLine(line, factor))),
        steps: eachLine(recipe.steps, line => convert(line, true)),
        note: [convert(recipe.note || '', true), factor !== 1 && `The ingredients are for ${factorText(factor)}. ${STEPS_STAY}`, isConverted && UNITS_NOTE].filter(Boolean).join('\n')
    }, recipe, table);
}

/** A recipe that was written here is a page of its own. Its text stays, because notes and highlights hold on to it. */
function scalePage(source) {
    const { recipe } = source;
    const factor = factorOf(source), convert = converterOf(source);
    const doc = document.getElementById('html-view').contentDocument;
    if (!doc?.head) return;
    if (!doc.getElementById('kk-scale')) {
        const style = doc.createElement('style');
        style.id = 'kk-scale';
        style.textContent = '[data-kk-scaled] { font-size: 0 !important; } [data-kk-scaled]::before { content: attr(data-kk-scaled); font-size: 16px; } .yield[data-kk-scaled]::before { font-size: 15px; } .source [data-kk-scaled]::before { font-size: 12px; } [data-kk-add]::after { content: attr(data-kk-add); }';
        doc.head.appendChild(style);
    }
    const show = (el, text) => { if (text === el.textContent.trim()) el.removeAttribute('data-kk-scaled'); else el.setAttribute('data-kk-scaled', text); };
    for (const li of doc.querySelectorAll('[data-kk-list="ingredients"] li')) show(li, convert(KitchenRecipe.scaleLine(li.textContent.trim(), factor)));
    for (const li of doc.querySelectorAll('[data-kk-list="steps"] li')) addToStep(li, source);
    const made = doc.querySelector('p.yield');
    if (!made) return;
    const makes = convert(KitchenRecipe.scaleYield(recipe.yield, factor), true);
    show(made, makes);
    const last = [...doc.querySelectorAll('.source p')].pop(); // "Total Time: 1 hour; Yield: 12 pieces"
    const old = `Yield: ${made.textContent}`;
    if (last && !last.querySelector('a') && last.textContent.endsWith(old)) show(last, last.textContent.slice(0, -old.length) + `Yield: ${makes}`);
}

/** Put "(175°C)" behind "350°F" in a step of such a page. It is only shown, so the text and the notes on it stay the same. */
function addToStep(li, source) {
    for (const old of li.querySelectorAll('[data-kk-add]')) {
        const box = old.parentNode;
        old.remove();
        box.normalize();
    }
    const units = unitsOf(source);
    for (const { at, text } of units.to ? KitchenUnits.additions(li.textContent, units, true).reverse() : []) {
        const walk = li.ownerDocument.createTreeWalker(li, NodeFilter.SHOW_TEXT);
        let left = at, node = walk.nextNode();
        while (node && left > node.length) { left -= node.length; node = walk.nextNode(); }
        if (!node) continue;
        const span = li.ownerDocument.createElement('span');
        span.dataset.kkAdd = text;
        node.parentNode.insertBefore(span, left < node.length ? node.splitText(left) : node.nextSibling);
    }
}

/** The row above the recipe. view: 'original', 'cookbook' or 'table'. */
function renderScale(source, view) {
    const el = (id) => document.getElementById(id);
    const lines = source ? String(source.recipe.ingredients || '').split('\n').map(t => t.trim()).filter(t => t && !/:$/.test(t)) : [];
    el('recipe-scale').classList.toggle('hidden', !lines.length);
    if (!source) return;
    const factor = factorOf(source);
    if (source.path) scalePage(source);
    const units = unitsOf(source);
    for (const button of document.querySelectorAll('#recipe-scale [data-units]')) {
        const on = button.dataset.units === (units.to || units.native);
        button.classList.toggle('active', on);
        button.setAttribute('aria-pressed', String(on));
        button.title = button.dataset.units === units.native ? 'The measures as they are written in the recipe' : `Show ${button.dataset.units === 'us' ? 'US' : 'metric'} measures next to the ones in the recipe`;
    }
    for (const button of document.querySelectorAll('#recipe-scale [data-factor]')) {
        const on = Math.abs(Number(button.dataset.factor) - factor) < 0.001;
        button.classList.toggle('active', on);
        button.setAttribute('aria-pressed', String(on));
    }
    const made = KitchenRecipe.yieldNumber(source.recipe.yield);
    el('scale-label').textContent = made ? 'Makes' : 'Times';
    el('scale-unit').textContent = made?.unit || '';
    el('scale-number').value = Math.round((made?.number || 1) * factor * 100) / 100;
    const same = factor === 1 ? [] : lines.filter(t => KitchenRecipe.scaleLine(t, factor) === t);
    const note = el('scale-note');
    const convert = converterOf(source);
    const hasOther = lines.some(t => convert(t) !== t) || String(source.recipe.steps || '').split('\n').some(t => convert(t, true) !== t);
    note.textContent = factor === 1 && !units.to ? '' : view === 'original' && !source.path ? 'The original file shows the recipe as written.'
        : [units.to && (hasOther ? `${UNITS_NOTE} Spoons stay as written.` : 'There is nothing to convert. The recipe gives both measures, or only spoons and pieces.'), factor !== 1 && STEPS_STAY, same.length && `${same.length === 1 ? 'One ingredient stays' : `${same.length} ingredients stay`} as written.`].filter(Boolean).join(' ');
    note.title = same.join('\n');
}

/** The original file of a cookbook recipe can't be changed, so its page in the cookbook is shown. */
function chooseFactor(factor) {
    const source = tableRecipe();
    if (!source) return;
    if (!(factor > 0) || factor > 100) { renderLayoutSwitch(); return; }
    keepFactor(factor);
    if (factor !== 1 && !source.path && !layoutShown && !tableNow?.docked) chooseLayout(true);
}

/** 'us' or 'metric'. The recipe's own measures are never replaced, so choosing them takes the other ones away. */
function chooseUnits(name) {
    const source = tableRecipe();
    if (!source) return;
    const units = name === unitsOf(source).native ? '' : name;
    if (source.path) editCooking(source.path, { units });
    else if (units) source.recipe.units = units;
    else delete source.recipe.units;
    saveMetadata();
    if (units && !source.path && !layoutShown && !tableNow?.docked) chooseLayout(true);
    else renderLayoutSwitch();
}

document.addEventListener('DOMContentLoaded', () => {
    for (const button of document.querySelectorAll('#recipe-scale [data-units]')) button.addEventListener('click', () => chooseUnits(button.dataset.units));
    for (const button of document.querySelectorAll('#recipe-scale [data-factor]')) button.addEventListener('click', () => chooseFactor(Number(button.dataset.factor)));
    document.getElementById('scale-number').addEventListener('change', (e) => {
        const made = KitchenRecipe.yieldNumber(tableRecipe()?.recipe.yield);
        chooseFactor(Number(e.target.value) / (made?.number || 1));
    });
});
