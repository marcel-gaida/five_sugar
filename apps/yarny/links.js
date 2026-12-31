/**
 * Yarny: links to web pages and videos. A link is a .url file in the library, so tags, stars, counters and folders work as for any pattern.
 * The page is shown live in the viewer, in a closed-off <webview> (rules in web-links.js). Only places in it are saved:
 *   { url?, time, duration }              in a YouTube video
 *   { url?, part, text, nth, offset }     on a page: how far down, and the text that was at the top
 * url is only there when the place is on another page than the link itself.
 */

const isLink = (file) => file?.type === 'link';
const { linkKey, siteName, timeText, atTime, videoId } = YarnyLinks;
const PLACE_EVERY = 2000; // how often the place in an open page is noted
const RESTORE_TIME = 5000;
const LINK_FOLDER = 'Online Patterns'; // in the main folder, made when the first link is saved
const MAX_TIME = 1e10;    // seconds, because a live stream can run for years
const VIDEO_END = 15;     // seconds before the end that count as finished

let web = null;        // the open page: { file, view, ready, failed, home, place, timer, unsaved }
let linkMoment = null; // the place when "Add bookmark" was clicked, because a video goes on while you type

// ---- In the library -----------------------------------------------------------

const linkSearchText = (file) => (isLink(file) ? `${file.url} ${siteName(file.url)}`.toLowerCase() : '');

/** A world wrapped in yarn: two continents, three strands, the ball and its loose end. */
const LINK_ICON =
    '<g fill="currentColor" stroke="none"><path d="M15.5 22C17 17 21.5 12.6 26.5 11C29.5 10.1 33.5 10.6 33.8 12.6C34.1 14.4 31.3 14.8 30.6 16.6C30 18.2 30.6 19.6 29 20.8C27.4 21.9 25.6 21.3 24.2 22.7C22.8 24.1 23.2 26.3 21.4 27.3C19.5 28.3 18.4 26 17.2 24.9C16.2 24 15.1 23.4 15.5 22z"/>' +
    '<path d="M46 32C48 30.6 50.6 31 50.9 33C51.2 35.6 48.6 37 47.6 39.4C46.6 41.8 46 45 43.4 45.9C41.2 46.6 40.6 44.2 40.9 42.3C41.1 40.6 39.8 39.8 40.6 38C41.5 36 44 33.6 46 32z"/></g>' +
    '<path d="M10.75 35.7Q33.3 31.7 42.3 10.6M12.95 41Q36.6 35.9 46.7 13.65M16.4 45.6Q40.1 40.2 50.2 17.7"/>' +
    '<circle cx="32" cy="30" r="22"/><path d="M44.5 48.3c4 4.2 9.5 5.2 12.5 2.7c2.6-2.2 1.2-5.8-1.6-5.3c-3 .6-2.6 5.3 1.2 7.3"/>';
/** For YouTube: an old TV wrapped in the same yarn. */
const VIDEO_ICON =
    '<path fill="currentColor" stroke="none" d="M19 22h14c0 6-7 12.5-18 13.5V26a4 4 0 0 1 4-4z"/>' +
    '<g fill="currentColor" stroke="none"><circle cx="48.5" cy="37" r="1.9"/><circle cx="48.5" cy="43" r="1.9"/></g>' +
    '<path d="M10 40.5Q33 38 38.5 17M12 47Q38 42.5 45 17M20 49Q44 44 51 19"/>' +
    '<rect x="10" y="17" width="44" height="32" rx="7"/><path d="M23 7.5L31 17L41 7"/>' +
    '<path d="M46 49c2.5 4.8 7.5 6.3 10.5 4c2.6-2.2 1.2-5.8-1.6-5.3c-3 .6-2.6 5.3 1.2 7.3"/>';

/** For files without a preview: a page with a small ball of the same yarn. */
const FILE_ICON =
    '<path d="M29 53H17a4 4 0 0 1-4-4V12a4 4 0 0 1 4-4h17l12 12v7.5M34 8v8a4 4 0 0 0 4 4h8M21 28h13M21 36h7"/>' +
    '<circle cx="43" cy="42" r="11.5"/><path d="M31.7 44.3Q43.5 42.6 47.6 31.5M33.8 48.9Q47.6 46.2 52.2 35.2"/>' +
    '<path d="M49.6 51.5c2.4 2.8 6 3.3 8 1.6c2.2-1.900 1-4.800-1.300-4.300c-2.300.5-2 4.200.8 5.700"/>';

