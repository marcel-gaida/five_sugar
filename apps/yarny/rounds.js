/**
 * Yarny: finds the written rounds and rows on a page ("Rnd 5.", "Rounds 6-10:", "Row 3").
 * Works on text from the PDF and on text recognized in pictures. No other file is needed, so it can be tested alone.
 * Result per page, in reading order: { top, height, from, to, row }
 *   top and height are fractions of the page. With several columns of rounds, left and width are set too. `from` and `to` differ for a line such as "Rnds 6-10".
 */
(function (root) {
    // Text recognition often reads 1 as I or l, 0 as O, 5 or 8 as S, and 8 as B.
    const NUMBER = '(?:[0-9][0-9IlOoSB]{0,2}|[Il|][0-9IlOoSB]{0,2}|[SB])';
    const JOIN = '\\s*(?:-|–|—|~|to|and|&|\\+|,)\\s*';
    const END = '(?![0-9A-Za-z])';
    const WORD = new RegExp(`^[^A-Za-z0-9]{0,3}([Rr]nds?|RNDS?|[Rr]ounds?|ROUNDS?|[Rr]ows?|ROWS?)\\s*[.:#]?\\s*(${NUMBER})(?:${JOIN}(?:[Rr]nds?|[Rr]ounds?|[Rr]ows?|R)?\\s*\\.?\\s*(${NUMBER}))?${END}`);
    const SHORT = new RegExp(`^[^A-Za-z0-9]{0,3}(R)\\s?(${NUMBER})(?:\\s*(?:-|–|—)\\s*R?(${NUMBER}))?${END}`);
    // Letters of a sideways text in the margin can end up in front of a label.
    const MARGIN = /^(?=\S{0,6}[^A-Za-z0-9\s])\S{1,7}\s+(?=R(?:nd|ound|ow)s?\s*[0-9IlSB])/;
    const MAX_ROUND = 400;
    // "Rnd t." or "E Rnd SC,": clearly a label, but the number can't be read.
    const UNREADABLE = /^(?:\S{1,3}\s)?(R(?:nd|ound|ow)|RND|ROUND|ROW)\s*[.:]?\s*[^\s0-9]{1,3}(?=\s|$)/;

    /** All numbers a piece of text can stand for. The order of the rounds decides later. */
    function readings(s) {
        const base = s.replace(/[Il|]/g, '1').replace(/[Oo]/g, '0').replace(/B/g, '8');
        const all = base.includes('S') ? [base.replace(/S/g, '5'), base.replace(/S/g, '8')] : [base];
        return all.map(Number).filter(n => n >= 1 && n <= MAX_ROUND);
    }

    function readLabel(text) {
        text = text.replace(MARGIN, '');
        const m = text.match(WORD) || text.match(SHORT);
        if (!m) {
            const guess = text.match(UNREADABLE);
            return guess && { from: 0, to: 0, options: [], last: [], guess: true, row: /^row/i.test(guess[1]), rest: '' };
        }
        const options = readings(m[2]);
        if (!options.length) return null;
        const last = m[3] ? readings(m[3]) : [];
        return {
            from: options[0], to: last.find(n => n > options[0]) || options[0], options, last,
            unsure: /[SB]/.test(m[2]), row: /^row/i.test(m[1]), rest: text.slice(m[0].length)
        };
    }

    /** Settles unclear numbers with the round before: after round 4, "RndS" is 5. "RS" alone means right side. */
    function settle(labels) {
        const result = [];
        for (const [i, label] of labels.entries()) {
            const expected = (result[result.length - 1]?.to || 0) + 1;
            if (label.guess) {
                // Only certain when the next label is exactly one further, such as 4, ?, 6.
                const next = labels[i + 1]?.options || [];
                const n = next.includes(expected + 1) ? expected : next.includes(2) && result[result.length - 1]?.to !== 1 ? 1 : 0;
                if (n) result.push({ ...label, from: n, to: n });
                continue;
            }
            const from = label.options.find(n => n === expected) || (label.unsure ? 0 : label.from);
            if (!from) continue;
            result.push({ ...label, from, to: label.last.find(n => n > from) || from });
        }
        return result;
    }

    const STARTS = /^R(?:nd|ound|ow)s?\s*[0-9IlSB]/;

    /** Words on one height that stand close together. Columns become separate lines. */
    function toLines(items, width) {
        const sorted = items.filter(i => i.text && i.text.trim() && i.h > 0).sort((a, b) => a.y - b.y);
        const rows = [];
        for (const item of sorted) {
            const row = rows.slice(-8)
                .filter(r => Math.abs(r.y - item.y) < Math.min(r.h, item.h) * 0.5 && Math.max(r.h, item.h) < Math.min(r.h, item.h) * 1.6)
                .sort((a, b) => Math.abs(a.y - item.y) - Math.abs(b.y - item.y))[0];
            if (row) row.items.push(item);
            else rows.push({ y: item.y, h: item.h, items: [item] });
        }
        const lines = [];
        for (const row of rows) {
            row.items.sort((a, b) => a.x - b.x);
            let line = null;
            for (const item of row.items) {
                const gap = line ? item.x - line.right : 0;
                // A label may stand well apart from its text, but a new label always starts a line.
                if (!line || gap > width * 0.12 || (readLabel(item.text)?.from && (gap > item.h * 0.9 || STARTS.test(item.text)))) {
                    line = { x: item.x, y: item.y, h: item.h, right: item.x + item.w, text: '' };
                    lines.push(line);
                }
                line.text += (line.text && gap > item.h * 0.12 ? ' ' : '') + item.text;
                line.right = Math.max(line.right, item.x + item.w);
                line.h = Math.max(line.h, item.h);
            }
        }
        lines.forEach(l => { l.text = l.text.replace(/\s+/g, ' ').trim(); });
        return lines;
    }

    /** Labels that stand below each other belong to one column. Columns are read from left to right. */
    function inReadingOrder(labels, width) {
        const columns = [];
        for (const label of [...labels].sort((a, b) => a.x - b.x)) {
            const column = columns[columns.length - 1];
            if (column && label.x - column.x < width * 0.15) column.labels.push(label);
            else columns.push({ x: label.x, labels: [label] });
        }
        // Indented labels further down belong to the same column.
        const low = (c) => Math.max(...c.labels.map(l => l.y)), high = (c) => Math.min(...c.labels.map(l => l.y));
        for (let i = columns.length - 1; i > 0; i--) {
            if (low(columns[i - 1]) < high(columns[i])) columns[i - 1].labels.push(...columns.splice(i, 1)[0].labels);
        }
        columns.forEach((c, i) => c.labels.forEach(l => { l.column = i; }));
        return columns.flatMap(c => c.labels.sort((a, b) => a.y - b.y));
    }

    /** "Repeat rnds 2-3" can wrap so that a line starts with "rnds 2-3". Such numbers don't fit the order. */
    function dropMentions(labels) {
        return labels.filter((l, i) => {
            if (/^\s*(of|times|until|again|on the|with|as|for|from|above)\b/i.test(l.rest)) return false;
            const before = labels[i - 1], after = labels[i + 1];
            if (l.from === 1 || !before) return true;
            if (l.from > before.to && l.from - before.to <= 12) return true;
            return !!after && after.from === l.to + 1;
        });
    }

    /** How many rounds seem to be missing between the ones that were found. */
    function countGaps(rounds) {
        return rounds.reduce((n, r, i) => {
            const before = i ? rounds[i - 1].to : (r.from <= 3 ? 0 : r.from - 1);
            return n + (r.from > before ? r.from - before - 1 : r.from > 1 ? Math.min(r.from - 1, 2) : 0);
        }, 0);
    }

    /** `page` is { width, height, items: [{ text, x, y, w, h }] } with y as the baseline. */
    function findRounds(page) {
        const { width, height } = page;
        const lines = toLines(page.items, width);
        let labels = dropMentions(settle(inReadingOrder(
            lines.map(l => ({ ...l, ...readLabel(l.text) })).filter(l => l.options), width)));
        // An explanation such as "How to read a pattern" shows one round as an example.
        if (labels.length <= 2 && lines.some(l => /how\s+to\s+read/i.test(l.text))) labels = [];
        return labels.map((label, i) => {
            const next = labels[i + 1]?.column === label.column ? labels[i + 1] : null;
            // Text recognition can miss a label. The block above it then stands for both rounds.
            const missed = next && next.from - label.to > 1 && next.from - label.to <= 3 && next.y - label.y < label.h * 9;
            const to = missed ? next.from - 1 : label.to;
            const right = labels.filter(l => l.column > label.column).reduce((x, l) => Math.min(x, l.x), Infinity);
            let end = label;
            for (const line of lines) {
                if (line.y <= end.y || line.x >= right - 2 || line.right < label.x) continue;
                if (next && line.y >= next.y - next.h * 0.5) continue;
                if (!missed && (line.y - end.y > label.h * 2.1 || line.h > label.h * 1.25)) break; // a gap or a heading
                end = line;
            }
            const own = labels.filter(l => l.column === label.column).reduce((x, l) => Math.min(x, l.x), Infinity);
            const left = Math.max(0, own - label.h * 0.6) / width;
            const several = labels.some(l => l.column !== label.column);
            const top = (label.y - label.h * 1.02) / height;
            const bottom = (end.y + label.h * 0.42) / height;
            return {
                top: Math.max(0, Math.min(top, 1)), height: Math.max(0.006, Math.min(bottom, 1) - Math.max(0, top)),
                from: label.from, to, row: label.row,
                ...(several ? { left, width: (right === Infinity ? 1 : (right - label.h * 0.8) / width) - left } : {})
            };
        });
    }

    const api = { findRounds, readLabel, toLines, countGaps };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.YarnyRounds = api;
})(typeof self !== 'undefined' ? self : this);
