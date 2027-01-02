/**
 * KitchenKeeper: find the ingredients in a recipe.
 * Works on positioned text of a PDF page, items are { text, x, y, w, h } with y at the baseline,
 * and on saved web pages. Used by the app and by the tests.
 */
(function (root) {
    const FRACTION = '[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]';
    const NUMBER = `(?:\\d+\\s?${FRACTION}|\\d+ \\d+[/⁄]\\d+|\\d+[/⁄]\\d+|\\d+(?:[.,]\\d+)?|${FRACTION})`;
    const AMOUNT = `(?:about |approx\\.? |ca\\.? )?${NUMBER}(?:\\s?(?:-|–|—|to|or|x|\\+)\\s?${NUMBER})*`;
    const UNIT = '(?:cups?|c\\.|tablespoons?|tbsps?|tbs|teaspoons?|tsps?|grams?|gr|g|kg|kilos?|kilograms?|mg|ml|milliliters?|millilitres?|cl|dl|l|liters?|litres?|oz|ounces?|fl|fluid|lbs?|pounds?|quarts?|qts?|pints?|gallons?|sticks?|cloves?|pinch(?:es)?|dash(?:es)?|drops?|cans?|tins?|jars?|packages?|packets?|pkgs?|envelopes?|sheets?|slices?|sprigs?|bunch(?:es)?|heads?|stalks?|handfuls?|pieces?|inch|cm|el|tl|prisen?|stück|cuill[èe]res?|gram(?:me|o)s?|gramm|litros?|mililitros?|tassen?|tasses?|tazas?|cucharad(?:it)?as?|esslöffel|teelöffel|onces?|onzas?|unzen?|libras?|livres?|pfund)';
    const MEASURED = new RegExp(`^${AMOUNT}[ -]?${UNIT}(?![\\p{L}])`, 'iu');
    const COUNTED = new RegExp(`^${AMOUNT}["”]?\\s+\\(?[\\p{L}\\d]`, 'iu');
    const NAMED = new RegExp(`^[\\p{L}][^.]{1,50}?[:,–-]\\s*${AMOUNT}\\s?${UNIT}(?![\\p{L}])`, 'iu');
    const WORDED = /^(?:an? )?(?:generous |small |large |big |good )?(?:pinch|dash|handful|splash|drizzle|knob|few drops|juice of|zest of|grated zest of|sprinkle)\b|^(?:eine? (?:prise|handvoll)|une (?:pinc[ée]e|poign[ée]e)|una? (?:pizca|pu[ñn]ado))(?![\p{L}])/iu;
    const NOT_FOOD = new RegExp(`^${AMOUNT}[ -]?(?:minutes?|mins?|hours?|hrs?|days?|weeks?|seconds?|secs?|months?|years?|°|º|degrees?|servings?|portions?|people|persons?|calories|kcal|recipes?|ratings?|reviews?|comments?|stars?|photos?|of \\d+)(?![\\p{L}])`, 'iu');
    const HEADING = /^(?:the )?(?:ingredients?|ingr[ée]dients?|zutaten|ingredientes|what you(?:[’']ll| will)? need|you(?:[’']ll| will) need)(?: list)?(?:\s*\(.*\))?\s*:?$/i;
    const STOP = /^(?:(?:cooking |baking |recipe )?(?:directions?|instructions?|steps?|method|procedure)|preparation|prepare|to make\b.*|how to\b.*|before you begin|equipment|tools|special equipment|(?:recipe |cook[’']s |chef[’']s |baker[’']s )?(?:notes?|tips?)|nutrition\b.*|storage|d[ée]roul[ée]|pr[ée]paration|montage|cuisson\b.*|zubereitung|anleitung|[ée]tapes|preparaci[óo]n|elaboraci[óo]n|instrucciones|procedimiento|modo de preparaci[óo]n|pasos|tasting notes|pairs well with\b.*|perfect pairing\b.*|variations?|yield\b.*|makes\b.*|serves\b.*|reviews?|comments?|related\b.*|more recipes\b.*)\s*:?$/i;
    const STEP = /^(?:step )?\d{1,2}[.)](?:\s|$)/i;
    const BULLET = /^\s*(?:[•●○◦▪■□▢☐◆◇►▶➢➤✓✔∙·\ue000-\uf8ff*]|[-–—](?=\s))\s*/;

    const clean = (s) => s.replace(/[\u0000-\u001f\u00a0\u200b\ufeff]+/g, ' ').replace(BULLET, '').replace(/\s+/g, ' ').replace(/ ([,;)])/g, '$1').trim();
    const isAmount = (text) => {
        const t = clean(text);
        if (STEP.test(t) || NOT_FOOD.test(t)) return false;
        return MEASURED.test(t) || WORDED.test(t) || NAMED.test(t) || (COUNTED.test(t) && t.length < 90 && !/[a-z]\.$/.test(t));
    };

    /** A short line that can be the name of a part, such as "For the dough" or "FILLING". */
    const isPartName = (text) => {
        const t = clean(text);
        return t.length > 2 && t.length <= 50 && !/^(?:measurements?|metric|imperial|us|optional)\s*:?$/i.test(t) && /\p{L}{3}/u.test(t) && !isAmount(t) && !HEADING.test(t) && !STOP.test(t) && !STEP.test(t) && !/^step\b/i.test(t) && !/[.!?,;]$|\d{3}|https?:|www\./i.test(t);
    };

    /**
     * Lines with the name of the part that starts there, [{ text, part }], as { lines, names: { place: name } }.
     * once: a line that is there again is left out, but not when it belongs to another part. One name for everything says nothing.
     */
    function keepParts(list, once) {
        const kept = [], seen = new Set();
        let part = '', next = '';
        for (const line of list) {
            if (line.part) part = next = line.part;
            const key = `${part}\n${line.text}`.toLowerCase();
            if (once && seen.has(key)) continue;
            seen.add(key);
            kept.push({ text: line.text, part: next });
            next = '';
        }
        const names = {};
        kept.forEach((line, i) => { if (line.part) names[i] = clean(line.part).replace(/\s*:$/, ''); });
        const places = Object.keys(names);
        return { lines: kept.map(l => l.text), names: places.length === 1 && places[0] === '0' ? {} : names };
    }

    // ---- PDF pages -----------------------------------------------------------------

    /** Some books print the top of a fraction as its own small text, a little above the line. */
    function joinFractions(lines) {
        const small = lines.filter(l => /^[\d ]+$/.test(l.text));
        const used = new Set();
        for (const line of lines) {
            if (!/[\ufffd⁄]/.test(line.text)) continue;
            const tops = small.filter(s => s !== line && !used.has(s) && s.h < line.h * 0.85 && line.y - s.y > -1 &&
                line.y - s.y < line.h && s.x > line.x - 4 && s.x < line.x2).sort((a, b) => a.x - b.x);
            line.text = line.text.replace(/(\d*)[\ufffd⁄]\s?(\d*)/g, (all, whole, below) => {
                if (tops.length < (below ? 1 : 2)) return below ? `${whole}/${below}` : all;
                const top = tops.shift();
                const under = below ? null : tops.shift();
                const bottom = below || under.text;
                used.add(top);
                if (under) used.add(under);
                return `${whole ? whole + ' ' : ''}${top.text}/${bottom}${below ? '' : ' '}`;
            });
        }
        return lines.filter(l => !used.has(l));
    }

    /** Join text fragments into lines, split where a new column starts. */
    function toLines(items) {
        const rows = [];
        const sorted = items.filter(i => i.text && i.text.trim() && i.h > 0).sort((a, b) => a.y - b.y || a.x - b.x);
        for (const item of sorted) {
            const row = rows.slice(-6).find(r => Math.abs(r.y - item.y) < Math.min(r.h, item.h) * 0.4 && Math.max(r.h, item.h) < Math.min(r.h, item.h) * 2);
            if (row) row.items.push(item);
            else rows.push({ y: item.y, h: item.h, items: [item] });
        }
        const lines = [];
        for (const row of rows) {
            let line = null;
            for (const i of row.items.sort((a, b) => a.x - b.x)) {
                const gap = line ? i.x - line.x2 : 0;
                // Text drawn twice for a bold or shadow effect.
                if (line && i.text.trim() === line.last.text.trim() && Math.abs(i.x - line.last.x) < i.h * 0.3) continue;
                if (line && gap < i.h * 1.2 && gap > -i.h * 2) {
                    line.text += (gap > i.h * 0.15 && !/\s$/.test(line.text) && !/^\s/.test(i.text) ? ' ' : '') + i.text;
                    line.x2 = Math.max(line.x2, i.x + i.w);
                    line.h = Math.max(line.h, i.h);
                } else {
                    line = { text: i.text, x: i.x, x2: i.x + i.w, y: i.y, h: i.h };
                    lines.push(line);
                }
                line.last = i;
            }
        }
        lines.forEach(l => { l.text = l.text.replace(/\s+/g, ' ').trim(); });
        return joinFractions(lines.filter(l => l.text));
    }

    /** Lines that start at about the same place belong to one column. */
    function toColumns(lines) {
        const columns = [];
        for (const line of [...lines].sort((a, b) => a.x - b.x)) {
            const last = columns[columns.length - 1];
            if (last && line.x - last.x <= 20) last.lines.push(line);
            else columns.push({ x: line.x, lines: [line] });
        }
        columns.forEach(c => c.lines.sort((a, b) => a.y - b.y));
        return columns;
    }

    /** Typical mistakes of the text recognition: boxes read as letters, "I cup" for "1 cup", "3609 (" for "360g (". */
    function tidyLines(lines) {
        for (const line of lines) {
            line.text = line.text
                .replace(/^(?:[ÜÚÙOD0□☐•·*»]|\[\s?\]) (?=[\p{Lu}\d½¼¾⅓⅔])/u, '• ')
                .replace(/^(\p{Lu}) (\p{Lu}{4,})\b/u, '$1$2')
                .replace(/(^|[\s(:])[Il|](?=\s(?:cups?|tablespoons?|tbsp|teaspoons?|tsp|ounces?|oz|pounds?|lbs?|kg|bunch|cloves?|large|medium|small|egg|stick|can|pinch|[1-9]\/[2-8])\b)/g, '$11')
                .replace(/(^|[\s:])(\d{2,3})9(?=\s\()/g, '$1$2g');
        }
        return lines;
    }

    /** The lists of a page with the names of their parts. A second column without a name of its own belongs to the names beside it. */
    function inParts(runs) {
        const parts = runs.flatMap(r => Object.values(r.names)).sort((a, b) => a.y - b.y || a.x - b.x);
        const groups = new Map([[null, []], ...parts.map(p => [p, []])]);
        for (const run of runs) {
            let own = null;
            run.items.forEach((text, i) => {
                own = run.names[i] || own;
                groups.get(own || parts.filter(p => p.x < run.x - 20 && p.y < run.ys[i]).pop() || null).push(text);
            });
        }
        const items = [], names = {};
        for (const [part, list] of groups) {
            if (part && list.length) names[items.length] = part.name;
            items.push(...list);
        }
        return { items, names };
    }

    /** names: { place: name } of the parts. open: the list may go on at the top of the next page. goesOn: this page starts with an ingredient. */
    function fromPage(items, picture = false) {
        const lines = picture ? tidyLines(toLines(items)) : toLines(items);
        const uneven = picture ? 0.4 : 0.15; // recognized letters vary in height
        const marks = lines.filter(l => HEADING.test(clean(l.text)) || STOP.test(clean(l.text)));
        const headed = (line) => {
            const above = marks.filter(m => m.y < line.y && m.x < line.x2 + 20).sort((a, b) => b.y - a.y);
            return !!above[0] && HEADING.test(clean(above[0].text));
        };
        const runs = [];
        for (const column of toColumns(lines)) {
            let run = null, before = null;
            const end = () => { if (run) runs.push(run); run = null; };
            for (const line of column.lines) {
                const text = clean(line.text);
                const bullet = BULLET.test(line.text);
                const gap = before ? line.y - before.y : 0;
                const above = before;
                before = line;
                if (!text) continue;
                if (HEADING.test(text) || STOP.test(text) || STEP.test(text)) { end(); continue; }
                if (run && (Math.abs(line.h - run.h) > run.h * uneven || gap > run.h * 5)) {
                    // A smaller heading such as "Filling" between two parts of the list.
                    if (!isAmount(text) && gap < run.h * 3 && text.length < 40) { run.label = { name: text, x: line.x, y: line.y }; continue; }
                    end();
                }
                const had = run ? run.items.length : 0;
                const unfinished = run && gap < run.h * 1.75 && (/\([^)]*$/.test(run.items[run.items.length - 1]) || /:$/.test(run.items[run.items.length - 1]));
                if (unfinished) {
                    run.items[run.items.length - 1] += ' ' + text;
                } else if (isAmount(text)) {
                    if (!run) {
                        run = { items: [], ys: [], names: {}, amounts: 0, headed: headed(line), x: line.x, y: line.y, h: line.h, loose: 0 };
                        const name = above ? clean(above.text) : '';
                        if (gap < line.h * 3.5 && isPartName(name) && (headed(above) || /:$/.test(name) || /^for (?:the )?/i.test(name))) run.label = { name, x: above.x, y: above.y };
                    }
                    run.x = Math.min(run.x, line.x);
                    run.items.push(text);
                    run.amounts++;
                    run.loose = 0;
                } else if (run) {
                    const last = run.items.length - 1;
                    const wrapped = !bullet && !run.label && gap < run.h * 1.75 &&
                        (/^[\p{Ll}(]/u.test(text) || line.x > run.x + 5 || /[,(-]$/.test(run.items[last]));
                    if (wrapped) run.items[last] += (/\w-$/.test(run.items[last]) ? '' : ' ') + text;
                    else if (/^for (?:the )?/i.test(text) || (text === text.toUpperCase() && text.length < 40) || (/:$/.test(text) && !bullet)) { run.label = { name: text, x: line.x, y: line.y }; continue; }
                    else if (gap < run.h * 2.6 && text.length < 70 && !/[.!?]$/.test(text) && ++run.loose <= (run.headed ? 6 : 2)) run.items.push(text);
                    else { end(); continue; }
                }
                if (run && run.items.length > had) {
                    run.ys.push(line.y);
                    if (run.label && isPartName(run.label.name)) run.names[run.items.length - 1] = run.label;
                }
                if (run) { run.label = null; run.bottom = line.y; }
            }
            end();
        }
        const good = runs.filter(r => r.amounts >= 3 || (r.headed && r.amounts >= 1)).sort((a, b) => a.y - b.y || a.x - b.x);
        const last = good[good.length - 1];
        const open = !!last && !lines.some(l => l.y > last.bottom + 2 && l.text.length > 25 && l.x < last.x + 200 && l.x2 > last.x);
        return { ...inParts(good), open, goesOn: !!lines[0] && isAmount(lines[0].text) };
    }

    // ---- Web pages -----------------------------------------------------------------

    /** The recipe data that most recipe sites keep in the page for search engines. */
    function fromData(doc) {
        const found = [];
        const visit = (node) => {
            if (Array.isArray(node)) { node.forEach(visit); return; }
            if (!node || typeof node !== 'object') return;
            const list = [node.recipeIngredient || node.ingredients || []].flat().filter(x => typeof x === 'string');
            if ([node['@type']].flat().includes('Recipe') && list.length) found.push(list);
            else Object.values(node).forEach(visit);
        };
        doc.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
            try { visit(JSON.parse(s.textContent)); } catch (e) { /* not readable, look at the page itself */ }
        });
        return (found[0] || []).map(t => plainText(doc, t));
    }

    /** Text of a piece of HTML. A textarea never loads or runs anything. */
    function plainText(doc, html) {
        const box = doc.createElement('textarea');
        box.innerHTML = html.replace(/<[^>]+>/g, '');
        return box.value;
    }

    const CARD_ITEMS = ['.wprm-recipe-ingredient', '[itemprop="recipeIngredient"]', '[itemprop="ingredients"]', '.tasty-recipes-ingredients li',
        '.mv-create-ingredients li', '.mntl-structured-ingredients__list-item', '[class*="ingredient" i] li', 'li[class*="ingredient" i]'];
    // Pages saved by the browser keep the layout in the style of each element.
    const BLOCKS = 'p, li, div, h1, h2, h3, h4, h5, h6, span[style*="display:block"], span[style*="display:flex"]';
    const PART = /^for (?:the )?[^\d,]{1,40}:?$/i; // a heading in the list, such as "For the sauce"

    /** all: with the lines that are there more than once */
    function fromDocument(doc, all = false) {
        const unique = all ? (list) => list : onlyOnce;
        const tidy = (list) => list.map(clean).filter(t => t && t.length < 200 && !HEADING.test(t) && !PART.test(t));
        const data = tidy(fromData(doc));
        // Made by KitchenKeeper, from a post or written here. The same ingredient in two parts is needed twice.
        if (doc.querySelector('meta[name="kk-post"], meta[name="kk-own"]')) return data;
        if (data.length) return unique(data);

        for (const selector of CARD_ITEMS) {
            const list = tidy([...doc.querySelectorAll(selector)].filter(el => !el.querySelector('li')).map(el => el.textContent));
            if (list.length > 1 && list.some(isAmount)) return unique(list);
        }

        // Everything between "Ingredients" and the next heading such as "Directions".
        const lines = [...doc.querySelectorAll(BLOCKS)].filter(el => !el.querySelector(BLOCKS))
            .flatMap(el => el.innerHTML.split(/<br\s*\/?>/i).map(part => clean(plainText(doc, part)))).filter(Boolean);
        for (let at = 0; at < lines.length; at++) {
            if (!HEADING.test(lines[at])) continue;
            let to = lines.findIndex((t, i) => i > at && (STOP.test(t) || STEP.test(t) || HEADING.test(t)));
            if (to < 0) to = lines.length;
            const list = tidy(lines.slice(at + 1, Math.min(to, at + 80))).filter(t => t.length < 120 && !/:$/.test(t));
            if (list.filter(isAmount).length > 1) return unique(list);
        }

        const lists = [...doc.querySelectorAll('ul, ol')].map(l => tidy([...l.children].map(el => el.textContent)))
            .filter(l => l.filter(isAmount).length >= Math.max(3, l.length / 2));
        return unique(lists.flat());
    }

    function onlyOnce(list) {
        const seen = new Set();
        return list.filter(t => !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
    }

    const api = { fromPage, fromDocument, isAmount, isPartName, keepParts, unique: onlyOnce, toLines, tidyLines, toColumns, clean, plainText, STOP, HEADING };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.KitchenIngredients = api;
})(typeof window !== 'undefined' ? window : globalThis);
