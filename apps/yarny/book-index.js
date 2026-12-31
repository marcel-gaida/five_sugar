/**
 * Yarny: make a list of the patterns in a book.
 * Uses the contents list stored in the PDF. If there is none, it uses the printed contents
 * page, or else the large pattern titles on the pages.
 * Items are { text, x, y, w, h, font } with y at the baseline, measured from the top of the page.
 * Used by the app and by the tests.
 */
(function (root) {
    const LONG_CHAPTER = 25; // a chapter this long without entries of its own is searched for titles
    const TITLE_SIZE = 1.6; // titles are at least this much larger than the running text
    const SKIP = /^(?:(?:half |book )?title(?: page)?|(?:front |back )?cover(?: page)?|copyright(?: page)?|dedication|(?:table of )?contents|praise for .*|others? in (?:the )?series|be social|also by .*|newsletter.*|subscribe|good read)$/i;
    const PART_OF_PATTERN = /^(?:instructions?|gallery|assembly|materials?|notes?|patterns?|techniques?|difficulty|size|gauge|finishing|abbreviations? used)$/i;

    const key = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');
    const near = (a, b) => Math.abs(a - b) <= 0.5;
    const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

    /** Titles in capitals are easier to read as "Gertrude the Grumpy Chick". */
    function tidy(title) {
        let t = title.replace(/[\u0000-\u001f\u00ad]/g, '').replace(/\s+/g, ' ').replace(/^[\s•·.,:–-]+|[\s•·.,:–-]+$/g, '');
        const half = t.length >> 1; // shadowed titles are in the file twice
        if (t.length > 6 && t[half] === ' ' && t.slice(0, half) === t.slice(half + 1)) t = t.slice(0, half);
        if (/\p{L}{2}/u.test(t) && t === t.toUpperCase()) {
            t = t.toLowerCase().replace(/(^|[\s(/&“"-])(\p{L})/gu, (m, before, letter) => before + letter.toUpperCase())
                .replace(/(?<=[\p{L}\p{N},&] )(The|A|An|And|Of|To|In|On|With|For|Or|From|At)(?= )/gu, (w) => w.toLowerCase());
        }
        return t.replace(/\bDiy\b/g, 'DIY').replace(/\bMc([a-z])/g, (m, c) => 'Mc' + c.toUpperCase());
    }

    function toLines(page) {
        const lines = [];
        page.items.forEach((i) => {
            if (!i.text.trim()) return;
            const last = lines[lines.length - 1];
            if (last && Math.abs(last.y - i.y) < 3 && i.x >= last.end - i.h) {
                last.text += (i.x - last.end > Math.min(i.h, last.h) * 0.12 ? ' ' : '') + i.text;
                last.h = Math.max(last.h, i.h);
                last.end = i.x + i.w;
            } else {
                lines.push({ text: i.text, x: i.x, y: i.y, h: i.h, end: i.x + i.w, font: i.font });
            }
        });
        return lines;
    }

    function textSize(pages) {
        const count = {};
        pages.forEach(p => p.items.forEach(i => { const h = Math.round(i.h * 2) / 2; count[h] = (count[h] || 0) + i.text.length; }));
        return Number(Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0]) || 0;
    }

    /** Large titles, joined when they run over several lines: [{ page, title, size }] */
    function findTitles(pages, body) {
        const found = [];
        pages.forEach((p) => {
            const lines = toLines(p);
            for (let n = 0; n < lines.length; n++) {
                const first = lines[n];
                if (first.h < body * TITLE_SIZE || !/\p{L}{3}/u.test(first.text)) continue;
                let title = first.text.trim(), last = first;
                const follows = (l, gap) => l && l.y > last.y && l.y - last.y < last.h * gap;
                while (follows(lines[n + 1], 1.7) && near(lines[n + 1].h, first.h)) { last = lines[++n]; title += ' ' + last.text.trim(); }
                const sub = lines[n + 1];
                if (follows(sub, 2) && sub.font === first.font && sub.h > body * 1.2 && /^the /i.test(sub.text)) { title += ' ' + sub.text.trim(); n++; }
                title = tidy(title);
                if (title.length <= 70 && !PART_OF_PATTERN.test(title)) found.push({ page: p.page, title, size: first.h });
            }
        });
        return found;
    }

    /**
     * Pattern titles all have the same size. In a chapter that is the size used for the most
     * different titles, in a whole book the largest size used often (smaller ones are parts).
     * Larger titles are chapters.
     */
    function pickTitles(titles, atLeast, wholeBook = false) {
        const different = (size) => new Set(titles.filter(t => near(t.size, size)).map(t => key(t.title))).size;
        const sizes = titles.map(t => [different(t.size), t.size]).filter(s => s[0] >= atLeast);
        const best = sizes.sort((a, b) => (wholeBook ? 0 : b[0] - a[0]) || b[1] - a[1])[0];
        if (!best) return [];
        const seen = new Set();
        return titles.filter(t => near(t.size, best[1]) || (t.size > best[1] && different(t.size) >= 3))
            .map(t => ({ title: t.title, page: t.page, level: near(t.size, best[1]) ? 1 : 0 }))
            .filter(t => !seen.has(key(t.title)) && seen.add(key(t.title))); // later repeats are running headers
    }

    /** A printed contents page with page numbers. Printed numbers are matched to the pages of the file. */
    function printedContents(pages, numPages) {
        const start = pages.findIndex(p => p.page <= 20 && toLines(p).some(l => /^(?:table of )?contents$/i.test(tidy(l.text))));
        if (start < 0) return [];
        const entries = [];
        pages.slice(start, start + 3).forEach((p) => {
            const size = textSize([p]);
            const lines = p.items.filter(i => i.text.trim() && i.h < size * 1.5);
            lines.forEach((i, n) => {
                const next = lines[n + 1];
                if (/^\d{1,3}$/.test(i.text.trim()) && next && Math.abs(next.y - i.y) < 3 && /\p{L}{3}/u.test(next.text)) {
                    entries.push({ title: tidy(next.text), page: Number(i.text), level: 0 });
                }
            });
        });
        if (entries.length < 6) return [];
        const text = pages.slice(start + 3).map(p => ({ page: p.page, text: key(p.items.map(i => i.text).join(' ')) }));
        const shifts = entries.map(e => text.find(p => p.page >= e.page && p.page <= e.page + 12 && p.text.includes(key(e.title)))?.page - e.page).filter(Number.isFinite);
        const shift = shifts.length ? median(shifts) : 0;
        return entries.map(e => ({ ...e, page: e.page + shift })).filter(e => e.page <= numPages);
    }

    /** Names printed at the top of every page of a pattern, as magazines do. */
    function runningHeaders(pages, body) {
        const lines = pages.flatMap(p => toLines(p).filter(l => l.h >= body * TITLE_SIZE).map(l => ({ ...l, page: p.page, title: tidy(l.text) })))
            .filter(l => /\p{L}{3}/u.test(l.title) && l.title.length <= 50);
        const samePlace = (a, b) => near(a.h, b.h) && Math.abs(a.y - b.y) < 8;
        const repeated = lines.filter(l => lines.some(o => o.page === l.page + 1 && o.title === l.title && samePlace(o, l)));
        const count = (l) => repeated.filter(o => samePlace(o, l)).length;
        const best = repeated.sort((a, b) => count(b) - count(a))[0];
        if (!best || count(best) < 4) return [];
        const seen = new Set();
        return lines.filter(l => samePlace(l, best) && !seen.has(key(l.title)) && seen.add(key(l.title)))
            .map(l => ({ title: l.title, page: l.page, level: 0 }));
    }

    const keep = (list) => {
        const seen = new Set();
        return list.map(e => ({ ...e, title: tidy(e.title) }))
            .filter(e => e.title && e.page && !SKIP.test(e.title) && !seen.has(e.page + key(e.title)) && seen.add(e.page + key(e.title)));
    };

    /** Chapters that are too long to find anything in, as [first page, last page]. */
    function longChapters(outline, numPages) {
        const list = keep(outline);
        return list.map((e, n) => {
            const next = list[n + 1];
            const end = next ? next.page - 1 : numPages;
            return end - e.page >= LONG_CHAPTER ? { entry: e, from: e.page, to: end } : null;
        }).filter(Boolean);
    }

    /** Returns [{ title, page, level }] in reading order. `pages` may be empty if longChapters() is. */
    function buildIndex({ numPages, outline = [], pages = [] }) {
        const list = keep(outline);
        const body = textSize(pages);
        if (list.length >= 3) {
            const long = longChapters(outline, numPages);
            return list.flatMap((e) => {
                const chapter = long.find(c => c.entry.page === e.page && c.entry.title === e.title);
                if (!chapter) return [e];
                const titles = findTitles(pages.filter(p => p.page >= chapter.from && p.page <= chapter.to), body)
                    .filter(t => key(t.title) !== key(e.title));
                return [e, ...pickTitles(titles, 2).map(t => ({ ...t, level: e.level + 1 }))];
            });
        }
        const printed = keep(printedContents(pages, numPages));
        if (printed.length) {
            // A second part, such as a supplement, is often missing from the contents page.
            const more = longChapters(printed.sort((a, b) => a.page - b.page), numPages)
                .flatMap(c => runningHeaders(pages.filter(p => p.page > c.from && p.page <= c.to), body));
            return keep([...printed, ...more]).sort((a, b) => a.page - b.page);
        }
        const contents = pages.find(p => p.page <= 20 && toLines(p).some(l => /^(?:table of )?contents$/i.test(tidy(l.text))));
        return keep(pickTitles(findTitles(pages.filter(p => !contents || p.page > contents.page), body), 8, true));
    }

    const api = { buildIndex, longChapters, tidy, key };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.YarnyBooks = api;
})(typeof window !== 'undefined' ? window : globalThis);