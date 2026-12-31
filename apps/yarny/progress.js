/**
 * Yarny: reopen patterns where you left off, and the movable line marker.
 * Saved per pattern in state.metadata.progress[path]:
 *   { page, pages, zoom, x, y, openedAt, round, marker: { height, pages: { page: { top, height, left, width } } } }
 *   left and width are only set for a round in a page with columns. round belongs to follow.js.
 * On web pages the marker is in `lines`, see web-marks.js.
 * A marker belongs to one page; marker.height is only the size a new one starts with.
 * Positions are fractions of the page, so they hold at any zoom.
 */

const MARKER_DEFAULT_HEIGHT = 0.028;
const MARKER_MIN_HEIGHT = 0.008;
const MARKER_MAX_HEIGHT = 0.4;
let progressReady = false; // false while a pattern is still opening
let progressTimer = null;

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

function progressFor(path) {
    if (!state.metadata.progress[path]) state.metadata.progress[path] = {};
    return state.metadata.progress[path];
}

/** Read the saved page and zoom before the first render. */
function beginProgress(path) {
    progressReady = false;
    clearTimeout(progressTimer);
    const saved = state.metadata.progress[path] || {};
    state.viewer.zoom = clamp(Number(saved.zoom) || (isLink(state.viewer.activeFile) ? 1 : 0.75), 0.25, 4);
    return saved;
}

/** Restore the scroll position once the page has its final size. */
function finishProgress(path) {
    const saved = progressFor(path);
    if (isLink(state.viewer.activeFile)) { // its place is noted in links.js
        saved.openedAt = Date.now();
        progressReady = true;
        captureProgress();
        return;
    }
    const box = document.getElementById('viewer-content');
    box.scrollTop = (saved.y || 0) * box.scrollHeight;
    box.scrollLeft = (saved.x || 0) * box.scrollWidth;
    viewerFit.x = saved.x || 0;
    viewerFit.y = saved.y || 0;
    saved.openedAt = Date.now();
    progressReady = true;
    renderMarker();
    renderNotes();
    captureProgress();
    if (state.rowCounter.panel === 'project') autoReadMaterials();
}

function captureProgress() {
    clearTimeout(progressTimer);
    const file = state.viewer.activeFile;
    if (!file || !progressReady) return;
    const box = document.getElementById('viewer-content');
    const saved = progressFor(file.path);
    if (isLink(file)) {
        saved.zoom = state.viewer.zoom;
        saveMetadata();
        return;
    }
    saved.page = file.type === 'pdf' ? state.viewer.pageNum : 1;
    saved.zoom = state.viewer.zoom;
    saved.x = box.scrollWidth ? box.scrollLeft / box.scrollWidth : 0;
    saved.y = box.scrollHeight ? box.scrollTop / box.scrollHeight : 0;
    saveMetadata();
}

function captureProgressSoon() {
    if (!progressReady) return;
    clearTimeout(progressTimer);
    progressTimer = setTimeout(captureProgress, 400);
}

// ---- Scrolling from page to page -------------------------------------------

const EDGE_PAUSE = 200;  // ms at the end of a page before scrolling on turns it
const TURN_PAUSE = 350;  // ms between two page turns

/** Scrolling past the end of a page goes to the next one, and past the start to the previous one. */
function watchPageScroll() {
    const box = document.getElementById('viewer-content');
    let lastScroll = 0, lastTurn = 0, lastWheel = 0;
    box.addEventListener('scroll', () => { lastScroll = Date.now(); });
    box.addEventListener('wheel', (e) => {
        const now = Date.now(), pause = now - lastWheel;
        lastWheel = now;
        const pdf = state.viewer.pdfDoc;
        if (!pdf || !progressReady || !e.deltaY || e.ctrlKey || box.classList.contains('cropping')) return;
        if (state.settings.scrollCounts && state.rowCounter.isOpen) return; // the wheel counts rows
        const down = e.deltaY > 0;
        const atEdge = down ? box.scrollTop + box.clientHeight >= box.scrollHeight - 2 : box.scrollTop <= 1;
        if (!atEdge || now - lastScroll < EDGE_PAUSE || now - lastTurn < TURN_PAUSE) return;
        // A touchpad keeps sending small steps after one swipe. Those turn one page, not several.
        if (Math.abs(e.deltaY) < 50 && e.deltaMode === 0 && lastTurn && pause < EDGE_PAUSE) return;
        const page = state.viewer.pageNum + (down ? 1 : -1);
        if (page < 1 || page > pdf.numPages) return;
        lastTurn = now;
        state.viewer.pageNum = page;
        document.getElementById('page-num-input').value = page;
        renderPdfPage(() => { box.scrollTop = down ? 0 : box.scrollHeight; });
    }, { passive: true });
}
document.addEventListener('DOMContentLoaded', watchPageScroll);

