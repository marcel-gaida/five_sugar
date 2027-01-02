/**
 * KitchenKeeper: the order and the texts of the personal cookbook.
 * Only works on data and text, so it is used by the app and by the tests.
 *
 * state.metadata.cookbooks holds every cookbook, and cookbookId says which one is open.
 * A cookbook = { id, title, author, sections: [{ id, name, sort: 'name' | 'own', ordered: there is an own order }], recipes: [draft], dedication, frame: false without the printing margins, units: 'us' or 'metric' to add these measures in the finished book, index: see cookbook-index.js, saved: time of the last "Save draft" }
 * draft = { id, section, path, page, to, entry, title, yield, intro, ingredients, steps, note, author, authorLink, site, link, prep, cook, total, index, noteFrom: the notes in the library when it was added, amounts: see cookbook-servings.js }
 * A draft has its own copy of the text. page, to and entry are only set for a recipe out of a book.
 */
(function (root) {
    const node = typeof module !== 'undefined' && module.exports;
    const { toLines, tidyLines, clean, isAmount, HEADING, STOP } = node ? require('./ingredients.js') : root.KitchenIngredients;
    const indexTools = () => (node ? require('./cookbook-index.js') : root.KitchenIndex);

    const LISTS = ['intro', 'ingredients', 'steps', 'note']; // several lines
    const SINGLE = ['yield', 'prep', 'cook', 'total', 'author', 'site']; // one short text
    const FIELDS = [...LISTS, ...SINGLE];

    // ---- Order -------------------------------------------------------------------

    function normalizeCookbook(data, newId) {
        const book = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
        book.id ||= newId();
        if (typeof book.title !== 'string') book.title = 'My Cookbook';
        if (typeof book.author !== 'string') book.author = '';
        for (const key of ['sections', 'recipes']) book[key] = Array.isArray(book[key]) ? book[key].filter(x => x && typeof x === 'object' && x.id) : [];
        return book;
    }

    /** Every cookbook. Until version 1.17.0 there was only one, in data.cookbook. */
    function normalizeShelf(data, newId) {
        const books = Array.isArray(data.cookbooks) ? data.cookbooks.filter(b => b && typeof b === 'object' && !Array.isArray(b)) : [];
        const old = data.cookbook;
        if (old && typeof old === 'object' && (old.recipes?.length || old.sections?.length) && !books.some(b => b.id && b.id === old.id)) books.push(old);
        delete data.cookbook;
        if (!books.length) books.push({});
        data.cookbooks = books.map(b => normalizeCookbook(b, newId));
        if (!data.cookbooks.some(b => b.id === data.cookbookId)) data.cookbookId = data.cookbooks[0].id;
    }

    const byName = (a, b) => (a.title || '').localeCompare(b.title || '', undefined, { numeric: true, sensitivity: 'base' });
    const sectionOf = (book, recipe) => book.sections.find(s => s.id === recipe.section) || null;

    /** The recipes of one section in their order. Without a section: those that are in none. */
    function recipesIn(book, section) {
        const list = book.recipes.filter(r => sectionOf(book, r) === (section || null));
        return section?.sort === 'own' ? list : list.sort(byName);
    }

    /** All recipes as they come in the book. Those without a section are last. */
    const inBookOrder = (book) => [...book.sections, null].flatMap(s => recipesIn(book, s));

    /** Put recipes into a section, before another one or at the end. Doing it by hand sets "My order". */
    function placeRecipes(book, ids, section, before, own) {
        const moving = inBookOrder(book).filter(r => ids.includes(r.id));
        // The order that was on the screen is kept for the others, and "My order" while "A to Z" is shown.
        const others = (section?.ordered && !own ? book.recipes.filter(r => sectionOf(book, r) === section) : recipesIn(book, section)).filter(r => !moving.includes(r));
        const at = others.findIndex(r => r.id === before);
        others.splice(at < 0 ? others.length : at, 0, ...moving);
        moving.forEach((r) => { r.section = section?.id || ''; });
        book.recipes = [...book.recipes.filter(r => !others.includes(r)), ...others];
        if (own && section) Object.assign(section, { sort: 'own', ordered: true });
    }

    /** Switch between "A to Z" and "My order". Your order starts with the alphabet and is kept from then on. */
    function sortSection(book, section, sort) {
        if (sort === 'own' && !section.ordered) placeRecipes(book, [], section, null, true);
        else section.sort = sort;
    }

    /** Move one thing in a list, for sections. */
    function moveItem(list, from, to) {
        if (from < 0 || to < 0 || to >= list.length || from === to) return false;
        list.splice(to, 0, ...list.splice(from, 1));
        return true;
    }

    /** What the pages are made of. Empty sections are left out. */
    function bookParts(book) {
        return {
            id: book.id, title: book.title.trim() || 'My Cookbook', author: book.author.trim(), frame: book.frame !== false, size: book.size || '', dedication: (book.dedication || '').trim(),
            index: book.index?.on ? indexTools().indexOf(book).filter(w => w.recipes.length) : [],
            parts: [...book.sections, null].map(s => ({ name: s ? s.name : '', recipes: recipesIn(book, s) })).filter(p => p.recipes.length)
        };
    }

    /** Every recipe in a finished book has to say who wrote it or where it is from. */
    const hasSource = (r) => [r.author, r.site, r.link].some(t => /[\p{L}\p{N}]/u.test(t || ''));
    /** What still needs a look, in words for the list. */
    const problemsOf = (r) => [
        !(r.ingredients || '').trim() && 'No ingredients', !(r.steps || '').trim() && 'No instructions', !hasSource(r) && 'Author or source missing'
    ].filter(Boolean);

    // ---- Times and yield ------------------------------------------------------------

    /** "PT1H30M" is 1 hour, 30 minutes. */
    function isoTime(text) {
        const m = String(text || '').match(/^P(?:(\d+)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+)M)?(?:[\d.]+S)?)?$/i);
        if (!m) return '';
        const all = Math.round(((Number(m[1]) || 0) * 24 + (Number(m[2]) || 0)) * 60 + (Number(m[3]) || 0));
        const hours = Math.floor(all / 60), minutes = all % 60;
        const words = (n, one) => (n ? `${n} ${one}${n === 1 ? '' : 's'}` : '');
        return [words(hours, 'hour'), words(minutes, 'minute')].filter(Boolean).join(', ');
    }

    const LENGTH = '(\\d[\\d\\s/½¼¾.,–-]*(?:to \\d+ )?(?:hours?|hrs?\\.?|h|minutes?|mins?\\.?|m|days?)\\b(?:[\\s,]*(?:and )?\\d+\\s*(?:minutes?|mins?\\.?|m)\\b)?)';
    const TIMES = { prep: 'prep(?:aration)?|active|hands[- ]on', cook: 'cook(?:ing)?|bak(?:e|ing)', total: 'total' };
    const timeOf = (kind, text) => tidyTime(text.match(new RegExp(`\\b(?:${TIMES[kind]})(?:\\s*time)?\\s*:?\\s*${LENGTH}`, 'i'))?.[1] || '');
    /** The same words everywhere: "1 hr 30 mins" is 1 hour, 30 minutes. Recipe cards often write the unit twice, once for the eye and once to be read out. */
    function tidyTime(text) {
        const words = clean(text).replace(/\b(minute|hour)(s?)\s*(?:mins?|minutes?|hrs?|hours?)\b/gi, '$1$2')
            .replace(/([\d\s\u00bd\u00bc\u00be])(?:hours?|hrs?\b\.?|h\b)/gi, (all, a) => `${a.trimEnd()} hours`).replace(/([\d\s\u00bd\u00bc\u00be])(?:minutes?|mins?\b\.?|m\b)/gi, (all, a) => `${a.trimEnd()} minutes`)
            .replace(/(hours) (?=\d+ minutes)/i, '$1, ').replace(/(^|[^\d.,\/\u2013-])1 (hour|minute)s/g, '$11 $2');
        return /^0 minutes$/.test(words) ? '' : words;
    }
    /** A yield the way it is written in the book: "4 serving(s)" and "serves 4" are 4 servings. */
    function tidyYield(text) {
        const words = clean(text).replace(/\(s\)/gi, 's').replace(/^(?:serves|servings?)\s*:?\s*(\d+(?:\s?(?:[-\u2013]|to)\s?\d+)?)$/i, '$1 servings').replace(/^(?:yields?|makes)\s*:?\s+/i, '');
        return (/^\d+$/.test(words) ? `${words} servings` : words).replace(/^1 servings$/, '1 serving');
    }

    function yieldOf(text) {
        const m = text.match(/^\s*(yields?|servings?|serves|makes|portions?)\s*:?\s*((?:about |approx\.? |ca\.? )?\d[^\n;|]{0,60})/im);
        if (!m) return '';
        const value = clean(m[2]).replace(/\s*(?:prep|cook|total)(?:\s*time)?\b.*$/i, '').replace(/[.,]$/, '');
        return /^\d+(?:\s?[-–]\s?\d+)?$/.test(value) && /^serv|^portion/i.test(m[1]) ? `${value} serving${value === '1' ? '' : 's'}` : value;
    }

    /** { prep, cook, total, yield } out of the lines of a recipe, such as "Prep Time: 15 minutes". */
    function factsIn(lines) {
        const text = lines.map(l => l.text ?? l).join('\n');
        return { prep: timeOf('prep', text), cook: timeOf('cook', text), total: timeOf('total', text), yield: yieldOf(text) };
    }

    // ---- Lines of a page ---------------------------------------------------------------

    /** Reading order: columns one after the other, everything else from top to bottom. */
    function readingOrder(lines) {
        if (lines.length < 2) return lines;
        const across = [...lines].sort((a, b) => a.x - b.x);
        let edge = across[0].x2;
        for (let i = 1; i < across.length; i++) {
            if (across[i].x > edge + 6 && i > 1 && across.length - i > 1) return [...readingOrder(across.slice(0, i)), ...readingOrder(across.slice(i))];
            edge = Math.max(edge, across[i].x2);
        }
        const down = [...lines].sort((a, b) => a.y - b.y || a.x - b.x);
        let at = 0, widest = 0;
        for (let i = 1; i < down.length; i++) {
            const gap = down[i].y - down[i].h - down[i - 1].y;
            if (gap > widest) { widest = gap; at = i; }
        }
        return at ? [...readingOrder(down.slice(0, at)), ...readingOrder(down.slice(at))] : down;
    }

    /** The lines of a PDF page or a photo: { text, h, y, para }. para: a new paragraph starts here. */
    function pageLines(items, picture = false) {
        const lines = readingOrder((picture ? tidyLines(toLines(items)) : toLines(items)).map(l => ({ ...l })));
        const right = Math.max(...lines.map(l => l.x2));
        return lines.map((l, i) => {
            const before = lines[i - 1];
            const gap = before ? l.y - before.y : Infinity;
            const para = !before || gap <= 0 || gap > l.h * 1.7 || Math.abs(l.h - before.h) > before.h * 0.2 || /^\s*(?:[•●▪■*]|\d{1,2}[.)])\s/.test(l.text)
                || isAmount(l.text) || (/[.!?:]$/.test(before.text) && before.x2 < Math.min(right, before.x + 300) - l.h * 3);
            return { text: l.text.replace(/[\ue000-\uf8ff]/g, '\u2022'), h: l.h, y: l.y, para }; // bullets from Word have no real letter
        }).filter(l => clean(l.text));
    }

    const STEP_NUMBER = /^(?:step\s*)?\d{1,2}\s?[.):](?!\d)\s*/i;

    /** Lines that were only broken because the page ended are put together again. */
    function joinWrapped(lines, field) {
        const out = [];
        for (const { text, para } of lines) {
            const t = clean(text);
            const last = out[out.length - 1];
            const goesOn = last !== undefined && (field === 'ingredients' ? !isAmount(t) && !/:$/.test(t) && !para && (/^[\p{Ll}(]/u.test(t) || /[,(-]$/.test(last)) : !para);
            if (goesOn) out[out.length - 1] = /[\p{L}]-$/u.test(last) ? last.slice(0, -1) + t : `${last} ${t}`;
            else if (t) out.push(t);
        }
        return field === 'steps' ? out.map(t => t.replace(STEP_NUMBER, '')).filter(Boolean) : out;
    }

    /** The text between the name of the recipe and its list, when it is whole sentences. */
    function introIn(lines) {
        const end = lines.findIndex(l => HEADING.test(clean(l.text)) || isAmount(l.text));
        if (end < 1) return '';
        const found = joinWrapped(lines.slice(0, end), 'intro').filter(t => t.length > 60 && /[.!?]["”’)]?$/.test(t) && !STOP.test(t) && !/https?:|www\./i.test(t));
        // The first letter of a text in a book can be large, and is then a line of its own.
        const first = /^\p{Ll}/u.test(found[0] || '') && lines.find(l => /^\p{Lu}$/u.test(clean(l.text)));
        return (first ? clean(first.text) : '') + found.slice(0, 2).join('\n');
    }

    /** Steps that end in the middle of a sentence go on at the top of the next page. The heading of the next part is taken off the end. */
    function finishSteps(steps, lines) {
        return steps.map((step) => {
            const text = step.replace(/([.!?)])\s+(?:prep(?:are)?|cook|cool|chill|churn|freeze|bake|serve|mix|assemble)$/i, '$1');
            if (/[.!?:)"\u201d\u2019]$/.test(text)) return text;
            const end = plain(text);
            const at = lines.findLastIndex(l => plain(l.text).length > 5 && end.endsWith(plain(l.text)));
            const more = [];
            for (const l of at < 0 ? [] : lines.slice(at + 1, at + 14)) {
                const t = clean(l.text);
                if (!/\p{Ll}{2}/u.test(t) && !/[.!?]$/.test(t)) continue; // a page number or a heading
                if (!more.length && !/^[\p{Ll}\d(\u00bd\u00bc\u00be]/u.test(t)) continue;
                more.push(t);
                if (/[.!?]$/.test(t)) return `${text} ${more.join(' ')}`;
            }
            return text;
        });
    }

    /** Some pages repeat the name of the recipe between or below the steps. */
    const withoutName = (steps, title) => steps.split('\n').filter(t => !plain(title).startsWith(plain(t))).join('\n');

    /** "Weir, Caroline, author; Weir, Robin, author" are Caroline Weir, Robin Weir. */
    const tidyAuthor = (text) => text.split(';').map(t => t.trim().replace(/,\s*(?:authors?|editor|illustrator)\.?$/i, '').replace(/^([^,\s]+), ([^,]+)$/, '$2 $1')).filter(Boolean).join(', ');

    /** "David Lebovitz - The Perfect Scoop (2018, Ten Speed)" as the name of a file: { author, title }. */
    function bookName(name) {
        const m = name.match(/^(.{3,50}?) - (.+?) \((?:19|20)\d\d\b.*\)$/);
        return m ? { author: tidyAuthor(m[1]), title: m[2] } : { author: '', title: name };
    }

    /** The largest text on a page, for a page that is not in the contents. */
    function largestText(lines) {
        const big = Math.max(0, ...lines.filter(l => /\p{L}{3}/u.test(l.text)).map(l => l.h));
        const from = lines.findIndex(l => l.h >= big * 0.95 && /\p{L}{3}/u.test(l.text));
        const found = [];
        for (let i = from; i >= 0 && i < lines.length && lines[i].h >= big * 0.9 && found.length < 3; i++) found.push(clean(lines[i].text));
        const name = found.join(' ').slice(0, 120);
        return name && name === name.toUpperCase() ? name.toLowerCase().replace(/(^|[\s(-])(\p{L})/gu, (all, a, b) => a + b.toUpperCase()) : name;
    }

    // ---- Marking ------------------------------------------------------------------------

    const plain = (text) => clean(text || '').toLowerCase().replace(/[^\p{L}\p{N}½⅓⅔¼¾⅛]+/gu, '');
    const rows = (text) => String(text || '').split('\n').map(t => t.trim()).filter(Boolean);

    /** A line without the number of its step. The recipe has no numbers, because the book counts the steps itself. */
    const unnumbered = (text) => clean(text || '').replace(STEP_NUMBER, '') || clean(text || '');

    /**
     * Where a line of the original is in a row of the recipe: [start, end], or null.
     * all and i: every line of the original and the place of this one. A short end of a sentence, such as "smooth.", is only found together with the line before or after it.
     */
    function placeIn(row, text, all = [], i = -1) {
        const t = plain(unnumbered(text)), whole = [0, row.length];
        if (!t) return null;
        const p = plain(row), own = plain(unnumbered(row));
        if (p === t || own === t || p === plain(text)) return whole;
        let at = -1;
        if (i > 0 && !all[i].para) {
            const before = plain(unnumbered(all[i - 1].text));
            if ((before + t).length > 14 && (at = p.indexOf(before + t)) >= 0) at += before.length;
        }
        if (at < 0 && i >= 0 && all[i + 1] && !all[i + 1].para) {
            const both = t + plain(all[i + 1].text);
            if (both.length > 14) at = p.indexOf(both);
        }
        if (at < 0 && t.length > 14) at = p.indexOf(t);
        if (at < 0) return own.length > 14 && t.includes(own) && own.length > t.length * 0.6 ? whole : null;
        // From the letters that were compared back to the text as it is written.
        const from = [];
        let n = 0;
        for (const letter of row) {
            for (let k = plain(letter).length; k > 0; k--) from.push([n, n + letter.length]);
            n += letter.length;
        }
        if (from.length !== p.length) return null;
        let [start, end] = [from[at][0], from[at + t.length - 1][1]];
        while (start > 0 && /[("'\u201c\u2018]/.test(row[start - 1])) start--;
        while (end < row.length && /[^\p{L}\p{N}\s("\u201c\u2018½⅓⅔¼¾⅛]/u.test(row[end])) end++;
        return [start, end];
    }

    /** Which part of the recipe a line of the original is used in, or ''. all and i: see placeIn. */
    function usedIn(draft, text, all, i) {
        const t = plain(text);
        if (!t) return '';
        if (draft.title && plain(draft.title) === t) return 'title';
        return LISTS.find(field => rows(draft[field]).some(r => placeIn(r, text, all, i))) || SINGLE.find(f => draft[f] && (plain(draft[f]) === t || (plain(draft[f]).length > 3 && t.endsWith(plain(draft[f])) && t.length < plain(draft[f]).length + 16))) || '';
    }

    /** Take texts, or lines out of all, out of every part they are in. */
    function takeOut(draft, texts, all = []) {
        const lines = texts.map(l => ({ text: l.text ?? l, i: all.indexOf(l) }));
        for (const field of LISTS) {
            draft[field] = rows(draft[field]).map((row) => {
                // All places are looked up first, because a short line is only found next to its neighbor.
                const gone = lines.map(l => placeIn(row, l.text, all, l.i)).filter(Boolean).sort((a, b) => a[0] - b[0]);
                let rest = '', at = 0;
                for (const [start, end] of gone) {
                    if (start > at) rest += ` ${row.slice(at, start).trim()}`;
                    at = Math.max(at, end);
                }
                return gone.length ? `${rest} ${row.slice(at).trim()}`.trim() : row;
            }).filter(row => plain(row)).join('\n');
        }
        for (const field of SINGLE) if (draft[field] && lines.some(l => usedIn({ [field]: draft[field] }, l.text))) draft[field] = '';
    }

    /** Rows that are only a broken piece of a longer row, left from marking a line that was already used. */
    function withoutPieces(list, all) {
        return list.filter((row, n) => !all.some((l, i) => (!l.para || (all[i + 1] && !all[i + 1].para))
            && plain(unnumbered(l.text)) === plain(row) && list.some((r, k) => k !== n && plain(r).length > plain(row).length && placeIn(r, l.text, all, i))));
    }

    /**
     * Use lines of the original as a part of the recipe. They go where they belong between lines that are already used.
     * chosen: [{ text, para }]. all: every line of the original. at: place of the first chosen line in it.
     */
    function assign(draft, field, chosen, all = [], at = 0) {
        const texts = chosen.map(l => l.text);
        if (field === 'title') { draft.title = clean(texts.join(' ')) || draft.title; return; }
        const places = chosen.map(l => all.indexOf(l)); // -1 for words that were selected inside a line
        if (LISTS.includes(field)) {
            draft[field] = withoutPieces(rows(draft[field]), all).join('\n');
            // Lines that are there already stay as they are. Taking them out and in again would break a step in two.
            if (chosen.every((l, n) => places[n] >= 0 && usedIn({ [field]: draft[field] }, l.text, all, places[n]))) return;
        }
        takeOut(draft, chosen, all);
        if (SINGLE.includes(field)) {
            const text = clean(texts.join(' '));
            const facts = factsIn(texts);
            const url = text.match(/\bhttps?:\/\/\S+|\bwww\.\S+/i)?.[0].replace(/[).,;]+$/, '');
            if (field === 'site' && url) {
                draft.link = url.startsWith('http') ? url : `https://${url}`;
                draft.site = text.replace(url, '').replace(/^(?:source|from|saved from|adapted from)\s*:?\s*/i, '').trim() || hostOf(draft.link);
            } else {
                draft[field] = facts[field] || text.replace(/^(?:(?:recipe )?(?:by|author|source|yields?|servings?)|(?:prep|cook|total)(?:\s*time)?)\s*:?\s+/i, '');
            }
            return;
        }
        const added = joinWrapped(chosen, field).filter(t => !(field === 'ingredients' && HEADING.test(t)));
        const list = rows(draft[field]);
        let place = -1;
        for (let i = at - 1; i >= 0 && place < 0; i--) place = list.findLastIndex(r => placeIn(r, all[i].text, all, i));
        if (place < 0) {
            let next = -1;
            for (let i = at + chosen.length; i < all.length && next < 0; i++) next = list.findIndex(r => placeIn(r, all[i].text, all, i));
            place = next < 0 ? list.length - 1 : next - 1;
        }
        // The missing half of a step is put together with the half that is there.
        if (field !== 'ingredients' && added.length && places.every(i => i >= 0)) {
            const last = places[places.length - 1] + 1, before = list[place], after = list[place + 1];
            const touches = (row, i, side) => row && all[i] && plain(row)[side](plain(unnumbered(all[i].text)));
            if (all[last] && !all[last].para && touches(after, last, 'startsWith')) { added.push(`${added.pop()} ${after}`); list.splice(place + 1, 1); }
            if (!chosen[0].para && touches(before, places[0] - 1, 'endsWith')) { added.unshift(`${before} ${added.shift()}`); list.splice(place--, 1); }
        }
        list.splice(place + 1, 0, ...added);
        draft[field] = list.join('\n');
    }

    const titleOf = (path) => path.split(/[\\/]/).pop().replace(/\.[^.]+$/, '').replace(/_/g, ' ');
    /** The address of the recipe itself, when the page came from a web archive. */
    const original = (url) => String(url || '').replace(/^https?:\/\/(?:archive\.\w+|web\.archive\.org)\/.*?(?=https?:\/\/)/i, '');
    const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };

    const api = { FIELDS, LISTS, SINGLE, normalizeCookbook, normalizeShelf, sectionOf, recipesIn, inBookOrder, placeRecipes, sortSection, moveItem, bookParts, hasSource, problemsOf, isoTime, tidyTime, tidyYield, original, factsIn, pageLines, joinWrapped, introIn, finishSteps, withoutName, bookName, tidyAuthor, largestText, plain, usedIn, takeOut, assign, hostOf, titleOf };
    if (node) module.exports = api;
    else root.KitchenCookbook = api;
})(typeof window !== 'undefined' ? window : globalThis);
