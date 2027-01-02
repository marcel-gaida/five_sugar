/**
 * KitchenKeeper: "Write a recipe". Left are the fields, right is the finished page.
 * The page is made in own-recipe.js, a cover without a picture in cover-art.js.
 */

const COVER_FONT = 'KK Cover';
const MOST_PICTURE = 1600; // pixels on the longer side
let ownDraft = null; // { path, was: the saved name, recipe, cover: { kind, look }, picture, started: how it was when it was opened }
let ownFonts = null;
let ownTimer = null;

const ownKey = () => `own-recipe:${ownDraft.path || ''}`;
const ownStatus = (text) => { bookEl('own-status').textContent = text; };
const ownContent = () => JSON.stringify([ownDraft.recipe, ownDraft.cover, ownDraft.picture.length, ownDraft.picture.slice(-60)]);
const hasOwnChanges = () => ownContent() !== ownDraft.started;

async function loadOwnFonts() {
    if (ownFonts) return;
    const fonts = await window.kvAPI.recipeFonts();
    document.fonts.add(await new FontFace(COVER_FONT, `url(data:font/woff;base64,${fonts['jost-latin-600-normal.woff']})`, { weight: '600' }).load());
    document.fonts.add(await new FontFace(COVER_FONT, `url(data:font/woff;base64,${fonts['jost-latin-ext-600-normal.woff']})`, { weight: '600', unicodeRange: 'U+0100-0130,U+0132-0151,U+0154-02BA,U+1E00-1EFF' }).load());
    ownFonts = fonts;
}

function fillOwnFolders() {
    const select = bookEl('own-folder');
    select.replaceChildren(new Option('Library location', state.absoluteRootPath), ...state.folders.map(f => new Option('\u00a0\u00a0'.repeat(f.level) + f.name, f.path)));
    const wanted = [state.currentPath, state.settings.defaultWebRecipePath].find(p => p && state.folders.some(f => f.path === p));
    select.value = wanted || state.absoluteRootPath;
}

/** page: { path, recipe, cover } of a recipe that is changed, or nothing for a new one. */
async function openOwnEditor(page) {
    try {
        await loadOwnFonts();
    } catch (e) {
        console.error('The fonts could not be read:', e);
        alert('The editor could not be opened. ' + e.message);
        return;
    }
    ownDraft = {
        path: page?.path || '', was: page?.recipe.title || '',
        recipe: page?.recipe || Object.fromEntries(KitchenOwnRecipe.KEYS.map(k => [k, ''])),
        cover: { kind: page?.cover.kind || 'drawn', look: page ? page.cover.look : Math.floor(Math.random() * KitchenCovers.LOOKS) },
        picture: page?.cover.kind === 'picture' ? page.cover.src : ''
    };
    ownDraft.started = ownContent();
    ownStatus('');
    // Typed before, but the program was closed without saving
    try {
        const kept = JSON.parse(localStorage.getItem(ownKey()));
        if (kept?.recipe) {
            Object.assign(ownDraft, { recipe: { ...ownDraft.recipe, ...kept.recipe }, cover: kept.cover, picture: kept.picture || '' });
            if (!ownDraft.picture) ownDraft.cover.kind = 'drawn';
            ownStatus('This is what you had typed the last time. It is not saved yet.');
        }
    } catch (e) { /* nothing was kept */ }

    bookEl('own-heading').textContent = page ? 'Edit recipe' : 'Write a recipe';
    bookEl('own-folder-choice').classList.toggle('hidden', !!page);
    bookEl('own-needs-source').classList.add('hidden');
    fillOwnFolders();
    for (const key of KitchenOwnRecipe.KEYS) bookEl(`own-${key}`).value = ownDraft.recipe[key];
    bookEl('own-view').classList.remove('hidden');
    bookEl('own-fields').scrollTop = 0;
    bookEl('own-page').src = 'about:blank';
    showOwnCover();
    showOwnPage();
    bookEl('own-title').focus();
}

function hideOwnEditor() {
    clearTimeout(ownTimer);
    localStorage.removeItem(ownKey());
    ownDraft = null;
    bookEl('own-view').classList.add('hidden');
    bookEl('own-page').src = 'about:blank';
}

