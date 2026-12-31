/**
 * Yarny: the part of notes, highlights and the line marker that runs inside a web page.
 * It draws the marks and tells web-marks.js what was clicked. It never gets the text of a note, so a website can't read it.
 *
 * A mark belongs to words, not to a height on the page, so it stays right at any window width:
 *   { quote, before, after, nth, dx?, dy? }   the words, the text around them, and which one if all of that is there twice
 *   { img, nth, x, y, w?, h? }                a spot or an area on a picture, in parts of its size
 */
(function (root) {
    /** Where the words are in the text of the page: the position, or -1 when they are gone or it is not clear which ones are meant. */
    function locate(text, at) {
        const quote = at.quote || '', before = at.before || '', after = at.after || '';
        if (!quote.trim()) return -1;
        let best = -1, found = [], hits = 0;
        for (let i = text.indexOf(quote); i >= 0 && hits < 3000; i = text.indexOf(quote, i + 1)) {
            hits++;
            let score = 0;
            for (let n = 1; n <= before.length && text[i - n] === before[before.length - n]; n++) score++;
            for (let n = 0; n < after.length && text[i + quote.length + n] === after[n]; n++) score++;
            if (score > best) { best = score; found = [i]; } else if (score === best) found.push(i);
        }
        const all = before.length + after.length;
        if (!hits) return -1;
        if (best === all) return found[Math.min(at.nth || 0, found.length - 1)];
        // The text around it was changed. Only take a place that is clearly the same one.
        if (found.length > 1) return -1;
        return best >= all * 0.35 || (hits === 1 && quote.length >= 25) ? found[0] : -1;
    }

    /** Runs in the page. */
    function install(locate) {
        if (window.__yarnyMarks) return;
        const SKIP = 'script,style,noscript,template,textarea,select,svg,iframe,object';
        const INLINE = /^(A|ABBR|B|BDI|BDO|CITE|CODE|DEL|DFN|EM|FONT|I|INS|KBD|LABEL|MARK|Q|S|SAMP|SMALL|SPAN|STRONG|SUB|SUP|TIME|U|VAR)$/;
        const AROUND = 60, QUOTE_MAX = 1000, DRAG = 6, GIVE_UP = 8000;
        const started = Date.now();
        const limit = (n, min, max) => Math.max(min, Math.min(max, n));

        // ---- Drawing area ----
        const host = document.createElement('div');
        host.style.cssText = 'all:initial;position:absolute;top:0;left:0;width:0;height:0;z-index:2147483647';
        const shadow = host.attachShadow({ mode: 'closed' });
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(`
            :host { print-color-adjust: exact; }
            .all { position: absolute; top: 0; left: 0; }
            .all.off, .all.off * { pointer-events: none !important; }
            .all.away { visibility: hidden; }
            .mark, .pin, .line { position: absolute; box-sizing: border-box; margin: 0; padding: 0; border: 0; cursor: pointer; }
            .mark { background: rgba(255, 214, 51, 0.38); border-radius: 2px; }
            .mark.text { border-bottom: 2px solid #a67c00; }
            .pin { width: 26px; height: 26px; display: grid; place-items: center; border: 1px solid #7a5c00; border-radius: 8px 8px 8px 2px; background: #ffe27a; color: #3d2e00; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3); }
            .line { background: rgba(255, 213, 0, 0.32); border-top: 1px solid rgba(166, 124, 0, 0.6); border-bottom: 2px solid rgba(166, 124, 0, 0.8); cursor: grab; touch-action: none; }
            .line:active { cursor: grabbing; }
            :is(.mark, .pin, .line):focus-visible { outline: 2px solid #0f766e; outline-offset: 2px; }
            .mono .mark { background: rgba(0, 0, 0, 0.13); }
            .mono .mark.text { border-bottom-color: #0a0a0a; }
            .mono .pin { background: #0a0a0a; border-color: #fff; color: #fff; }
            .mono .line { background: rgba(0, 0, 0, 0.12); border-top-color: rgba(0, 0, 0, 0.55); border-bottom-color: #0a0a0a; }
            .cover { position: fixed; inset: 0; cursor: crosshair; touch-action: none; }`);
        shadow.adoptedStyleSheets = [sheet];
        const all = document.createElement('div');
        all.className = 'all';
        shadow.append(all);
        const attach = () => { if (!host.isConnected) document.documentElement.append(host); };
        attach();

        // ---- Telling Yarny ----
        const queue = [];
        let waiting = null;
        const tell = (event) => {
            if (event.type === 'rect') { const i = queue.findIndex(e => e.type === 'rect'); if (i >= 0) queue.splice(i, 1); }
            queue.push(event);
            if (waiting) { waiting(queue.shift()); waiting = null; }
        };

        // ---- The text of the page ----
        /** All text with single spaces, and for each letter where it comes from. */
        function readText() {
            const nodes = [], offsets = [], chars = [];
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
                acceptNode: (n) => (n.nodeType === 3 ? NodeFilter.FILTER_ACCEPT : n === host || n.matches(SKIP) ? NodeFilter.FILTER_REJECT : n.tagName === 'BR' ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP)
            });
            const add = (c, node, offset) => { chars.push(c); nodes.push(node); offsets.push(offset); };
            const space = () => chars.length && chars[chars.length - 1] !== ' ';
            let block = null;
            for (let n = walker.nextNode(); n; n = walker.nextNode()) {
                if (n.nodeType !== 3) { if (space()) add(' ', null, 0); continue; }
                const mine = blockOf(n);
                if (mine !== block && space()) add(' ', null, 0);
                block = mine;
                const t = n.data;
                for (let i = 0; i < t.length; i++) {
                    if (/\s/.test(t[i])) { if (space()) add(' ', n, i); } else add(t[i], n, i);
                }
            }
            return { text: chars.join(''), nodes, offsets };
        }
        function blockOf(node) {
            let e = node.parentElement;
            while (e && INLINE.test(e.tagName)) e = e.parentElement;
            return e;
        }
        function positionOf(page, node, offset) {
            let i = page.nodes.indexOf(node);
            if (i < 0) return -1;
            while (page.nodes[i + 1] === node && page.offsets[i] < offset) i++;
            return i;
        }
        /** One range for each piece of text. A range over whole paragraphs would also give their boxes. */
        function rangesOf(page, from, to) {
            const list = [];
            for (let i = from; i < to; i++) {
                const node = page.nodes[i];
                if (!node) continue;
                const last = list[list.length - 1];
                if (last && last.node === node) last.to = page.offsets[i] + 1;
                else list.push({ node, from: page.offsets[i], to: page.offsets[i] + 1 });
            }
            return list.map(p => {
                const range = document.createRange();
                range.setStart(p.node, p.from);
                range.setEnd(p.node, p.to);
                return range;
            });
        }
        /** One box for each line. */
        function linesOf(ranges) {
            const lines = [];
            ranges.flatMap(r => [...r.getClientRects()]).filter(r => r.width > 0.5 && r.height > 1).forEach(r => {
                const l = lines[lines.length - 1];
                const same = l && Math.min(l.bottom, r.bottom) - Math.max(l.top, r.top) > Math.min(l.bottom - l.top, r.height) * 0.5 && r.left < l.right + 60 && r.right > l.left - 60;
                if (same) Object.assign(l, { left: Math.min(l.left, r.left), right: Math.max(l.right, r.right), top: Math.min(l.top, r.top), bottom: Math.max(l.bottom, r.bottom) });
                else lines.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
            });
            return lines;
        }
        function wordsAt(page, from, to) {
            while (from < to && page.text[from] === ' ') from++;
            while (to > from && page.text[to - 1] === ' ') to--;
            if (to <= from) return null;
            to = Math.min(to, from + QUOTE_MAX);
            const at = { quote: page.text.slice(from, to), before: page.text.slice(Math.max(0, from - AROUND), from), after: page.text.slice(to, to + AROUND), nth: 0 };
            const whole = at.before + at.quote + at.after;
            for (let i = page.text.indexOf(whole); i >= 0 && i < from - at.before.length; i = page.text.indexOf(whole, i + 1)) at.nth++;
            return at;
        }

        // ---- What is under the mouse ----
        const through = (fn) => { all.classList.add('off'); try { return fn(); } finally { all.classList.remove('off'); } };
        function textAt(page, x, y) {
            const caret = through(() => document.caretRangeFromPoint(x, y));
            if (!caret || caret.startContainer.nodeType !== 3) return -1;
            return positionOf(page, caret.startContainer, caret.startOffset);
        }
        const boxAt = (page, i) => linesOf(rangesOf(page, i, i + 1))[0];
        function pictureAt(x, y) {
            const img = through(() => document.elementsFromPoint(x, y)).slice(0, 4).find(e => e.tagName === 'IMG');
            const r = img && img.getBoundingClientRect();
            return r && r.width >= 60 && r.height >= 60 && pictureKey(img) ? img : null;
        }
        /** The file name, without the size many blogs add to it. */
        function pictureKey(img) {
            const src = [img.currentSrc, img.src, img.dataset.src].find(s => s && !s.startsWith('data:'));
            try { return new URL(src, location.href).pathname.split('/').pop().replace(/-\d+x\d+(?=\.\w+$)/, '').slice(0, 200); } catch (e) { return ''; }
        }
        const picturesLike = (key) => [...document.images].filter(i => pictureKey(i) === key);
        const partOf = (img, x, y) => {
            const r = img.getBoundingClientRect();
            return { x: limit((x - r.left) / r.width, 0, 1), y: limit((y - r.top) / r.height, 0, 1) };
        };

        // ---- Marks ----
        let items = [], openId = '', missing = '', lastSearch = 0, since = started;

        /** Find the words or the picture of a mark. */
        function find(item, page) {
            const { at } = item;
            item.ranges = item.picture = null;
            if (at.img) {
                const like = picturesLike(at.img);
                item.picture = like[at.nth] || (like.length === 1 ? like[0] : null);
                return;
            }
            const from = locate(page().text, at);
            if (from < 0) return;
            item.ranges = rangesOf(page(), from, from + at.quote.length);
            item.words = item.ranges.map(String).join('');
        }
        const isFound = (item) => (item.picture ? item.picture.isConnected && pictureKey(item.picture) === item.at.img
            : !!item.ranges && item.ranges.every(r => r.startContainer.isConnected) && item.ranges.map(String).join('') === item.words);

        /** The boxes of a mark on the screen. Empty when it is in a part of the page that is folded away. */
        function boxesOf(item) {
            const { at } = item;
            if (item.picture) {
                const r = item.picture.getBoundingClientRect();
                if (r.width < 10 || r.height < 10) return [];
                const x = r.left + at.x * r.width, y = r.top + at.y * r.height;
                return [item.kind === 'pin' ? { left: x - 13, top: y - 13, right: x + 13, bottom: y + 13 }
                    : { left: x, top: y, right: x + at.w * r.width, bottom: y + at.h * r.height }];
            }
            const lines = linesOf(item.ranges);
            if (!lines.length || item.kind === 'mark') return lines;
            const l = lines[0];
            if (item.kind === 'pin') {
                const x = limit(l.left + (at.dx || 0), 13, Math.max(13, document.documentElement.clientWidth - 13));
                const y = (l.top + l.bottom) / 2 + (at.dy || 0);
                return [{ left: x - 13, top: y - 13, right: x + 13, bottom: y + 13 }];
            }
            const block = blockOf(item.ranges[0].startContainer);
            const b = (block && (block.closest('tr') || block) || document.body).getBoundingClientRect();
            return [{ left: Math.max(0, Math.min(b.left, l.left) - 6), right: Math.min(document.documentElement.clientWidth, Math.max(b.right, l.right) + 6), top: l.top - 3, bottom: l.bottom + 3 }];
        }

        function draw(item) {
            const boxes = isFound(item) ? boxesOf(item) : [];
            const zero = host.getBoundingClientRect();
            const key = boxes.map(b => [b.left - zero.left, b.top - zero.top, b.right - b.left, b.bottom - b.top].map(n => Math.round(n * 10) / 10).join()).join(';');
            if (item.key === key) return;
            item.key = key;
            item.els = item.els || [];
            while (item.els.length > boxes.length) item.els.pop().remove();
            boxes.forEach((b, i) => {
                const e = item.els[i] || (item.els[i] = all.appendChild(newMark(item, i)));
                Object.assign(e.style, { left: `${b.left - zero.left}px`, top: `${b.top - zero.top}px` });
                if (item.kind !== 'pin') Object.assign(e.style, { width: `${b.right - b.left}px`, height: `${b.bottom - b.top}px` });
            });
        }

        function newMark(item, i) {
            const e = document.createElement(item.kind === 'line' ? 'div' : 'button');
            e.className = item.kind + (item.text ? ' text' : '');
            if (item.kind === 'line') { lineEvents(e, item); return e; }
            e.title = item.kind === 'pin' || item.text ? 'Open your note' : 'Highlight. Click to add a note or delete it.';
            e.setAttribute('aria-label', item.kind === 'pin' ? 'Yarny note' : 'Yarny highlight');
            if (i) e.tabIndex = -1;
            if (item.kind === 'pin') {
                const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
                Object.entries({ viewBox: '0 0 24 24', width: 14, height: 14, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.25, 'stroke-linecap': 'round' }).forEach(([k, v]) => svg.setAttribute(k, v));
                path.setAttribute('d', 'M6 8h12M6 12h12M6 16h7');
                svg.append(path);
                e.append(svg);
            }
            e.addEventListener('click', (event) => { event.preventDefault(); event.stopPropagation(); tell({ type: 'open', id: item.id, rect: screenBox(item) }); });
            return e;
        }

        /** Around all boxes of a mark, in the window of the page. */
        function screenBox(item) {
            const b = isFound(item) ? boxesOf(item) : [];
            if (!b.length) return null;
            const left = Math.min(...b.map(r => r.left)), top = Math.min(...b.map(r => r.top));
            return { x: left, y: top, w: Math.max(...b.map(r => r.right)) - left, h: Math.max(...b.map(r => r.bottom)) - top };
        }

        function refresh() {
            attach();
            const now = Date.now();
            if (items.some(i => !isFound(i)) && now - lastSearch > 900) {
                lastSearch = now;
                let page = null;
                items.forEach(i => { if (!isFound(i)) find(i, () => (page = page || readText())); });
            }
            items.forEach(draw);
            // Pages load in pieces, so words are only called missing after a while.
            if (now - since > GIVE_UP || (document.readyState === 'complete' && now - since > GIVE_UP / 2)) {
                const list = items.filter(i => !isFound(i)).map(i => i.id);
                if (list.join() !== missing) { missing = list.join(); tell({ type: 'missing', ids: list }); }
            }
        }
        function follow() {
            const item = openId && items.find(i => i.id === openId);
            if (item) tell({ type: 'rect', id: openId, rect: screenBox(item) });
        }
        let frame = 0;
        const soon = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; items.forEach(draw); follow(); }); };
        addEventListener('scroll', soon, true);
        addEventListener('resize', soon);
        setInterval(refresh, 500); // pictures that load, folded parts, and pages that change by themselves

        // ---- Line marker ----
        /** The start of the line on the screen that has this letter. */
        function lineAt(page, i) {
            const box = boxAt(page, i);
            const block = page.nodes[i] && blockOf(page.nodes[i]);
            if (!box) return null;
            let from = i;
            for (let n = i - 1; n >= 0 && n > i - 400; n--) {
                if (page.nodes[n] && blockOf(page.nodes[n]) !== block) break;
                const b = page.text[n] === ' ' ? null : boxAt(page, n);
                if (page.text[n] !== ' ' && (!b || b.bottom < box.top + (box.bottom - box.top) * 0.4)) break;
                if (b) from = n;
            }
            let to = Math.min(page.text.length, from + 40);
            for (let n = from; n < to; n++) if (page.nodes[n] && blockOf(page.nodes[n]) !== block) to = n;
            return wordsAt(page, from, to);
        }
        /** Text close to a height on the screen, looked for in the middle first. */
        function lineNear(page, x, y, near = 14) {
            for (const px of [x, innerWidth * 0.5, innerWidth * 0.35, innerWidth * 0.65]) {
                let i = textAt(page, px, y);
                while (i > 0 && (!page.nodes[i] || page.text[i] === ' ')) i--;
                const b = i >= 0 && boxAt(page, i);
                if (b && b.top - near <= y && b.bottom + near >= y) return i;
            }
            return -1;
        }
        function moveLine(item, page, i) {
            const at = i >= 0 && lineAt(page, i);
            if (!at || (at.quote === item.at.quote && at.before === item.at.before && at.nth === item.at.nth)) return false;
            item.at = at;
            find(item, () => page);
            draw(item);
            return true;
        }
        function lineEvents(e, item) {
            let drag = null;
            e.tabIndex = 0;
            e.title = 'Drag to move to another line';
            e.setAttribute('role', 'slider');
            e.setAttribute('aria-label', 'Line marker');
            e.setAttribute('aria-orientation', 'vertical');
            e.setAttribute('aria-valuenow', '0');
            e.addEventListener('pointerdown', (event) => {
                if (event.button !== 0) return;
                event.preventDefault();
                e.focus({ preventScroll: true }); // so the arrow keys work
                drag = { page: readText(), moved: false };
                e.setPointerCapture(event.pointerId);
            });
            e.addEventListener('pointermove', (event) => {
                if (!drag) return;
                if (event.clientY < 30) scrollBy({ top: -14, behavior: 'instant' });
                if (event.clientY > innerHeight - 30) scrollBy({ top: 14, behavior: 'instant' });
                if (moveLine(item, drag.page, lineNear(drag.page, event.clientX, event.clientY))) drag.moved = true;
            });
            const end = () => { if (drag && drag.moved) tell({ type: 'line', at: item.at }); drag = null; };
            e.addEventListener('pointerup', end);
            e.addEventListener('pointercancel', end);
            e.addEventListener('keydown', (event) => {
                const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
                if (!step) return;
                event.preventDefault();
                event.stopPropagation();
                const page = readText(), b = boxesOf(item)[0];
                if (!b) return;
                const x = b.left + 12;
                for (let far = 4; far < 500; far += 6) {
                    if (!moveLine(item, page, lineNear(page, x, step > 0 ? b.bottom + far : b.top - far, 2))) continue;
                    const now = boxesOf(item)[0];
                    if (now.top < 60 || now.bottom > innerHeight - 60) scrollBy({ top: (now.top + now.bottom - innerHeight) / 2, behavior: 'instant' });
                    tell({ type: 'line', at: item.at });
                    return;
                }
            });
        }

        // ---- Add a note ----
        let cover = null;
        function adding(on) {
            if (cover) cover.remove();
            cover = null;
            shadow.querySelectorAll('.new').forEach(e => e.remove());
            if (!on) return;
            cover = document.createElement('div');
            cover.className = 'cover';
            all.append(cover);
            let start = null;
            const preview = (boxes) => {
                shadow.querySelectorAll('.new').forEach(e => e.remove());
                const zero = host.getBoundingClientRect();
                boxes.forEach(b => {
                    const e = document.createElement('div');
                    e.className = 'mark new';
                    Object.assign(e.style, { pointerEvents: 'none', left: `${b.left - zero.left}px`, top: `${b.top - zero.top}px`, width: `${b.right - b.left}px`, height: `${b.bottom - b.top}px` });
                    all.append(e);
                });
            };
            /** The words between two letters, always whole words. */
            const span = (a, b) => {
                const t = start.page.text;
                let from = Math.min(a, b), to = Math.max(a, b);
                while (from > 0 && t[from - 1] !== ' ' && t[from] !== ' ') from--;
                while (to < t.length && t[to] !== ' ' && t[to - 1] !== ' ') to++;
                return [from, Math.min(to, from + QUOTE_MAX)];
            };
            const area = (e) => {
                const a = partOf(start.img, start.x, start.y), b = partOf(start.img, e.clientX, e.clientY);
                return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
            };
            const isDrag = (e) => Math.hypot(e.clientX - start.x, e.clientY - start.y) >= DRAG;
            cover.addEventListener('pointerdown', (e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                const page = readText(), i = textAt(page, e.clientX, e.clientY), box = i >= 0 && boxAt(page, i);
                const onText = box && e.clientX > box.left - 20 && e.clientX < box.right + 20 && e.clientY > box.top - 6 && e.clientY < box.bottom + 6;
                start = { page, i, x: e.clientX, y: e.clientY, img: onText ? null : pictureAt(e.clientX, e.clientY) };
                cover.setPointerCapture(e.pointerId);
            });
            cover.addEventListener('pointermove', (e) => {
                if (!start) return;
                if (!isDrag(e)) return preview([]);
                if (start.img) {
                    const a = area(e), r = start.img.getBoundingClientRect();
                    return preview([{ left: r.left + a.x * r.width, top: r.top + a.y * r.height, right: r.left + (a.x + a.w) * r.width, bottom: r.top + (a.y + a.h) * r.height }]);
                }
                const i = textAt(start.page, e.clientX, e.clientY);
                if (start.i >= 0 && i >= 0) preview(linesOf(rangesOf(start.page, ...span(start.i, i))));
            });
            cover.addEventListener('pointerup', (e) => {
                if (!start) return;
                let kind = isDrag(e) ? 'mark' : 'pin', at = null;
                if (start.img) {
                    const r = start.img.getBoundingClientRect(), key = pictureKey(start.img);
                    const a = kind === 'pin' ? partOf(start.img, e.clientX, e.clientY) : area(e);
                    if (kind === 'mark') { a.w = Math.max(a.w, 12 / r.width); a.h = Math.max(a.h, 12 / r.height); }
                    at = { img: key, nth: picturesLike(key).indexOf(start.img), ...a };
                } else if (kind === 'mark') {
                    const i = textAt(start.page, e.clientX, e.clientY);
                    if (start.i >= 0 && i >= 0) at = wordsAt(start.page, ...span(start.i, i));
                } else if (start.i >= 0) {
                    let from = start.i;
                    const t = start.page.text;
                    if (t[from] === ' ' && from > 0) from--;
                    while (from > 0 && t[from - 1] !== ' ') from--;
                    const box = boxAt(start.page, from);
                    at = box && wordsAt(start.page, from, Math.min(t.length, from + 30));
                    if (at) Object.assign(at, { dx: Math.round(e.clientX - box.left), dy: Math.round(limit(e.clientY - (box.top + box.bottom) / 2, -200, 200)) });
                }
                start = null;
                preview([]);
                if (at) adding(false);
                tell(at ? { type: 'new', kind, at } : { type: 'nothing' });
            });
            cover.addEventListener('pointercancel', () => { start = null; preview([]); });
        }
        addEventListener('keydown', (e) => {
            if (e.key !== 'Escape' || !cover) return;
            e.preventDefault();
            e.stopPropagation();
            adding(false);
            tell({ type: 'cancel' });
        }, true);

        // ---- For web-marks.js ----
        window.__yarnyMarks = {
            next: () => (queue.length ? Promise.resolve(queue.shift()) : new Promise(done => { waiting = done; })),
            /** Show these marks. Those that were there already keep their place. */
            set(list, options) {
                const old = items;
                items = list.map(n => {
                    const same = old.find(o => o.id === n.id && !!o.text === !!n.text && JSON.stringify(o.at) === JSON.stringify(n.at));
                    return same || n;
                });
                old.filter(o => !items.includes(o)).forEach(o => (o.els || []).forEach(e => e.remove()));
                if (items.some(i => !old.includes(i))) { lastSearch = 0; since = Date.now(); }
                openId = options.open || '';
                all.classList.toggle('mono', !!options.mono);
                refresh();
            },
            adding,
            /** A line for a new marker: the text at about a third of the window. */
            lineHere() {
                const page = readText();
                for (let d = 0; d < innerHeight * 0.6; d += 10) {
                    for (const y of [innerHeight * 0.35 + d, innerHeight * 0.35 - d]) {
                        if (y < 4 || y > innerHeight - 4) continue;
                        const i = lineNear(page, innerWidth * 0.5, y, 4);
                        const at = i >= 0 && lineAt(page, i);
                        if (at) return at;
                    }
                }
                return null;
            },
            /** Scroll to a mark. Waits for a page that is still loading, and gives null when its place is not there. */
            async reveal(id) {
                clearInterval(window.__yarnyHold); // see scrollPage in links.js
                window.__yarnyHold = 0;
                for (let n = 0; n < 24; n++) {
                    const item = items.find(i => i.id === id);
                    if (!item) return null;
                    if (!isFound(item)) refresh();
                    if (isFound(item)) {
                        const e = item.picture || item.ranges[0].startContainer.parentElement;
                        const b = screenBox(item);
                        if (!b) return null;
                        if (b.y < 40 || b.y + Math.min(b.h, 200) > innerHeight - 160) {
                            e.scrollIntoView({ block: 'nearest', behavior: 'instant' });
                            scrollBy({ top: screenBox(item).y - innerHeight * 0.3, behavior: 'instant' });
                        }
                        draw(item);
                        return screenBox(item);
                    }
                    await new Promise(r => setTimeout(r, 250));
                }
                return null;
            },
            /** Leave the marks out of a picture of the page. */
            hide: (on) => new Promise(done => { all.classList.toggle('away', on); requestAnimationFrame(() => requestAnimationFrame(() => done(true))); })
        };
    }

    const api = { locate, source: `(${install})(${locate})` };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.YarnyPageMarks = api;
})(typeof self !== 'undefined' ? self : this);
