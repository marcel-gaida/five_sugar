/**
 * KitchenKeeper: puts the same ingredient from several recipes on one line of the shopping list.
 * Only equal units are added up. Anything that isn't clear stays on its own line.
 */
(function (root) {
    const node = typeof module !== 'undefined' && module.exports;
    const { FIRST, toNumber, scaleLine } = node ? require('./recipe-text') : root.KitchenRecipe;
    const { convert, systemOf } = node ? require('./recipe-units') : root.KitchenUnits;
    const UNITS = [['cup', /^cups?$/], ['tbsp', /^(?:tablespoons?|tbsps?\.?|tbs)$/], ['tsp', /^(?:teaspoons?|tsps?\.?)$/], ['g', /^(?:g|gr|gram(?:m|me|o)?s?)$/], ['kg', /^(?:kg|kilos?|kilograms?)$/],
        ['ml', /^(?:ml|millilit(?:er|re)s?)$/], ['l', /^(?:l|lit(?:er|re)s?)$/], ['oz', /^(?:oz\.?|ounces?)$/], ['lb', /^(?:lbs?\.?|pounds?)$/]];
    const EXTRA = /^(?:extra[- ]large|large|medium|small|fresh|freshly|ground|unsalted|salted|pure|fine|finely|whole|ripe|dried|boiled|melted|cold|warm|of) /;

    const unitName = (unit) => UNITS.find(([, words]) => words.test(unit.toLowerCase()))?.[0] || unit.toLowerCase().replace(/s$/, '');
    const single = (word) => word.length < 4 ? word : /ies$/.test(word) ? word.slice(0, -3) + 'y' : /oes$/.test(word) ? word.slice(0, -2) : /[^s]s$/.test(word) ? word.slice(0, -1) : word;
    const plainName = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}%]+/gu, ' ').trim().split(' ').map(single).join(' ');

    /** { amount, unit, name, text } of a line. amount is null when it can't be added up. */
    function parse(line) {
        const text = line.trim();
        const alone = { amount: null, unit: '', name: plainName(text.replace(FIRST, '').replace(/\(.*?\)/g, ' ').split(',')[0]) || plainName(text), text, key: 'text|' + plainName(text) };
        const first = text.match(FIRST);
        if (!first || first[4]) return alone; // no amount, or "2-3"
        const [head, , number, , , , unit = ''] = first;
        let rest = text.slice(head.length);
        if (!unit && /^\s*(?:\(\s*\d|[x\u00d7]\s*\d|[-"\u201d\u00b0%])/i.test(rest)) return alone; // a can or a piece of some size
        // The same amount in another unit, "1/2 cup (113 g)" or "1/2 cup/113 grams"
        rest = rest.replace(/\([^)]*\)/g, ' ').replace(/^\s*\/\s*[\d.,/ \u00bc-\u00be\u2150-\u215e]+\s*\p{L}+\.?(?=\s)/u, '');
        const name = rest.split(',')[0].replace(/\s+plus (?:more|extra).*$/i, '');
        const amount = toNumber(number);
        if (/[\d\u00bc-\u00be\u2150-\u215e]/.test(rest) || !name.trim() || !(amount > 0)) return alone;
        return { amount, unit, name: plainName(name), text, short: head + ' ' + name.trim(), key: `${unitName(unit)}|${plainName(name)}` };
    }

    const sortName = (name) => { let n = name; while (EXTRA.test(n)) n = n.replace(EXTRA, ''); return n; };

    /** The sum gets the other measures too, when the lines had them: "2 cups (240g) flour". table: KA_INGREDIENTS */
    function withOther(text, lines, table) {
        if (!table) return text;
        const { native, lang } = systemOf({ ingredients: text });
        const options = { to: native === 'us' ? 'metric' : 'us', native, lang, table };
        const hasBoth = (line) => convert(line.text, options) === line.text && convert(line.short, options) !== line.short;
        return lines.every(hasBoth) ? convert(text, options) : text;
    }

    /**
     * items: [{ text, checked, from }] -> [{ text, checked, items }]
     * What is ticked is kept apart, so an amount never includes what is already in the basket.
     */
    function combine(items, table) {
        const groups = new Map();
        for (const item of items) {
            const line = parse(item.text);
            const key = `${item.checked ? 1 : 0}|${line.key}`;
            if (!groups.has(key)) groups.set(key, { checked: !!item.checked, name: line.name, lines: [], items: [] });
            groups.get(key).lines.push(line);
            groups.get(key).items.push(item);
        }
        return [...groups.values()].map(({ checked, name, lines, items: of }) => {
            const [line] = lines;
            const sum = lines.reduce((n, l) => n + (l.amount || 0), 0);
            const text = lines.length === 1 || !line.amount ? line.text : withOther(scaleLine(line.short.replace(/\s+/g, ' '), sum / line.amount), lines, table);
            return { text, checked, name, items: of };
        }).sort((a, b) => a.checked - b.checked || sortName(a.name).localeCompare(sortName(b.name)) || a.text.localeCompare(b.text, undefined, { numeric: true }));
    }

    const api = { combine, parse, plainName };
    if (node) module.exports = api;
    else root.KitchenSum = api;
})(typeof window !== 'undefined' ? window : globalThis);
