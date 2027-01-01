/**
 * KitchenKeeper: the "Add from URL" panel. The page itself is read and cleaned in web-saver.js.
 */

function populateFolderDropdowns() {
    const folderSelect = document.getElementById('recipe-folder-select');
    const defaultSelect = document.getElementById('setting-default-folder');
    const bulkMoveSelect = document.getElementById('bulk-move-folder-select');
    if (!folderSelect || !defaultSelect) return;

    const chosen = folderSelect.value;
    folderSelect.innerHTML = `<option value="">Library location</option>`;
    defaultSelect.innerHTML = `<option value="">Library location</option>`;
    if (bulkMoveSelect) {
        bulkMoveSelect.innerHTML = `<option>Library location</option>`;
        bulkMoveSelect.options[0].value = state.absoluteRootPath;
    }

    state.folders.forEach(folder => {
        // preserve original char
        const indentStr = "\u00A0\u00A0".repeat(folder.level);
        const displayName = "\u00A0\u00A0".repeat(folder.level) + folder.name; // Use standard unicode nbsp

        const opt1 = document.createElement('option');
        opt1.value = folder.path;
        opt1.textContent = displayName;
        folderSelect.appendChild(opt1);

        const opt2 = document.createElement('option');
        opt2.value = folder.path;
        opt2.textContent = displayName;
        defaultSelect.appendChild(opt2);

        if (bulkMoveSelect) {
            const opt3 = document.createElement('option');
            opt3.value = folder.path;
            opt3.textContent = displayName;
            bulkMoveSelect.appendChild(opt3);
        }
    });
    // A scan while the panel is open must not change the chosen folder.
    if (state.folders.some(f => f.path === chosen)) folderSelect.value = chosen;
    showSaveFolder();
}

function showStatus(message, type) {
    const el = document.getElementById('add-url-status');
    if (!el) return;
    el.textContent = message;
    el.className = `status-message ${type}`;
    el.classList.remove('hidden');
}

function closeAddUrlPanel() {
    const ov = document.getElementById('panel-overlay');
    if (ov) { ov.classList.remove('visible'); ov.classList.add('hidden'); }
    document.getElementById('add-url-panel').classList.remove('open');
    const el = document.getElementById('add-url-status');
    if (el) el.classList.add('hidden');
}

// Add from URL has two steps: the address, then the name, the folder and, for a post, its recipe.
let urlDraft = null; // { url, post, video, page, servings, linkOnly, main: 'recipe', 'page' or 'link' } of the page that is being added
const urlField = (id) => document.getElementById(id);

/** Says where "Save" puts the recipe. Links are kept together while no folder is chosen. */
function showSaveFolder() {
    const chosen = urlField('recipe-folder-select').value;
    const folder = chosen || (urlDraft?.main === 'link' ? LINK_FOLDER : state.absoluteRootPath) || '';
    const name = folder.split(/[\\/]/).filter(Boolean).pop() || 'Recipes';
    urlField('add-url-target').textContent = urlDraft?.main === 'link' ? `Saves the address in "${name}". The page needs the internet.` : `Saves a clean offline copy in "${name}".`;
}

function showUrlStart() {
    urlDraft = null;
    urlField('add-url-start').classList.remove('hidden');
    urlField('add-url-review').classList.add('hidden');
    urlField('btn-url-back').classList.add('hidden');
}

function showUrlReview(draft, title) {
    urlDraft = draft;
    const { post, video, linkOnly } = draft;
    const from = post || video; // video: the post that led to this page
    urlField('add-url-start').classList.add('hidden');
    urlField('add-url-review').classList.remove('hidden');
    urlField('btn-url-back').classList.remove('hidden');
    urlField('add-url-post').classList.toggle('hidden', !from);
    urlField('add-url-page').classList.add('hidden');
    urlField('add-url-recipe').classList.toggle('hidden', !post);
    urlField('btn-save-url-recipe').classList.toggle('hidden', !!linkOnly);
    urlField('recipe-title-input').value = title;
    if (from) {
        const picture = urlField('add-url-picture');
        picture.classList.toggle('hidden', !from.picture);
        if (from.picture) picture.src = from.picture;
        const by = from.author ? `y ${from.author} on ${from.site}` : '';
        if (post) urlField('add-url-by').textContent = by ? `B${by}` : `On ${post.site}`;
        else urlField('add-url-by').textContent = `Recipe from ${siteName(draft.url)}, with the video${by ? ` b${by}` : ` on ${video.site}`}`;
    }
    if (post) urlField('recipe-post-text').value = post.text;
    chooseUrlButton(linkOnly ? 'link' : 'recipe');
    urlField('add-url-panel').querySelector('.settings-body').scrollTop = 0;
    urlField('recipe-title-input').select();
}