async function closeOwnEditor() {
    if (!ownDraft || bookEl('btn-own-save').disabled) return;
    if (hasOwnChanges()) {
        const answer = await askBook({
            title: 'Save this recipe?', text: 'What you typed is not saved yet.',
            choices: [{ value: 'save', label: 'Save', main: true }, { value: 'no', label: 'Discard' }, { value: '', label: 'Keep editing' }]
        });
        if (answer === 'save') { await saveOwnRecipe(); return; }
        if (answer !== 'no') return;
    }
    hideOwnEditor();
}

// ---- The cover ------------------------------------------------------------------

function showOwnCover() {
    const isPicture = ownDraft.cover.kind === 'picture';
    for (const [id, active] of [['btn-own-drawn', !isPicture], ['btn-own-picture', isPicture]]) {
        bookEl(id).classList.toggle('active', active);
        bookEl(id).setAttribute('aria-pressed', active);
    }
    bookEl('btn-own-look').classList.toggle('hidden', isPicture);
    bookEl('btn-own-choose').classList.toggle('hidden', !isPicture);
}

function ownCover() {
    const { cover, picture, recipe } = ownDraft;
    if (cover.kind === 'picture') return { ...cover, src: picture };
    const src = KitchenCovers.drawCover(document.createElement('canvas'), recipe.title, cover.look, `'${COVER_FONT}'`).toDataURL('image/png');
    return { ...cover, src };
}

/** A picture from a camera is made smaller, so the recipe stays a small file. */
async function useOwnPicture(file) {
    const draft = ownDraft;
    if (!file || !draft) return;
    const url = URL.createObjectURL(file);
    try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const scale = Math.min(1, MOST_PICTURE / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        if (ownDraft !== draft) return;
        draft.picture = canvas.toDataURL('image/jpeg', 0.88);
        draft.cover.kind = 'picture';
        ownStatus('');
        showOwnCover();
        changedOwn(0);
    } catch (e) {
        if (ownDraft === draft) ownStatus(`"${file.name}" can't be opened as a picture. Use a JPG, PNG or WebP file.`);
    } finally {
        URL.revokeObjectURL(url);
        bookEl('own-file').value = '';
    }
}

// ---- The page -------------------------------------------------------------------

/** Only the contents are replaced, so the page stays where it was scrolled to. */
function showOwnPage() {
    const doc = bookEl('own-page').contentDocument;
    if (!ownDraft || !doc?.body) return;
    const shown = { ...ownDraft.recipe, title: ownDraft.recipe.title.trim() || 'Your recipe' };
    const made = new DOMParser().parseFromString(KitchenOwnRecipe.page(shown, ownCover(), ownFonts), 'text/html');
    const style = made.querySelector('style').textContent;
    const old = doc.querySelector('style');
    if (old?.textContent !== style) (old || doc.head.appendChild(doc.createElement('style'))).textContent = style;
    const top = doc.scrollingElement?.scrollTop || 0;
    doc.body.replaceChildren(doc.importNode(made.querySelector('main'), true));
    if (doc.scrollingElement) doc.scrollingElement.scrollTop = top;
}

function changedOwn(wait = 250) {
    clearTimeout(ownTimer);
    ownTimer = setTimeout(() => {
        showOwnPage();
        const { recipe, cover, picture } = ownDraft;
        try {
            if (hasOwnChanges()) localStorage.setItem(ownKey(), JSON.stringify({ recipe, cover, picture }));
            else localStorage.removeItem(ownKey());
        } catch (e) {
            try { localStorage.setItem(ownKey(), JSON.stringify({ recipe, cover })); } catch (again) { /* the picture is too large to keep */ }
        }
    }, wait);
}

