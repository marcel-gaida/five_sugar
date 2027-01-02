/**
 * KitchenKeeper: themes and the settings window.
 */

// Theme system
var THEMES = ['light', 'dark', 'solarized'];

function applyTheme(theme) {
    if (!THEMES.includes(theme)) theme = 'light';
    document.documentElement.setAttribute('data-theme', theme);
    state.settings.theme = theme;
    document.querySelectorAll('.theme-select-control')
        .forEach(el => el.value = theme);
}

function applySettingsToUI() {
    const grid = document.getElementById('grid-container');
    if (!grid) return;

    setViewMode(state.settings.viewMode || 'grid');

    applyTheme(state.settings.theme || 'light');

    const cardSize = state.settings.cardSize || 160;
    document.documentElement.style.setProperty('--card-size', `${cardSize}px`);
    const slider = document.getElementById('card-size-slider');
    if (slider) {
        slider.value = cardSize;
        const min = parseInt(slider.min) || 100;
        const max = parseInt(slider.max) || 400;
        const pct = ((cardSize - min) / (max - min)) * 100;
        slider.style.setProperty('--slider-pct', `${pct}%`);
    }

    if (state.settings.compactGrid) {
        grid.classList.add('grid-compact');
    } else {
        grid.classList.remove('grid-compact');
    }

    const thumbToggle = document.getElementById('setting-thumbnails');
    if (thumbToggle) thumbToggle.checked = state.settings.showThumbnails;

    const extToggle = document.getElementById('setting-show-ext');
    if (extToggle) extToggle.checked = state.settings.showExtensions;

    const compactToggle = document.getElementById('setting-compact-grid');
    if (compactToggle) compactToggle.checked = state.settings.compactGrid;

    const behavior = state.settings.annotationBehavior || "only-annotated";
    document.getElementById('setting-annotations').value = behavior;

    renderHiddenList();
}

// ---- The window -------------------------------------------------------------

function initSettingsWindow() {
    const box = document.getElementById('settings-window');
    const pages = document.getElementById('settings-pages');
    document.getElementById('settings-toggle').addEventListener('click', () => {
        box.showModal();
        box.querySelector('[aria-current]').focus();
    });
    document.getElementById('btn-close-settings').addEventListener('click', () => box.close());
    let pressed = false; // a drag that starts inside and ends outside does not close it
    box.addEventListener('mousedown', (e) => { pressed = e.target === box; });
    box.addEventListener('click', (e) => { if (pressed && e.target === box) box.close(); });
    const buttons = [...box.querySelectorAll('nav button')];
    for (const button of buttons) button.addEventListener('click', () => {
        for (const b of buttons) {
            b.toggleAttribute('aria-current', false);
            document.getElementById(b.dataset.page).classList.toggle('hidden', b !== button);
        }
        button.setAttribute('aria-current', 'page');
        pages.scrollTop = 0;
    });
}

/** A button that says what it is doing, and then "Done". */
function onSettingsButton(id, busy, work, question = '') {
    const button = document.getElementById(id);
    const label = button.textContent;
    button.addEventListener('click', async () => {
        if (button.textContent !== label || (question && !confirm(question))) return;
        button.textContent = busy;
        try {
            await work();
            button.textContent = 'Done';
        } catch (e) {
            console.error(e);
            button.textContent = 'Failed';
        }
        setTimeout(() => { button.textContent = label; }, 2000);
    });
}

// ---- Hidden recipes and folders --------------------------------------------

function renderHiddenList() {
    const list = document.getElementById('hidden-list');
    list.innerHTML = '';
    for (const kind of ['hiddenFolders', 'hiddenRecipes']) {
        for (const path of state.metadata[kind]) {
            const row = document.createElement('div');
            row.className = 'hidden-row';
            row.innerHTML = `<span title="${escapeHtml(path)}">${escapeHtml(path.split(sepOf(path)).pop())}</span><button class="btn btn-secondary">Show again</button>`;
            row.querySelector('button').onclick = async () => {
                state.metadata[kind] = state.metadata[kind].filter(p => p !== path);
                await saveMetadata();
                await scanDirectory();
            };
            list.appendChild(row);
        }
    }
    document.getElementById('hidden-group').classList.toggle('hidden', !list.children.length);
}

// ---- Backups ---------------------------------------------------------------

function showBackupFolder({ path, isDefault, available }) {
    document.getElementById('backup-folder').textContent = path;
    document.getElementById('btn-backup-folder-default').classList.toggle('hidden', isDefault);
    if (!available) {
        document.getElementById('backup-folder-status').textContent =
            "This folder can't be reached right now. KitchenKeeper saves backups in the default folder and moves them here the next time it starts with this folder available.";
    }
}

/** Keep automatic backups in another folder. null goes back to the default folder. */
async function changeBackupFolder(dir) {
    const status = document.getElementById('backup-folder-status');
    const res = await window.kvAPI.setBackupFolder(dir);
    if (!res.success) {
        status.textContent = `The folder was not changed. ${res.error}`;
        return;
    }
    status.textContent = 'Backup folder saved.' + (res.moved ? ` ${res.moved} ${res.moved === 1 ? 'backup' : 'backups'} moved.` : '') +
        (res.unreachable ? ' The previous folder could not be reached, so any backups there stay where they are.' : '');
    showBackupFolder(res);
}

function showDataStatus(text, ok) {
    const status = document.getElementById('import-status');
    status.textContent = text;
    status.className = 'status-message ' + (ok ? 'success' : 'error');
}

async function exportBackup() {
    const res = await window.kvAPI.exportData();
    if (!res.canceled) showDataStatus(res.success ? 'Backup exported.' : 'The backup was not saved. ' + res.error, res.success);
}

async function importBackup(e) {
    const file = e.target.files[0];
    if (!file) return;
    const text = await file.text();
    e.target.value = ''; // so the same file can be chosen again
    if (state.viewer.activeFile) closeViewer();
    const res = await window.kvAPI.importData(text);
    if (!res.success) {
        showDataStatus('Nothing was changed. ' + res.error, false);
        return;
    }
    await loadStorage();
    renderApp();
    await scanDirectory();
    showDataStatus('Backup imported. The previous data was saved as a backup first.', true);
}

async function clearAllData() {
    if (!confirm('Delete all tags, ratings, bookmarks, notes, shopping lists, cooking dates and chosen thumbnails? Your recipe files and your cookbooks stay. KitchenKeeper saves a backup first.')) return;
    const backup = await window.kvAPI.safetyBackup('clear');
    if (!backup.success) {
        showDataStatus('Nothing was deleted, because the backup could not be saved. ' + backup.error, false);
        return;
    }
    if (state.viewer.activeFile) closeViewer();
    const { folderIcons, hiddenFolders, hiddenRecipes, cookbooks, cookbookId } = state.metadata;
    state.metadata = normalizeMetadata({ folderIcons, hiddenFolders, hiddenRecipes, cookbooks, cookbookId });
    state.settings.skipOldBackup = true; // or the next start would bring the old details back
    await saveMetadata();
    await saveSettings();
    await scanDirectory();
    showDataStatus('All details were deleted. A backup was saved first.', true);
}
