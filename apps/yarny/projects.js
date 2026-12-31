/**
 * Yarny: project details (status, hook, yarn, materials, notes, photo) and "Continue working".
 * Saved per pattern in state.metadata.projects[path]:
 *   { status, hook, yarn, materials, notes, photo, dismissedAt, materialsRead, finishedAt }
 */

const PROJECT_STATUSES = { want: 'Want to make', active: 'Active', paused: 'Paused', finished: 'Finished', frogged: 'Frogged' };
const PHOTO_MAX_SIZE = 1200;
const PROJECT_FIELDS = ['hook', 'yarn', 'materials', 'notes'];
const BOOK_PAGES = 40; // longer files are treated as books with many patterns
const READ_WIDTH = 1600; // picture width for text recognition
let projectSaveTimer = null;

function editProject(path, change) {
    const project = { ...(state.metadata.projects[path] || {}), ...change };
    Object.keys(project).forEach(k => { if (!project[k]) delete project[k]; });
    if (Object.keys(project).length) state.metadata.projects[path] = project;
    else delete state.metadata.projects[path];
}

function setStatus(path, status) {
    const before = state.metadata.projects[path] || {};
    if (status === 'finished') statusBefore.set(path, before.status);
    if (before.finishedAt) lastFinished.set(path, { date: before.finishedAt, until: Date.now() + FINISHED_AGAIN });
    const last = lastFinished.get(path);
    editProject(path, { status, finishedAt: status !== 'finished' ? null : last?.until > Date.now() ? last.date : Date.now() });
    saveMetadata();
    updateCardMeta(path);
    if (state.sortBy === 'finished' && !state.viewer.activeFile) renderGrid();
    renderContinue();
    if (state.viewer.activeFile?.path !== path) return;
    renderProjectPanel();
    renderFinishedButton();
}

const isFinished = (path) => state.metadata.projects[path]?.status === 'finished';
const statusBefore = new Map(); // so a click by mistake can be taken back
const FINISHED_AGAIN = 10 * 60000; // taking Finished off by mistake keeps the old date for this long
const lastFinished = new Map();

/** Patterns finished before version 1.17 have no date. */
function finishedText(path) {
    const date = isFinished(path) && state.metadata.projects[path].finishedAt;
    return date ? `Finished on ${new Date(date).toLocaleDateString('en-US', { dateStyle: 'medium' })}` : '';
}

function toggleFinished() {
    const path = state.viewer.activeFile?.path;
    if (!path) return;
    if (isFinished(path)) return setStatus(path, statusBefore.get(path));
    setStatus(path, 'finished');
}

function renderFinishedButton() {
    const done = isFinished(state.viewer.activeFile?.path);
    const button = document.getElementById('btn-finished');
    button.classList.toggle('active', done);
    button.setAttribute('aria-pressed', String(done));
    button.title = done ? 'Click again if it is not finished' : 'Mark this pattern as finished';
    document.getElementById('finished-text').textContent = done ? 'Finished' : 'Mark finished';
}

function statusChipHtml(path) {
    const status = state.metadata.projects[path]?.status;
    return PROJECT_STATUSES[status]
        ? `<span class="status-chip status-${status}"${finishedText(path) && ` title="${finishedText(path)}"`}>${PROJECT_STATUSES[status]}</span>` : '';
}

/** Text the main search should also look through. */
function projectSearchText(path) {
    const p = state.metadata.projects[path];
    return p ? [p.hook, p.yarn, p.materials, p.notes].filter(Boolean).join(' ').toLowerCase() : '';
}

function renderProjectPanel() {
    const path = state.viewer.activeFile?.path;
    if (!path) return;
    const project = state.metadata.projects[path] || {};

    const options = document.getElementById('project-status');
    options.innerHTML = '';
    Object.entries(PROJECT_STATUSES).forEach(([value, label]) => {
        const chip = document.createElement('button');
        chip.className = 'choice-chip';
        chip.textContent = label;
        chip.classList.toggle('active', project.status === value);
        chip.setAttribute('aria-pressed', String(project.status === value));
        chip.onclick = () => {
            const current = state.metadata.projects[path]?.status;
            setStatus(path, current === value ? null : value);
        };
        options.appendChild(chip);
    });
    const finished = document.getElementById('finished-date');
    finished.textContent = finishedText(path);
    finished.classList.toggle('hidden', !finished.textContent);
    PROJECT_FIELDS.forEach(field => {
        document.getElementById(`project-${field}`).value = project[field] || '';
    });
    renderProjectPhoto(path);
    showReadStatus(path);
    renderNoteList();
}