async function saveOwnRecipe() {
    const button = bookEl('btn-own-save');
    if (!ownDraft || button.disabled) return;
    const { recipe, path, was } = ownDraft;
    const problem = (text, field) => { ownStatus(text); if (field) bookEl(field).focus(); };
    bookEl('own-needs-source').classList.toggle('hidden', KitchenOwnRecipe.hasSource(recipe));
    if (!recipe.title.trim()) { problem('The recipe needs a name.', 'own-title'); return; }
    if (!recipe.ingredients.trim() && !recipe.steps.trim()) { problem('There is no recipe yet. Fill in the ingredients or the instructions.', 'own-ingredients'); return; }
    if (!KitchenOwnRecipe.hasSource(recipe)) { problem('Not saved yet. Enter an author or a source.', 'own-author'); return; }

    button.disabled = true;
    try {
        const name = recipe.title.trim();
        const html = KitchenOwnRecipe.page(recipe, ownCover(), ownFonts);
        const result = path ? await window.kvAPI.saveOwnRecipe(path, html) : await window.kvAPI.saveNewFile(bookEl('own-folder').value, name, '.html', html);
        if (!result.success) { problem('Not saved. ' + result.error); return; }
        let saved = result.path || path;
        let renameProblem = '';
        if (path && name !== was.trim()) {
            const renamed = await window.kvAPI.renameFile(path, name);
            if (renamed.success) {
                moveDetails(path, renamed.newPath);
                saved = renamed.newPath;
                await saveMetadata();
            } else renameProblem = renamed.error;
        }
        for (const p of new Set([path, saved])) if (p) await forgetThumb(p);
        hideOwnEditor();
        await scanDirectory();
        const file = state.files.find(f => f.path === saved);
        if (file) openViewer(file);
        if (renameProblem) alert('The recipe is saved, but its file keeps the old name. ' + renameProblem);
    } catch (e) {
        console.error('Saving the recipe failed:', e);
        if (ownDraft) problem('Not saved. ' + e.message);
    } finally {
        button.disabled = false;
    }
}

/** "Edit Recipe" is only there for recipes that were written here. */
function showEditRecipe(doc) {
    bookEl('btn-edit-recipe').classList.toggle('hidden', !doc?.querySelector('meta[name="kk-own"]'));
}

async function editOwnRecipe() {
    const file = state.viewer.activeFile;
    if (!file) return;
    const data = await window.kvAPI.readFileBuffer(file.path);
    const page = data && KitchenOwnRecipe.readPage(new DOMParser().parseFromString(new TextDecoder().decode(data), 'text/html'));
    if (!page) { alert('This recipe can\'t be edited. Its file may have been changed by another program.'); return; }
    openOwnEditor({ path: file.path, ...page });
}

(() => {
    const on = (id, type, run) => bookEl(id).addEventListener(type, run);
    on('btn-write-recipe', 'click', () => openOwnEditor());
    on('btn-edit-recipe', 'click', editOwnRecipe);
    on('btn-own-save', 'click', saveOwnRecipe);
    on('btn-own-close', 'click', closeOwnEditor);
    on('own-page', 'load', () => {
        bookEl('own-page').contentDocument?.addEventListener('click', (e) => e.preventDefault()); // its links work in the saved recipe
        showOwnPage();
    });
    for (const key of KitchenOwnRecipe.KEYS) on(`own-${key}`, 'input', (e) => {
        ownDraft.recipe[key] = e.target.value;
        if (KitchenOwnRecipe.hasSource(ownDraft.recipe)) bookEl('own-needs-source').classList.add('hidden');
        ownStatus('');
        changedOwn();
    });
    on('btn-own-drawn', 'click', () => { ownDraft.cover.kind = 'drawn'; showOwnCover(); changedOwn(0); });
    on('btn-own-picture', 'click', () => {
        if (!ownDraft.picture) { bookEl('own-file').click(); return; }
        ownDraft.cover.kind = 'picture';
        showOwnCover();
        changedOwn(0);
    });
    on('btn-own-choose', 'click', () => bookEl('own-file').click());
    on('btn-own-look', 'click', () => { ownDraft.cover.look = (ownDraft.cover.look + 1) % KitchenCovers.LOOKS; changedOwn(0); });
    on('own-file', 'change', (e) => useOwnPicture(e.target.files[0]));

    const view = bookEl('own-view');
    const withFile = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    view.addEventListener('dragover', (e) => { e.stopPropagation(); if (withFile(e)) { e.preventDefault(); view.classList.add('drop'); } });
    view.addEventListener('dragleave', (e) => { if (!view.contains(e.relatedTarget)) view.classList.remove('drop'); });
    view.addEventListener('drop', (e) => {
        e.stopPropagation();
        view.classList.remove('drop');
        if (!withFile(e)) return;
        e.preventDefault();
        useOwnPicture(e.dataTransfer.files[0]);
    });
    view.addEventListener('keydown', (e) => {
        e.stopPropagation(); // the keys of the library and the open recipe
        if (e.key === 'Escape') { e.preventDefault(); closeOwnEditor(); }
        else if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); saveOwnRecipe(); }
    });
})();
