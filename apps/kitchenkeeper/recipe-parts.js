/**
 * KitchenKeeper: the parts of a recipe, such as "Dough" and "Filling", for the cooking screen and the printed sheet.
 * Names are { place in the list: name }. The lists themselves stay flat, so steps and ticks keep their numbers.
 */
(function (root) {
    const node = typeof module !== 'undefined' && module.exports;
    const { clean, plainText, isAmount, isPartName, keepParts, fromDocument } = node ? require('./ingredients.js') : root.KitchenIngredients;
    const { stepsFromDocument, isSectionEnd } = node ? require('./recipe-text.js') : root.KitchenRecipe;
    const { recipeInPage } = node ? require('./post-recipe.js') : root.KitchenPosts;

    const BLOCKS = 'p, li, div, h1, h2, h3, h4, h5, h6, span[style*="display:block"], span[style*="display:flex"]';
    /** Only letters and digits, so "1/2 cup" on the page is the same as the sign for a half in the data of the page. */
    const keyOf = (t) => t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
    const isName = (t) => isPartName(t) && !isSectionEnd(t);

    /** The texts of a page in order: { text, key, head }. head: it looks like a heading. */
    function unitsOf(doc) {
        const isItem = (li) => !li.querySelector('li');
        return [...doc.querySelectorAll(BLOCKS)].filter((el) => {
            if (el.closest('figure, script, style, nav, footer')) return false;
            if (el.localName === 'li' && isItem(el)) return true;
            const li = el.closest('li');
            return !(li && isItem(li)) && !el.querySelector(BLOCKS);
        }).flatMap((el) => {
            const big = !!el.closest('h2, h3, h4, h5, h6') || /group-?name|sub-?head|list-?heading/i.test(el.className);
            const bold = [...el.children].find(c => /^(?:strong|b)$/.test(c.localName));
            const head = big || (!!bold && el.localName !== 'li' && clean(bold.textContent) === clean(el.textContent));
            return el.innerHTML.split(/<br\s*\/?>/i).map(t => clean(plainText(doc, t))).filter(Boolean)
                .map(text => ({ text, key: keyOf(text), head: head || /:$/.test(text) || /^for the /i.test(text) }));
        });
    }

    const isSame = (unit, key) => unit.key === key || (key.length > 5 && unit.key.startsWith(key)) || (unit.key.length > 11 && key.startsWith(unit.key));

    /** Where the lines are on the page, in order. The list can be there twice, so the place with the most lines in it wins. */
    function placesOf(units, lines) {
        const keys = lines.map(keyOf);
        let best = { count: 0, places: [] };
        units.forEach((unit, start) => {
            if (!isSame(unit, keys[0])) return;
            let at = start - 1, count = 0;
            const places = keys.map((key) => {
                const found = units.findIndex((u, i) => i > at && i < at + 40 && isSame(u, key));
                if (found < 0) return -1;
                count++;
                return (at = found);
            });
            if (count > best.count) best = { count, places };
        });
        return best.count >= lines.length * 0.6 ? best.places : [];
    }

    /** The lines with the headings above them: [{ text, part }] */
    function nameLines(units, lines) {
        const places = lines.length ? placesOf(units, lines) : [];
        let before = -1;
        return lines.map((text, i) => {
            const at = places[i] ?? -1;
            if (at < 0) return { text };
            let part;
            // Above the first line only what is close to it, down from "Ingredients" or "Directions".
            for (let u = at - 1; u > (before < 0 ? Math.max(-1, at - 5) : before); u--) {
                if (before < 0 && !isName(units[u].text) && (units[u].head || units[u].text.length > 60)) break;
                if (units[u].head && isName(units[u].text)) { part = units[u].text; break; }
            }
            before = at;
            return { text, part };
        });
    }

    /** A line such as "Filling:" inside a list is the name of what comes after it. */
    function takeNames(lines) {
        let part;
        return lines.flatMap((line) => {
            if (/:$/.test(line.text) && line.text.length < 60 && !isAmount(line.text)) { part = line.text; return []; }
            const named = { text: line.text, part: part || line.part };
            part = undefined;
            return [named];
        });
    }

    const ownLines = (text) => takeNames(text.split('\n').filter(Boolean).map(t => ({ text: t })));

    /** { items, itemParts } of a page */
    function ingredientsIn(doc) {
        const own = recipeInPage(doc);
        const read = (all) => keepParts(takeNames(nameLines(unitsOf(doc), fromDocument(doc, all))), true);
        let { lines, names } = own ? keepParts(ownLines(own.ingredients), false) : read(true);
        // A list that is on the page twice has every name twice.
        if (!own && new Set(Object.values(names)).size < Object.keys(names).length) ({ lines, names } = read(false));
        return { items: lines, itemParts: names };
    }

    /** { steps, stepParts, servings } of a page */
    function stepsIn(doc) {
        const own = recipeInPage(doc);
        const { steps, servings } = stepsFromDocument(doc);
        const { lines, names } = keepParts(own ? ownLines(own.steps) : takeNames(nameLines(unitsOf(doc), steps)), false);
        return { steps: lines, stepParts: names, servings };
    }

    const api = { ingredientsIn, stepsIn };
    if (node) module.exports = api;
    else root.KitchenParts = api;
})(typeof window !== 'undefined' ? window : globalThis);
