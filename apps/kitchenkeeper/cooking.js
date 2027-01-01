/**
 * KitchenKeeper: "Want to cook", and when a recipe was cooked, with a photo and a note for next time.
 * Saved per file in state.metadata.cooking[path]:
 *   { want: true, cooked: ['2026-12-31'], note, photo: file name, doneAt: hides it from "Continue cooking" }
 */

const cookingOf = (path) => state.metadata.cooking[path] || {};
const isWanted = (path) => !!cookingOf(path).want;
const cookedDates = (path) => cookingOf(path).cooked || [];
const COOK_PHOTO_SIDE = 1200; // pixels

/** 2026-12-31 in the time zone of this computer. */
function isoDay(date = new Date()) {
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function dayText(date) {
    const day = isoDay(date);
    if (day === isoDay()) return 'today';
    if (day === isoDay(new Date(Date.now() - 24 * 3600 * 1000))) return 'yesterday';
    return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

/** Change some of the details. Empty ones are left out of the data file. */
function editCooking(path, change) {
    const next = { ...cookingOf(path), ...change };
    for (const key of Object.keys(next)) if (!next[key] || (Array.isArray(next[key]) && !next[key].length)) delete next[key];
    if (Object.keys(next).length) state.metadata.cooking[path] = next;
    else delete state.metadata.cooking[path];
}

/** A cooked recipe leaves the "Want to cook" list and "Continue cooking". */
function addCookedDate(path, day = isoDay()) {
    editCooking(path, { cooked: [...new Set([...cookedDates(path), day])].sort().reverse(), want: false, doneAt: Date.now() });
}

function afterCookingChange(path) {
    saveMetadata();
    updateCardMeta(path);
    refreshFilteredGrid();
    renderContinue();
    if (state.viewer.activeFile?.path === path) renderCooking();
}

// ---- Panel in the open recipe ------------------------------------------------------

function showCookingPanel(open) {
    document.getElementById('cooking-panel').classList.toggle('hidden', !open);
    const button = document.getElementById('btn-toggle-cooked');
    button.classList.toggle('active', open);
    button.setAttribute('aria-pressed', String(open));
    if (open) {
        document.getElementById('altitude-panel').classList.add('hidden');
        document.getElementById('converter-panel').classList.add('hidden');
    }
    renderCooking();
}

let shownPhoto = null; // the photo on screen: { name, url }

function renderCooking() {
    const path = state.viewer.activeFile?.path;
    if (!path) return;
    const { note = '', photo = '' } = cookingOf(path);
    const open = !document.getElementById('cooking-panel').classList.contains('hidden');

    // The note for next time is useful before cooking, so it shows without opening the panel.
    document.getElementById('next-time').classList.toggle('hidden', !note || open);
    document.getElementById('next-time-text').textContent = note;
    if (!open) return;

    const want = document.getElementById('btn-want');
    want.classList.toggle('active', isWanted(path));
    want.setAttribute('aria-pressed', String(isWanted(path)));
    document.getElementById('btn-cooked-today').disabled = cookedDates(path).includes(isoDay());
    document.getElementById('cooked-date').max = isoDay();

    const list = document.getElementById('cooked-list');
    list.innerHTML = '';
    for (const day of cookedDates(path)) {
        const chip = document.createElement('span');
        chip.className = 'filter-chip';
        const text = dayText(new Date(day + 'T12:00'));
        chip.innerHTML = `${escapeHtml(text[0].toUpperCase() + text.slice(1))} <button title="Remove this date" aria-label="Remove ${escapeHtml(text)}">&times;</button>`;
        chip.querySelector('button').onclick = () => {
            editCooking(path, { cooked: cookedDates(path).filter(d => d !== day) });
            afterCookingChange(path);
        };
        list.appendChild(chip);
    }
    if (!cookedDates(path).length) list.textContent = 'Not cooked yet';

    const input = document.getElementById('cooking-note');
    if (document.activeElement !== input) input.value = note;
    renderCookingPhoto(photo);
}

async function renderCookingPhoto(name) {
    const img = document.getElementById('cooking-photo');
    document.getElementById('btn-photo-remove').classList.toggle('hidden', !name);
    document.getElementById('btn-photo-add').textContent = name ? 'Change photo' : 'Add photo';
    if (name && shownPhoto?.name === name) return;
    if (shownPhoto) URL.revokeObjectURL(shownPhoto.url);
    shownPhoto = null;
    img.classList.add('hidden');
    img.removeAttribute('src');
    if (!name) return;
    const bytes = await window.kvAPI.readPhoto(name);
    // Another recipe may be open by now.
    if (!bytes || cookingOf(state.viewer.activeFile?.path).photo !== name || shownPhoto?.name === name) return;
    shownPhoto = { name, url: URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })) };
    img.src = shownPhoto.url;
    img.classList.remove('hidden');
}

async function addCookingPhoto(file) {
    const path = state.viewer.activeFile?.path;
    if (!path || !file) return;
    let picture;
    try {
        picture = await createImageBitmap(file);
    } catch (e) {
        alert('This picture can\u2019t be used. Please try a JPG, PNG or WebP picture.');
        return;
    }
    const scale = Math.min(1, COOK_PHOTO_SIDE / Math.max(picture.width, picture.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.85));
    const res = await window.kvAPI.savePhoto(new Uint8Array(await blob.arrayBuffer()));
    if (!res.success) {
        alert('The photo could not be saved. ' + res.error);
        return;
    }
    editCooking(path, { photo: res.name });
    afterCookingChange(path);
}

let cookingNoteTimer = null;
function saveCookingNote() {
    const path = state.viewer.activeFile?.path;
    if (!path) return;
    editCooking(path, { note: document.getElementById('cooking-note').value.trim() });
    clearTimeout(cookingNoteTimer);
    cookingNoteTimer = setTimeout(saveMetadata, 400);
}

document.addEventListener('DOMContentLoaded', () => {
    const on = (id, type, fn) => document.getElementById(id).addEventListener(type, fn);
    const path = () => state.viewer.activeFile?.path;
    const isOpen = () => !document.getElementById('cooking-panel').classList.contains('hidden');
    on('btn-toggle-cooked', 'click', () => showCookingPanel(!isOpen()));
    on('btn-close-cooking', 'click', () => showCookingPanel(false));
    on('btn-want', 'click', () => { editCooking(path(), { want: !isWanted(path()) }); afterCookingChange(path()); });
    on('btn-cooked-today', 'click', () => { addCookedDate(path()); afterCookingChange(path()); });
    on('btn-cooked-add', 'click', () => {
        const input = document.getElementById('cooked-date');
        if (!input.value || input.value > isoDay()) { input.focus(); return; }
        addCookedDate(path(), input.value);
        input.value = '';
        afterCookingChange(path());
    });
    on('cooking-note', 'input', saveCookingNote);
    on('btn-photo-add', 'click', () => document.getElementById('cooking-photo-file').click());
    on('cooking-photo-file', 'change', (e) => { addCookingPhoto(e.target.files[0]); e.target.value = ''; });
    on('btn-photo-remove', 'click', () => { editCooking(path(), { photo: '' }); afterCookingChange(path()); });
    on('next-time', 'click', () => { showCookingPanel(true); document.getElementById('cooking-note').focus(); });
});
