/**
 * KitchenKeeper: saved links to videos and web pages. A link is a .url file in the recipe folder, so tags, stars and folders work.
 * The live page is shown in a closed-off <webview> (rules in web-links.js). The app only remembers how far you were.
 */

const { cleanUrl, videoId, siteName, atTime, timeText } = KitchenLinks;
const LINK_FOLDER = 'Online Recipes';
const LINK_CHECK = 3000; // ms
const VIDEO_END = 15; // a video watched to here starts again
const isLink = (file) => file?.type === 'link';
let web = null; // { file, view, attached, ready, place, next, timer } of the open link

// These run inside the page. They only read or scroll it.
const READ_LINK = `(() => {
    if (document.querySelector('.ad-showing')) return null;
    const v = document.querySelector('video'), root = document.scrollingElement;
    if (/(^|\\.)youtube\\.com$/.test(location.hostname)) return v ? { time: v.currentTime, duration: v.duration } : null;
    return { y: root.scrollTop / (root.scrollHeight || 1) };
})()`;
const seekLink = (time) => `(() => { const v = document.querySelector('video'); if (!v) return false; v.currentTime = ${Number(time) || 0}; v.play(); scrollTo(0, 0); return true; })()`;
/** Pictures that load later push the text down, so the place is held until the page is complete or you scroll. */
const scrollLink = (y) => `(() => {
    const until = Date.now() + 5000, root = document.scrollingElement;
    const timer = setInterval(() => {
        root.scrollTo({ top: ${Number(y) || 0} * root.scrollHeight, behavior: 'instant' });
        if (Date.now() > until) clearInterval(timer);
    }, 250);
    for (const name of ['wheel', 'keydown', 'pointerdown']) addEventListener(name, () => clearInterval(timer), { once: true, capture: true });
})()`;

const askLink = (code, click = false) => window.kvAPI.askPage(web.view.getWebContentsId(), code, click);

function linkAddress(file, place) {
    const ended = place?.duration && place.time > place.duration - VIDEO_END;
    return place?.time && !ended ? atTime(file.url, place.time) : file.url;
}

function linkMessage(text) {
    document.getElementById('link-message').textContent = text;
    document.getElementById('link-message').classList.toggle('hidden', !text);
}

/** Called by openViewer. */
function openLinkPage(file) {
    const saved = state.metadata.progress[file.path];
    const view = document.createElement('webview');
    const w = web = { file, view, attached: false, ready: false, place: null, next: saved || null, timer: null };
    const mine = (fn) => (e) => { if (web === w) fn(e); };
    view.setAttribute('partition', 'persist:web');
    view.setAttribute('allowpopups', ''); // so links for a new window can be sent to the browser
    view.addEventListener('dom-ready', mine(() => {
        w.attached = w.ready = true;
        zoomLink();
        if (w.next?.y) askLink(scrollLink(w.next.y)).catch(() => {});
        w.next = null;
        placeIsShown();
    }));
    view.addEventListener('did-start-navigation', mine((e) => { if (e.isMainFrame && !e.isInPlace) { w.ready = false; linkMessage(''); } }));
    view.addEventListener('did-fail-load', mine((e) => {
        if (!e.isMainFrame || e.errorCode === -3) return; // -3: replaced by another page
        w.ready = false;
        linkMessage(navigator.onLine ? 'This page can\u2019t be opened. The website may be down, or the page may be gone.' : 'You are offline. This page needs the internet.');
    }));
    view.setAttribute('src', linkAddress(file, saved));
    document.getElementById('link-view').append(view);
    document.getElementById('link-view').classList.remove('hidden');
    linkMessage('');
    renderLinkBar(file);
    w.timer = setInterval(checkLinkPlace, LINK_CHECK);
}

/** Removing the page also stops a playing video. */
function closeLinkPage() {
    document.getElementById('link-view').classList.add('hidden');
    if (!web) return;
    clearInterval(web.timer);
    web.view.remove();
    web = null;
}

