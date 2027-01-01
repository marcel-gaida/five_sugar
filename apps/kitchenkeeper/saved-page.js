/**
 * KitchenKeeper: showing saved web pages. They open in a frame where no script can run.
 */

const RECIPE_CARDS = '[data-kk-recipe], .wprm-recipe-container, .tasty-recipes, .mv-create-card, .mv-recipe-card, .recipe-callout, .ERSRecipe, .mntl-recipe-card, .mntl-recipe-block, #recipe-content, .recipe-card';

/** Pages saved before version 1.5 still hold their pop-ups and sticky bars, so those are hidden here. */
const OLD_PAGE_STYLE = `
    img, video, object, embed, iframe { max-width: 100% !important; height: auto !important; }
    html, body {
        overflow-y: auto !important;
        overflow-x: hidden !important;
        position: static !important;
        height: auto !important;
        min-height: 100% !important;
    }
    html body { overflow: visible !important; }
    :is([style*="position: fixed"], [style*="position:fixed"],
    [style*="position: sticky"], [style*="position:sticky"],
    .ad-container, .advertisement, [id*="google_ads"],
    [class*="popup"], [id*="popup"],
    [class*="modal"], [id*="modal"],
    [class*="newsletter"], [id*="newsletter"],
    [class*="cookie-"], [id*="cookie-"]):not(html, body, main, article) { display: none !important; }
`;

function webAddress(url) {
    try {
        const u = new URL(url);
        return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
    } catch (e) { return ''; }
}

const PAGE_WIDTH = 800; // up to this width of the frame, a page has its normal size. In a wider one it grows.
let pageGrowth = 1;
let fittedWidth = 0;
let topLine = null; // what is at the top of the window, to find it again at another size

/** The zoom that was chosen, and how much the page grew with the window. */
const savedPageZoom = () => state.viewer.zoom * pageGrowth;

/** Called on scrolling. While the window changes its size, the last line from before counts. */
function rememberTop(frame) {
    if (frame.clientWidth !== fittedWidth) return;
    const doc = frame.contentDocument;
    topLine = null;
    if (!doc.defaultView.scrollY) return;
    const width = doc.documentElement.clientWidth;
    let best = Infinity;
    // The smallest thing near the top is the line that is being read, not a box around it.
    for (const y of [4, 20, 40]) for (const x of [0.3, 0.5]) {
        const el = doc.elementsFromPoint(width * x, y).find(e => !e.closest('[data-note]'));
        const r = el?.getBoundingClientRect();
        if (r?.height && r.height < best) { best = r.height; topLine = { el, part: r.top / r.height }; }
    }
}

/** How many lines of text are cut off by the edge of the window. Decoration may be wider, and so may a row that scrolls sideways. */
function cutLines(doc) {
    const width = doc.documentElement.clientWidth + 1;
    let count = 0;
    for (const el of doc.querySelectorAll('p, li, h1, h2, h3, td')) {
        const r = el.getBoundingClientRect();
        if (!r.width || r.left >= width || r.right <= width || !el.textContent.trim()) continue;
        let row = el.parentElement;
        while (row && row !== doc.body && (doc.defaultView.getComputedStyle(row).overflowX === 'visible' || row.getBoundingClientRect().right > width)) row = row.parentElement;
        if (!row || row === doc.body) count++;
    }
    return count;
}

/** Fit the open page to the width of the window. The line at the top stays at the top. */
function fitSavedPage(frame = document.getElementById('html-view')) {
    const doc = frame.contentDocument;
    if (!doc?.body || !frame.clientWidth) return; // another layout is shown
    fittedWidth = frame.clientWidth;
    const line = topLine;
    const grow = (growth) => {
        pageGrowth = growth;
        doc.body.style.zoom = savedPageZoom();
    };
    grow(1);
    let growth = Math.max(1, fittedWidth / PAGE_WIDTH);
    if (growth > 1) {
        // A page with a fixed width grows only as far as no text is cut off.
        const normal = cutLines(doc);
        grow(growth);
        while (growth > 1 && cutLines(doc) > normal) grow(growth = Math.max(1, growth - 0.15));
    }

    placeVideo();
    const now = line?.el.getBoundingClientRect();
    if (now?.height) {
        doc.defaultView.scrollBy({ top: now.top - line.part * now.height, behavior: 'instant' });
        placeVideo();
    }
    renderNotes();
}

