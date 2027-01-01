/**
 * KitchenKeeper: makes a clean copy of the open page that works without the internet.
 *
 * It looks at the real page, where positions and styles are known, but only changes the copy.
 * The copy holds its pictures, styles and fonts, and no scripts, ads or pop-ups.
 *
 * getFile(url, kind) returns { data: 'data:...' } or { text: '...' }, or null if it can't be read.
 */
(() => {
    const RECIPE = [
        '.wprm-recipe-container', '.tasty-recipes', '.mv-create-card', '.mv-recipe-card', '.ERSRecipe', '.easyrecipe',
        '.recipe-callout', '.mntl-recipe-card', '.mntl-recipe-block', '[id^="mntl-sc-block-recipe"]', '#recipe-content', '.zlrecipe-container-border',
        '.recipe-card', '[itemtype*="schema.org/Recipe"]', '[class*="recipebody" i]', '[class*="recipe-body" i]'
    ];
    const AD_BOXES = [
        'ins.adsbygoogle', '[id^="google_ads"]', '[id^="div-gpt-ad"]', '[data-google-query-id]', '[id^="taboola"]', '[class*="taboola"]',
        '[id^="outbrain"]', '.OUTBRAIN', '[class*="adthrive"]', '[id^="AdThrive"]', '[class*="mv-ad-box"]', '[class*="mediavine"]',
        '[aria-label="Advertisement" i]', '[data-testid*="advert" i]', '[data-ad-slot]', '[data-ad-unit]'
    ].join(',');
    const AD_WORDS = new Set(['ad', 'ads', 'advert', 'adverts', 'advertisement', 'advertising', 'adslot', 'adunit', 'adbox', 'adwrap', 'adwrapper', 'adcontainer', 'dfp', 'gpt']);
    const POPUP_WORDS = new Set(['popup', 'popover', 'modal', 'lightbox', 'interstitial', 'overlay', 'cookie', 'cookies', 'consent', 'gdpr', 'ccpa', 'onetrust', 'cmp', 'toast', 'snackbar']);
    const SIGNUP_WORDS = new Set(['newsletter', 'subscribe', 'subscription', 'signup', 'optin', 'mailchimp', 'convertkit', 'klaviyo', 'mailerlite']);
    const JUMP = /^\W*(?:(?:jump|skip|scroll|go)\s+(?:down\s+)?to|view)\s+(?:the\s+)?(recipe|video|ingredients|instructions|directions|method)\b/i;
    const LAZY_SRC = ['data-src', 'data-lazy-src', 'data-original', 'data-pin-media', 'data-hi-res-src'];
    const LAZY_SET = ['data-srcset', 'data-lazy-srcset'];
    const EMPTY = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

    /** The words in a class or id: "sideBar_ad-slot" gives side, bar, ad, slot. */
    function words(el) {
        const name = `${el.getAttribute('class') || ''} ${el.id || ''}`;
        return name.split(/\s+/).map(n => n.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
    }

    function names(el, set, notBefore) {
        return words(el).some(list => list.some((w, i) => set.has(w) && !(notBefore && notBefore.test(list[i + 1] || ''))));
    }

    function absolute(url, base) {
        try {
            const u = new URL(url, base);
            return /^(https?|blob|data):$/.test(u.protocol) ? u.href : '';
        } catch (e) { return ''; }
    }

    /** The best address in a srcset: large enough for the app, but not the biggest original. */
    function fromSet(set) {
        const found = [];
        for (const m of (set || '').matchAll(/\s*(\S*[^\s,])(?:\s+([\d.]+)([wx]))?\s*(?:,|$)/g)) {
            found.push({ url: m[1], size: m[2] ? parseFloat(m[2]) * (m[3] === 'x' ? 800 : 1) : 800 });
        }
        found.sort((a, b) => a.size - b.size);
        const fits = found.filter(f => f.size <= 1600);
        return (fits.length ? fits[fits.length - 1] : found[0] || {}).url || '';
    }

    function pictureAddress(img, base) {
        const get = list => list.map(a => img.getAttribute(a)).find(v => v && !v.startsWith('data:'));
        const placeholder = u => !u || u.startsWith('data:') || /(?:blank|placeholder|spacer|transparent)[\w-]*\.(?:gif|png|svg)/i.test(u);
        const loaded = img.currentSrc || '';
        // Already shown and sharp enough: take the same one, the browser has it.
        if (img.complete && !placeholder(loaded) && img.naturalWidth >= Math.min(600, img.clientWidth || 600)) return absolute(loaded, base);
        const lazy = fromSet(get(LAZY_SET)) || get(LAZY_SRC);
        if (lazy) return absolute(lazy, base);
        const set = fromSet(img.getAttribute('srcset'));
        if (set && !placeholder(set)) return absolute(set, base);
        const source = img.closest('picture')?.querySelector('source[srcset],source[data-srcset]');
        const own = img.getAttribute('src');
        if (placeholder(own) && source) return absolute(fromSet(source.getAttribute('srcset') || source.getAttribute('data-srcset')), base);
        return own ? absolute(own, base) : '';
    }

    async function each(list, work) {
        let next = 0;
        await Promise.all(Array.from({ length: 6 }, async () => {
            while (next < list.length) await work(list[next++]);
        }));
    }

    async function replaceAsync(text, pattern, work) {
        const parts = [];
        let at = 0;
        for (const m of text.matchAll(pattern)) {
            parts.push(text.slice(at, m.index), await work(m));
            at = m.index + m[0].length;
        }
        return parts.join('') + text.slice(at);
    }

    const URL_PART = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]*))\s*\)/g;
    const urlsIn = text => [...(text || '').matchAll(URL_PART)].map(m => m[1] || m[2] || m[3] || '');

    async function cleanPage({ page = document, baseUrl = location.href, getFile, ownId = 'kitchenvault-modal-container' }) {
        const win = page.defaultView;
        const base = page.baseURI || baseUrl;
        const files = new Map();
        const file = (url, kind) => {
            const key = kind + url;
            if (!files.has(key)) files.set(key, Promise.resolve(getFile(url, kind)).catch(() => null));
            return files.get(key);
        };

        // ---- The copy. Nothing in it can load or run, because it belongs to no window.
        const doc = page.implementation.createHTMLDocument('');
        const root = doc.importNode(page.documentElement, true);
        doc.replaceChild(root, doc.documentElement);
        const live = [page.documentElement, ...page.documentElement.querySelectorAll('*')];
        const copies = [root, ...root.querySelectorAll('*')];
        const copyOf = new Map(live.map((el, i) => [el, copies[i]]));
        const inCopy = el => el.isConnected;

        // ---- What must stay
        const visibleText = el => (el.innerText || '').trim();
        const all = page.body.querySelectorAll('*');
        let recipe = null;
        for (const s of RECIPE) {
            // The biggest match: some sites use the same name for small link cards.
            const hits = [...page.querySelectorAll(s)].filter(el => /ingredient/i.test(el.textContent));
            if (hits.length) { recipe = hits.reduce((a, b) => b.textContent.length > a.textContent.length ? b : a); break; }
        }
        const heading = [...page.querySelectorAll('h1,h2,h3,h4,h5')].find(h => /^\W*ingredients?\b/i.test(h.textContent.trim()) && h.getClientRects().length);
        const main = page.querySelector('main, [role="main"], article');
        const totalText = Math.max(1, visibleText(page.body).length);
        const keep = el => el === page.body || el === page.documentElement || el === main ||
            (recipe && (el.contains(recipe) || recipe === el)) || (heading && el.contains(heading)) ||
            (page.querySelector('h1') && el.contains(page.querySelector('h1')) && visibleText(el).length > totalText * 0.3) ||
            visibleText(el).length > totalText * 0.5;

        // ---- Pop-ups, ads, bars
        const removed = [];
        const remove = el => {
            const c = copyOf.get(el);
            if (!c || !inCopy(c)) return;
            removed.push(c.parentElement);
            c.remove();
        };
        const own = page.getElementById(ownId);
        if (own) copyOf.get(own).remove();

        const usedBackgrounds = new Set();
        const layout = [];
        for (const el of all) {
            if (own && (el === own)) continue;
            if (!inCopy(copyOf.get(el))) continue;
            const style = win.getComputedStyle(el);
            const inRecipe = recipe && recipe.contains(el);

            if (el.matches('dialog, [role="dialog"], [aria-modal="true"]') && !keep(el)) { remove(el); continue; }
            if (style.position === 'fixed') {
                if (!keep(el)) { remove(el); continue; }
                layout.push([el, 'position', 'static']);
            } else if (style.position === 'sticky') {
                const partOfPage = inRecipe || (main && main.contains(el)) || el.closest('article');
                if (!keep(el) && !partOfPage) { remove(el); continue; }
                layout.push([el, 'position', 'static']);
            }

            const isAd = el.matches(AD_BOXES) || (names(el, AD_WORDS, /^(free|less|hoc)$/) && visibleText(el).length < 400);
            if (isAd && !keep(el)) { remove(el); continue; }
            if (names(el, POPUP_WORDS) && !keep(el) && !el.matches('body *:is(img, picture, button, a, svg, svg *)') && !el.querySelector('img')) {
                const floats = style.position === 'absolute' && parseInt(style.zIndex) > 90;
                if (floats || /cookie|consent|gdpr|ccpa|onetrust/i.test(`${el.id} ${el.getAttribute('class')}`)) { remove(el); continue; }
            }
            if (names(el, SIGNUP_WORDS) && !inRecipe && !keep(el) && visibleText(el).length < 900 && el.querySelector('input, iframe')) { remove(el); continue; }

            if (el.localName === 'img' && style.opacity === '0') layout.push([el, 'opacity', '1']);
            for (const part of [null, '::before', '::after']) {
                const s = part ? win.getComputedStyle(el, part) : style;
                if (part && s.content === 'none') continue;
                for (const p of ['backgroundImage', 'maskImage', 'listStyleImage', 'borderImageSource', 'content']) {
                    if (s[p] && s[p].includes('url(')) urlsIn(s[p]).forEach(u => usedBackgrounds.add(u));
                }
            }
        }
        for (const [el, prop, value] of layout) copyOf.get(el).style.setProperty(prop, value, 'important');

        // ---- Videos become a link to the page they are on, the rest of the frames go
        const video = [];
        for (const el of page.querySelectorAll('iframe, object, embed, video')) {
            const c = copyOf.get(el);
            if (!inCopy(c)) continue;
            const src = el.getAttribute('src') || el.getAttribute('data-src') || el.getAttribute('data-lazy-src') || '';
            const yt = src.match(/(?:youtube(?:-nocookie)?\.com\/embed\/|youtu\.be\/)([\w-]{6,})/);
            const vimeo = src.match(/player\.vimeo\.com\/video\/(\d+)/);
            const poster = el.localName === 'video' && el.poster ? absolute(el.poster, base) : '';
            if (yt || vimeo) {
                const p = doc.createElement('p');
                const a = doc.createElement('a');
                a.href = yt ? `https://www.youtube.com/watch?v=${yt[1]}` : `https://vimeo.com/${vimeo[1]}`;
                a.textContent = yt ? 'Watch the video on YouTube' : 'Watch the video on Vimeo';
                a.setAttribute('data-kk-link', '');
                p.className = 'kk-video';
                p.append(a);
                c.replaceWith(p);
                video.push(p);
            } else if (poster) {
                const img = doc.createElement('img');
                img.setAttribute('data-kk-get', poster);
                img.alt = '';
                c.replaceWith(img);
                video.push(img);
            } else {
                removed.push(c.parentElement);
                c.remove();
            }
        }

        // ---- "Jump to Recipe" and other links on the page
        const recipeCopy = [recipe, heading].map(el => el && copyOf.get(el)).find(c => c && inCopy(c));
        const place = (el, id) => { if (!el.id) el.id = id; return '#' + encodeURIComponent(el.id); };
        const byId = id => root.querySelector('#' + CSS.escape(id)) || root.querySelector(`[name="${CSS.escape(id)}"]`);
        const samePage = u => u.origin === new URL(baseUrl).origin && u.pathname.replace(/\/+$/, '') === new URL(baseUrl).pathname.replace(/\/+$/, '');
        const isShown = c => { const el = live[copies.indexOf(c)]; return !el || el.getClientRects().length > 0; };

        const jumpTarget = what => {
            if (/video/i.test(what)) return video[0];
            if (/^recipe$/i.test(what)) return recipeCopy;
            const h = [...root.querySelectorAll('h2,h3,h4,h5')].find(x => new RegExp('^\\W*' + what, 'i').test(x.textContent.trim()));
            return h || recipeCopy;
        };

        for (const el of live) {
            const c = copyOf.get(el);
            if (!inCopy(c) || !el.matches('a, area, button, [role="button"], [class*="jump" i]')) continue;
            const label = `${el.textContent.trim() || el.getAttribute('aria-label') || ''}`.replace(/\s+/g, ' ').slice(0, 60);
            const jump = label.match(JUMP);
            const href = el.getAttribute('href');
            let target = null;
            if (href) {
                try {
                    const u = new URL(href, base);
                    if (u.hash.length > 1 && (href.startsWith('#') || samePage(u))) target = byId(decodeURIComponent(u.hash.slice(1)));
                } catch (e) {}
            }
            // An empty marker or a hidden place is no good for a jump.
            if (jump && (!target || !isShown(target) || (/recipe/i.test(jump[1]) && !target.textContent.trim()))) target = jumpTarget(jump[1]);

            if (target) {
                let link = c;
                if (c.localName !== 'a') {
                    if (!jump || c.closest('a') || c.querySelector('a, button')) continue;
                    // A link that looks like the button it replaces.
                    link = doc.createElement('a');
                    link.className = c.className;
                    if (c.id) link.id = c.id;
                    link.append(...c.childNodes);
                    const s = win.getComputedStyle(el);
                    for (const p of ['display', 'color', 'background-color', 'padding', 'margin', 'border', 'border-radius', 'font-family', 'font-size', 'font-weight', 'line-height', 'text-transform', 'letter-spacing', 'align-items', 'gap']) {
                        link.style.setProperty(p, s.getPropertyValue(p));
                    }
                    link.style.textDecoration = 'none';
                    c.replaceWith(link);
                }
                link.setAttribute('href', place(target, /video/i.test(label) ? 'kk-video' : 'kk-recipe'));
                link.removeAttribute('target');
            } else if (c.localName === 'a' && !c.hasAttribute('data-kk-link')) {
                // Links to other pages don't work offline. Without href it stays an "a", so the layout stays too.
                c.removeAttribute('href');
                c.removeAttribute('target');
            }
        }
        if (recipeCopy) recipeCopy.setAttribute('data-kk-recipe', '');

        // ---- Styles, with only the pictures and fonts this page really uses
        const faces = new Set();
        const range = r => (r || 'U+0-10FFFF').toUpperCase().replace(/U\+/g, '').split(',').map(x => x.trim().replace(/\b0+(?=[0-9A-F])/g, '')).sort().join();
        const weight = w => ({ normal: '400', bold: '700' }[(w || '400').trim()] || (w || '400').trim());
        const family = f => (f || '').replace(/["']/g, '').trim().toLowerCase();
        const face = (f, w, s, r) => [family(f), weight(w), (s || 'normal').trim(), range(r)].join('|');
        try { page.fonts.forEach(f => { if (f.status === 'loaded') faces.add(face(f.family, f.weight, f.style, f.unicodeRange)); }); } catch (e) {}

        async function styles(text, from, depth = 0) {
            text = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@charset[^;]*;/gi, '');
            text = await replaceAsync(text, /@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?([^;]*);/gi, async m => {
                const url = absolute(m[1], from);
                const got = url && depth < 4 ? await file(url, 'style') : null;
                if (!got) return '';
                const inner = await styles(got.text, url, depth + 1);
                const media = m[2].trim();
                return media && !/^(layer|supports)/i.test(media) ? `@media ${media}{${inner}}` : inner;
            });
            text = await replaceAsync(text, /@font-face\s*\{[^}]*\}/gi, async m => {
                const get = p => (m[0].match(new RegExp('[{;\\s]' + p + '\\s*:\\s*([^;}]+)', 'i')) || [])[1];
                if (!faces.has(face(get('font-family'), get('font-weight'), get('font-style'), get('unicode-range')))) return '';
                const urls = urlsIn(m[0]).filter(u => !/\.(eot|svg)(\?|#|$)/i.test(u));
                const url = urls.find(u => /woff2/i.test(u)) || urls[0];
                if (!url) return '';
                const got = url.startsWith('data:') ? { data: url } : await file(absolute(url, from), 'font');
                if (!got) return '';
                const rest = m[0].replace(/^@font-face\s*\{|\}$/gi, '').replace(/(^|[;\s])src\s*:(?:url\([^)]*\)|[^;])*/gi, '$1');
                return `@font-face{${rest.replace(/;\s*$/, '')};src:url("${got.data}")}`;
            });
            return replaceAsync(text, URL_PART, async m => {
                const raw = m[1] || m[2] || m[3] || '';
                if (!raw || raw.startsWith('#') || raw.startsWith('data:')) return m[0];
                const url = absolute(raw, from);
                const got = usedBackgrounds.has(url) ? await file(url, 'image') : null;
                return got ? `url("${got.data}")` : `url("${EMPTY}")`;
            });
        }

        const rulesOf = sheet => { try { return [...sheet.cssRules].map(r => r.cssText).join('\n'); } catch (e) { return ''; } };
        let missingStyles = 0;
        const addStyle = (text, media) => {
            const s = doc.createElement('style');
            if (media && media !== 'all') s.media = media;
            s.textContent = text.replace(/<\/style/gi, '<\\/style');
            return s;
        };
        await each([...page.querySelectorAll('style, link[rel~="stylesheet" i]')], async el => {
            const c = copyOf.get(el);
            if (!inCopy(c)) return;
            const media = el.getAttribute('media') || '';
            if (!el.sheet || el.disabled || el.sheet.disabled || /^\s*print\s*$/i.test(media)) { c.remove(); return; }
            let text = '';
            let from = base;
            if (el.localName === 'link') {
                from = el.href;
                const got = await file(el.href, 'style');
                text = got ? got.text : rulesOf(el.sheet);
                if (!text) missingStyles++;
            } else {
                // Some sites add their rules by script, then the element itself is empty.
                text = el.textContent.trim() ? el.textContent : rulesOf(el.sheet);
            }
            const s = addStyle(await styles(text, from), media);
            if (el.namespaceURI === 'http://www.w3.org/2000/svg') c.textContent = s.textContent; else c.replaceWith(s);
        });
        try {
            for (const sheet of page.adoptedStyleSheets || []) root.querySelector('head').append(addStyle(await styles(rulesOf(sheet), base)));
        } catch (e) {}
        for (const c of root.querySelectorAll('[style*="url("]')) c.setAttribute('style', await styles(c.getAttribute('style'), base));

        // ---- Pictures
        let pictures = 0;
        let missing = 0;
        const social = (page.querySelector('meta[property="og:image"]') || {}).content || '';
        const stem = u => decodeURIComponent(u.split(/[?#]/)[0].split('/').pop() || '').replace(/(-\d+x\d+)?\.\w+$/, '').toLowerCase();
        let mainPicture = null;
        const jobs = [];
        // From the first list, because the page may have changed since.
        for (const el of live.filter(e => e.matches('img, input[type="image"]'))) {
            const c = copyOf.get(el);
            if (!inCopy(c)) continue;
            const pixel = el.complete && el.naturalWidth > 0 && el.naturalWidth <= 2 && !LAZY_SRC.concat(LAZY_SET).some(a => el.hasAttribute(a));
            // A counter that was blocked or never shown is not a missing picture.
            const counter = el.complete && !el.naturalWidth && el.loading !== 'lazy' && el.clientWidth <= 2 && !LAZY_SRC.concat(LAZY_SET).some(a => el.hasAttribute(a));
            if (pixel || counter) { c.remove(); continue; }
            const url = pictureAddress(el, base);
            if (!url) { c.remove(); continue; }
            jobs.push([c, url]);
            const big = el.clientWidth >= 280 || el.naturalWidth >= 400;
            if (social && stem(url) && stem(url) === stem(social)) mainPicture = c;
            else if (!mainPicture && big && !el.closest('header, nav, footer')) mainPicture = c;
        }
        for (const c of root.querySelectorAll('img[data-kk-get]')) jobs.push([c, c.getAttribute('data-kk-get')]);
        await each(jobs, async ([c, url]) => {
            const got = url.startsWith('data:') ? { data: url } : await file(url, 'image');
            for (const a of [...c.attributes]) if (/^(srcset|sizes|loading|decoding|fetchpriority|crossorigin|data-(?!kk-recipe).*)$/i.test(a.name)) c.removeAttribute(a.name);
            c.classList.remove('lazyload', 'lazy', 'lazyloading');
            pictures++;
            if (got) { c.setAttribute('src', got.data); return; }
            missing++;
            c.removeAttribute('src');
            c.setAttribute('data-kk-missing', url);
        });
        root.querySelectorAll('picture source').forEach(s => s.remove());
        for (const c of root.querySelectorAll('svg image')) {
            const url = absolute(c.getAttribute('href') || c.getAttribute('xlink:href') || '', base);
            const got = url && !url.startsWith('data:') ? await file(url, 'image') : null;
            c.removeAttribute('xlink:href');
            if (got) c.setAttribute('href', got.data); else if (!url.startsWith('data:')) c.remove();
        }
        if (mainPicture && inCopy(mainPicture)) mainPicture.setAttribute('data-kk-main', '');

        // ---- Everything that could run or load something
        const isRecipeData = s => /ld\+json/i.test(s.type) && /"Recipe"/.test(s.textContent);
        root.querySelectorAll('script').forEach(s => { if (!isRecipeData(s)) s.remove(); else [...s.attributes].forEach(a => { if (a.name !== 'type') s.removeAttribute(a.name); }); });
        root.querySelectorAll('noscript, template, base, link, iframe, frame, object, embed, audio, video, meta[http-equiv], meta[charset]').forEach(el => el.remove());
        for (const c of [root, ...root.querySelectorAll('*')]) {
            for (const a of [...c.attributes]) {
                if (/^(on|srcdoc$|formaction$|action$|ping$)/i.test(a.name) || /^\s*(javascript|vbscript):/i.test(a.value)) c.removeAttribute(a.name);
            }
        }

        // Empty boxes left behind by ads
        for (let el of removed) {
            while (el && el.isConnected && el !== root && el.localName !== 'body' && el.localName !== 'main' && !el.textContent.trim() && !el.querySelector('img, svg, input, hr, canvas')) {
                const up = el.parentElement;
                el.remove();
                el = up;
            }
        }

        // ---- Head of the file
        const head = root.querySelector('head') || root.insertBefore(doc.createElement('head'), root.firstChild);
        const meta = attrs => {
            const m = doc.createElement('meta');
            for (const [k, v] of Object.entries(attrs)) m.setAttribute(k, v);
            return m;
        };
        root.querySelectorAll('meta[name^="recipe-s"], meta[name^="kk-"]').forEach(m => m.remove());
        head.prepend(
            meta({ charset: 'utf-8' }),
            // Even a mistake in the cleaning can't run a script or contact a website.
            meta({ 'http-equiv': 'Content-Security-Policy', content: "default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'" }),
            meta({ name: 'recipe-source-url', content: baseUrl }),
            meta({ name: 'recipe-saved-date', content: new Date().toLocaleDateString() }),
            meta({ name: 'kk-clean', content: '1' }),
            meta({ name: 'kk-missing-pictures', content: String(missing) })
        );
        head.append(addStyle('html,body{overflow:visible!important;position:static!important;height:auto!important;filter:none!important}img{max-width:100%}.kk-video a{text-decoration:underline}'));

        return { html: '<!DOCTYPE html>\n' + root.outerHTML, pictures, missing, missingStyles, hasRecipe: !!recipeCopy };
    }

    globalThis.KitchenKeeperClean = { cleanPage, fromSet };
})();
