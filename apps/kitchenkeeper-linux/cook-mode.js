/**
 * KitchenKeeper: the cooking screen. Large steps, one of them marked, with timers and scaled ingredients.
 * The step, servings and ticked ingredients are kept until the app closes.
 */

const cookSessions = new Map(); // path and page to { step, factor, ticked, ingredients, steps, itemParts, stepParts, servings, picture }
let cookNow = null;

const isCooking = () => !document.getElementById('cook-view').classList.contains('hidden');

/** The open recipe, or the recipe on the open page of a book. */
const cookKey = () => state.viewer.activeFile.path + (state.viewer.pdfDoc?.numPages > SHORT_PDF ? '|' + state.viewer.pageNum : '');

/** Ingredients, steps and servings of the open recipe, read once. null when nothing was found. */
async function cookSession() {
    const key = cookKey();
    if (cookSessions.has(key)) return cookSessions.get(key);
    const found = await readIngredients();
    const { steps, stepParts, servings, picture } = await readSteps(found.page);
    if (!steps.length && !found.items.length) return null;
    const session = { step: 0, factor: 1, ticked: new Set(), ingredients: found.items, steps, itemParts: found.itemParts || {}, stepParts: stepParts || {}, servings, picture: !!(found.picture || picture) };
    if (!cookSessions.has(key)) cookSessions.set(key, session);
    return cookSessions.get(key);
}

async function startCooking() {
    const file = state.viewer.activeFile;
    if (!file || isCooking()) return;
    closeVideo();
    document.getElementById('cook-title').textContent = shownName(file).replace(/\.[^.]+$/, '');
    document.getElementById('cook-view').classList.remove('hidden');
    document.querySelector('.cook-side').appendChild(document.getElementById('timers'));
    updateAwake();

    cookNow = cookSessions.get(cookKey()) || null;
    document.getElementById('cook-body').classList.toggle('hidden', !cookNow);
    showCookMessage(cookNow ? '' : 'Reading the recipe\u2026');
    if (!cookNow) {
        let session;
        try {
            session = await cookSession();
        } catch (e) {
            console.error('Reading the recipe failed:', e);
            session = null;
        }
        if (state.viewer.activeFile !== file || !isCooking()) return;
        if (!session) {
            showCookMessage(state.viewer.pdfDoc?.numPages > SHORT_PDF
                ? 'No recipe was found here. Go to the page with the ingredients and start again.'
                : orNoReader(file, 'The steps of this recipe can\u2019t be read. You can still cook from the recipe itself.'));
            return;
        }
        cookNow = session;
    }
    cookNow.factor = openFactor(cookNow.factor);
    showCookMessage('');
    document.getElementById('cook-body').classList.remove('hidden');
    renderCook();
}

function showCookMessage(text) {
    const box = document.getElementById('cook-message');
    box.textContent = text;
    box.classList.toggle('hidden', !text);
    for (const id of ['cook-scale', 'cook-bar']) document.getElementById(id).classList.toggle('hidden', !!text);
}

function stopCooking() {
    if (!isCooking()) return;
    document.getElementById('cook-view').classList.add('hidden');
    document.body.appendChild(document.getElementById('timers'));
    updateAwake();
    document.getElementById('btn-start-cooking').focus({ preventScroll: true });
}

function renderCook() {
    renderCookScale();
    renderCookIngredients();
    renderCookSteps();
}

// ---- Servings --------------------------------------------------------------------

/** The factor chosen for this recipe, above it or in the cooking screen, also used by the shopping list. */
function chosenFactor() {
    return state.viewer.activeFile ? openFactor(cookSessions.get(cookKey())?.factor || 1) : 1;
}

function setFactor(factor) {
    if (!(factor > 0) || factor > 100) { renderCookScale(); return; }
    cookNow.factor = factor;
    keepFactor(factor);
    renderCookScale();
    renderCookIngredients();
}