const coverHtml = (icon, name, className) =>
    `<div class="link-cover ${className}"><svg viewBox="7 5 54 52" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
    `${icon}</svg><span>${escapeHtml(name)}</span></div>`;
const fileCoverHtml = (file, className = '') => coverHtml(FILE_ICON, fileTypeLabel(file), `file-cover ${className}`);

function linkCoverHtml(file, className = '') {
    return coverHtml(videoId(file.url) ? VIDEO_ICON : LINK_ICON, siteName(file.url), className);
}

// ---- Places in a page ---------------------------------------------------------

/** The time in a video. How far down a page is says nothing about the pattern, so it is not shown. */
function placeText(place) {
    if (!place) return '';
    const where = place.time !== undefined ? timeText(place.time) : '';
    return [where, place.url && 'other page'].filter(Boolean).join(', ');
}

/** Older bookmarks on web pages still have a percentage in their text. */
const bookmarkPlace = (b) => (b.posData?.part !== undefined ? placeText(b.posData) : b.posDesc);

// These run inside the page. They only read or scroll it, and what they return is checked afterwards.
const PLAYER = `(document.getElementById('movie_player') || document.getElementById('shorts-player'))`;
const BLOCKS = `[...document.querySelectorAll('h1,h2,h3,h4,p,li,td,blockquote,figcaption')]`;
const WORDS = `(e => e.textContent.replace(/\\s+/g, ' ').trim().slice(0, 120))`;

const READ_VIDEO = `(() => {
    const p = ${PLAYER}, v = document.querySelector('video');
    if (p && p.classList.contains('ad-showing')) return { ad: true };
    const time = p && p.getCurrentTime ? p.getCurrentTime() : v ? v.currentTime : null;
    return { time, duration: p && p.getDuration ? p.getDuration() : v ? v.duration : 0 };
})()`;

const READ_PAGE = `(() => {
    const root = document.scrollingElement || document.documentElement, words = ${WORDS};
    const place = { part: root.scrollHeight > innerHeight ? root.scrollTop / (root.scrollHeight - innerHeight) : 0 };
    const blocks = ${BLOCKS};
    const top = blocks.find(e => {
        const r = e.getBoundingClientRect();
        return r.top >= 0 && r.top < innerHeight && r.height > 0 && r.width > 0 && !e.closest('nav,header,footer,aside') && words(e).length >= 12;
    });
    if (top) {
        place.text = words(top);
        place.nth = blocks.filter(e => words(e) === place.text).indexOf(top);
        place.offset = top.getBoundingClientRect().top;
    }
    return place;
})()`;

/** Jump in a video. While an ad is shown, this waits for its end. */
const seekVideo = (time) => `new Promise(done => {
    clearInterval(window.__yarnyJump);
    const jump = () => {
        const p = ${PLAYER};
        if (!p || !p.seekTo || p.classList.contains('ad-showing')) return false;
        p.seekTo(${time}, true);
        if (p.playVideo) p.playVideo();
        scrollTo({ top: 0 });
        return true;
    };
    if (jump()) return done(true);
    let tries = 0;
    window.__yarnyJump = setInterval(() => { if (jump() || ++tries > 600) clearInterval(window.__yarnyJump); }, 500);
    done(!!${PLAYER});
})`;

/** Scroll to a place. Pictures that load later push the text down, so it is held for a moment, until you scroll yourself. */
const scrollPage = (place) => `(() => {
    clearInterval(window.__yarnyHold);
    const place = ${JSON.stringify(place)}, root = document.scrollingElement || document.documentElement, words = ${WORDS};
    const go = () => {
        const found = place.text ? ${BLOCKS}.filter(e => words(e) === place.text) : [];
        const e = found[place.nth] || found[0];
        if (e) {
            if (Math.abs(e.getBoundingClientRect().top - place.offset) < 2) return;
            e.scrollIntoView({ block: 'start', behavior: 'instant' });
            scrollBy({ top: -place.offset, behavior: 'instant' });
        } else scrollTo({ top: place.part * (root.scrollHeight - innerHeight), behavior: 'instant' });
    };
    go();
    const stop = () => { clearInterval(window.__yarnyHold); window.__yarnyHold = 0; ['wheel', 'keydown', 'pointerdown', 'mousedown', 'touchstart'].forEach(n => removeEventListener(n, stop, true)); };
    ['wheel', 'keydown', 'pointerdown', 'mousedown', 'touchstart'].forEach(n => addEventListener(n, stop, true));
    const start = Date.now();
    // Pictures and ads above the place can still push it away, so hold it until the page is complete.
    window.__yarnyHold = setInterval(() => {
        go();
        const time = Date.now() - start;
        if (time > 15000 || (time > 4000 && document.readyState === 'complete')) stop();
    }, 250);
})()`;

/** Run code in the page. It does not wait for ads and pictures that are still loading. */
const runInPage = async (w, code, click = false) => window.yarnyAPI.askPage(w.view.getWebContentsId(), code, click);
const currentAddress = (w) => { try { return w.view.getURL() || w.file.url; } catch (e) { return w.file.url; } };
const onLinkPage = (w) => [linkKey(w.file.url), w.home].includes(linkKey(currentAddress(w)));
const num = (n, min, max) => clamp(Number.isFinite(n) ? n : 0, min, max);

/** Where you are in the open page, or null while it is not ready. */
async function readPlace(w = web) {
    if (!w?.ready || w.failed) return null;
    const url = currentAddress(w);
    const video = !!videoId(url);
    const load = w.loads; // while a page is loading, the next one may answer
    try {
        const got = await Promise.race([
            runInPage(w, video ? READ_VIDEO : READ_PAGE),
            new Promise(r => setTimeout(r, 1500)) // a busy page must not hold up a bookmark
        ]);
        if (!got || typeof got !== 'object' || w.failed || w.loads !== load || linkKey(url) !== linkKey(currentAddress(w))) return null;
        const other = onLinkPage(w) ? {} : { url };
        if (got.ad) return (!other.url && progressFor(w.file.path).place) || null; // the time of an ad means nothing
        if (video) return Number.isFinite(got.time) ? { ...other, time: num(got.time, 0, MAX_TIME), duration: num(got.duration, 0, MAX_TIME) } : null;
        const place = { ...other, part: num(got.part, 0, 1) };
        if (typeof got.text === 'string' && got.text) Object.assign(place, { text: got.text.slice(0, 120), nth: num(got.nth, 0, 1e4), offset: Math.round(num(got.offset, 0, 5000)) });
        return place;
    } catch (e) { return null; }
}

/** The address that opens a place. A video that was watched to its end starts again. */
function placeAddress(file, place) {
    const url = place?.url || file.url;
    const done = place?.duration && place.time > place.duration - VIDEO_END;
    return place?.time !== undefined && !done ? atTime(url, place.time) : url;
}

/** Go to a saved place. Loads the page first if another one is shown. */
async function goToPlace(place) {
    const w = web;
    if (!w || !place) return;
    const target = place.url || w.file.url;
    const there = w.ready && !w.failed && (place.url ? linkKey(currentAddress(w)) === linkKey(target) : onLinkPage(w));
    if (there) {
        try {
            if (place.time === undefined) { await runInPage(w, scrollPage(place)); return; }
            if (await runInPage(w, seekVideo(Number(place.time) || 0), true)) return;
        } catch (e) { /* load it again below */ }
        if (web !== w) return;
    }
    w.place = place;
    showLink(w, placeAddress(w.file, place));
}

// ---- The page in the viewer ---------------------------------------------------

/** Load an address. Before the page is attached, only its src can be set. */
function showLink(w, url) {
    linkMessage('');
    w.failed = false;
    w.ready = false;
    if (w.attached) w.view.loadURL(url).catch(() => {}); // problems are reported by did-fail-load
    else w.view.setAttribute('src', url);
}

function linkMessage(text) {
    const box = document.getElementById('link-message');
    box.classList.toggle('hidden', !text);
    document.getElementById('link-message-text').textContent = text;
    document.getElementById('link-view').classList.toggle('failed', !!text);
}

function openLink(file) {
    const saved = progressFor(file.path);
    const view = document.createElement('webview');
    const w = web = { file, view, ready: false, attached: false, failed: false, home: '', place: saved.place, restoredAt: 0, loads: 0, unsaved: 0, marking: null, missing: [], rect: null, showNote: null };
    const mine = () => web === w;
    view.setAttribute('partition', 'persist:web');
    view.setAttribute('allowpopups', ''); // so links for a new window can be sent to the browser
    view.setAttribute('aria-label', 'Web page');

    view.addEventListener('dom-ready', () => {
        if (!mine()) return;
        w.attached = true;
        if (w.failed) return; // this is the empty error page
        w.ready = true;
        w.restoredAt = Date.now();
        w.home ||= linkKey(currentAddress(w)); // after a redirect
        view.setZoomFactor(state.viewer.zoom);
        const place = w.place;
        w.place = null;
        if (place && place.time === undefined) runInPage(w, scrollPage(place)).catch(() => {});
        renderLinkBar();
        if (!isVideoPage(w)) startWebMarks(w);
    });
    // Only now the old page or the message is gone. A download starts like a new page, but the old one stays,
    // and Chromium tries a failed page again by itself.
    view.addEventListener('did-navigate', () => {
        if (!mine()) return;
        w.loads++;
        w.ready = false;
        w.failed = false;
        w.marking = null;
        linkMessage('');
        closeNote();
        setNoteMode(false);
        renderNotes();
    });
    view.addEventListener('did-navigate-in-page', (e) => { if (mine() && e.isMainFrame) renderNotes(); });
    ['did-navigate', 'did-navigate-in-page', 'did-start-loading', 'did-stop-loading'].forEach(n => view.addEventListener(n, () => { if (mine()) renderLinkBar(n === 'did-start-loading'); }));
    const failed = () => {
        w.failed = true;
        w.marking = null;
        renderNotes();
        if (onLinkPage(w)) w.place ||= progressFor(file.path).place;
        linkMessage(navigator.onLine
            ? 'This page could not be opened. The website may be down, or the page may be gone.'
            : 'You are offline. This page needs an internet connection.');
    };
    view.addEventListener('did-fail-load', (e) => { if (mine() && e.isMainFrame && e.errorCode !== -3) failed(); }); // -3: replaced by another page
    view.addEventListener('render-process-gone', () => { if (mine()) failed(); });

    view.setAttribute('src', placeAddress(file, saved.place));
    document.getElementById('link-view').append(view, document.getElementById('note-editor'));
    document.body.classList.add('link-open');
    linkMessage('');
    renderNotes();
    renderLinkBar(true);
    w.timer = setInterval(() => noteLinkPlace(w), PLACE_EVERY);
}

/** Remember the place, so the link opens there next time. Other pages you visited are not remembered. */
async function noteLinkPlace(w) {
    if (Date.now() - w.restoredAt < RESTORE_TIME) return; // a page that is still loading is not where you left off
    if (await runInPage(w, '!!window.__yarnyHold').catch(() => true)) return; // still going to the saved place
    const place = await readPlace(w);
    if (web !== w || !place || place.url) return;
    const saved = progressFor(w.file.path);
    if (JSON.stringify(saved.place) === JSON.stringify(place)) return;
    saved.place = place;
    if (++w.unsaved % 5 === 0) saveMetadata(); // a playing video changes it all the time
}

/** Removing the page also stops a playing video. */
function closeLink() {
    linkMoment = null;
    if (!web) return;
    clearInterval(web.timer);
    closeNote();
    web.view.remove();
    web = null;
    document.getElementById('page-wrap').append(document.getElementById('note-editor'));
    ['btn-toggle-marker', 'btn-add-note'].forEach(id => { document.getElementById(id).disabled = false; });
    document.getElementById('web-mark-status').classList.add('hidden');
    document.body.classList.remove('link-open', 'video-open');
    linkMessage('');
}

function renderLinkBar(loading = false) {
    if (!web) return;
    document.body.classList.toggle('video-open', isVideoPage(web));
    let back = false;
    try { back = web.attached && web.view.canGoBack(); } catch (e) { /* not attached yet */ }
    document.getElementById('btn-link-back').disabled = !back;
    document.getElementById('link-site').textContent = loading ? 'Loading...' : siteName(currentAddress(web));
    document.getElementById('link-site').title = currentAddress(web);
}

function reloadLink() {
    if (!web) return;
    if (web.attached && !onLinkPage(web)) {
        showLink(web, currentAddress(web));
        return;
    }
    web.place = progressFor(web.file.path).place;
    showLink(web, placeAddress(web.file, web.place));
}

/** Open the same place in the browser. */
async function openInBrowser() {
    const w = web;
    if (!w) return;
    const place = await readPlace(w);
    window.yarnyAPI.openExternal(place?.time !== undefined ? atTime(currentAddress(w), place.time) : w.failed ? w.file.url : currentAddress(w));
    if (place?.time !== undefined) runInPage(w, `document.querySelector('video')?.pause()`).catch(() => {});
}

function zoomLink() {
    if (web?.attached) web.view.setZoomFactor(state.viewer.zoom);
    if (web && openNote) placeWebEditor();
}

// ---- Bookmarks ----------------------------------------------------------------

/** The place for a new bookmark in a link. A saved row takes the place of right now, even while "Add bookmark" is open. */
async function linkBookmarkPosition(now = false) {
    const place = await (!now && linkMoment || readPlace());
    if (!now) linkMoment = null;
    if (!place) return { posData: { part: 0 }, posDesc: '', pos: 0 };
    return { posData: place, posDesc: placeText(place), pos: Math.round(place.time ?? place.part * 1000) };
}

// ---- A picture for a link -----------------------------------------------------

const linkCanBeCaptured = () => !!web?.ready && !web.failed;

/** The visible part of the page as a picture. */
async function captureLink() {
    const w = web, marks = canMark(w);
    try {
        if (marks) await askPage(w, 'hide(true)').catch(() => {});
        const picture = new Image();
        picture.src = (await web.view.capturePage()).toDataURL();
        await picture.decode();
        return picture;
    } catch (e) {
        alert('Yarny could not take a picture of this page. Please try again, or click "Choose a picture".');
        return null;
    } finally {
        if (marks) askPage(w, 'hide(false)').catch(() => {});
    }
}

/** Use a picture as the cover: the chosen area (in parts of its width and height), or the middle of it. */
async function setLinkPicture(picture, area) {
    const file = state.viewer.activeFile;
    if (!isLink(file) || !picture) return;
    try {
        const img = await createImageBitmap(picture);
        const size = Math.min(img.width, img.height);
        let [x, y, w, h] = [(img.width - size) / 2, (img.height - size) / 2, size, size];
        if (area) {
            x = clamp(area.x, 0, 1) * img.width;
            y = clamp(area.y, 0, 1) * img.height;
            w = clamp(area.x + area.w, 0, 1) * img.width - x;
            h = clamp(area.y + area.h, 0, 1) * img.height - y;
        }
        const scale = (area ? 400 : 250) / Math.max(w, h);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, x, y, w, h, 0, 0, canvas.width, canvas.height);
        img.close();
        state.metadata.customThumbnails[file.path] = canvas.toDataURL('image/jpeg', 0.85);
        saveMetadata();
        renderGrid();
    } catch (e) {
        alert('That picture could not be used. Please try a JPG, PNG or WebP image.');
    }
}

// ---- Add a link ---------------------------------------------------------------

const addingLink = { url: '', named: false, lookup: null, existing: null, busy: false };
const el = (id) => document.getElementById(id);

function openAddLink(text = '') {
    Object.assign(addingLink, { url: '', named: false, lookup: null, existing: null, busy: false });
    const root = state.directoryHandle.name;
    const online = `${root.replace(/[\\/]+$/, '')}\\${LINK_FOLDER}`;
    const isOnline = (f) => f.path.toLowerCase() === online.toLowerCase();
    const folders = [...state.folders];
    if (!folders.some(isOnline)) folders.splice(1, 0, { path: online, name: `${LINK_FOLDER} (new folder)`, level: 1 });
    el('link-folder').innerHTML = folders.map(f =>
        `<option value="${escapeHtml(f.path)}"${isOnline(f) ? ' selected' : ''}>${'\u00a0\u00a0\u00a0'.repeat(f.level)}${escapeHtml(f.name)}</option>`).join('');
    el('link-url').value = text;
    el('link-name').value = '';
    el('modal-add-link').classList.remove('hidden');
    checkNewLink();
    el(addingLink.url ? 'link-name' : 'link-url').focus();
}

const closeAddLink = () => { addingLink.lookup = null; el('modal-add-link').classList.add('hidden'); };

function linkInfo(text) { el('link-info').textContent = text; }

/** After a change of the address: is it one, is it new, and what is the page called? */
function checkNewLink() {
    const typed = el('link-url').value.trim();
    const url = YarnyLinks.cleanUrl(typed);
    if (url && url === addingLink.url) return;
    addingLink.url = url;
    addingLink.lookup = null;
    addingLink.existing = url ? state.files.find(f => isLink(f) && linkKey(f.url) === linkKey(url)) || null : null;
    el('btn-link-existing').classList.toggle('hidden', !addingLink.existing);
    el('btn-link-add').disabled = !url;
    if (!addingLink.named) el('link-name').value = '';
    if (!url) {
        linkInfo(typed ? 'This is not a complete web address yet.' : 'Paste the address of a video or a page. Only the link is saved, not the page.');
        return;
    }
    const already = addingLink.existing ? `You already have this link: "${shownName(addingLink.existing)}".` : '';
    linkInfo(already || 'Looking up the name...');
    const lookup = addingLink.lookup = window.yarnyAPI.linkTitle(url).catch(() => ({ title: '', found: false })).then(res => {
        if (addingLink.lookup !== lookup) return;
        if (!addingLink.named) el('link-name').value = res.title;
        if (!already) linkInfo(res.found ? 'You can change the name.' : 'The website did not tell the name of this page. Please check it.');
    });
}

async function confirmAddLink() {
    if (addingLink.busy || !addingLink.url) return;
    addingLink.busy = true;
    el('btn-link-add').disabled = true;
    const { url, lookup } = addingLink;
    try {
        if (!el('link-name').value.trim()) await lookup;
        if (el('modal-add-link').classList.contains('hidden') || addingLink.url !== url) return; // canceled or changed meanwhile
        const res = await window.yarnyAPI.addLink(el('link-folder').value, el('link-name').value, url);
        if (!res.success) { linkInfo(`The link was not saved. ${res.error}`); return; }
        closeAddLink();
        await scanDirectory();
        const file = state.files.find(f => f.path === res.path);
        if (file) openViewer(file);
    } finally {
        addingLink.busy = false;
        el('btn-link-add').disabled = !addingLink.url;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const on = (id, event, fn) => el(id).addEventListener(event, fn);
    on('btn-add-link', 'click', () => openAddLink());
    on('btn-link-cancel', 'click', closeAddLink);
    on('btn-link-add', 'click', confirmAddLink);
    on('btn-link-existing', 'click', () => {
        const file = addingLink.existing;
        closeAddLink();
        if (file) openViewer(file);
    });
    on('link-url', 'input', () => { clearTimeout(addingLink.wait); addingLink.wait = setTimeout(checkNewLink, 400); });
    on('link-name', 'input', (e) => { addingLink.named = !!e.target.value.trim(); });
    ['link-url', 'link-name'].forEach(id => on(id, 'keydown', (e) => {
        if (e.key !== 'Enter') return;
        clearTimeout(addingLink.wait);
        checkNewLink();
        confirmAddLink();
    }));
    on('modal-add-link', 'keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeAddLink(); } });

    // Ctrl+V with a copied link, anywhere outside a text field
    document.addEventListener('paste', (e) => {
        if (e.target.closest?.('input, textarea, select') || !scanComplete || !state.directoryHandle || document.querySelector('.modal-overlay:not(.hidden)')) return;
        const text = (e.clipboardData?.getData('text/plain') || '').trim();
        if (!/^(https?:\/\/|www\.)\S+$/i.test(text) || !YarnyLinks.cleanUrl(text)) return;
        e.preventDefault();
        openAddLink(text);
    });

    on('btn-link-back', 'click', () => { if (web?.attached && web.view.canGoBack()) { web.ready = false; web.view.goBack(); } });
    on('btn-link-reload', 'click', reloadLink);
    on('btn-link-browser', 'click', openInBrowser);
    on('btn-link-retry', 'click', reloadLink);
    on('btn-add-bookmark', 'click', () => { if (isLink(state.viewer.activeFile)) linkMoment = readPlace(); });
    on('btn-cancel-bookmark', 'click', () => { linkMoment = null; });
    on('btn-link-picture', 'click', () => el('link-picture').click());
    on('link-picture', 'change', (e) => { if (e.target.files[0]) stopThumbnailSelection(); setLinkPicture(e.target.files[0]); e.target.value = ''; });
    // While a cover is chosen the page does not get the mouse, but it can still be scrolled
    el('viewer-content').addEventListener('wheel', (e) => {
        if (!web?.ready || !e.currentTarget.classList.contains('cropping')) return;
        runInPage(web, `clearInterval(window.__yarnyHold); window.__yarnyHold = 0; scrollBy({ top: ${Number(e.deltaY) || 0}, behavior: 'instant' })`).catch(() => {});
    }, { passive: true });
    on('btn-clear-web', 'click', async () => {
        await window.yarnyAPI.clearWebsiteData();
        el('clear-web-status').textContent = 'Website data cleared.';
        if (web) reloadLink();
    });
});
