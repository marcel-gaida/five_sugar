/**
 * Yarny: follow the written rounds of a pattern with one button.
 * "Next round" moves the line marker to the next round and sets the counter to its number.
 * The place is saved in state.metadata.progress[path].round: { page, top, from, to, n }
 *   n is the round you are on. It differs from `from` inside a line such as "Rnds 6-10".
 *   A marker placed by hand is saved as { page, top, n } and is the place to go on from.
 */

const MANY_PAGES_AHEAD = 12;  // in books, stop looking after this many pages
const LITTLE_TEXT = 200;      // pages with fewer letters are treated as pictures
let followJob = null;         // the pattern that is being read or moved in right now
let followPages = { pdf: null, path: null, pages: new Map() };
let followMessage = '';

const savedRound = (path) => state.metadata.progress[path]?.round || null;

/** The written rounds on a page. Each page is read once while the pattern is open. */
function roundsOn(number) {
    const path = state.viewer.activeFile?.path, pdf = state.viewer.pdfDoc;
    if (followPages.path !== path || followPages.pdf !== pdf) followPages = { path, pdf, pages: new Map() };
    const { pages } = followPages;
    if (!pages.has(number)) {
        const reading = readRounds(pdf, number);
        reading.catch(() => pages.delete(number)); // try again next time
        pages.set(number, reading);
    }
    return pages.get(number);
}

async function readRounds(pdf, number) {
    if (!pdf) return YarnyRounds.findRounds(await imageText());
    const page = await pdf.getPage(number);
    const text = await pageText(page);
    const rounds = YarnyRounds.findRounds(text);
    const gaps = YarnyRounds.countGaps(rounds);
    if (!gaps && (rounds.length || text.items.reduce((n, i) => n + i.text.length, 0) >= LITTLE_TEXT)) return rounds;
    if (!rounds.length) return YarnyRounds.findRounds(await pagePictureText(page));
    // Scans often carry text with mistakes in it. Reading the page as a picture can find what is missing.
    try {
        const seen = YarnyRounds.findRounds(await pagePictureText(page));
        return seen.length >= rounds.length && YarnyRounds.countGaps(seen) < gaps ? seen : rounds;
    } catch (e) {
        return rounds;
    }
}

/** The round under a marker that was placed by hand, or -1. */
function roundAt(rounds, place) {
    const middle = place.top + (place.height || 0) / 2;
    const inside = (r) => middle >= r.top - 0.003 && middle <= r.top + r.height + 0.003;
    const known = rounds.findIndex(r => inside(r) && place.n >= r.from && place.n <= r.to);
    return known >= 0 ? known : rounds.findIndex(inside);
}

/** Where to go from here: { page, round, n } or null. direction is 1 or -1. */
async function findStep(direction, isCurrent) {
    const path = state.viewer.activeFile.path;
    const last = state.viewer.pdfDoc?.numPages || 1;
    const now = savedRound(path);
    let page = now ? Math.min(now.page, last) : markerPage();
    const rounds = await roundsOn(page);
    if (!isCurrent()) return null;

    let index = direction > 0 ? 0 : -1;
    if (now) {
        const at = now.from ? rounds.findIndex(r => r.from === now.from && Math.abs(r.top - now.top) < 0.002) : -1;
        const here = at >= 0 ? at : roundAt(rounds, now);
        if (here >= 0) {
            const r = rounds[here];
            const n = now.n >= r.from && now.n <= r.to ? now.n : r.from;
            const inside = n + direction;
            if (inside >= r.from && inside <= r.to) return { page, round: r, n: inside };
            index = here + direction;
        } else {
            const below = rounds.findIndex(r => r.top > now.top);
            index = direction > 0 ? (below < 0 ? rounds.length : below) : (below < 0 ? rounds.length : below) - 1;
        }
    }
    const pick = (r) => ({ page, round: r, n: direction > 0 ? r.from : r.to });
    if (rounds[index]) return pick(rounds[index]);

    for (let looked = 0; looked < (last > BOOK_PAGES ? MANY_PAGES_AHEAD : last); looked++) {
        page += direction;
        if (page < 1 || page > last) return null;
        const list = await roundsOn(page);
        if (!isCurrent()) return null;
        if (list.length) return pick(list[direction > 0 ? 0 : list.length - 1]);
    }
    return null;
}