function renderCookScale() {
    const { factor, servings } = cookNow;
    document.querySelectorAll('#cook-scale [data-factor]').forEach((b) => {
        const on = Math.abs(Number(b.dataset.factor) - factor) < 0.001;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
    });
    // Without servings in the recipe, the number is how many times it is made.
    document.getElementById('cook-servings-label').textContent = servings ? 'Servings' : 'Times';
    document.getElementById('cook-servings').value = Math.round((servings || 1) * factor * 100) / 100;
}

/** The name of a part, such as "Filling", above its lines. */
function partHeading(name, tag) {
    return Object.assign(document.createElement(tag), { className: 'recipe-part', textContent: name });
}

// ---- Ingredients -------------------------------------------------------------------

function renderCookIngredients() {
    const { ingredients, itemParts, factor, ticked, picture } = cookNow;
    const convert = openConverter();
    const list = document.getElementById('cook-ingredients');
    list.innerHTML = '';
    ingredients.forEach((line, i) => {
        const text = convert(KitchenRecipe.scaleLine(line, factor));
        const grams = state.settings.cookGrams ? KitchenRecipe.gramsOf(text, KA_INGREDIENTS) : null;
        const row = document.createElement('label');
        row.innerHTML = `<input type="checkbox" ${ticked.has(i) ? 'checked' : ''}><span>${escapeHtml(text)}${grams ? ` <em>about ${grams}</em>` : ''}</span>`;
        row.querySelector('input').onchange = (e) => { e.target.checked ? ticked.add(i) : ticked.delete(i); };
        if (itemParts[i]) list.appendChild(partHeading(itemParts[i], 'h3'));
        list.appendChild(row);
    });
    const notes = [];
    if (!ingredients.length) notes.push('No ingredients found.');
    if (picture) notes.push('Read from a picture. Compare the amounts with the recipe, fractions are often misread.');
    if (factor !== 1 && cookNow.steps.length) notes.push('Amounts and times in the steps are for the original recipe.');
    document.getElementById('cook-note').textContent = notes.join(' ');
    document.getElementById('btn-cook-grams').classList.toggle('active', !!state.settings.cookGrams);
    document.getElementById('btn-cook-grams').setAttribute('aria-pressed', String(!!state.settings.cookGrams));
    document.getElementById('btn-cook-list').classList.toggle('hidden', !ingredients.length);
    document.getElementById('btn-cook-list').textContent = 'Add to shopping list';
}

function addToShoppingList() {
    loadShoppingList();
    const items = state.shoppingList.items;
    const { ingredients, itemParts, ticked, factor } = cookNow;
    const skip = new Set(ticked);
    for (const [i, places] of KitchenShopping.listedTwice(ingredients, itemParts)) {
        if (ticked.has(i)) places.forEach(n => skip.add(n));
        skip.add(i);
    }
    const convert = openConverter();
    const lines = KitchenShopping.missing(ingredients.filter((_, i) => !skip.has(i)).map(line => convert(KitchenRecipe.scaleLine(line, factor))), items);
    for (const text of lines) items.push({ id: crypto.randomUUID(), text, checked: false });
    const added = KitchenShopping.gather(lines.map(text => ({ text, refs: [] }))).length;
    if (added) saveShoppingList();
    renderShoppingList();
    document.getElementById('btn-cook-list').textContent = added ? `${added} added` : 'Already in the list';
}

// ---- Steps -------------------------------------------------------------------------

/** The sentence a time is in, as the name of its timer. */
function sentenceAt(text, at) {
    const start = Math.max(0, ...['. ', '! ', '; '].map(s => text.lastIndexOf(s, at) + (text.lastIndexOf(s, at) < 0 ? 0 : 2)));
    const end = text.slice(at).search(/[.!;](?:\s|$)/);
    return text.slice(start, end < 0 ? undefined : at + end).trim();
}