// ---- Line marker -----------------------------------------------------------

function markerFor(path) {
    const saved = progressFor(path);
    const marker = saved.marker ||= { height: MARKER_DEFAULT_HEIGHT, pages: {} };
    if ('on' in marker) {
        // Before 1.2.0 one switch showed the marker on every page.
        const pages = {};
        if (marker.on) Object.entries(marker.pages || {}).forEach(([page, top]) => { pages[page] = { top, height: marker.height }; });
        marker.pages = pages;
        delete marker.on;
    }
    return marker;
}

const markerPage = () => (state.viewer.activeFile?.type === 'pdf' ? state.viewer.pageNum : 1);

function renderMarker() {
    const el = document.getElementById('line-marker');
    const btn = document.getElementById('btn-toggle-marker');
    const file = state.viewer.activeFile;
    const place = file && state.metadata.progress[file.path]?.marker && markerFor(file.path).pages[markerPage()];
    const on = !!place;
    el.classList.toggle('hidden', !on);
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.title = on ? 'Remove the line marker from this page' : 'Add a line marker to this page';
    if (!on) return;
    const top = clamp(place.top, 0, 1 - place.height);
    el.style.top = `${top * 100}%`;
    el.style.height = `${place.height * 100}%`;
    el.style.left = place.width ? `${place.left * 100}%` : '0';
    el.style.right = place.width ? `${Math.max(0, 1 - place.left - place.width) * 100}%` : '0';
    el.setAttribute('aria-valuenow', String(Math.round(top * 100)));
}

/** Add the marker to the page on screen, or remove it from that page only. */
function toggleMarker() {
    const file = state.viewer.activeFile;
    if (!file || !progressReady) return;
    if (web) { toggleWebLine(); return; }
    const marker = markerFor(file.path);
    if (marker.pages[markerPage()]) {
        delete marker.pages[markerPage()];
    } else {
        // Start in the part of the page that is on screen.
        const box = document.getElementById('viewer-content').getBoundingClientRect();
        const page = document.getElementById('page-wrap').getBoundingClientRect();
        const middle = (Math.max(box.top, page.top) + Math.min(box.bottom, page.bottom)) / 2;
        marker.pages[markerPage()] = { top: clamp((middle - page.top) / page.height, 0, 1 - marker.height), height: marker.height };
    }
    markerMovedByHand();
    renderMarker();
    saveMetadata();
}

function setMarker(top, height) {
    const file = state.viewer.activeFile;
    if (!file) return;
    const marker = markerFor(file.path);
    marker.height = clamp(height, MARKER_MIN_HEIGHT, MARKER_MAX_HEIGHT);
    marker.pages[markerPage()] = { ...marker.pages[markerPage()], top: clamp(top, 0, 1 - marker.height), height: marker.height };
    markerMovedByHand();
    renderMarker();
}

document.addEventListener('DOMContentLoaded', () => {
    const el = document.getElementById('line-marker');
    const wrap = document.getElementById('page-wrap');
    let drag = null;

    document.getElementById('btn-toggle-marker').addEventListener('click', toggleMarker);
    document.getElementById('viewer-content').addEventListener('scroll', captureProgressSoon);

    el.addEventListener('mousedown', (e) => e.preventDefault()); // keep keyboard focus where it was
    el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        const place = markerFor(state.viewer.activeFile.path).pages[markerPage()];
        if (!place) return;
        drag = {
            resize: !!e.target.closest('.line-marker-resize'),
            y: e.clientY, page: wrap.getBoundingClientRect().height,
            top: place.top, height: place.height
        };
        el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const delta = (e.clientY - drag.y) / drag.page;
        if (drag.resize) setMarker(drag.top, Math.min(drag.height + delta, 1 - drag.top));
        else setMarker(drag.top + delta, drag.height);
    });
    const endDrag = () => {
        if (!drag) return;
        drag = null;
        saveMetadata();
    };
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);

    // With the marker focused (Tab), arrows move it and Shift+arrows resize it.
    el.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault();
        e.stopPropagation();
        const place = markerFor(state.viewer.activeFile.path).pages[markerPage()];
        if (!place) return;
        const step = e.key === 'ArrowDown' ? 0.005 : -0.005;
        if (e.shiftKey) setMarker(place.top, place.height + step);
        else setMarker(place.top + step, place.height);
        saveMetadata();
    });

    window.addEventListener('beforeunload', captureProgress);
});