/** Called when the page has loaded in the frame. */
function prepareSavedPage(iframe) {
    const doc = iframe.contentDocument;
    if (!doc || !doc.body) return;
    doc.addEventListener('click', followLink, true);
    topLine = null;
    doc.addEventListener('scroll', () => rememberTop(iframe), { passive: true });
    preparePlayer(iframe);
    if (doc.querySelector('meta[name="kk-clean"]')) {
        if (parseInt(doc.querySelector('meta[name="kk-missing-pictures"]')?.content) > 0) {
            showPictureNote('Some pictures could not be saved.');
        }
        fitSavedPage(iframe);
        return;
    }

    const style = doc.createElement('style');
    style.textContent = OLD_PAGE_STYLE;
    doc.head.appendChild(style);
    cleanOldPage(doc);
    setTimeout(() => { if (iframe.contentDocument === doc) cleanOldPage(doc); }, 500);

    const online = [...doc.images].filter(i => /^https?:/i.test(i.getAttribute('src') || '') && (i.clientWidth >= 100 || !i.naturalWidth));
    if (online.length) showPictureNote('Some pictures are only on the website. Save the page again to keep them.');
    fitSavedPage(iframe);
}

document.addEventListener('DOMContentLoaded', () => {
    const frame = document.getElementById('html-view');
    let timer = null;
    new ResizeObserver(() => {
        clearTimeout(timer);
        timer = setTimeout(() => {
            if (state.viewer.activeFile?.type === 'html' && !isLink(state.viewer.activeFile) && frame.clientWidth !== fittedWidth) fitSavedPage();
        }, 150);
    }).observe(frame);
});

function cleanOldPage(doc) {
    // Without scripts the page also shows the spare copy of each picture. It is only needed when the first one is missing.
    for (const spare of doc.querySelectorAll('noscript')) {
        const near = [spare.previousElementSibling, spare.nextElementSibling].find(el => el?.matches('img, picture') || el?.querySelector('img'));
        const picture = near?.matches('img') ? near : near?.querySelector('img');
        if (spare.querySelector('img') && picture?.naturalWidth > 50) spare.style.setProperty('display', 'none', 'important');
    }
    for (const el of doc.querySelectorAll('body *')) {
        // The line that older versions wrote into the page. A box around the whole page contains it too, so only short ones go.
        const oldBanner = el.id === 'kv-saved-source-banner' ||
            (el.localName === 'div' && el.textContent.length < 400 && el.textContent.includes('Saved from:'));
        if (oldBanner) { el.remove(); continue; }
        const position = doc.defaultView.getComputedStyle(el).position;
        if (position === 'fixed' || position === 'sticky') el.style.setProperty('display', 'none', 'important');
    }
}

function isShown(el) {
    return !!el && el.getClientRects().length > 0;
}