/** The colored button is the one that fits: the recipe, the page it is on, or the link. */
function chooseUrlButton(kind) {
    urlDraft.main = kind;
    for (const [id, main] of [['btn-save-url-recipe', kind === 'recipe'], ['btn-read-linked', kind === 'page'], ['btn-save-url-link', kind === 'link']]) {
        urlField(id).classList.toggle('btn-primary', main);
        urlField(id).classList.toggle('btn-secondary', !main);
    }
    showSaveFolder();
}

/** Fills in the recipe of the description. Returns its name. */
function findPostRecipe() {
    const { post } = urlDraft;
    post.text = urlField('recipe-post-text').value;
    const found = KitchenPosts.recipeFrom(post.text);
    urlDraft.servings = found.servings;
    urlField('recipe-ingredients-input').value = found.ingredients;
    urlField('recipe-steps-input').value = found.steps;
    const some = !!found.ingredients;
    urlField('add-url-original').open = !some;
    const page = urlDraft.page = KitchenPosts.recipeLinkIn(post.text, post.title);
    urlField('add-url-page').classList.toggle('hidden', !page);
    if (page) urlField('add-url-page-text').textContent = some ? `The description also links to a recipe on ${siteName(page)}.` : `The description has no recipe, but links to one on ${siteName(page)}.`;
    chooseUrlButton(some ? 'recipe' : page ? 'page' : 'link');
    if (!some && page) urlField('add-url-status').classList.add('hidden');
    else if (!post.text.trim()) showStatus(`${post.site} does not show the description. Copy it from your browser, paste it under "Original description", and click "Find the recipe in this text".`, 'info');
    else if (!some) showStatus('There is no recipe in this description. Save the link, or fill in the recipe yourself.', 'info');
    else if (!found.steps) showStatus('The description has no instructions, only ingredients.', 'info');
    else urlField('add-url-status').classList.add('hidden');
    return KitchenPosts.nameFor(post, found);
}

/** "Use the recipe from there": the page that the description links to. The video comes along. */
async function readLinkedPage() {
    const button = urlField('btn-read-linked');
    const draft = urlDraft;
    if (button.disabled || !draft?.page) return;
    const buttons = ['btn-read-linked', 'btn-save-url-recipe', 'btn-save-url-link', 'btn-url-back', 'btn-find-recipe'].map(urlField);
    buttons.forEach(b => { b.disabled = true; });
    button.textContent = 'Reading\u2026';
    showStatus('Reading the page. This can take up to a minute.', 'info');
    try {
        const result = await window.kvAPI.readWebRecipe(draft.page);
        if (urlDraft !== draft) return;
        if (!result.success || result.post) { showStatus(result.error || 'This link does not lead to a recipe page.', 'error'); return; }
        showReadPage({ url: result.url || draft.page, video: draft.post.hasVideo === false ? null : draft.post }, result);
    } catch (e) {
        showStatus(e.message, 'error');
    } finally {
        buttons.forEach(b => { b.disabled = false; });
        button.textContent = 'Use the recipe from there';
    }
}

function showReadPage(draft, { title, note }) {
    showUrlReview(draft, title);
    const text = note.replace(/^Saved, but (.)/, (all, first) => first.toUpperCase());
    if (text) showStatus(text, 'info');
    else urlField('add-url-status').classList.add('hidden');
}