async function stepRound(direction) {
    const file = state.viewer.activeFile, pdf = state.viewer.pdfDoc;
    if (!file || !progressReady || !state.rowCounter.set || followJob) return;
    const job = followJob = { file };
    const isCurrent = () => followJob === job && state.viewer.activeFile === file && state.viewer.pdfDoc === pdf;
    const wait = setTimeout(() => { if (isCurrent()) showRound('Looking for rounds...'); }, 250);
    let message = '';
    try {
        const step = await findStep(direction, isCurrent);
        if (!isCurrent()) return;
        if (step) goToRound(step, direction);
        else message = direction < 0 ? 'This is the first round Yarny found.'
            : savedRound(file.path) ? 'No more rounds were found. To go on somewhere else, put the line marker there.'
            : 'No written rounds were found from here on. You can still use the line marker and the counter.';
    } catch (e) {
        console.error('Could not look for rounds', e);
        message = 'The text on this page could not be read. You can still use the line marker and the counter.';
    } finally {
        clearTimeout(wait);
        if (followJob === job) followJob = null;
        if (state.viewer.activeFile === file) showRound(message);
    }
}

function goToRound({ page, round, n }, direction) {
    const path = state.viewer.activeFile.path;
    const before = savedRound(path);
    placeRound(path, { page, top: round.top, height: round.height, left: round.left, width: round.width, from: round.from, to: round.to, n, row: round.row });
    const steps = counterHistory.length;
    editCounters(() => { activeCounter().count = n; }, 'round');
    // Undo in the counter also takes the marker back.
    if (counterHistory.length > steps) counterHistory[counterHistory.length - 1].round = before;
    const last = state.viewer.pdfDoc?.numPages || 1;
    if (page + direction >= 1 && page + direction <= last) roundsOn(page + direction).catch(() => {}); // so the next page is ready
}

/** Put the marker on a round, and take it away from where it was. */
function placeRound(path, round) {
    const pages = markerFor(path).pages;
    const old = savedRound(path);
    if (old && pages[old.page] && Math.abs(pages[old.page].top - old.top) < 0.002) delete pages[old.page];
    const { page, top, height, left, width } = round;
    pages[page] = { top, height: clamp(height, MARKER_MIN_HEIGHT, MARKER_MAX_HEIGHT), ...(width ? { left, width } : {}) };
    progressFor(path).round = Object.fromEntries(Object.entries(round).filter(([, v]) => v !== undefined && v !== false));
    if (state.viewer.pdfDoc && state.viewer.pageNum !== page) {
        state.viewer.pageNum = page;
        document.getElementById('page-num-input').value = page;
        renderPdfPage(() => { renderMarker(); showMarker(true); });
    } else {
        renderMarker();
        showMarker(false);
    }
    saveMetadata();
}

/** Scroll only when the marker is close to an edge or out of sight. */
function showMarker(always) {
    const box = document.getElementById('viewer-content').getBoundingClientRect();
    const mark = document.getElementById('line-marker').getBoundingClientRect();
    if (!always && mark.top > box.top + box.height * 0.08 && mark.bottom < box.bottom - box.height * 0.2) return;
    const smooth = !always && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('viewer-content').scrollBy({ top: mark.top - box.top - box.height * 0.3, behavior: smooth ? 'smooth' : 'instant' });
}

/** The marker was placed, moved or removed by hand: go on from there. */
function markerMovedByHand() {
    const path = state.viewer.activeFile.path;
    const page = markerPage();
    const place = markerFor(path).pages[page];
    const saved = progressFor(path);
    if (place) saved.round = { page, top: place.top, height: place.height, n: saved.round?.n };
    else if (saved.round?.page === page) delete saved.round;
    showRound();
}

/** Called by Undo in the counter. */
function restoreRound(round) {
    const path = state.viewer.activeFile.path;
    if (round) placeRound(path, round);
    else {
        const now = savedRound(path);
        if (now) delete markerFor(path).pages[now.page];
        delete progressFor(path).round;
        renderMarker();
    }
    showRound();
}

/** The line above the buttons: where you are, and any reminder for this row. */
function showRound(message = followMessage && followJob ? followMessage : '') {
    followMessage = message;
    const path = state.viewer.activeFile?.path;
    const bar = document.getElementById('round-status');
    const round = path && savedRound(path);
    const following = !!round?.from;
    const word = round?.row ? 'Row' : 'Round';
    const place = following
        ? `${word} ${round.n}${round.to > round.from ? ` of ${word.toLowerCase()}s ${round.from} to ${round.to}` : ''}` +
            (state.viewer.pdfDoc && round.page !== markerPage() ? `, on page ${round.page}` : '')
        : '';
    const counter = state.rowCounter.set && activeCounter();
    // With the Counter tab open, the reminder is already shown there.
    const due = following && counter?.count === round.n && !state.rowCounter.isOpen ? dueReminders(counter).map(r => r.text).join('\n') : '';
    document.getElementById('round-text').textContent = message || place;
    document.getElementById('round-reminder').textContent = due;
    document.getElementById('round-reminder').classList.toggle('hidden', !due);
    bar.classList.toggle('hidden', !(message || place || due));
    document.getElementById('btn-prev-round').disabled = !round;
}

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('btn-next-round').addEventListener('click', () => stepRound(1));
    document.getElementById('btn-prev-round').addEventListener('click', () => stepRound(-1));
});