/** Where a click on a "Jump to Recipe" link or button leads. */
function jumpTarget(doc, link) {
    let id = '';
    const href = link.getAttribute('href') || '';
    try { id = decodeURIComponent((href.match(/#(.+)$/) || [])[1] || ''); } catch (e) {}
    const target = id && (doc.getElementById(id) || doc.querySelector(`[name="${CSS.escape(id)}"]`));
    if (isShown(target)) return target;

    const label = link.textContent.trim();
    const jump = label.length < 60 && /\b(jump|skip|scroll|go) (down )?to\b.*\b(recipe|ingredients)\b|^view recipe\b/i.test(label.replace(/\s+/g, ' '));
    if (!jump) return null;
    return [...doc.querySelectorAll(RECIPE_CARDS)].find(el => isShown(el) && /ingredient/i.test(el.textContent)) ||
        [...doc.querySelectorAll('h2, h3, h4, .ingredients-title')].find(h => isShown(h) && /^\W*ingredients?\b/i.test(h.textContent.trim()));
}

function followLink(event) {
    const link = event.target.closest?.('a, button, [role="button"], [class*="jump"]');
    if (!link) return;
    const doc = link.ownerDocument;
    const target = jumpTarget(doc, link);
    const href = link.getAttribute('href') || '';
    if (link.localName === 'a' || target) event.preventDefault();
    if (target) {
        // Not scrollIntoView, which is wrong when the page is zoomed.
        const view = doc.defaultView;
        view.scrollTo({ top: target.getBoundingClientRect().top + view.scrollY - 20, behavior: 'smooth' });
        return;
    }
    // Everything else belongs in the browser, never into this window.
    const url = !href.startsWith('#') && webAddress(href);
    if (url) window.kvAPI.openExternal(url);
}

/** Where the page came from. Files from older versions have it in different places. */
function readSource(text) {
    const doc = new DOMParser().parseFromString(text, 'text/html');
    const meta = name => doc.querySelector(`meta[name="${name}"]`)?.content || '';
    const old = doc.querySelector('.kv-source-link')?.getAttribute('href') || (text.match(/Saved from:\s*<a\s+[^>]*href="([^"]+)"/i) || [])[1] || '';
    return {
        url: webAddress(meta('recipe-source-url') || old),
        date: meta('recipe-saved-date') || (text.match(/Saved from:\s*<a\s+[^>]*href="[^"]+"[^>]*>[^<]+<\/a>\s*on\s*([^\s<]+)/i) || [])[1] || ''
    };
}

function showSource({ url, date }) {
    const banner = document.getElementById('source-banner');
    if (!banner || !url) return;
    const open = e => { e.preventDefault(); window.kvAPI.openExternal(url); };

    const text = document.createElement('span');
    text.className = 'source-text';
    const link = document.createElement('a');
    link.href = '#';
    link.className = 'kv-source-link';
    link.textContent = url;
    link.onclick = open;
    text.append('Saved from: ', link, date ? ` on ${date}` : '');

    const button = document.createElement('button');
    button.className = 'kv-source-btn';
    button.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0; margin-right:5px; vertical-align:middle;"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>View Source';
    button.onclick = open;

    banner.prepend(text);
    banner.append(button);
    banner.classList.remove('hidden');
}

function showPictureNote(message) {
    const banner = document.getElementById('source-banner');
    if (!banner || banner.querySelector('.source-note')) return;
    const note = document.createElement('span');
    note.className = 'source-note';
    note.textContent = message;
    const button = banner.querySelector('.kv-source-btn');
    if (button) button.before(note); else banner.append(note);
    banner.classList.remove('hidden');
}

/** The pictures that may stand for a page, best first. The first one that loads is used. */
function pageThumbnails(doc) {
    const src = el => el?.getAttribute('src') || '';
    const embedded = [...doc.querySelectorAll('body img[src^="data:image/"]')].map(src).filter(s => s.length > 8000 && !s.startsWith('data:image/svg')).sort((a, b) => b.length - a.length);
    const main = src(doc.querySelector('img[data-kk-main][src^="data:image/"]'));
    if (doc.querySelector('meta[name="kk-clean"]')) return [main, embedded[0]].filter(Boolean);
    const online = [
        doc.querySelector('meta[property="og:image"]')?.content,
        doc.querySelector('meta[name="twitter:image"]')?.content,
        src([...doc.querySelectorAll('body img')].find(i => src(i) && !/^data:|pixel|ad|logo|icon/.test(src(i))))
    ].map(u => webAddress(u || ''));
    return [main, ...online, embedded[0]].filter(Boolean);
}
