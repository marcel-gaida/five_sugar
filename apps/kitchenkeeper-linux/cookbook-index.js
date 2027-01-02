/**
 * KitchenKeeper: the index at the end of a cookbook.
 * Finds the words that several recipes share, and keeps what the user added or left out.
 * book.index = { on, added: [word], removed: [word] }. A recipe has its own words in draft.index, separated by commas.
 */
(function (root) {
    // Not worth looking up: amounts, sizes, what is done to an ingredient, and what is in nearly every recipe.
    const SKIP = new Set(('a an and or the of for with without in on to into from as at by if your you plus more extra about each per such like i my our this that is are it its be not no than then until all any other half some'
        + ' cup c tablespoon tbsp tbs teaspoon tsp gram gr g kg kilo kilogram mg ml milliliter millilitre cl dl l liter litre oz ounce fl fluid lb pound quart qt pint gallon stick clove pinch dash drop can tin jar package packet pkg envelope sheet slice sprig bunch head stalk handful piece inch cm mm box bottle container serving recipe step note tip'
        + ' all-purpose powder soda large medium small big little fresh dry whole fine coarse thin thick raw ripe cold warm hot cool ice-cold soft firm light dark heavy low high fat full reduced free pure plain regular good quality best favorite favourite easy quick simple homemade classic perfect ultimate original optional needed taste purpose garnish topping room temperature kosher sea table neutral unsalted'
        + ' cooking baking serving dusting rolling greasing frying finishing chopping juice zest kitchen food network page chef test'
        + ' salt pepper water'
        + ' de du des la le les et au aux en un une d l pour cuillere soupe cafe gramme und mit der die das ein eine von fur zum etwas prise salz wasser pfeffer sel eau poivre').split(' '));
    const ACTION = /(?:.{3}ed|.{4}ly)$/;
    const NOT_ACTION = /seed$|^(?:jelly|parsley|barley|shredded wheat)$/;

    const single = (w) => (w.length < 4 ? w : /ies$/.test(w) ? w.slice(0, -3) + 'y' : /(?:oes|ches|shes|xes)$/.test(w) ? w.slice(0, -2) : /[^sui]s$/.test(w) ? w.slice(0, -1) : w).replace(/^(cook|brown)y$/, '$1ie');
    const wordsIn = (text) => String(text || '').toLowerCase().replace(/[\u2019']s\b/g, '').match(/[\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)*/gu) || [];
    /** The same for "Cookie" and "cookies". */
    const keyOf = (text) => wordsIn(text).map(single).join(' ');
    const listOf = (text) => String(text || '').split(',').map(t => t.replace(/\s+/g, ' ').trim()).filter(Boolean);
    /** "CHOCOLATE" and "chocolate" are both written "Chocolate". Short names like "BBQ" stay. */
    const written = (text) => { const t = text.replace(/[\p{L}\p{M}]{2,}/gu, w => (w === w.toUpperCase() && /[AEIOUY]/.test(plainWord(w)) ? w.toLowerCase() : w)); return t.charAt(0).toUpperCase() + t.slice(1); };
    const plainWord = (w) => w.normalize('NFD').replace(/\p{M}/gu, '');
    const skipped = (w) => w.length < 3 || SKIP.has(plainWord(w)) || SKIP.has(plainWord(single(w))) || (ACTION.test(w) && !NOT_ACTION.test(w));

    /** Words next to each other that may be in an index. */
    function runsIn(text) {
        const runs = [];
        for (const part of text.replace(/\([^)]*\)?/g, ' , ').split(/[^\p{L}\p{M}\s'\u2019-]+/u)) {
            let run = [];
            for (const w of wordsIn(part)) {
                if (!skipped(w)) { run.push(w); continue; }
                if (run.length) runs.push(run);
                run = [];
            }
            if (run.length) runs.push(run);
        }
        return runs;
    }

    /** Words that several recipes share, or that name a recipe: Map key -> { word, ids }. */
    function frequentWords(recipes) {
        const found = new Map();
        const add = (words, id, inName) => {
            const key = words.map(single).join(' ');
            if (!found.has(key)) found.set(key, { forms: new Map(), ids: new Set(), named: false, key });
            const entry = found.get(key);
            const form = words.join(' ');
            entry.forms.set(form, (entry.forms.get(form) || 0) + 1);
            entry.ids.add(id);
            entry.named ||= inName;
        };
        for (const r of recipes) {
            const rest = ` ${keyOf([r.ingredients, r.steps, r.intro].join(' \n '))} `;
            const use = (text, inName) => {
                for (const run of runsIn(text)) run.forEach((w, i) => {
                    // A name often holds the name of a website, so its words have to be in the recipe too.
                    const fits = (words) => !inName || rest.includes(` ${words.map(single).join(' ')} `);
                    if (fits([w])) add([w], r.id, inName);
                    if (run[i + 1] && fits([w, run[i + 1]])) add([w, run[i + 1]], r.id, inName);
                });
            };
            use(r.title || '', true);
            // After a comma it only says how to prepare it.
            for (const line of String(r.ingredients || '').split('\n')) if (!/:$/.test(line.trim())) use(line.replace(/\([^)]*\)?/g, ' ').split(',')[0], false);
        }
        const often = Math.max(3, recipes.length / 2);
        let list = [...found.values()].filter(e => (e.ids.size > 1 || (e.named && !e.key.includes(' '))) && (e.ids.size <= often || e.named));
        // "cream cheese" says more than "cheese", when it is all the cheese there is.
        const pairs = list.filter(e => e.key.includes(' '));
        list = list.filter(e => e.key.includes(' ') || !pairs.some(p => p.key.split(' ').includes(e.key) && p.ids.size === e.ids.size));
        list.sort((a, b) => b.ids.size - a.ids.size || b.named - a.named);
        return new Map(list.slice(0, Math.max(30, recipes.length * 3)).map(e => [e.key, { word: written([...e.forms].sort((a, b) => b[1] - a[1])[0][0]), ids: e.ids }]));
    }

    const settingsOf = (book) => ({ on: false, ...book.index, added: book.index?.added || [], removed: book.index?.removed || [] });

    /** The finished index: [{ word, recipes: [id], own }] from A to Z. own: added by the user. */
    function indexOf(book) {
        const { added, removed } = settingsOf(book);
        const left = new Set(removed.map(keyOf));
        const words = new Map([...frequentWords(book.recipes)].filter(([key]) => !left.has(key)));
        const own = new Set();
        const take = (word, ids) => {
            const key = keyOf(word);
            if (!key) return;
            if (!own.has(key)) words.set(key, { word: written(word), ids: new Set(words.get(key)?.ids) });
            own.add(key);
            ids.forEach(id => words.get(key).ids.add(id));
        };
        const texts = new Map(book.recipes.map(r => [r.id, ` ${keyOf([r.title, r.ingredients, r.steps, r.intro, r.note].join(' \n '))} `]));
        const using = (word) => book.recipes.filter(r => texts.get(r.id).includes(` ${keyOf(word)} `)).map(r => r.id);
        added.forEach(word => take(word, using(word)));
        for (const r of book.recipes) for (const word of listOf(r.index)) if (!left.has(keyOf(word))) take(word, [r.id, ...using(word)]);
        return [...words].map(([key, w]) => ({ word: w.word, recipes: book.recipes.filter(r => w.ids.has(r.id)).map(r => r.id), own: own.has(key) }))
            .sort((a, b) => a.word.localeCompare(b.word, undefined, { sensitivity: 'base' }));
    }

    /** Every word of a text with its place, as it is compared in the index. */
    function tokensIn(text) {
        return [...String(text || '').matchAll(/[\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)*/gu)]
            .filter(m => !(/^s$/i.test(m[0]) && /[\u2019']/.test(text[m.index - 1] || '')))
            .map(m => ({ from: m.index, to: m.index + m[0].length, key: single(m[0].toLowerCase()) }));
    }
    /** Where the words of the index are in a text: [{ from, to, key }]. words has the keys. The longest entry wins. */
    function placesOf(text, words) {
        const tokens = tokensIn(text), places = [];
        const longest = Math.max(0, ...[...words.keys()].map(k => k.split(' ').length));
        for (let i = 0; i < tokens.length; i++) {
            for (let n = Math.min(longest, tokens.length - i); n > 0; n--) {
                const key = tokens.slice(i, i + n).map(t => t.key).join(' ');
                if (!words.has(key)) continue;
                places.push({ from: tokens[i].from, to: tokens[i + n - 1].to, key });
                i += n - 1;
                break;
            }
        }
        return places;
    }
    /** The whole words between two places in a text, or the word at one place. */
    function wholeWords(text, from, to = from) {
        const tokens = tokensIn(text).filter(t => (from === to ? t.from <= from && t.to >= from : t.from < to && t.to > from));
        return tokens.length ? text.slice(tokens[0].from, tokens.at(-1).to) : '';
    }

    const without = (list, word) => list.filter(w => keyOf(w) !== keyOf(word));
    function addWord(book, word) {
        const index = settingsOf(book);
        if (!keyOf(word)) return false;
        book.index = { ...index, added: [...without(index.added, word), written(word.replace(/\s+/g, ' ').trim())], removed: without(index.removed, word) };
        return true;
    }
    function removeWord(book, word) {
        const index = settingsOf(book);
        book.index = { ...index, added: without(index.added, word), removed: [...without(index.removed, word), word] };
    }
    /** Take a word out of the ones that were left out. */
    function unhide(book, word) {
        const index = settingsOf(book);
        if (index.removed.some(w => keyOf(w) === keyOf(word))) book.index = { ...index, removed: without(index.removed, word) };
    }
    function restoreWord(book, word) {
        unhide(book, word);
        if (!indexOf(book).some(w => keyOf(w.word) === keyOf(word))) addWord(book, word);
    }

    /** A word that was marked in a recipe. */
    function markWord(book, recipe, word) {
        unhide(book, word);
        recipe.index = [...without(listOf(recipe.index), word), written(word.replace(/[\s,]+/g, ' ').trim())].join(', ');
    }
    /** Take a word out of the index, no matter who put it there. When only the mark in this recipe led to it, the entry stays for the other recipes. */
    function takeOut(book, word, recipe) {
        if (recipe) {
            recipe.index = without(listOf(recipe.index), word).join(', ');
            if (!indexOf(book).some(w => keyOf(w.word) === keyOf(word) && w.recipes.includes(recipe.id) && (w.own || settingsOf(book).on))) return;
        }
        for (const r of book.recipes) if (r.index) r.index = without(listOf(r.index), word).join(', ');
        const index = settingsOf(book);
        if (index.added.some(w => keyOf(w) === keyOf(word))) book.index = { ...index, added: without(index.added, word) };
        if (indexOf(book).some(w => keyOf(w.word) === keyOf(word))) removeWord(book, written(word));
    }

    const api = { indexOf, settingsOf, addWord, removeWord, unhide, restoreWord, markWord, takeOut, placesOf, wholeWords, written, listOf, keyOf };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.KitchenIndex = api;
})(typeof window !== 'undefined' ? window : globalThis);
