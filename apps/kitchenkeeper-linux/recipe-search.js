/**
 * KitchenKeeper: decides which recipes fit a search, and how well.
 * No access to the window here, so it can be tested on its own.
 */
(function (root) {
    // In nearly every recipe, so they only count in a name, tag, folder or link.
    const COMMON = new Set('a an and as at be by document documents for from how i in is it no of on one or page print recipe recipes that the then this to until with you your'.split(' '));

    const plainLetters = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

    /** " plain words with a space on both sides " */
    const norm = (text) => ` ${plainLetters(String(text || '')).replace(/['\u2019]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;

    /** One and many: "strawberries" also finds "strawberry", and "egg" finds "eggs". */
    function forms(word) {
        if (word.length < 3) return [word];
        if (/ies$/.test(word)) return [word, word.slice(0, -3) + 'y', word.slice(0, -1)];
        if (/[^aeiou]y$/.test(word)) return [word, word.slice(0, -1) + 'ies'];
        if (/oes$/.test(word)) return [word, word.slice(0, -2)];
        return /[^s]s$/.test(word) ? [word, word.slice(0, -1)] : [word, word + 's', word + 'es'];
    }

    const wordsOf = (query) => norm(query).trim().split(' ').filter(Boolean);
    /** The whole word, so that "egg" is not in an eggplant. */
    const hasWord = (plain, word) => forms(word).some(f => plain.includes(` ${f} `));
    const starts = (plain, word) => plain.includes(' ' + word) || hasWord(plain, word);

    /** What the search needs to know about a file, made once. */
    const prepare = ({ ingredients = [], text = '' } = {}) => ({ lines: ingredients.map(line => ({ line, plain: norm(line) })), text, plain: norm(text) });

    /** Where a word is in a text, even with other accents: [from, to] or null. */
    function place(text, word, inside) {
        // Accents can change the length, so each letter remembers where it came from.
        let plain = '';
        const from = [];
        [...text].forEach((letter, i, all) => {
            const p = plainLetters(letter);
            for (let k = 0; k < p.length; k++) from.push(i);
            plain += p;
            if (i === all.length - 1) from.push(i + 1);
        });
        const edge = '[\\p{L}\\p{N}]';
        const whole = `(?<!${edge})(?:${forms(word).join('|')})(?!${edge})`;
        const hit = plain.match(new RegExp(whole, 'u')) || plain.match(new RegExp(inside ? word : `(?<!${edge})${word}`, 'u'));
        if (!hit) return null;
        const at = hit.index;
        const letters = [...text];
        const unit = (n) => letters.slice(0, n).join('').length;
        return [unit(from[at]), unit(from[at + hit[0].length - 1] + 1)];
    }

    /** A short piece of the text around a word. */
    function snippet(text, word) {
        const flat = text.replace(/\s+/g, ' ');
        const at = place(flat, word)?.[0];
        if (at === undefined) return '';
        let from = Math.max(0, at - 30);
        if (from) from = Math.min(at, flat.indexOf(' ', from) + 1);
        let to = Math.min(flat.length, at + word.length + 40);
        if (to < flat.length) to = Math.max(at + word.length, flat.lastIndexOf(' ', to));
        return `${from ? '\u2026 ' : ''}${flat.slice(from, to).trim()}${to < flat.length ? ' \u2026' : ''}`;
    }

    /**
     * { rank, where, line } or null. Every word has to be found somewhere.
     * rank: 0 a whole word in the name, 1 a part of the name, or a tag, folder or link, 2 ingredients, 3 text
     */
    function match(query, { name, others = [], content }) {
        const words = wordsOf(query);
        if (!words.length) return null;
        const plainName = norm(name);
        const plainOthers = others.map(norm);
        const find = (word) => {
            if (hasWord(plainName, word)) return { rank: 0, where: 'name' };
            const common = COMMON.has(word);
            if (starts(plainName, word) || (word.length > 2 && !common && plainName.includes(word)) || plainOthers.some(p => starts(p, word))) return { rank: 1, where: 'name' };
            if (!content || word.length < 2 || common) return null;
            const hit = content.lines.find(l => hasWord(l.plain, word)) || content.lines.find(l => starts(l.plain, word));
            if (hit) return { rank: 2, where: 'ingredients', line: hit.line };
            return word.length > 2 && starts(content.plain, word) ? { rank: 3, where: 'text', word } : null;
        };
        let best = null;
        for (const word of words) {
            const found = find(word);
            if (!found) return null;
            if (!best || found.rank > best.rank) best = found;
        }
        return best;
    }

    /** The line that shows why a recipe was found. */
    const reason = (hit, content) => hit.where === 'text' ? snippet(content.text, hit.word) : hit.line || '';

    /** The wanted ingredients that a recipe uses. Without a list of ingredients, its text is used. */
    function uses(wanted, content) {
        const lines = content.lines.length ? content.lines.map(l => l.plain) : [content.plain];
        return wanted.filter((want) => {
            const words = wordsOf(want);
            return words.length && lines.some(line => words.every(w => hasWord(line, w)));
        });
    }

    /** "eggs, flour and butter" -> ["eggs", "flour", "butter"] */
    function splitWanted(text) {
        const seen = new Set();
        return text.split(/[,;+\n]|\s(?:and|und)\s/i).map(t => t.trim()).filter(t => wordsOf(t).length && !seen.has(norm(t)) && seen.add(norm(t)));
    }

    /** The parts of a text, [[text, isHit]]. A name can also match inside a word, such as "cake" in "Cheesecake". */
    function parts(text, query) {
        const words = wordsOf(query);
        let at = words.map(w => place(text, w)).filter(Boolean);
        if (!at.length) at = words.filter(w => w.length > 2).map(w => place(text, w, true)).filter(Boolean);
        const list = [];
        let done = 0;
        for (const [from, to] of at.sort((a, b) => a[0] - b[0])) {
            if (from < done) continue;
            if (from > done) list.push([text.slice(done, from), false]);
            list.push([text.slice(from, to), true]);
            done = to;
        }
        if (done < text.length) list.push([text.slice(done), false]);
        return list;
    }

    const api = { match, reason, uses, prepare, splitWanted, parts };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.KitchenSearch = api;
})(typeof window !== 'undefined' ? window : globalThis);
