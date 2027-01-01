/**
 * KitchenKeeper: a recipe of a cookbook for more or fewer servings. The ingredients and the yield of the cookbook's own copy
 * are rewritten, so they can still be edited by hand. Only works on data, so it is used by the app and by the tests.
 *
 * draft.amounts = { factor, yield, lines, rows, note } is only there while a recipe is changed. yield, lines and rows (of a corrected
 * table) are [now, as written, factor of what is written], so changing it again starts from the original and not from rounded amounts.
 */
(function (root) {
    const node = typeof module !== 'undefined' && module.exports;
    const { NUMBER, scaleLine, scaleYield, yieldNumber, showNumber } = node ? require('./recipe-text.js') : root.KitchenRecipe;

    const isHeading = (line) => /:\s*$/.test(line);
    const linesOf = (text) => String(text || '').split('\n').map(t => t.trim());
    const near = (a, b) => Math.abs(a - b) < 0.001;
    const factorOf = (draft) => draft.amounts?.factor || 1;

    const IN_STEP = new RegExp(`(?<![\\p{L}\\d.,/⁄])${NUMBER}[ -]?(?:cups?|tablespoons?|tbsps?|teaspoons?|tsps?|grams?|gr?|kg|ml|cl|l|liters?|litres?|ounces?|oz|pounds?|lbs?|quarts?|pints?|sticks?|eggs?|EL|TL|Tassen?|Gramm|Esslöffel|Teelöffel|Eier|tasses?|cuill[eè]res?|œufs?|oeufs?|tazas?|cucharad(?:it)?as?|huevos?)(?![\\p{L}])`, 'iu');

    const COUNTED = new RegExp(`(?<![\\p{L}\\d.,/⁄])${NUMBER} (?!(?:min|hour|hr|sec|day|inch|stunde|heure|hora|sekunde)\\p{L}*)(\\p{L}+)(?: (\\p{L}+))?`, 'giu');

    /** [now, as written, factor] of a text. One that was typed in since then is meant for the amount it was typed for. */
    function takeEntry(text, known, factor) {
        const i = known.findIndex(entry => entry[0] === text);
        return i < 0 ? [text, text, factor] : known.splice(i, 1)[0];
    }

    function changeAll(texts, known, from, to, scale = scaleLine) {
        const left = [...(known || [])];
        return texts.map(text => {
            const [, written, base] = takeEntry(text, left, from);
            return [near(base, to) ? written : scale(written, to / base), written, base];
        });
    }

    /** What is said below the recipe in the book. The steps are not changed, so the reader has to know. */
    function noteFor(made, written, factor) {
        const number = yieldNumber(written);
        const change = number && made ? `The ingredients are for ${made}. The original recipe makes ${written}.`
            : `The ingredients are for ${near(factor, 0.5) ? 'half the recipe' : `${showNumber(factor)} times the recipe`}.`;
        return `${change} Amounts, times and pan sizes in the steps are for the original recipe.`;
    }

    /** Make the recipe for another amount. factor: times the original, 1 puts it back as written. */
    function setFactor(draft, factor) {
        const old = draft.amounts || {}, from = factorOf(draft);
        if (near(factor, 1)) factor = 1;
        const lines = linesOf(draft.ingredients);
        const entries = changeAll(lines.filter(t => t && !isHeading(t)), old.lines, from, factor);
        const next = [...entries];
        draft.ingredients = lines.map(t => (t && !isHeading(t) ? next.shift()[0] : t)).join('\n');
        const [made] = changeAll([draft.yield || ''], old.yield && [old.yield], from, factor, scaleYield);
        draft.yield = made[0];
        const tableRows = draft.table?.rows || [];
        const rows = changeAll(tableRows.map(r => r.text), old.rows, from, factor);
        tableRows.forEach((row, i) => { row.text = rows[i][0]; });
        // The sentence in the note is kept up to date. It stays away when the user took it out.
        const note = factor === 1 ? '' : noteFor(made[0], near(made[2], 1) ? made[1] : '', factor);
        const notes = String(draft.note || '').split('\n'), at = old.note ? notes.indexOf(old.note) : -1;
        if (at >= 0) notes.splice(at, 1, ...(note ? [note] : []));
        else if (note && !old.note) notes.push(note);
        draft.note = notes.join('\n').replace(/^\n+/, '');
        if (factor === 1) delete draft.amounts;
        else draft.amounts = { factor, yield: made, lines: entries, ...(rows.length ? { rows } : {}), note };
    }

    /** The recipe with the amounts of the original, to compare it with the original. */
    function asWritten(draft) {
        if (!draft.amounts) return draft;
        const { lines, yield: made } = draft.amounts, left = [...lines];
        const back = (text, known) => { const [, written, base] = takeEntry(text, known, 0); return base === 1 ? written : text; };
        return { ...draft, yield: back(draft.yield || '', [made]), ingredients: linesOf(draft.ingredients).map(t => back(t, left)).join('\n') };
    }

    /** Do something with the lines of the original, such as marking them as ingredients, and put the chosen amount back. */
    function whileAsWritten(draft, work) {
        const factor = factorOf(draft);
        if (factor === 1) { work(); return; }
        const { note } = draft.amounts, before = draft.note;
        setFactor(draft, 1);
        const hadNote = draft.note !== before;
        work();
        setFactor(draft, factor);
        if (!hadNote) { // it was taken out before
            draft.note = String(draft.note).split('\n').filter(t => t !== draft.amounts.note).join('\n');
            draft.amounts.note = note;
        }
    }

    /** { number, unit } the recipe makes now, or null when the yield is no plain number. */
    function madeNow(draft) {
        const entry = draft.amounts?.yield;
        if (!entry || entry[0] !== (draft.yield || '')) return yieldNumber(draft.yield);
        const written = yieldNumber(entry[1]);
        return written && { number: Math.round(written.number * factorOf(draft) / entry[2] * 100) / 100, unit: written.unit };
    }

    /** The numbers of the steps that name an amount, such as "2 cups", or a number of an ingredient, such as "1/2 lemon". */
    function stepsWithAmounts({ steps, ingredients }) {
        const stem = (word) => word.toLowerCase().replace(/e?s$/, '');
        const things = new Set(linesOf(ingredients).flatMap(t => t.split(',')[0].match(/\p{L}{4,}/gu) || []).map(stem));
        const names = (t) => IN_STEP.test(t) || [...t.matchAll(COUNTED)].some(m => things.has(stem(m[1])) || things.has(stem(m[2] || '')));
        return linesOf(steps).filter(t => t && !isHeading(t)).flatMap((t, i) => (names(t) ? [i + 1] : []));
    }

    /** How many ingredients have no amount that can be changed, such as "salt to taste". */
    const unchanged = (draft) => (draft.amounts?.lines || []).filter(([now, written, base]) => now === written && !near(base, factorOf(draft))).length;

    const api = { factorOf, setFactor, asWritten, whileAsWritten, madeNow, stepsWithAmounts, unchanged };
    if (node) module.exports = api;
    else root.KitchenServings = api;
})(typeof window !== 'undefined' ? window : globalThis);