function renderLinkBar(file) {
    const banner = document.getElementById('source-banner');
    const name = document.createElement('span');
    name.className = 'source-text';
    name.textContent = `Live page from ${siteName(file.url)}`;
    const button = document.createElement('button');
    button.className = 'kv-source-btn';
    button.textContent = 'Open in browser';
    button.onclick = () => {
        window.kvAPI.openExternal(linkAddress(file, web?.place));
        if (web?.ready) askLink(`document.querySelector('video')?.pause()`).catch(() => {});
    };
    banner.replaceChildren(name, button);
    banner.classList.remove('hidden');
}

/** On the page that was saved, and not on another one you went to from there. */
function onSavedPage() {
    const at = web.view.getURL();
    return videoId(web.file.url) ? videoId(at) === videoId(web.file.url) : KitchenLinks.linkKey(at) === KitchenLinks.linkKey(web.file.url);
}

/** Where you are: { time, duration } in a video, { y } on a page, or null. */
async function readLinkPlace() {
    const w = web;
    if (!w?.ready || !onSavedPage()) return null;
    try {
        const got = await Promise.race([askLink(READ_LINK), new Promise(r => setTimeout(r, 1500))]);
        if (web !== w || !got) return null;
        if (Number.isFinite(got.time)) return { time: Math.floor(got.time), duration: Math.floor(got.duration) || 0 };
        return Number.isFinite(got.y) ? { y: Math.max(0, Math.min(1, got.y)) } : null;
    } catch (e) { return null; }
}

async function checkLinkPlace() {
    const w = web;
    const place = await readLinkPlace();
    if (!place || web !== w || JSON.stringify(place) === JSON.stringify(w.place)) return;
    w.place = place;
    placeMoved();
}

/** For the saved progress. Until the page has answered, the old place stays. */
const linkProgress = (before = {}) => web?.place || (before.time !== undefined ? { time: before.time, duration: before.duration } : { y: before.y || 0 });

const linkPlaceText = (place) => (place.time !== undefined ? timeText(place.time) : `${Math.round((place.y || 0) * 100)}%`);

async function goToLinkPlace(place) {
    if (!web) return;
    if (web.ready && onSavedPage()) {
        const there = await askLink(place.time !== undefined ? seekLink(place.time) : scrollLink(place.y), true).catch(() => false);
        if (there !== false) return;
    }
    web.next = place;
    if (web.attached) web.view.loadURL(linkAddress(web.file, place)).catch(() => {});
    else web.view.setAttribute('src', linkAddress(web.file, place));
}

function zoomLink() {
    if (web?.attached) web.view.setZoomFactor(state.viewer.zoom / FIRST_ZOOM);
}

/** The page as text, for its ingredients and steps. */
async function linkDocument() {
    const html = web?.ready ? await askLink('document.documentElement.outerHTML') : '';
    return new DOMParser().parseFromString(html, 'text/html');
}

/** "Save as link" in the Add from URL panel. Without a chosen folder, links are kept together. */
async function saveLink() {
    const button = document.getElementById('btn-save-url-link');
    if (button.disabled || !urlDraft) return;
    button.disabled = true;
    try {
        const title = document.getElementById('recipe-title-input').value.trim() || KitchenLinks.titleFromUrl(urlDraft.url);
        const folder = document.getElementById('recipe-folder-select').value || `${state.absoluteRootPath}${sepOf(state.absoluteRootPath)}${LINK_FOLDER}`;
        const res = await window.kvAPI.addLink(folder, title, urlDraft.url);
        if (!res.success) {
            showStatus('Not saved. ' + res.error, 'error');
            document.getElementById('add-url-status').scrollIntoView({ block: 'nearest' });
            return;
        }
        await showSavedInLibrary(res.path);
    } catch (e) {
        showStatus('Not saved. ' + e.message, 'error');
    } finally {
        button.disabled = false;
    }
}

document.getElementById('btn-save-url-link').addEventListener('click', saveLink);
