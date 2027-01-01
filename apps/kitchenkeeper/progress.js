/**
 * KitchenKeeper: opens a recipe where it was left, and shows "Continue cooking" above the recipes.
 * Saved per file in state.metadata.progress[path]:
 *   { page, pages, zoom, x, y, openedAt }, x and y are parts (0 to 1) of the page, so they fit any window size.
 *   A video in a link has { time, duration } in seconds instead.
 */

const FIRST_ZOOM = 0.75;
let placeReady = false; // nothing is saved while a recipe is still opening
let placeTimer = null;

/** The part of the viewer that scrolls. A saved web page scrolls in its own frame. */
function viewerScroller() {
    if (isLink(state.viewer.activeFile)) return null; // see links.js
    return state.viewer.activeFile?.type === 'html'
        ? document.getElementById('html-view').contentDocument?.scrollingElement || null
        : document.getElementById('viewer-canvas-container');
}

function readScroll() {
    const box = viewerScroller();
    return box ? { x: box.scrollLeft / (box.scrollWidth || 1), y: box.scrollTop / (box.scrollHeight || 1) } : { x: 0, y: 0 };
}

function setScroll({ x = 0, y = 0 }) {
    const box = viewerScroller();
    if (box) box.scrollTo({ left: x * box.scrollWidth, top: y * box.scrollHeight, behavior: 'instant' });
}

/** Called first when a recipe opens. Returns the page to start on. */
function beginPlace(file, page) {
    placeReady = false;
    clearTimeout(placeTimer);
    const saved = state.metadata.progress[file.path];
    state.viewer.zoom = saved?.zoom || FIRST_ZOOM;
    document.getElementById('btn-zoom-reset').textContent = Math.round(state.viewer.zoom * 100) + '%';
    // Opened at a chosen page: start at its top.
    state.viewer.restore = page || !saved ? { x: 0, y: 0 } : { x: saved.x, y: saved.y };
    return page || saved?.page || 1;
}

/** Called when the recipe is on screen. From here on every move is remembered. */
function placeIsShown() {
    const file = state.viewer.activeFile;
    if (!file) return;
    if (state.viewer.restore) setScroll(state.viewer.restore);
    state.viewer.restore = null;
    if (file.type === 'html') document.getElementById('html-view').contentDocument?.addEventListener('scroll', placeMoved, { passive: true });
    placeReady = true;
    savePlace(true);
}

function placeMoved() {
    if (!placeReady) return;
    clearTimeout(placeTimer);
    placeTimer = setTimeout(savePlace, 400);
}

function savePlace(opened = false) {
    clearTimeout(placeTimer);
    const file = state.viewer.activeFile;
    if (!placeReady || !file) return;
    const before = state.metadata.progress[file.path];
    const round = (n) => Math.round(n * 10000) / 10000;
    const { x, y } = readScroll();
    const place = {
        ...(state.viewer.pdfDoc ? { page: state.viewer.pageNum, pages: state.viewer.pdfDoc.numPages } : {}),
        zoom: state.viewer.zoom, ...(isLink(file) ? linkProgress(before) : { x: round(x), y: round(y) }),
        openedAt: opened === true || !before ? Date.now() : before.openedAt
    };
    if (JSON.stringify(place) === JSON.stringify(before)) return;
    state.metadata.progress[file.path] = place;
    saveMetadata();
}

/** The recipe is being closed. */
function endPlace() {
    savePlace();
    placeReady = false;
}

// ---- Continue cooking ----------------------------------------------------------

const actionIcon = (path) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;

/** Shown in the main folder, while nothing is searched or filtered. */
function renderContinue() {
    const section = document.getElementById('continue-section');
    const files = state.currentPath === state.absoluteRootPath && !isFiltering() ? continueFiles() : [];
    section.classList.toggle('hidden', !files.length);
    const list = document.getElementById('continue-list');
    list.innerHTML = '';
    for (const file of files) {
        const { page, pages, time, openedAt } = state.metadata.progress[file.path];
        const name = escapeHtml(shownName(file));
        const card = document.createElement('div');
        card.className = 'continue-card';
        card.innerHTML = `
            <button class="continue-open" title="Open where you left off">
                <img alt="" class="hidden">
                <span class="continue-text">
                    <strong>${name}</strong>
                    <small>${pages > 1 ? `Page ${escapeHtml(page)} of ${escapeHtml(pages)}` : time ? `Stopped at ${timeText(time)}` : 'Opened ' + dayText(new Date(openedAt))}</small>
                </span>
            </button>
            <button class="continue-action" data-do="cooked" title="Cooked today" aria-label="Mark ${name} as cooked today">${actionIcon('M20 6 9 17l-5-5')}</button>
            <button class="continue-action" data-do="hide" title="Hide" aria-label="Hide ${name} until it is opened again">${actionIcon('M18 6 6 18M6 6l12 12')}</button>`;
        card.querySelector('.continue-open').onclick = () => openViewer(file);
        card.querySelector('[data-do="cooked"]').onclick = () => { addCookedDate(file.path); afterCookingChange(file.path); };
        card.querySelector('[data-do="hide"]').onclick = () => { editCooking(file.path, { doneAt: Date.now() }); saveMetadata(); renderContinue(); };
        smallCover(file.path, card.querySelector('img'));
        list.appendChild(card);
    }
}

/** The thumbnail of a recipe in a small picture. It stays hidden when there is none. */
function smallCover(path, img) {
    img.onload = () => img.classList.remove('hidden');
    const chosen = state.metadata.customThumbnails[path];
    if (chosen) img.src = chosen;
    else getCachedThumb(path).then(src => { if (src) img.src = src; }).catch(() => {});
}

document.getElementById('viewer-canvas-container').addEventListener('scroll', placeMoved, { passive: true });
window.addEventListener('beforeunload', () => savePlace());