// ---- Materials from the pattern ---------------------------------------------

let materialsJob = null; // { path, pdf } while a pattern is being read
let readStatus = { path: null, text: '' };

function showReadStatus(path, text) {
    if (text !== undefined) readStatus = { path, text };
    if (state.viewer.activeFile?.path !== path) return;
    const busy = materialsJob?.path === path;
    document.getElementById('btn-read-materials').disabled = busy;
    document.getElementById('materials-status').textContent =
        readStatus.path === path ? readStatus.text : 'Fills the empty fields with the list in the pattern.';
}

const isBook = () => (state.viewer.pdfDoc?.numPages || 0) > BOOK_PAGES;

/** Called when the Project tab is shown: read each pattern once by itself. */
function autoReadMaterials() {
    const path = state.viewer.activeFile?.path;
    if (!path || !progressReady || isLink(state.viewer.activeFile)) return;
    if (isBook()) {
        if (readStatus.path !== path) showReadStatus(path, 'This is a book. Go to the page with the materials list, then choose Fill from pattern.');
        return;
    }
    if (!state.metadata.projects[path]?.materialsRead) readMaterials();
}

async function pageText(page) {
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    return {
        page: page.pageNumber, width: viewport.width, height: viewport.height,
        items: content.items.filter(i => i.str && i.str.trim()).map(i => {
            const m = pdfjsLib.Util.transform(viewport.transform, i.transform);
            return { text: i.str, x: m[4], y: m[5], w: i.width, h: Math.hypot(m[2], m[3]), font: i.fontName };
        })
    };
}

/** Read the text in a picture with the recognition built into Windows. */
async function pictureText(canvas, page) {
    const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.92));
    const res = await window.yarnyAPI.readPicture(new Uint8Array(await blob.arrayBuffer()));
    if (!res.success) throw new Error(res.error);
    return { page, width: canvas.width, height: canvas.height, items: res.items };
}

async function pagePictureText(page) {
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(READ_WIDTH / base.width, 9000 / base.height) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    return pictureText(canvas, page.pageNumber);
}

