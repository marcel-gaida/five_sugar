/**
 * KitchenKeeper: the steps of a recipe, the times in them, and ingredients for more or fewer servings.
 * Works on the same text as ingredients.js. Used by the app and by the tests.
 */
(function (root) {
    const node = typeof module !== 'undefined' && module.exports;
    const { toLines, tidyLines, toColumns, clean, plainText, isAmount, isPartName, keepParts, STOP, HEADING } = node ? require('./ingredients.js') : root.KitchenIngredients;

    // ---- Amounts -------------------------------------------------------------------

    const FRACTIONS = { '½': 1 / 2, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 1 / 4, '¾': 3 / 4, '⅕': 1 / 5, '⅖': 2 / 5, '⅗': 3 / 5, '⅘': 4 / 5, '⅙': 1 / 6, '⅚': 5 / 6, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8 };
    const SIGNS = `[${Object.keys(FRACTIONS).join('')}]`;
    const NUMBER = `(?:\\d+\\s?${SIGNS}|\\d+[ -]\\d+[/⁄]\\d+|\\d+[/⁄]\\d+|\\d{1,3}(?:,\\d{3})+|\\d+(?:[.,]\\d+)?|${SIGNS})`;
    const METRIC = 'gram(?:m|me|o)?s?|gr|g|kg|kilos?|kilogram(?:m|me|o)?s?|mg|ml|milliliters?|millilitres?|mililitros?|cl|dl|liters?|litres?|litros?|l';
    const KITCHEN = 'cups?|tablespoons?|tbsps?\\.?|tbs|teaspoons?|tsps?\\.?|fl\\.? oz|fluid ounces?|ounces?|oz|pounds?|lbs?|quarts?|pints?|gallons?|sticks?|cuill[èe]res?|tasses?|tassen|tazas?|cucharad(?:it)?as?|onces?|onzas?|unzen?|libras?|livres?|pfund|esslöffel|teelöffel|EL|TL';
    const RANGE = `(${NUMBER})(?:(\\s?(?:-|–|—|to|or)\\s?)(${NUMBER}))?`;
    const FIRST = new RegExp(`^((?:about |approx\\.? |ca\\.? |generous |scant )?)${RANGE}([ -]?)(${METRIC}|${KITCHEN})?(?![\\p{L}\\d])`, 'iu');
    // The slash in "3 ounces/½ cup" stands between two amounts, the one in "1/2" does not.
    const LATER = new RegExp(`(^/?|[^\\p{L}\\d.,/⁄-]|(?<=\\p{L}\\.?)/)${RANGE}([ -]?)(${METRIC}|${KITCHEN})(?![\\p{L}\\d])`, 'giu');
    const SUM = new RegExp(`(?<![\\p{L}\\d.,/⁄-])(${NUMBER})\\s?\\+\\s?(${NUMBER})([ -]?)(${METRIC}|${KITCHEN})(?![\\p{L}\\d])`, 'giu');
    const AND_PART = new RegExp(`(?<![\\d.,/⁄])(\\d+) (?:and|&|und|et|y) (\\d[/⁄]\\d|${SIGNS})`, 'gi');
    const PACKED = /\b(?:cans?|tins?|jars?|packages?|packets?|pkgs?|bags?|box(?:es)?|bottles?|envelopes?|containers?|blocks?|tubs?|cartons?|each)\b/i;
    const isMetric = (unit) => new RegExp(`^(?:${METRIC})$`, 'i').test(unit);

    function toNumber(text) {
        const t = text.trim();
        if (/^\d{1,3}(?:,\d{3})+$/.test(t)) return Number(t.replace(/,/g, ''));
        const sign = t.match(new RegExp(`^(\\d*)\\s?(${SIGNS})$`));
        if (sign) return Number(sign[1] || 0) + FRACTIONS[sign[2]];
        const parts = t.match(/^(?:(\d+)[ -])?(\d+)[/⁄](\d+)$/);
        if (parts) return Number(parts[1] || 0) + Number(parts[2]) / (Number(parts[3]) || 1);
        return Number(t.replace(',', '.'));
    }

    const PARTS = [[0, ''], [1 / 8, '1/8'], [1 / 4, '1/4'], [1 / 3, '1/3'], [3 / 8, '3/8'], [1 / 2, '1/2'], [5 / 8, '5/8'], [2 / 3, '2/3'], [3 / 4, '3/4'], [7 / 8, '7/8'], [1, '']];

    /** 1.5 is shown as "1 1/2" in kitchen measures, and as "1.5" in metric ones. */
    function showNumber(value, metric, decimal, near8) {
        if (metric) return String(value >= 10 ? Math.round(value) : Math.round(value * 10) / 10 || Math.round(value * 100) / 100);
        if (decimal) return String(Math.round(value * 100) / 100);
        const whole = Math.floor(value + 1e-9);
        const [near, text] = PARTS.reduce((best, p) => Math.abs(p[0] - (value - whole)) < Math.abs(best[0] - (value - whole)) ? p : best);
        if ((Math.abs(near - (value - whole)) > 0.035 && !(near8 && value >= 0.25)) || (!whole && near === 0)) return String(Math.round(value * 100) / 100);
        const full = near === 1 ? whole + 1 : whole;
        return [full || '', text].filter(Boolean).join(' ') || '0';
    }

    /** Small cups become spoons and many spoons become cups, so the amount can be measured. */
    function handyUnit(value, unit) {
        const kind = /^cups?$/i.test(unit) ? 'cup' : /^(?:tablespoons?|tbsps?\.?|tbs)$/i.test(unit) ? 'tbsp' : /^(?:teaspoons?|tsps?\.?)$/i.test(unit) ? 'tsp' : null;
        const words = /^t(?:bs?p?|sp)/i.test(unit) ? { tbsp: 'tbsp', tsp: 'tsp', cup: 'cup' } : { tbsp: 'tablespoon', tsp: 'teaspoon', cup: 'cup' };
        const even = (n) => Math.abs(n - Math.round(n)) < 0.01;
        if (kind === 'cup' && value < 0.249) return [value * 16, words.tbsp];
        if (kind === 'tbsp' && value < 0.99) return [value * 3, words.tsp];
        if (kind === 'tbsp' && value >= 4 && even(value / 4)) return [value / 16, words.cup];
        if (kind === 'tsp' && value >= 3 && even(value / 3)) return handyUnit(value / 3, words.tbsp);
        return [value, unit];
    }

    const WORD_UNITS = /^(?:cup|tablespoon|teaspoon|ounce|pound|quart|pint|gallon|stick|gram|kilogram|kilo|liter|litre|milliliter|millilitre|fluid ounce|taza|cucharad(?:it)?a|onza|libra|once|livre|gramme|gramo|litro)s?$/i;
    const agree = (unit, value) => /^Tassen?$/.test(unit) ? (value > 1.001 ? 'Tassen' : 'Tasse') : /^tasses?$/i.test(unit) ? unit.replace(/s$/i, '') + (value > 1.001 ? 's' : '') : WORD_UNITS.test(unit) ? unit.replace(/s$/i, '') + (value > 1.001 ? 's' : '') : unit;

    function scaled(factor, first, middle, second, space, unit) {
        const metric = isMetric(unit || '');
        const decimal = /\d[.,]\d{1,2}(?!\d)/.test(second || first); // "0.7 ounce" stays exact
        // Cups, spoons and counted things are measured in parts: "3/4 teaspoon", not "0.71 teaspoon".
        const inParts = !unit || /^(?:cup|t)/i.test(unit);
        const high = toNumber(second || first) * factor;
        if (second) return showNumber(toNumber(first) * factor, metric, decimal, inParts) + middle + showNumber(high, metric, decimal, inParts) + space + (unit ? agree(unit, high) : '');
        const [value, handy] = unit ? handyUnit(high, unit) : [high, ''];
        return showNumber(value, metric, decimal, inParts) + (unit && !space && !metric ? ' ' : space) + (unit ? agree(handy, value) : '');
    }

    /** One ingredient for another number of servings. The size of a can, a pan or a piece stays. */
    function scaleLine(line, factor) {
        if (!factor || factor === 1) return line;
        // "Garlic: 2 cloves"
        const named = line.match(/^(\p{L}[^:]{0,60}:\s*)(?=[\d½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])/u);
        if (named) return named[1] + scaleLine(line.slice(named[1].length), factor);
        line = line.replace(AND_PART, '$1 $2') // "2 and 1/2 cups"
            .replace(/(?<![\d.,/⁄])(\d+) (tasses?|tazas?) (?:et |y )?(\d[/⁄]\d|[½⅓⅔¼¾])(?= d)/i, '$1 $3 $2') // "1 taza y 1/2 de leche"
            .replace(/(?<![\d.,/⁄])(\d{1,3})\.(\d{3})(?=\s?(?:g|gr|ml|gram\p{L}*)(?![\p{L}]))/giu, '$1$2'); // "1.000 g" in German and Spanish
        // "1/4 + 1/8 cup" is one amount.
        line = line.replace(SUM, (all, a, b, space, unit) => showNumber(toNumber(a) + toNumber(b), isMetric(unit)) + space + unit);
        const first = line.match(FIRST);
        let head = '', rest = line;
        if (first) {
            const after = line.slice(first[0].length);
            // "1 (14-ounce) can", "2 x 400 g cans" and "2 14-ounce cans": only the count changes.
            const pack = !first[6] && (/^\s*\(\s*[\d½¼¾⅓⅔]/.test(after) || /^\s*[x×]\s*\d/i.test(after) || /^\s+\d+(?:\.\d+)?[ -](?:ounce|oz|pound|lb|inch|g|ml)\b/i.test(after));
            head = first[1] + scaled(factor, first[2], first[3], first[4], first[5], first[6]);
            // "4-inch piece of ginger" is a size.
            if (/^[ -]?(?:inch(?:es)?|cm|["”]|°|%)/i.test(after)) return line;
            // The words of a counted thing stay, so "1 egg" becomes "2 egg". Common ones are put right.
            rest = first[6] ? after : agreeThing(after, toNumber(first[4] || first[2]), toNumber(first[4] || first[2]) * factor);
            if (pack || (!first[6] && PACKED.test(after)) || /\beach\b/i.test(after)) return head + rest;
        } else if (!isAmount(line)) return line;
        return head + rest.replace(LATER, (all, before, a, middle, b, space, unit) => before + scaled(factor, a, middle, b, space, unit));
    }

    const THINGS = 'egg|egg yolk|egg white|yolk|clove|onion|lemon|lime|orange|apple|banana|carrot|shallot|scallion|can|tin|jar|package|packet|envelope|slice|sprig|sheet|stalk|head|piece|breast|thigh|zucchini|cucumber|pepper|tomatoe|potatoe';
    function agreeThing(text, was, now) {
        const many = (n) => n > 1.001;
        if (many(was) === many(now)) return text;
        if (/^\s+bunch(?:es)?\b/i.test(text)) return text.replace(/(bunch)(?:es)?/i, many(now) ? '$1es' : '$1');
        // Only the thing that is counted, before any comma or bracket.
        return text.replace(new RegExp(`^((?:\\s*\\([^)]*\\))?\\s+(?:(?:extra[- ]large|large|medium|small|big|whole|ripe|fresh|garlic|yellow|red|white|green|bay|cinnamon) )*)(${THINGS})(s?)(?=$|[\\s,(])`, 'i'), (all, before, thing) => {
            const next = text.slice(all.length);
            if (/^egg$/i.test(thing) && /^ (?:yolk|white)/i.test(next)) return all;
            const o = /oe$/i.test(thing);
            return before + (many(now) ? thing + 's' : o ? thing.slice(0, -1) : thing);
        }).replace(/^(\s+(?:(?:extra[- ]large|large|medium|small) )?)egg (yolk|white)s?(?=$|[\s,(])/i, (all, before, part) => `${before}egg ${part}${many(now) ? 's' : ''}`);
    }

    /** How much a recipe makes. "4 layer cake" is one cake, so it is made two times. */
    function scaleYield(text, factor) {
        if (!text || !factor || factor === 1) return text || '';
        const [, before, made] = text.match(/^((?:(?:serves|servings?|makes|yields?|for)\s*:?\s*)?)(.*)$/is);
        const next = /^(?:\D*\d+[ -](?:layer|tier|inch|cm)|\D*$)/i.test(made) ? made : scaleLine(made, factor);
        if (next === made) return `${text} \u00d7 ${showNumber(factor)}`;
        return before + next.replace(/^1 (?:servings|portions|cookies|buns|rolls|pieces|slices|muffins|cupcakes|bars|cakes|pies|tarts|pizzas|(?:pie )?crusts)(?![\p{L}])/iu, t => t.slice(0, -1))
            .replace(/^(?!1 |0|\d\/)([\d ./]+ )(serving|portion|cookie|cake|pie crust|pie(?! crust)|tart|pizza)(?![\p{L}])/iu, '$1$2s').replace(/^(?!1 |0|\d\/)([\d ./]+ )loaf\b/i, '$1loaves');
    }

    /** { number, unit } of "14 buns", to choose how many. null when it is not one plain number. */
    function yieldNumber(text) {
        const found = String(text || '').match(/^(?:(?:serves|servings?|makes|yields?|for|about|approx\.?|ca\.?)\s*:?\s*)*(\d+)(?![\d.,/⁄]|\s?[-–—½⅓⅔¼¾⅛⅜⅝⅞]|\s(?:to|or|and|\d)\b|\s(?:layer|tier|inch|cm)\b)\s*([^(/,;]*)/i);
        if (!found || !Number(found[1])) return null;
        const unit = found[2].trim();
        return { number: Number(found[1]), unit: unit.length > 24 ? '' : unit.toLowerCase() };
    }

    // Weight of common ingredients: the words in a recipe, and the name in conversionData.js.
    const WEIGHTS = [
        [/\b(?:almond|coconut|rice|oat|chickpea|semolina|spelt|corn|potato|buckwheat|tapioca|soy|teff|gluten[- ]free)\b.*\bflour\b/, null],
        [/\bbread flour\b/, 'Bread Flour'], [/\bcake flour\b/, 'Unbleached Cake Flour'], [/\bpastry flour\b/, 'Pastry Flour'], [/\bself[- ]rising flour\b/, 'Self-Rising Flour'],
        [/\brye flour\b/, 'Medium Rye Flour'], [/\bwhole[- ]?wheat flour\b/, 'Whole Wheat Flour (Premium 100%)'], [/\bflour\b/, 'All-Purpose Flour'],
        [/\b(?:powdered|confectioners?[’']?|icing) sugar\b/, "Confectioners' sugar (unsifted)"], [/\bbrown sugar\b/, 'Brown sugar (dark or light, packed)'],
        [/\b(?:coconut|maple|vanilla|pearl|palm|raw|turbinado|demerara) sugar\b/, null], [/\bsugar snap\b/, null], [/\bsugar\b/, 'Sugar (granulated white)'],
        [/\bbuttermilk\b/, 'Buttermilk'], [/\bpeanut butter\b/, 'Peanut butter'], [/\b(?:almond|cookie|cocoa|apple|nut|cashew) butter\b/, null], [/\bbutter\b/, 'Butter'],
        [/\bcream cheese\b/, 'Cream cheese'], [/\bsour cream\b/, 'Sour cream'], [/\b(?:heavy|whipping|light|double|single) (?:whipping )?cream\b/, 'Cream (heavy cream, light cream, or half & half)'],
        [/\b(?:coconut|condensed|evaporated|powdered|dry|dried|almond|oat|soy)\b.*\bmilk\b/, null], [/\bmilk chocolate\b/, null], [/\bmilk\b/, 'Milk (fresh)'],
        [/\bchocolate chips\b/, 'Chocolate Chips'], [/\bcocoa powder\b|\bunsweetened cocoa\b/, 'Cocoa (unsweetened)'], [/\bcorn ?starch\b/, 'Cornstarch'],
        [/\bhoney\b/, 'Honey'], [/\bmaple syrup\b/, 'Maple syrup'], [/\bcorn syrup\b/, 'Corn syrup'], [/\bmolasses\b/, 'Molasses'],
        [/\bolive oil\b/, 'Olive oil'], [/\b(?:vegetable|canola|neutral|sunflower) oil\b/, 'Vegetable oil'], [/\bshortening\b/, 'Vegetable shortening'],
        [/\b(?:yogurt|yoghurt)\b/, 'Yogurt'], [/\bricotta\b/, 'Cheese (Ricotta)'], [/\bmascarpone\b/, 'Mascarpone cheese'], [/\bparmesan\b/, 'Cheese (grated Parmesan)'],
        [/\b(?:rolled|old[- ]fashioned|quick[- ]cooking) oats\b/, 'Oats (old-fashioned or quick-cooking)'], [/\braisins\b/, 'Raisins (loose)'], [/\bpumpkin pur[ée]e\b/, 'Pumpkin purée'],
        [/\bwater(?!melon| chestnut)\b/, 'Water']
    ];

    /** "2 cups flour" weighs about 240 g. Null when the recipe has a weight, or the ingredient isn't known well enough. */
    function gramsOf(line, table) {
        const first = line.match(FIRST);
        const cups = { c: 16, t: 1 };
        if (!first || !first[6] || new RegExp(`${NUMBER}[ -]?(?:g|gr|grams?|kg)(?![\\p{L}])`, 'iu').test(line)) return null;
        const unit = first[6].toLowerCase();
        const spoons = /^cups?$/.test(unit) ? cups.c : /^(?:tablespoons?|tbsps?\.?|tbs)$/.test(unit) ? cups.t : /^(?:teaspoons?|tsps?\.?)$/.test(unit) ? 1 / 3 : 0;
        // "1 cup plus 2 tablespoons" and "cups of this or that" would be wrong.
        if (!spoons || /^\s*(?:plus|\+|and)\b/i.test(line.slice(first[0].length)) || /\bor\b/i.test(line.split(',')[0].slice(first[0].length))) return null;
        const thing = line.slice(first[0].length).split(/[,(]/)[0].toLowerCase();
        const name = WEIGHTS.find(([words]) => words.test(thing))?.[1];
        const entry = name && table.find(k => k.name === name);
        const size = entry && entry.volume.match(/^([\d/ ]+?) ?(cup|tablespoon|teaspoon)/);
        if (!size) return null;
        const each = Number(entry.grams) / (toNumber(size[1]) * { cup: 16, tablespoon: 1, teaspoon: 1 / 3 }[size[2]]);
        const grams = (n) => { const g = toNumber(n) * spoons * each; return g >= 20 ? Math.round(g / 5) * 5 : Math.round(g) || 1; };
        return first[4] ? `${grams(first[2])} to ${grams(first[4])} g` : `${grams(first[2])} g`;
    }

    /** How many people or pieces the recipe is for, from texts such as "Serves 4 to 6". */
    function servingsIn(text) {
        const t = clean(text);
        const found = t.match(/\b(?:serves|servings?|portions?|yields?|makes|personen|für|raciones|porciones|para)\b\s*:?\s*(?:about |approx\.? |ca\.? )?(\d{1,3})(?![\d/.,]|\s?[½¼¾⅓⅔]| \d+[/⁄]|\s*(?:g|ml|cups?|quarts?|pints?|liters?|inch|minutes?|hours?|calories|kcal)\b)/i) ||
            t.match(/\b(\d{1,3})(?:\s?[-–]\s?\d{1,3})?\s*(?:servings|portions|portionen|personen|personnes|personas|raciones|porciones|people)\b/i);
        const n = found && Number(found[1]);
        return n > 0 ? n : null;
    }

    // ---- Times ---------------------------------------------------------------------

    const TIME_WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30, half: 0.5 };
    const COUNT = `(${NUMBER}|an?|one|two|three|four|five|ten|fifteen|twenty|thirty)`;
    const LONG = { h: 3600, m: 60, s: 1 };
    const TIME = new RegExp(`(?<![\\p{L}\\d./⁄°-])(?:(half an hour)|${COUNT}(?:\\s?(?:-|–|—|to|or)\\s?${COUNT})?[ -]?(hours?|hrs?|h|stunden?|heures?|minutes?|mins?|min\\.|minuten|seconds?|secs?|sekunden)(?![\\p{L}])(?:(?:,? and |,? )(half|${NUMBER})(?: (minutes?|mins?|minuten))?)?)`, 'giu');

    /** The times in a step: { at, text, seconds }. For "25 to 30 minutes" the shorter one, to look in time. */
    function timesIn(text) {
        const found = [];
        for (const m of text.matchAll(TIME)) {
            const count = (w) => TIME_WORDS[w.toLowerCase()] ?? toNumber(w);
            let seconds, shown = m[0];
            if (m[1]) seconds = 1800;
            else {
                const size = LONG[/^st|^heu/i.test(m[4]) ? 'h' : m[4][0].toLowerCase()];
                seconds = count(m[2]) * size;
                const more = m[5] && (m[5].toLowerCase() === 'half' ? size / 2 : m[6] ? toNumber(m[5]) * 60 : 0);
                if (more) seconds += more;
                else if (m[5]) shown = shown.replace(new RegExp(`(?:,? and |,? )${m[5].replace(/[/.]/g, '\\$&')}$`, 'i'), '');
            }
            // "every 10 minutes" and "24 hours ago" would be no timer, a day or more isn't one either.
            if (!(seconds >= 5 && seconds <= 24 * 3600) || /^ ago\b/i.test(text.slice(m.index + shown.length))) continue;
            found.push({ at: m.index, text: shown, seconds: Math.round(seconds) });
        }
        return found;
    }

    // ---- Steps ---------------------------------------------------------------------

    const STEPS = /^(?:(?:cooking |baking |recipe |step[- ]by[- ]step )?(?:directions?|instructions?|steps?|method|procedure)|preparation|to make\b.{0,60}|how to (?:make|cook|prepare)\b.{0,60}|d[ée]roul[ée]|pr[ée]paration|zubereitung|anleitung|[ée]tapes|preparaci[óo]n|elaboraci[óo]n|instrucciones|procedimiento|modo de preparaci[óo]n|pasos)\s*:?$/i;
    const AFTER = /^(?:(?:recipe |cook[’']s |chef[’']s |baker[’']s )?(?:notes?|tips?)|nutrition\b.*|storage|make[- ]ahead\b.*|tasting notes|pairs well with\b.*|variations?|reviews?|comments?|related\b.*|more recipes\b.*|did you make\b.*|you may also like\b.*|keep screen awake.*|leave a (?:comment|review|reply).*|frequently asked.*|equipment|video)\s*:?$/i;
    const COUNTER = /^(?:step\s*)?(\d{1,2})\s?[.):](?!\d)\s*|^step\s*(\d{1,2})\s*[-–:]?\s*/i;
    const NOT_STEP = /^(?:advertisement|photo by\b.*|dotdash meredith.*|simply recipes\b.*|gather your ingredients\.?|save|print|share|step \d+|enjoyed this (?:dish|recipe)\b.*|(?:https?:\/\/|www\.)\S+|[\w.-]+\.(?:com|fr|de|org|net))$/i;

    /** Steps with the name of the part that starts there: [{ text, part }] */
    const tidyNamed = (list) => {
        const steps = [];
        let part;
        for (const step of list) {
            part = step.part || part;
            const text = clean(step.text).replace(COUNTER, '').trim();
            if (text.length <= 3 || NOT_STEP.test(text) || text === steps[steps.length - 1]?.text) continue;
            steps.push({ text, part });
            part = undefined;
        }
        return steps;
    };
    const tidySteps = (list) => tidyNamed(list.map(text => ({ text }))).map(s => s.text);

    /** A heading that is not a part of the recipe, such as "Directions" or "Notes" */
    const isSectionEnd = (t) => STEPS.test(t) || AFTER.test(t) || NOT_STEP.test(t);

    function stepsFromData(doc) {
        const found = [];
        let yields = null;
        const texts = (node) => typeof node === 'string' ? node.split(/\n+/) : Array.isArray(node) ? node.flatMap(texts)
            : !node || typeof node !== 'object' ? [] : node.itemListElement ? texts(node.itemListElement) : [node.text || node.name || ''];
        const visit = (node) => {
            if (Array.isArray(node)) { node.forEach(visit); return; }
            if (!node || typeof node !== 'object') return;
            if ([node['@type']].flat().includes('Recipe')) {
                yields ??= [node.recipeYield].flat().map(y => parseInt(String(y ?? '').match(/\d+/)?.[0], 10)).find(n => n > 0) ?? null;
                const steps = tidySteps(texts(node.recipeInstructions).map(t => plainText(doc, t)));
                if (steps.length) { found.push(steps); return; }
            }
            Object.values(node).forEach(visit);
        };
        doc.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
            try { visit(JSON.parse(s.textContent)); } catch (e) { /* not readable, look at the page itself */ }
        });
        return { steps: found[0] || [], servings: yields };
    }

    const CARD_STEPS = ['.wprm-recipe-instruction-text', '.wprm-recipe-instruction', '.tasty-recipes-instructions li', '.mv-create-instructions li', '[itemprop="recipeInstructions"] li',
        '.mntl-sc-block-group--LI', '[class*="instruction" i] li', '[class*="direction" i] li', '[class*="preparation" i] li', '[class*="method" i] li', 'li[class*="instruction" i]', 'li[class*="step" i]'];
    const BLOCKS = 'p, li, div, h1, h2, h3, h4, h5, h6, span[style*="display:block"], span[style*="display:flex"]';

    /** Without pictures' captions and scripts. */
    const wordsOf = (el) => {
        const copy = el.cloneNode(true);
        copy.querySelectorAll('figure, figcaption, script, style, button, noscript').forEach(x => x.remove());
        return copy.textContent;
    };

    function linesOf(doc) {
        return [...doc.querySelectorAll(BLOCKS)].filter(el => !el.querySelector(BLOCKS) && !el.closest('figure, script, style, nav, footer'))
            .flatMap(el => el.innerHTML.split(/<br\s*\/?>/i).map(part => clean(plainText(doc, part)))).filter(Boolean);
    }

    /** { steps, servings } of a saved web page. */
    function stepsFromDocument(doc) {
        const data = stepsFromData(doc);
        const lines = data.steps.length && data.servings ? [] : linesOf(doc);
        const servings = data.servings || lines.filter(t => t.length < 60).map(servingsIn).find(Boolean) ||
            lines.map((t, i) => /^(?:servings?|serves|yields?|makes)\s*:?$/i.test(t) ? parseInt(lines[i + 1], 10) : 0).find(n => n > 0) || null;
        if (data.steps.length) return { steps: data.steps, servings };

        for (const selector of CARD_STEPS) {
            const steps = tidySteps([...doc.querySelectorAll(selector)].filter(el => !el.querySelector('li')).map(wordsOf)).filter(t => t.length > 12);
            if (steps.length > 1 && !steps.every(isAmount)) return { steps, servings };
        }
        let best = [];
        lines.forEach((line, at) => {
            if (!STEPS.test(line)) return;
            let to = lines.findIndex((t, i) => i > at && (AFTER.test(t) || HEADING.test(t) || STEPS.test(t)));
            if (to < 0) to = Math.min(lines.length, at + 40);
            const steps = tidySteps(lines.slice(at + 1, to)).filter(t => t.length > 20);
            if (steps.length > best.length) best = steps;
        });
        return { steps: best, servings };
    }

    /** The steps on a page of a PDF or a photo. numbered: { number, text, x } when they have numbers. named: [{ text, part }], the steps with their parts. */
    function stepsFromPage(items, picture = false) {
        const lines = picture ? tidyLines(toLines(items)) : toLines(items);
        const servings = lines.filter(l => l.text.length < 80).map(l => servingsIn(l.text)).find(Boolean) || null;
        const numbered = [], plain = [];
        const marks = lines.filter(l => [STEPS, AFTER, HEADING, STOP].some(r => r.test(clean(l.text))));
        for (const column of toColumns(joinCounters(lines))) {
            let step = null, before = null, para = null, title; // title: the name of a part, for the next step
            // The text is often indented, so the heading can be in a column of its own.
            let headed = STEPS.test(clean(nearestMark(marks, column.lines[0])?.text || ''));
            const widest = Math.max(...column.lines.map(l => l.x2));
            for (const line of column.lines) {
                const text = clean(line.text);
                const gap = before ? line.y - before.y : 0;
                const height = before ? Math.max(before.h, line.h) : line.h;
                before = line;
                if (!text) continue;
                if (STEPS.test(text)) { headed = true; step = para = title = null; continue; }
                if (AFTER.test(text) || HEADING.test(text) || STOP.test(text)) { headed = false; step = para = title = null; continue; }
                const count = text.match(COUNTER);
                const number = count && Number(count[1] || count[2]);
                if (number && number <= 40 && !isItem(text.slice(count[0].length))) {
                    step = { number, text: text.slice(count[0].length), h: line.h, y: line.y, x: column.x };
                    if (title && (number === 1 || title === title.toUpperCase())) step.part = title;
                    numbered.push(step);
                    para = title = null;
                    continue;
                }
                // A title in capitals, such as "ASSEMBLY", ends a list of steps.
                if (step && text.length < 50 && /\p{Lu}{4}/u.test(text) && text === text.toUpperCase()) { step = null; title = text; continue; }
                if (step) {
                    // A new paragraph in another size, or after a wide gap, is not part of the step.
                    if (gap > height * 3.2 || Math.abs(line.h - step.h) > step.h * 0.25 && step.text) { step = null; } else { step.text += (step.text && !/\w-$/.test(step.text) ? ' ' : '') + text; if (step.text === text) step.h = line.h; continue; }
                }
                const inText = para && gap < height * 1.65 && !/[.!?:]$/.test(para.text);
                const isTitle = !inText && /^\p{Lu}/u.test(text) && isPartName(text) && !isSectionEnd(text);
                if (isTitle) title = text;
                else if (text.length > 60 && !headed) title = null;
                if (!headed && (isAmount(text) || !/[a-z]{3}/i.test(text))) { para = null; continue; }
                const bullet = /^\s*[•●○▪■◦\-–*]\s/.test(line.text);
                const over = para && /[.!?]$/.test(para.text) && para.x2 < widest - line.h * 4;
                if (para && !bullet && !over && gap < height * 1.65 && Math.abs(line.h - para.h) < para.h * 0.2) para.text += (/\w-$/.test(para.text) ? '' : ' ') + text;
                else {
                    para = { text, h: line.h, headed };
                    if (!isTitle) { para.part = title; title = null; }
                    plain.push(para);
                }
                para.x2 = line.x2;
            }
        }
        const inOrder = numbered.filter(s => s.text.length > 8);
        // Real steps have a neighbor: the number before or after, or the same one in the list beside it.
        const near = inOrder.filter(s => inOrder.some(o => o !== s && Math.abs(o.number - s.number) <= 1)).length;
        if (inOrder.length && (inOrder.length === 1 || near >= inOrder.length / 2)) return { steps: tidySteps(inOrder.map(s => s.text)), named: tidyNamed(inOrder), numbered: inOrder, servings };
        const named = plain.filter(p => p.headed && p.text.length > 20);
        // Without a heading, whole sentences that tell what to do.
        const DO = /\b(?:add|bake|beat|boil|bring|chill|combine|cook|cool|cover|cut|drain|fold|freeze|fry|grease|heat|knead|melt|mix|place|pour|preheat|put|roll|serve|simmer|sprinkle|stir|transfer|whisk|m[ée]langer|ajouter|cuire|verser|geben|backen|r[üu]hren|a[ñn]adir|mezclar|hornear|batir|verter|cocinar|calentar|agregar)\b/i;
        const told = named.length ? named : plain.filter(p => p.text.length > 60 && (p.text.match(new RegExp(DO, 'gi')) || []).length > 1);
        return { steps: tidySteps(told.map(p => p.text)), named: tidyNamed(told), numbered: null, servings };
    }

    /** The steps of several pages in reading order. Lists side by side, such as dough and filling, go on over the page. */
    function joinPages(pages) {
        const servings = pages.map(p => p.servings).find(Boolean) || null;
        const chains = [];
        let turn = 0;
        for (const page of pages) {
            if (!page.numbered) { if (page.steps.length) chains.push({ steps: page.named, last: null }); continue; }
            for (const { number, text, x, part } of page.numbered) {
                const open = number > 1 ? chains.filter(c => c.last === number - 1) : [];
                // The list in the same column, and of those the one that was read last
                const away = (c) => Math.round(Math.abs(c.x - x) / 60);
                const chain = open.sort((a, b) => away(a) - away(b) || b.turn - a.turn)[0];
                turn++;
                if (chain) { chain.steps.push({ text, part }); Object.assign(chain, { last: number, x, turn }); }
                else chains.push({ steps: [{ text, part }], last: number, x, turn });
            }
        }
        const { lines, names } = keepParts(tidyNamed(chains.flatMap(c => c.steps)), false);
        return { steps: lines, stepParts: names, servings };
    }

    const nearestMark = (marks, line) => marks.filter(m => m.y < line.y && Math.abs(m.x - line.x) < 60).sort((a, b) => b.y - a.y)[0];

    /** "2 cups flour" after a number is an ingredient. "Warm the milk, sugar, 1 cup cream" and "Sprinkle with salt" are steps. */
    const isItem = (text) => /^[\d\u00bc-\u00be\u2150-\u215e]/.test(text) && isAmount(text);

    /** Some books put the number of a step in its own column, left of the text. */
    function joinCounters(lines) {
        const used = new Set();
        for (const line of lines) {
            if (!/^\d{1,2}[.)]?$/.test(line.text)) continue;
            const text = lines.filter(l => l !== line && l.x > line.x && l.x - line.x2 < line.h * 5 && l.y > line.y - line.h * 0.6 && l.y - line.y < l.h * 0.8 && l.text.length > 15 && !isItem(l.text)).sort((a, b) => a.x - b.x)[0];
            if (!text || COUNTER.test(text.text)) continue;
            text.text = `${parseInt(line.text, 10)}. ${text.text}`;
            used.add(line);
        }
        return lines.filter(l => !used.has(l));
    }

    const api = { NUMBER, FIRST, toNumber, showNumber, scaleLine, scaleYield, yieldNumber, gramsOf, servingsIn, timesIn, linesOf, stepsFromDocument, stepsFromPage, joinPages, isSectionEnd };
    if (node) module.exports = api;
    else root.KitchenRecipe = api;
})(typeof window !== 'undefined' ? window : globalThis);