function renderCookSteps() {
    const list = document.getElementById('cook-steps');
    list.innerHTML = '';
    const convert = openConverter();
    cookNow.steps.forEach((step, i) => {
        const text = convert(step, true);
        const item = document.createElement('li');
        item.dataset.number = i + 1;
        let from = 0;
        for (const time of KitchenRecipe.timesIn(text)) {
            item.append(text.slice(from, time.at));
            const button = document.createElement('button');
            button.className = 'time-link';
            button.textContent = time.text;
            button.title = 'Start a timer';
            button.onclick = (e) => { e.stopPropagation(); addTimer(time.seconds, sentenceAt(text, time.at)); };
            item.append(button);
            from = time.at + time.text.length;
        }
        item.append(text.slice(from));
        item.onclick = () => goToStep(i);
        if (cookNow.stepParts[i]) list.appendChild(partHeading(cookNow.stepParts[i], 'li'));
        list.appendChild(item);
    });
    if (!cookNow.steps.length) list.textContent = 'The steps of this recipe can\u2019t be read. The ingredients can still be scaled here.';
    goToStep(cookNow.step);
}

function goToStep(number) {
    const last = cookNow.steps.length - 1;
    cookNow.step = Math.max(0, Math.min(number, last));
    [...document.querySelectorAll('#cook-steps li:not(.recipe-part)')].forEach((item, i) => {
        item.classList.toggle('current', i === cookNow.step);
        item.classList.toggle('past', i < cookNow.step);
        if (i === cookNow.step) {
            item.setAttribute('aria-current', 'step');
            item.scrollIntoView({ block: 'center', behavior: 'smooth' });
        } else item.removeAttribute('aria-current');
    });
    document.getElementById('cook-count').textContent = last >= 0 ? `Step ${cookNow.step + 1} of ${last + 1}` : '';
    document.getElementById('btn-step-back').disabled = cookNow.step <= 0;
    const done = cookedDates(state.viewer.activeFile.path).includes(isoDay());
    document.getElementById('btn-step-next').textContent = cookNow.step < last ? 'Next step' : done ? 'Close' : 'Cooked today';
}

/** After the last step, the button marks the recipe as cooked. */
function nextStep() {
    if (cookNow.step < cookNow.steps.length - 1) { goToStep(cookNow.step + 1); return; }
    const path = state.viewer.activeFile.path;
    if (!cookedDates(path).includes(isoDay())) {
        addCookedDate(path);
        afterCookingChange(path);
    }
    cookNow.step = 0;
    stopCooking();
}

document.addEventListener('DOMContentLoaded', () => {
    const on = (id, type, fn) => document.getElementById(id).addEventListener(type, fn);
    on('btn-start-cooking', 'click', startCooking);
    on('btn-close-cook', 'click', stopCooking);
    on('btn-step-next', 'click', nextStep);
    on('btn-step-back', 'click', () => goToStep(cookNow.step - 1));
    on('btn-cook-list', 'click', addToShoppingList);
    on('btn-cook-grams', 'click', () => {
        state.settings.cookGrams = !state.settings.cookGrams;
        saveSettings();
        renderCookIngredients();
    });
    on('cook-servings', 'change', (e) => setFactor(Number(e.target.value) / (cookNow.servings || 1)));
    document.querySelectorAll('#cook-scale [data-factor]').forEach(b => b.addEventListener('click', () => setFactor(Number(b.dataset.factor))));
    // Before the keys of the page below.
    document.addEventListener('keydown', (e) => {
        if (!isCooking()) return;
        e.stopImmediatePropagation();
        if (e.key === 'Escape') { stopCooking(); return; }
        if (!cookNow || e.target.tagName === 'INPUT') return;
        if (e.key === 'ArrowRight' || e.key === 'PageDown') { if (cookNow.step < cookNow.steps.length - 1) goToStep(cookNow.step + 1); }
        else if (e.key === 'ArrowLeft' || e.key === 'PageUp') goToStep(cookNow.step - 1);
        else return;
        e.preventDefault();
    }, true);
});