/** The text in a pattern that is a picture file. */
function imageText() {
    const img = document.getElementById('image-view');
    const scale = Math.min(READ_WIDTH / img.naturalWidth, 9000 / img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return pictureText(canvas, 1);
}

/** Find the list: use the text in the file first, then text recognition. */
async function findInPattern(isCurrent) {
    const pdf = state.viewer.pdfDoc;
    if (!pdf) return YarnyMaterials.findMaterials([await imageText()]);
    const existing = (list) => list.filter(n => n >= 1 && n <= pdf.numPages);
    const here = state.viewer.pageNum;
    const pages = [];
    for (const n of existing(isBook() ? [here, here + 1] : [1, 2, 3, 4, 5, 6, 7, 8])) {
        if (!isCurrent()) return null;
        pages.push(await pageText(await pdf.getPage(n)));
    }
    const found = YarnyMaterials.findMaterials(pages);
    if (found) return found;
    for (const n of existing(isBook() ? [here, here + 1] : [2, 1, 3, 4])) {
        if (!isCurrent()) return null;
        const hit = YarnyMaterials.findMaterials([await pagePictureText(await pdf.getPage(n))]);
        if (hit) return hit;
    }
    return null;
}

/** Fill the empty project fields. Text that is already there is never changed. */
async function readMaterials() {
    const path = state.viewer.activeFile?.path;
    const pdf = state.viewer.pdfDoc;
    // After closing and reopening the same pattern, the earlier job can't finish anymore.
    if (!path || !progressReady || isLink(state.viewer.activeFile) || (materialsJob?.path === path && materialsJob.pdf === pdf)) return;
    const job = materialsJob = { path, pdf };
    const isCurrent = () => materialsJob === job && state.viewer.activeFile?.path === path && state.viewer.pdfDoc === pdf;
    showReadStatus(path, 'Reading the pattern...');
    let text;
    try {
        const found = await findInPattern(isCurrent);
        if (!isCurrent()) return;
        const values = found ? { hook: found.hook, yarn: found.yarn.join('\n'), materials: found.materials.join('\n') } : {};
        const project = state.metadata.projects[path] || {};
        const change = { materialsRead: true };
        Object.entries(values).forEach(([field, value]) => {
            if (value && !(project[field] || '').trim()) change[field] = value;
        });
        editProject(path, change);
        saveMetadata();
        const filled = Object.keys(change).length > 1;
        const where = found && state.viewer.pdfDoc ? ` on page ${found.page}` : '';
        text = !found ? 'No materials list was found. You can type it in yourself.'
            : filled ? `Filled from the list${where}. Please check it against the pattern.`
            : `A list was found${where}, but these fields already have text. Clear a field to fill it again.`;
        if (filled) Object.keys(values).forEach(field => {
            document.getElementById(`project-${field}`).value = state.metadata.projects[path][field] || '';
        });
    } catch (e) {
        if (!isCurrent()) return; // the pattern was closed meanwhile
        console.error('Could not read materials', e);
        text = 'The text in this pattern could not be read. You can type the list in yourself.';
    } finally {
        if (materialsJob === job) materialsJob = null;
        if (text) showReadStatus(path, text);
        else if (readStatus.path === path && !materialsJob) readStatus = { path: null, text: '' };
    }
}

async function renderProjectPhoto(path) {
    const img = document.getElementById('project-photo');
    const name = state.metadata.projects[path]?.photo;
    img.classList.add('hidden');
    document.getElementById('photo-missing').classList.add('hidden');
    document.getElementById('btn-photo-remove').classList.toggle('hidden', !name);
    document.getElementById('btn-photo-add').textContent = name ? 'Replace photo' : 'Add photo';
    document.getElementById('btn-photo-show').textContent = name ? 'Show in folder' : 'Open photo folder';
    if (!name) return;
    const bytes = await window.yarnyAPI.readPhoto(name);
    if (state.viewer.activeFile?.path !== path || state.metadata.projects[path]?.photo !== name) return;
    document.getElementById('photo-missing').classList.toggle('hidden', !!bytes);
    if (!bytes) return;
    if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
    img.src = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
    img.classList.remove('hidden');
}

async function addProjectPhoto(file) {
    const path = state.viewer.activeFile?.path;
    if (!path || !file) return;
    try {
        const bitmap = await createImageBitmap(file);
        const scale = Math.min(1, PHOTO_MAX_SIZE / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.85));
        const res = await window.yarnyAPI.savePhoto(new Uint8Array(await blob.arrayBuffer()), state.viewer.activeFile?.name || '');
        if (!res.success) {
            alert(res.error);
            return;
        }
        editProject(path, { photo: res.name });
        saveMetadata();
        if (state.viewer.activeFile?.path === path) renderProjectPhoto(path);
    } catch (e) {
        console.error('Could not add photo', e);
        alert('That photo could not be added. Please try a JPG, PNG or WebP image.');
    }
}

// ---- Photo folder ----------------------------------------------------------

function showPhotoFolder({ path, isDefault }) {
    document.getElementById('photo-folder').textContent = path;
    document.getElementById('settings-photo-folder').textContent = path;
    document.getElementById('btn-photo-folder-default').classList.toggle('hidden', isDefault);
}

/** Use another folder for finished photos. null goes back to the default folder. */
async function changePhotoFolder(dir) {
    const status = document.getElementById('photo-folder-status');
    const res = await window.yarnyAPI.setPhotoFolder(dir);
    if (!res.success) {
        status.textContent = `The folder was not changed. ${res.error}`;
        return;
    }
    showPhotoFolder(res);
    const count = (n) => `${n} ${n === 1 ? 'photo' : 'photos'}`;
    status.textContent = 'Photo folder saved.' + (res.moved ? ` ${count(res.moved)} moved.` : '') +
        (res.missing ? ` ${count(res.missing)} could not be found.` : '');
    if (state.viewer.activeFile) renderProjectPhoto(state.viewer.activeFile.path);
}

// ---- Backup folder --------------------------------------------------------

function showBackupFolder({ path, isDefault, available }) {
    document.getElementById('backup-folder').textContent = path;
    document.getElementById('btn-backup-folder-default').classList.toggle('hidden', isDefault);
    if (!available) {
        document.getElementById('backup-folder-status').textContent =
            'This folder can\'t be reached right now. Yarny saves backups in the default folder and moves them here the next time it starts with this folder available.';
    }
}

