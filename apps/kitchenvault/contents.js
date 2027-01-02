// ============================================================
// Contents of a book, next to the page
// Reads the table of contents stored in a PDF. Nothing is saved.
// ============================================================
let contentsEntries = [];
let chosenEntry = null; // the entry that was clicked, when several start on one page

/** The PDF's table of contents as a flat list of { title, page, level }. Broken links are left out. */
async function readContents(pdf) {
    const entries = [];
    const add = async (items, level) => {
        for (const item of items || []) {
            let page = null;
            try {
                const dest = typeof item.dest === 'string' ? await pdf.getDestination(item.dest) : item.dest;
                const target = dest?.[0];
                page = Number.isInteger(target) ? target + 1 : target ? await pdf.getPageIndex(target) + 1 : null;
            } catch (e) { /* a broken link */ }
            const title = (item.title || '').trim();
            const usable = title && page >= 1 && page <= pdf.numPages;
            if (usable) entries.push({ title, page, level });
            await add(item.items, usable ? level + 1 : level);
        }
    };
    await add(await pdf.getOutline(), 0);
    return entries;
}

/** Load and show the contents of the PDF that was just opened. */
async function loadContents(fileObj, pdf) {
    let entries = [];
    try {
        entries = await readContents(pdf);
    } catch (e) {
        console.warn("The table of contents could not be read:", e);
    }
    if (state.viewer.activeFile !== fileObj || entries.length < 2) return;
    contentsEntries = entries;
    document.getElementById('btn-toggle-contents').classList.remove('hidden');
    document.getElementById('contents-find').classList.toggle('hidden', entries.length < 8);
    setContentsOpen(true);
    renderContents();
}

/** Forget the contents of the last file. */
function resetContents() {
    contentsEntries = [];
    chosenEntry = null;
    document.getElementById('contents-find').value = '';
    document.getElementById('contents-list').textContent = '';
    document.getElementById('btn-toggle-contents').classList.add('hidden');
    setContentsOpen(false);
}

function setContentsOpen(open) {
    const viewer = document.getElementById('viewer-panel');
    // Change the width at once, so the page is measured at its final size
    viewer.style.transitionProperty = 'transform';
    viewer.classList.toggle('with-contents', open);
    document.getElementById('contents-panel').classList.toggle('hidden', !open);
    void viewer.offsetWidth;
    viewer.style.transitionProperty = '';
    const button = document.getElementById('btn-toggle-contents');
    button.classList.toggle('active', open);
    button.setAttribute('aria-pressed', open);
}

function renderContents() {
    const list = document.getElementById('contents-list');
    const query = document.getElementById('contents-find').value.trim().toLowerCase();
    list.textContent = '';
    contentsEntries.forEach((entry, index) => {
        if (!entry.title.toLowerCase().includes(query)) return;
        const row = document.createElement('button');
        row.className = `contents-entry level-${Math.min(entry.level, 3)}`;
        row.classList.toggle('chapter', entry.level === 0 && contentsEntries[index + 1]?.level > 0);
        row.dataset.index = index;
        const title = document.createElement('span');
        title.textContent = entry.title;
        const page = document.createElement('small');
        page.textContent = entry.page;
        row.append(title, page);
        row.onclick = () => {
            chosenEntry = entry;
            state.viewer.pageNum = entry.page;
            document.getElementById('viewer-canvas-container').scrollTop = 0;
            markCurrentEntry();
            renderPdfPage();
        };
        list.appendChild(row);
    });
    if (!list.children.length) list.textContent = 'Nothing in the list matches.';
    markCurrentEntry();
}

/** Highlight the entry that the open page belongs to. */
function markCurrentEntry() {
    if (!contentsEntries.length) return;
    const page = state.viewer.pageNum;
    const start = Math.max(0, ...contentsEntries.filter(e => e.page <= page).map(e => e.page));
    const here = contentsEntries.filter(e => e.page === start);
    // Several can start on one page: take the one that was clicked, otherwise the first one that is not a chapter
    const isChapter = e => contentsEntries[contentsEntries.indexOf(e) + 1]?.level > e.level;
    const current = here.includes(chosenEntry) ? chosenEntry : here.find(e => !isChapter(e)) || here[0];
    const list = document.getElementById('contents-list');
    list.querySelectorAll('.contents-entry').forEach((row) => {
        const active = contentsEntries[row.dataset.index] === current;
        row.classList.toggle('active', active);
        if (!active) return row.removeAttribute('aria-current');
        row.setAttribute('aria-current', 'true');
        const r = row.getBoundingClientRect(), view = list.getBoundingClientRect();
        if (r.top < view.top || r.bottom > view.bottom) list.scrollTop += r.top - view.top - view.height / 3;
    });
}

document.getElementById('contents-find').addEventListener('input', renderContents);
document.getElementById('btn-toggle-contents').addEventListener('click', () => {
    setContentsOpen(document.getElementById('contents-panel').classList.contains('hidden'));
    markCurrentEntry();
    renderPdfPage(); // the page has more or less room now
});
