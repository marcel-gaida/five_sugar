/**
 * Yarny: find the materials list in a pattern.
 * Works on positioned text: items are { text, x, y, w, h } with y at the baseline,
 * measured from the top of the page. Used by the app and by the tests.
 */
(function (root) {
    const TOOLS = '(?:tools|supplies|materials|equipment|notions|yarns?|hooks?)';
    const HEADING = new RegExp(`^(?:(?:the |crochet |project |required )?(?:materials?|supplies|equipment)(?: (?:and|or) (?:other )?${TOOLS})*(?: (?:needed|required|used|included|list|you need|you will need|youll need))?` +
        `|(?:tools|yarns?|hooks?) (?:and|or) (?:materials?|supplies)|(?:what )?(?:you will|youll|you) need(?: to have)?|things you(?:ll| will)? need|what you(?:ll| will)? need|material list|list of materials|set ?up)$`);
    const SECTION = /^(?:how to (?:read|use|make|work)\b.*|(?:list of |crochet |stitch )?abbreviations?\b.*|abbr|terminology|stitches(?: used)?|stitch (?:guide|key|list)|(?:finished |approximate |final )?(?:size|measurements?|dimensions?)|gauge|tension|skill level|difficulty|level|(?:general |important |pattern |design(?:er)? )?notes?|instructions?|directions?|pattern|the pattern|table of contents|contents|introduction|about\b.*|techniques?|skills?|special stitches|tips?(?: and tricks)?|copyright.*|disclaimer|terms.*|video tutorials?|tutorials?|getting started|before you (?:start|begin)|let ?s (?:start|begin|get started)|part \d+|step \d+|round \d+|head|body|arms?|legs?|ears?|assembly|key)$/;
    // Some patterns split the list under several smaller headings.
    const PART = /^(?:yarns?|crochet hooks?|hooks?|hook size|notions|tools|other (?:materials|supplies|tools|notions)|additional (?:materials|supplies)|(?:[\p{L}]+ ){1,3}yarn i ?n)$/u;
    const INSTRUCTION = /^(?:(?:rnd|round|row)s?\.? ?\d|\d+(?:st|nd|rd|th) (?:row|rnd|round)\b|(?:mr|sc|st|ch|inc|dec|sl ?st|hdc|dc|rs|ws)\b ?[:=(-])/i;
    const YARN = /\byarns?\b|\b(?:skeins?|balls?) of\b|\b(?:worsted|aran|chunky|bulky|fingering|dk|sport)\b|\b\d+ ?(?:yds?|yards?)\b|\bthread\b(?!.*needle)/i;
    const HOOK = /\bhooks?\b/i;
    const SIZE = /(\d+(?:[.,]\d+)?)\s*-?\s*mm\b/i;
    const BULLET = /^\s*(?:[•●○◦▪■□◆◇►▶➢➤✓✔❖★☆♥❤·∙\uf0b7\uf0a7>*]|[-–—](?=\s)|\(?\d{1,2}[.)](?=\s))\s*/;
    // Words that some PDFs break into pieces.
    const WORDS = ['stitching', 'stitch', 'medium', 'orange', 'yellow', 'crochet', 'tapestry', 'needle', 'scissors',
        'stuffing', 'included', 'marker', 'markers', 'safety', 'weight', 'brown', 'light', 'white', 'black', 'green',
        'purple', 'cotton', 'polyester', 'fiberfill', 'embroidery', 'worsted', 'optional', 'pieces', 'plastic', 'hook', 'yarn', 'easy', 'peasy',
        'mediumweight', 'needles', 'markers', 'stuffed', 'custom', 'stitches', 'weights'];
    const SHORT_WORDS = new Set(['a', 'i', 'of', 'to', 'in', 'or', 'and', 'for', 'the', 'not', 'is', 'as', 'at', 'on', 'if', 'you',
        'mm', 'dk', 'yd', 'yds', 'g', 'm', 'cm', 'oz', 'pcs', 'x', 'your', 'with', 'any', 'eye', 'eyes', 'pin', 'pins']);

    const plain = (s) => s.toLowerCase().replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const letters = (s) => (s.match(/\p{L}/gu) || []).length;
    const median = (list) => { const s = [...list].sort((a, b) => a - b); return s[s.length >> 1] || 0; };

    /** Captions side by side can almost touch, so the text decides how small a gap may be. */
    function columnGap(before, next) {
        if (/(?:medium ?-?|weight|\)|yarn,?)$/i.test(before) && (/^\p{Lu}/u.test(next) || (/(?:\)|yarn,?)$/i.test(before) && /^(?:yarn|weight)\b/i.test(next)))) return 0.05;
        return /^[\p{Lu}\d]/u.test(next) ? 0.6 : 1.2;
    }

    /** Join text fragments that belong together into lines, split where a new column starts. */
    function toLines(items) {
        const rows = [];
        const sorted = items.filter(i => i.text && i.text.trim() && i.h > 0).sort((a, b) => a.y - b.y || a.x - b.x);
        for (const item of sorted) {
            const row = rows.slice(-6).find(r => Math.abs(r.y - item.y) < Math.min(r.h, item.h) * 0.4 &&
                Math.max(r.h, item.h) < Math.min(r.h, item.h) * 2);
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
                if (line && gap < i.h * columnGap(line.text.trim(), i.text.trim()) && gap > -i.h * 2) {
                    const space = gap > i.h * 0.15 && !/\s$/.test(line.text) && !/^\s/.test(i.text);
                    line.text += (space ? ' ' : '') + i.text;
                    line.x2 = Math.max(line.x2, i.x + i.w);
                    line.h = Math.max(line.h, i.h);
                } else {
                    line = { text: i.text, x: i.x, x2: i.x + i.w, y: i.y, h: i.h };
                    lines.push(line);
                }
                line.last = i;
            }
        }
        lines.forEach(l => { l.text = l.text.replace(/\s+/g, ' ').trim(); delete l.last; });
        return lines.filter(l => l.text);
    }

    const isPart = (l) => PART.test(plain(l.text));

    /** Lines below each heading, up to the next one. With parts, the smaller headings are used. */
    function findRegions(lines, pageWidth, parts = false) {
        const isHeading = parts ? isPart : (l) => HEADING.test(plain(l.text));
        const isSection = (l) => !BULLET.test(l.text) && (SECTION.test(plain(l.text)) || (parts && (isPart(l) || HEADING.test(plain(l.text)))));
        const body = median(lines.map(l => l.h));
        const heads = [];
        for (const l of lines) {
            if (isHeading(l)) { heads.push({ head: l, rest: '' }); continue; }
            // "Materials: yarn, hook" on one line.
            const m = /^([\p{L} ,&'’]{4,40}):\s*(.+)$/u.exec(l.text);
            if (!parts && m && HEADING.test(plain(m[1]))) heads.push({ head: l, rest: m[2] });
        }
        return heads.map(({ head, rest }) => {
            const big = head.h > body * 1.15;
            // A large page title such as "SETUP" has smaller section headings below it.
            const setup = /^set ?up$/.test(plain(head.text));
            const isEnd = (l) => INSTRUCTION.test(l.text) || (isSection(l) && l.h >= body * 0.8 && (!big || l.h >= head.h * (setup ? 0.45 : 0.7))) ||
                (big && l.h >= head.h * 0.88 && l.h <= head.h * 1.6 && letters(l.text) > 3 && !SIZE.test(l.text) && !YARN.test(l.text));
            // Another heading beside this one means the page has columns.
            let left = 0, right = pageWidth;
            for (const l of lines) {
                if (l === head || Math.abs(l.y - head.y) > head.h * 1.5) continue;
                if (!isSection(l) && !(big && Math.abs(l.h - head.h) < head.h * 0.12)) continue;
                if (l.x > head.x2) right = Math.min(right, l.x - body * 0.5);
                else if (l.x2 < head.x) left = Math.max(left, head.x - body * 2);
            }
            const below = lines.filter(l => l.y > head.y + head.h * 0.3 && l.x >= left && l.x < right);
            const end = below.find(l => isEnd(l) && (parts || !isHeading(l)));
            const bottom = end ? end.y - end.h * 0.3 : Infinity;
            let region = below.filter(l => l.y < bottom && !isHeading(l));
            if (parts) {
                const stop = region.findIndex((l, i) => l.y - (i ? region[i - 1] : head).y > l.h * 3.5);
                if (stop >= 0) region = region.slice(0, stop);
            }
            if (rest) region.unshift({ ...head, text: rest });
            return { body, region };
        });
    }

    function readRegion({ region, body }) {
        const lines = region.filter(l => (letters(l.text) >= 2 || BULLET.test(l.text) || /\d/.test(l.text)) &&
            l.h > body * 0.5 && l.h < body * 2.2);
        if (!lines.length) return [];
        const rows = [];
        for (const l of [...lines].sort((a, b) => a.y - b.y)) {
            const row = rows.find(r => Math.abs(r[0].y - l.y) < l.h * 0.5);
            if (row) row.push(l); else rows.push([l]);
        }
        const sideBySide = rows.filter(r => r.filter(l => letters(l.text) > 2).length > 1).length;
        const bulleted = lines.filter(l => BULLET.test(l.text)).length;
        return bulleted < 2 && sideBySide >= Math.max(1, rows.length * 0.25) ? readGrid(lines) : readList(rows);
    }

    /** Captions under pictures: stack lines that sit under each other. */
    function readGrid(lines) {
        const blocks = [];
        for (const l of [...lines].sort((a, b) => a.y - b.y || a.x - b.x)) {
            let best = null, bestShift = Infinity;
            for (const b of blocks) {
                const last = b[b.length - 1];
                const dy = l.y - last.y;
                if (dy < l.h * 0.6 || dy > Math.max(l.h, last.h) * 1.85) continue;
                const overlap = Math.min(l.x2, last.x2) - Math.max(l.x, last.x);
                const shift = Math.min(Math.abs((l.x + l.x2) - (last.x + last.x2)) / 2, Math.abs(l.x - last.x));
                if (overlap < Math.min(l.x2 - l.x, last.x2 - last.x) * 0.5 || shift > l.h * 3) continue;
                if (shift < bestShift) { best = b; bestShift = shift; }
            }
            if (best) best.push(l); else blocks.push([l]);
        }
        // A leftover such as "yarn (3 yds)" belongs to the caption above it.
        const whole = [];
        for (const b of blocks) {
            const first = b[0];
            const above = /^(?:\(|yarn\b|weight\b|markers in it)/i.test(first.text) && whole.filter(w => {
                const last = w[w.length - 1];
                return first.y > last.y && first.y - last.y < first.h * 2 && first.x < last.x2 && last.x < first.x2 && !/\)$/.test(last.text);
            })[0];
            if (above) above.push(...b); else whole.push(b);
        }
        return whole.map(b => b.map(l => l.text).join(' '));
    }

    /** One item per line, with wrapped lines joined to the item they belong to. */
    function readList(rows) {
        const lines = rows.map(r => {
            const s = [...r].sort((a, b) => a.x - b.x);
            return { x: s[0].x, x2: s[s.length - 1].x2, y: s[0].y, h: s[0].h, text: s.map(l => l.text).join(' ') };
        });
        const bulleted = lines.filter(l => BULLET.test(l.text)).length >= 2;
        const edge = Math.max(...lines.map(l => l.x2));
        const left = Math.min(...lines.map(l => l.x));
        const out = [];
        let prev = null;
        for (const l of lines) {
            const gap = prev ? l.y - prev.y : 0;
            // A big gap after the list means something else starts.
            if (prev && out.length >= 3 && gap > l.h * 6) break;
            const lower = /^[\p{Ll}(]/u.test(l.text);
            const open = prev && /[,&]$|\b(?:and|or|of|with|for|the|in)$/i.test(prev.text);
            const long = prev && prev.x2 - left > (edge - left) * 0.6;
            const wraps = prev && gap < l.h * 2.2 && !BULLET.test(l.text) && (bulleted
                ? l.x > left + l.h * 0.5 || lower || prev.x2 > edge - l.h * 5
                : open || /^\(/.test(l.text) || (lower && long));
            if (wraps) out[out.length - 1] += ' ' + l.text;
            else out.push(l.text);
            prev = l;
        }
        return out;
    }

    /** Put words back together that a PDF stores in pieces, like "med i um". */
    function mendWords(text) {
        const parts = text.split(' ');
        for (let i = 0; i < parts.length; i++) {
            for (let n = Math.min(4, parts.length - i); n > 1; n--) {
                const group = parts.slice(i, i + n);
                const joined = group.join('');
                if (!/^\(?[a-z-]+[),.;:]*$/i.test(joined) || !WORDS.includes(joined.toLowerCase().replace(/[^a-z]/g, ''))) continue;
                if (group.every(g => SHORT_WORDS.has(g.toLowerCase()) || WORDS.includes(g.toLowerCase()))) continue;
                parts.splice(i, n, joined);
                break;
            }
        }
        return parts.map(mendWord).join(' ');
    }

    /** Repair small misreadings in long known words, like "n.eedle" or "Stuffihg". */
    function mendWord(word) {
        const m = /^(\(?)(\p{L}[\p{L}.,'’]*\p{L})(\W*)$/u.exec(word);
        if (!m || m[2].length < 6) return word;
        const bare = m[2].replace(/[.,'’]/g, '');
        const low = bare.toLowerCase();
        if (bare === m[2] && WORDS.includes(low)) return word;
        const known = WORDS.includes(low) ? low : low.length >= 7 && WORDS.find(w => w.length >= 7 && w !== 'embroidery' && oneApart(w, low));
        if (!known) return word;
        return m[1] + (bare[0] === bare[0].toUpperCase() ? known[0].toUpperCase() + known.slice(1) : known) + m[3];
    }

    function oneApart(a, b) {
        if (Math.abs(a.length - b.length) > 1) return false;
        let i = 0;
        while (i < a.length && a[i] === b[i]) i++;
        return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
    }

    function clean(text) {
        let s = text.normalize('NFKC').replace(/[\u0000-\u001f\u200b-\u200f\ufeff\uf000-\uf8ff]/g, ' ').replace(/\s+/g, ' ').trim();
        while (BULLET.test(s)) s = s.replace(BULLET, '');
        // Typical mistakes of text recognition: "IO yds", "'Omm", "weightyarn".
        s = s.replace(/(\p{L})\s?[—–]\s?(?=\p{Ll})/gu, '$1-').replace(/(?:^|(?<=[\s(]))['lI|]?[lI1|'][O0] ?(?=(?:mm|yds?)\b)/g, '10 ').replace(/\b10 mm\b/g, '10mm')
            .replace(/\bSO ?(?=yds?\b)/g, '50 ').replace(/(?:^|(?<=[\s(]))[lI|'] ?(?=yds?\b)/g, '1 ').replace(/(\d) ?Yd/g, '$1 yd')
            .replace(/weightyarn/gi, 'weight yarn').replace(/\bmed[a-z]{1,2}um(?=\b)/g, 'medium').replace(/„/g, ',').replace(/(yds?\)?) \d\.?$/, '$1');
        return mendWords(s.replace(/(\d ?mm)(hooks?)\b/gi, '$1 $2'))
            .replace(/\(?\s*\bnot\s*included\b\s*\)?/gi, ' ')
            .replace(/(\p{L})\s?-\s+(\p{Ll})/gu, '$1-$2').replace(/medium -\s?weight/gi, 'medium-weight')
            .replace(/\(S ?(yds?)\)/g, '(5 $1)').replace(/\((?:l|I) ?(yds?)\)/g, '(1 $1)').replace(/(\d) ?(yds?)\b/g, '$1 $2').replace(/\by ?d ?s\b/g, 'yds')
            .replace(/\b(\d+) ?m(?:,m|rh|rn)(?= |$)/g, '$1mm')
            .replace(/\s+([,.;:)])/g, '$1').replace(/\(\s+/g, '(').replace(/\(\s*\)/g, '')
            .replace(/\s+/g, ' ').replace(/^[\s,;:.-]+|[\s,;:-]+$/g, '').trim();
    }

    const isJunk = (s) => letters(s) < 3 || s.length > 260 || /https?:|www\.|\.com\b|©|copyright|all rights|^page \d|\bpage (?:\d+|so)\b|current round|magic (?:loop|ring|circle)|\b(?:sc|dc|hdc) in\b|\brounds? \d|\btutorial|\bfasten off|\bslip knot/i.test(s);

    function hookSize(s) {
        const sizes = [...s.matchAll(new RegExp(SIZE.source, 'gi'))].map(m => `${m[1].replace(',', '.')} mm`);
        if (sizes.length) return [...new Set(sizes)].join(' / ');
        const us = /\b(?:size\s+)?(?:US\s+)?([A-N])(?:[-/ ]?(\d{1,2}))?\s*(?:crochet )?hook/i.exec(s) ||
            /\bhook,?:?\s*(?:size\s+)?(?:US\s+)?([A-N])(?:[-/ ]?(\d{1,2}))?\b/.exec(s);
        return us && (us[2] || /size/i.test(us[0])) ? `US ${us[1].toUpperCase()}${us[2] ? `/${us[2]}` : ''}` : null;
    }

    /** Sort the items into hook, yarn and everything else. */
    function classify(rawItems) {
        const result = { hook: '', yarn: [], materials: [] };
        const seen = new Set();
        for (const raw of rawItems) {
            const s = clean(raw);
            const id = plain(s);
            if (isJunk(s) || seen.has(id)) continue;
            seen.add(id);
            if (HOOK.test(s)) {
                const size = hookSize(s);
                if (size && !result.hook) {
                    result.hook = size;
                    if (s.length < 60 && !YARN.test(s)) continue;
                }
            }
            if (YARN.test(s) && !/\b(?:needles?|scissors|snips?)\b/i.test(s)) result.yarn.push(s);
            else result.materials.push(s);
        }
        return result;
    }

    // A list counts only if it holds things people crochet with.
    const TYPICAL = /\b(?:yarn|hooks?|needles?|stuffing|fiberfill|filling|scissors|eyes|stitch(?:ing)? ?markers?|markers?|pins?|glue|wire|thread|felt|cotton|worsted|buttons?|pellets)\b/i;

    /** pages: [{ page, width, items }]. Returns { page, hook, yarn[], materials[] } or null. */
    function findMaterials(pages) {
        let best = null;
        for (const p of pages) {
            const lines = toLines(p.items);
            const lists = findRegions(lines, p.width).map(readRegion);
            const parts = findRegions(lines, p.width, true);
            if (parts.length > 1) lists.unshift(parts.flatMap(readRegion));
            for (const items of lists) {
                const typical = items.filter(i => TYPICAL.test(mendWords(i))).length;
                if (typical < 2 && !(typical === 1 && items.length <= 3)) continue;
                if (items.length > 6 && typical / items.length < 0.25) continue;
                const score = typical / Math.max(4, items.length) + Math.min(typical, 6) * 0.2;
                if (!best || score > best.score + 0.3) best = { score, page: p.page, items };
            }
        }
        if (!best) return null;
        const found = classify(best.items);
        if (!found.hook && !found.yarn.length && !found.materials.length) return null;
        return { page: best.page, ...found };
    }

    const api = { findMaterials, toLines, classify, clean };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.YarnyMaterials = api;
})(typeof window !== 'undefined' ? window : globalThis);