/** Keep automatic backups in another folder. null goes back to the default folder. */
async function changeBackupFolder(dir) {
    const status = document.getElementById('backup-folder-status');
    const res = await window.yarnyAPI.setBackupFolder(dir);
    if (!res.success) {
        status.textContent = `The folder was not changed. ${res.error}`;
        return;
    }
    status.textContent = 'Backup folder saved.' + (res.moved ? ` ${res.moved} ${res.moved === 1 ? 'backup' : 'backups'} moved.` : '') +
        (res.unreachable ? ' The previous folder could not be reached, so any backups there stay where they are.' : '');
    showBackupFolder(res);
}

// ---- Continue working ------------------------------------------------------

const CONTINUE_MAX = 3;

/** The page with the latest sign of work: where a line marker or bookmark is, or null without either. */
function markedPage(path, openPage) {
    const marker = state.metadata.progress[path]?.marker;
    const markers = marker && marker.on !== false ? Object.keys(marker.pages || {}).map(Number) : [];
    const bookmarks = state.metadata.bookmarks[path] || [];
    if (state.metadata.progress[path]?.lines) return openPage; // a marker on a web page
    if (!markers.length && !bookmarks.length) return null;
    const pages = [...markers, ...bookmarks.map(b => b.posData?.page || openPage)];
    if (pages.includes(openPage)) return openPage;
    return markers.length ? Math.max(...markers) : pages[pages.length - 1];
}

/** Patterns with marked progress: a row count, a line marker, a bookmark or the status Active. Only opening one is not enough. */
function continueItems() {
    return state.files.map(file => {
        const project = state.metadata.projects[file.path] || {};
        const progress = state.metadata.progress[file.path] || {};
        const set = state.metadata.counters[file.path];
        const counter = set?.items.find(c => c.id === set.activeId) || set?.items[0];
        const count = counter?.count ?? state.metadata.rowCounts[file.path] ?? 0;
        const openPage = progress.page || 1;
        const marked = markedPage(file.path, openPage);
        const anyCount = count > 0 || !!set?.items.some(c => c.count > 0);
        return { file, project, count, anyCount, marked, counter: set?.items.length > 1 ? counter.name : '',
            page: anyCount ? openPage : marked ?? openPage, openedAt: progress.openedAt || 0 };
    }).filter(i => {
        if (i.project.dismissedAt && i.project.dismissedAt >= i.openedAt) return false;
        if (i.project.status && i.project.status !== 'want') return i.project.status === 'active';
        return i.anyCount || i.marked !== null;
    }).sort((a, b) => b.openedAt - a.openedAt).slice(0, CONTINUE_MAX);
}

/** "Page 3 of 8". The number of pages is saved when a pattern opens. */
function pagePlace(file, page) {
    const pages = state.metadata.progress[file.path]?.pages;
    if (!pages) countPages(file);
    return pages >= page ? `Page ${page} of ${pages}` : `Page ${page}`;
}

const pagesAsked = new Set();

/** For patterns that were last opened before Yarny saved their number of pages. */
async function countPages(file) {
    if (pagesAsked.has(file.path)) return;
    pagesAsked.add(file.path);
    let pdf = null;
    try {
        const data = await window.yarnyAPI.readFileBuffer(file.path);
        if (!data) return;
        pdf = await pdfjsLib.getDocument({ data, isEvalSupported: false }).promise;
        if (!state.files.includes(file)) return; // renamed or moved meanwhile
        progressFor(file.path).pages = pdf.numPages;
        saveMetadata();
        renderContinue();
    } catch (e) {
        console.warn('The pages could not be counted for', file.name, e);
    } finally {
        pdf?.destroy();
    }
}