/** "Continue": reads the page, and then shows what will be saved. */
async function readUrl() {
    const button = urlField('btn-read-url');
    const url = cleanUrl(urlField('recipe-url-input').value);
    if (button.disabled) return;
    if (!url) {
        showStatus('Paste a web address first.', 'error');
        urlField('recipe-url-input').focus();
        return;
    }
    button.disabled = urlField('btn-url-as-link').disabled = true;
    button.textContent = 'Reading\u2026';
    showStatus('Reading the page. This can take up to a minute.', 'info');
    try {
        const result = await window.kvAPI.readWebRecipe(url);
        if (!result.success) {
            showStatus(result.error, 'error');
            urlField('recipe-url-input').select(); // the next paste replaces it
        } else if (result.post) {
            showUrlReview({ url, post: result.post }, '');
            urlField('recipe-title-input').value = findPostRecipe();
            urlField('recipe-title-input').select();
        } else {
            showReadPage({ url }, result);
        }
    } catch (e) {
        showStatus(e.message, 'error');
    } finally {
        button.disabled = urlField('btn-url-as-link').disabled = false;
        button.textContent = 'Continue';
    }
}

/** "Save as link" without reading the page. Only its name is needed. */
async function reviewLink() {
    const url = cleanUrl(urlField('recipe-url-input').value);
    if (!url) { showStatus('Paste a web address first.', 'error'); return; }
    const button = urlField('btn-url-as-link');
    button.disabled = urlField('btn-read-url').disabled = true;
    showStatus('Looking for the name of the page.', 'info');
    const { title } = await window.kvAPI.linkTitle(url).catch(() => ({ title: KitchenLinks.titleFromUrl(url) }));
    button.disabled = urlField('btn-read-url').disabled = false;
    urlField('add-url-status').classList.add('hidden');
    showUrlReview({ url, linkOnly: true }, title);
}

/** After saving: the panel closes, and the library goes to the new recipe. */
async function showSavedInLibrary(path) {
    urlField('recipe-url-input').value = '';
    showUrlStart();
    closeAddUrlPanel();
    openFolder(state.absoluteRootPath);
    await scanDirectory();
    showFreshRecipe(path);
}

async function saveWebRecipe() {
    const button = urlField('btn-save-url-recipe');
    if (button.disabled || !urlDraft) return;
    const { post, video, servings } = urlDraft;
    const name = urlField('recipe-title-input').value.trim();
    const problem = (text, field) => { showStatus(text, 'error'); urlField('add-url-status').scrollIntoView({ block: 'nearest' }); if (field) urlField(field).focus(); };
    if (!name) { problem('The recipe needs a name.', 'recipe-title-input'); return; }
    const recipe = { name, servings, ingredients: urlField('recipe-ingredients-input').value, steps: urlField('recipe-steps-input').value };
    if (post && !recipe.ingredients.trim() && !recipe.steps.trim()) { problem('There is no recipe yet. Fill in the ingredients or the instructions, or save the link.', 'recipe-ingredients-input'); return; }

    button.disabled = true;
    try {
        const folder = urlField('recipe-folder-select').value || state.absoluteRootPath;
        const result = post ? await window.kvAPI.saveNewFile(folder, name, '.html', KitchenPosts.recipePage(post, recipe)) : await window.kvAPI.saveWebRecipe(name, folder, video);
        if (!result.success) { problem('Not saved. ' + result.error); return; }
        await showSavedInLibrary(result.path);
    } catch (e) {
        problem('Not saved. ' + e.message);
    } finally {
        button.disabled = false;
    }
}

urlField('btn-read-url').addEventListener('click', readUrl);
urlField('btn-url-as-link').addEventListener('click', reviewLink);
urlField('btn-read-linked').addEventListener('click', readLinkedPage);
urlField('btn-save-url-recipe').addEventListener('click', saveWebRecipe);
urlField('btn-url-back').addEventListener('click', () => { showUrlStart(); urlField('add-url-status').classList.add('hidden'); urlField('recipe-url-input').select(); });
urlField('btn-find-recipe').addEventListener('click', () => {
    const name = findPostRecipe();
    if (!urlField('recipe-title-input').value.trim()) urlField('recipe-title-input').value = name;
});
urlField('recipe-url-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') readUrl(); });
urlField('recipe-title-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') (urlDraft?.linkOnly ? saveLink : saveWebRecipe)(); });
