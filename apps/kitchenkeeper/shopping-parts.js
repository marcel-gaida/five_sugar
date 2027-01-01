/**
 * KitchenKeeper: an ingredient that a recipe needs in several parts is one line of its shopping list,
 * with every amount: "Sesame oil (1 teaspoon; 2 tablespoons)". Nothing is added up here.
 */
(function (root) {
    const node = typeof module !== 'undefined' && module.exports;
    const { FIRST } = node ? require('./recipe-text') : root.KitchenRecipe;
    const { plainName } = node ? require('./shopping-sum') : root.KitchenSum;

    const PINCH = /^(?:(?:an?|one|eine?|une|una) )?(?:(?:generous|good|big|large|small|große|gute|bonne|grosse|buena) )?(?:pinch(?:es)?|dash(?:es)?|handfuls?|drizzle|splash|prisen?|handvoll|pinc[ée]es?|poign[ée]es?|pizcas?|puñados?)(?=\s)/iu;
    const SIZE = /^\s+(?:extra[- ]large|large|medium|small|große?r?s?|mittelgroße?r?s?|kleine?r?s?|grande?s?|gros|petite?s?|moyen(?:ne)?s?|mediano?a?s?|pequeñ[oa]s?)(?=\s)/iu;
    const COUNTED = /^(?:[ -]?(?:inch(?:es)?|cm)|["\u201d])?\s*-?(?:cloves?|bunch(?:es)?|cans?|tins?|jars?|packages?|packets?|sprigs?|stalks?|heads?|slices?|pieces?|sheets?|leaves|knobs?|zehen?|bund|dosen?|stücke?|scheiben?|zweige?|päckchen|pck\.?|gousses?|bottes?|bo[iî]tes?|brins?|tranches?|morceaux?|sachets?|feuilles?|dientes?|manojos?|latas?|ramas?|rebanadas?|trozos?|sobres?|hojas?)(?=\s)/iu;
    const JOINED = /^\s*(?:\/|\+|plus|and|und|et|y|&)\s*(?=[\d\u00bc-\u00be\u2150-\u215e])/i;
    const OF = /^\s*(?:of |de la |de l['\u2019]|des |du |de |d['\u2019]|von )?\s*/i;
    const STATE = /^(?:(?:(?:freshly|finely|roughly|coarsely|thinly) (?:ground|chopped|sliced|diced|minced|grated|crushed)|softened|melted|chopped|sliced|diced|minced|sifted|cold|warm|hot|boiling|lukewarm|large|medium|small|weiche|kalte|warme) )+/i;
    const TASTE = /\s+(?:to taste|as needed|nach (?:geschmack|belieben)|(?:au|selon le) go[uû]t|al gusto)(?!\p{L}).*$/iu;
    const FOR = /\s+(?:for|für|zum|zur|pour|para) .+$/i;

    /** { name, amount, key } of a line, null when it can't be told apart. */
    function split(line) {
        const text = line.trim().replace(/\s+/g, ' ');
        const named = text.match(/^([^:\d]{2,60}):\s*(\S.*)$/);
        let amount = '', rest = text;
        const take = (length) => { amount += rest.slice(0, length); rest = rest.slice(length); };
        if (named) {
            [, rest, amount] = named;
        } else if (PINCH.test(text)) {
            take(text.match(PINCH)[0].length);
        } else {
            for (let first = rest.match(FIRST); first;) {
                take(first[0].length);
                const note = rest.match(/^\s*\([^)]*\)/);
                if (note) take(note[0].length);
                if (!first[6]) for (const more of [SIZE, COUNTED]) if (more.test(rest)) take(rest.match(more)[0].length);
                const joint = rest.match(JOINED);
                first = joint && rest.slice(joint[0].length).match(FIRST);
                if (first) take(joint[0].length);
            }
        }
        // "1/2 cup butter, softened (113 g)": the weight belongs to the amount.
        const weights = named ? [] : (rest.match(/\([^)]*\)/g) || []).filter(n => /\d/.test(n));
        rest = rest.replace(/\s*\([^)]*\)/g, '');
        const comma = rest.indexOf(',');
        const after = comma < 0 ? '' : rest.slice(comma + 1).trim();
        let name = (comma < 0 ? rest : rest.slice(0, comma)).replace(OF, '').trim();
        const use = name.match(TASTE) || name.match(FOR);
        if (use) name = name.slice(0, use.index);
        const more = after.match(/^(?:plus|and) (?:more|extra)(?!\p{L}).*$/iu) || ` ${after}`.match(FOR);
        const extra = [...weights, use?.[0].trim(), more?.[0].trim()].filter(Boolean).join(' ');
        amount = amount.replace(/^(?:Pinch|Dash|Handful|Generous|Splash|Drizzle)/, word => word.toLowerCase());
        if (!amount && !extra) amount = after || 'as needed';
        name = name.replace(STATE, '').trim();
        const key = plainName(name);
        if (!key || /[\d\u00bc-\u00be\u2150-\u215e]/.test(name)) return null;
        return { name, amount: [amount.trim(), extra].filter(Boolean).join(' '), key };
    }

    /** rows: [{ text, checked, refs }] of one recipe. What is ticked is kept apart. A line that is there once stays as it is. */
    function gather(rows) {
        const groups = new Map();
        rows.forEach((row, i) => {
            const line = split(row.text);
            const key = line ? `${row.checked ? 1 : 0}|${line.key}` : i;
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push({ row, line });
        });
        return [...groups.values()].map((group) => {
            const [{ row, line }] = group;
            if (group.length === 1) return row;
            const text = `${line.name[0].toUpperCase()}${line.name.slice(1)} (${group.map(g => g.line.amount).join('; ')})`;
            return { ...row, text, refs: group.flatMap(g => g.row.refs) };
        });
    }

    /**
     * Some recipes list everything once, and then again for the dough and the filling. Only the parts are bought.
     * lines with parts: { place: name } -> Map of the places that are left out, each with the places of the same ingredient.
     */
    function listedTwice(lines, parts = {}) {
        const start = Math.min(...Object.keys(parts).map(Number));
        const twice = new Map();
        if (start < 5 || start === Infinity) return twice;
        const words = lines.map(line => (split(line)?.key || plainName(line)).split(/ (?:or|oder|ou|o) /).map(name => name.split(' ')));
        const within = (a, b) => a.every(w => b.includes(w));
        // "Instant or active dry yeast" is the same as "yeast".
        const same = (one, other) => one.some(a => other.some(b => within(a, b) || within(b, a) || a.join('') === b.join('')));
        for (let i = 0; i < start; i++) {
            const places = words.flatMap((w, n) => n >= start && same(words[i], w) ? [n] : []);
            if (places.length) twice.set(i, places);
        }
        return twice.size >= start * 0.6 ? twice : new Map();
    }

    /** The lines that are not in the list yet. What is needed twice has to be there twice. */
    function missing(lines, items) {
        const have = new Map();
        for (const { text } of items) have.set(text.toLowerCase(), (have.get(text.toLowerCase()) || 0) + 1);
        return lines.filter((line) => {
            const left = have.get(line.toLowerCase()) || 0;
            have.set(line.toLowerCase(), left - 1);
            return left < 1;
        });
    }

    const api = { split, gather, listedTwice, missing };
    if (node) module.exports = api;
    else root.KitchenShopping = api;
})(typeof window !== 'undefined' ? window : globalThis);