function renderContinue() {
    const section = document.getElementById('continue-section');
    const items = state.allPatterns && !isFiltering() ? continueItems() : [];
    section.classList.toggle('hidden', !items.length);
    const list = document.getElementById('continue-list');
    list.innerHTML = '';

    items.forEach(({ file, count, counter, page }) => {
        const card = document.createElement('div');
        card.className = 'continue-card';
        const name = file.name.replace(/\.[^/.]+$/, '');
        const custom = state.metadata.customThumbnails[file.path];
        const place = [
            isLink(file) ? placeText(state.metadata.progress[file.path]?.place) || siteName(file.url) : file.type === 'pdf' ? pagePlace(file, page) : '',
            count ? `${counter ? `${counter}, row` : 'Row'} ${count}` : ''
        ].filter(Boolean).join(' · ');
        card.innerHTML = `
            <button class="continue-open" title="${escapeHtml(name)}">
                ${isLink(file) && !custom ? linkCoverHtml(file) : `<img alt="">${fileCoverHtml(file)}`}
                <span class="continue-text">
                    <span class="continue-name">${escapeHtml(name)}</span>
                    <span class="continue-place">${escapeHtml(place)}</span>
                </span>
            </button>
            <button class="continue-finish" title="Mark as finished" aria-label="Mark ${escapeHtml(name)} as finished"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>
            <button class="continue-dismiss" title="Hide until opened again" aria-label="Hide ${escapeHtml(name)}">✕</button>
        `;
        card.querySelector('.continue-open').onclick = () => {
            const saved = progressFor(file.path);
            if ((saved.page || 1) !== page) Object.assign(saved, { page, x: 0, y: 0 });
            openViewer(file);
        };
        card.querySelector('.continue-finish').onclick = () => {
            bookmarkUndos.push({ path: file.path, finished: name, status: state.metadata.projects[file.path]?.status });
            setStatus(file.path, 'finished');
            showBookmarkUndo();
        };
        card.querySelector('.continue-dismiss').onclick = () => {
            editProject(file.path, { dismissedAt: Date.now() });
            saveMetadata();
            renderContinue();
        };
        const img = card.querySelector('img');
        if (img) img.dataset.cover = file.path; // a new cover is put here too, see generateAndCacheThumb
        if (!img) { /* a link has its own cover */ }
        else if (custom) img.src = custom;
        else getCachedThumb(file.path).then(src => { if (src) img.src = src; }).catch(() => {});
        list.appendChild(card);
    });
}

document.addEventListener('DOMContentLoaded', () => {
    PROJECT_FIELDS.forEach(field => {
        document.getElementById(`project-${field}`).addEventListener('input', (e) => {
            const path = state.viewer.activeFile?.path;
            if (!path) return;
            editProject(path, { [field]: e.target.value });
            clearTimeout(projectSaveTimer);
            projectSaveTimer = setTimeout(saveMetadata, 400);
        });
    });
    document.getElementById('btn-finished').addEventListener('click', toggleFinished);
    document.getElementById('btn-read-materials').addEventListener('click', readMaterials);
    document.getElementById('btn-photo-show').addEventListener('click', () => {
        window.yarnyAPI.showPhoto(state.metadata.projects[state.viewer.activeFile?.path]?.photo || null);
    });
    window.yarnyAPI.backupFolder().then(showBackupFolder);
    document.getElementById('btn-open-backups').addEventListener('click', () => window.yarnyAPI.openBackups());
    document.getElementById('btn-backup-folder-default').addEventListener('click', () => changeBackupFolder(null));
    document.getElementById('btn-backup-folder-change').addEventListener('click', async () => {
        const dir = await window.yarnyAPI.selectFolder({ title: 'Choose a folder for automatic backups' });
        if (dir) changeBackupFolder(dir);
    });
    window.yarnyAPI.photoFolder().then(showPhotoFolder);
    document.getElementById('btn-photo-folder-open').addEventListener('click', () => window.yarnyAPI.showPhoto(null));
    document.getElementById('btn-photo-folder-default').addEventListener('click', () => changePhotoFolder(null));
    document.getElementById('btn-photo-folder-change').addEventListener('click', async () => {
        const dir = await window.yarnyAPI.selectFolder({ title: 'Choose a folder for finished photos', pictures: true });
        if (dir) changePhotoFolder(dir);
    });
    const input = document.getElementById('project-photo-input');
    document.getElementById('btn-photo-add').addEventListener('click', () => input.click());
    input.addEventListener('change', () => {
        addProjectPhoto(input.files[0]);
        input.value = '';
    });
    document.getElementById('btn-photo-remove').addEventListener('click', () => {
        const path = state.viewer.activeFile?.path;
        if (!path) return;
        editProject(path, { photo: null });
        saveMetadata();
        renderProjectPhoto(path);
    });
});
