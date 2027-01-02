/**
 * KitchenKeeper: renaming recipes and folders, and moving or deleting several recipes at once.
 */

/** Carry everything stored for a recipe over to its new path. */
function moveDetails(oldPath, newPath) {
    if (oldPath === newPath) return;
    for (const kind of PATH_MAPS) {
        const map = state.metadata[kind];
        // Whatever is stored at the new path belongs to a file that is no longer there.
        if (map[oldPath] === undefined) delete map[newPath];
        else map[newPath] = map[oldPath];
        delete map[oldPath];
    }
    state.metadata.hiddenRecipes = state.metadata.hiddenRecipes.map(p => p === oldPath ? newPath : p);
    for (const recipe of state.metadata.cookbooks.flatMap(b => b.recipes)) if (recipe.path === oldPath) recipe.path = newPath;
    if (state.selection.delete(oldPath)) state.selection.add(newPath);
    const open = state.viewer.activeFile;
    if (open?.path === oldPath) {
        open.path = newPath;
        open.name = newPath.split(sepOf(newPath)).pop();
        open.parentPath = newPath.slice(0, newPath.lastIndexOf(sepOf(newPath)));
    }
}

/** The same for a renamed folder: its recipes, its subfolders, and their icons. */
function moveFolderDetails(oldDir, newDir) {
    const inside = (path, dir) => path === dir || path.startsWith(dir + sepOf(dir));
    const moved = (path) => path && inside(path, oldDir) ? newDir + path.slice(oldDir.length) : path;
    const data = state.metadata;
    const recipes = new Set([...PATH_MAPS.flatMap(kind => Object.keys(data[kind])), ...data.hiddenRecipes, ...data.cookbooks.flatMap(b => b.recipes.map(r => r.path)), ...state.selection]);
    if (state.viewer.activeFile) recipes.add(state.viewer.activeFile.path);
    if (oldDir.toLowerCase() !== newDir.toLowerCase()) {
        for (const kind of PATH_MAPS) for (const path of Object.keys(data[kind])) if (inside(path, newDir)) delete data[kind][path];
    }
    for (const path of recipes) if (inside(path, oldDir)) moveDetails(path, moved(path));
    data.folderIcons = Object.fromEntries(Object.entries(data.folderIcons).filter(([dir]) => !inside(dir, newDir) || inside(dir, oldDir)).map(([dir, icon]) => [moved(dir), icon]));
    data.hiddenFolders = data.hiddenFolders.map(moved);
    state.currentPath = moved(state.currentPath);
    state.settings.defaultWebRecipePath = moved(state.settings.defaultWebRecipePath);
}

/** Move recipes to another folder, with all their details. Returns false if nothing was moved. */
async function moveRecipes(paths, targetDir) {
    const res = await window.kvAPI.moveFiles(paths, targetDir);
    if (!res.success) {
        alert('The recipes could not be moved. ' + res.error);
        return false;
    }
    res.newPaths.forEach(p => moveDetails(p.oldPath, p.newPath));
    await saveMetadata();
    await scanDirectory();
    const problems = [];
    if (res.skipped.length) problems.push('Not moved, because the folder already has a file with this name:\n' + res.skipped.join('\n'));
    if (res.failed.length) problems.push('Could not be moved:\n' + res.failed.join('\n'));
    if (problems.length) alert(problems.join('\n\n'));
    return !problems.length || res.newPaths.length > 0;
}

// ---- Rename ----------------------------------------------------------------

let renameTarget = null; // { path, name, isFolder }

function openRename(target) {
    renameTarget = target;
    document.getElementById('rename-title').textContent = target.isFolder ? 'Rename Folder' : 'Rename Recipe';
    document.getElementById('modal-rename').classList.remove('hidden');
    const input = document.getElementById('rename-input');
    input.value = target.isFolder ? target.name : target.name.replace(/\.[^.]+$/, '');
    input.focus();
    input.select();
}

async function confirmRename() {
    const name = document.getElementById('rename-input').value;
    if (!renameTarget || !name.trim()) return;
    const { path, isFolder } = renameTarget;
    const res = isFolder ? await window.kvAPI.renameFolder(path, name) : await window.kvAPI.renameFile(path, name);
    if (!res.success) {
        alert(res.error);
        return;
    }
    document.getElementById('modal-rename').classList.add('hidden');
    renameTarget = null;
    if (isFolder) {
        moveFolderDetails(path, res.newPath);
        await saveSettings();
    } else {
        moveDetails(path, res.newPath);
    }
    await saveMetadata();
    if (state.viewer.activeFile) renderViewerHeader();
    await scanDirectory();
}

// Hook up Bulk Action buttons
const btnBulkMove = document.getElementById('btn-bulk-move');
const btnBulkDelete = document.getElementById('btn-bulk-delete');
const btnBulkClear = document.getElementById('btn-bulk-clear');

if (btnBulkClear) btnBulkClear.addEventListener('click', () => {
        state.selection.clear();
        renderGrid();
      });

if (btnBulkDelete) btnBulkDelete.addEventListener('click', async () => {
        if (state.selection.size === 0) return;
        const confirmDelete = confirm(`Move ${state.selection.size === 1 ? '1 recipe' : state.selection.size + ' recipes'} to the ${TRASH}?`);
        if (!confirmDelete) return;

        const filesToDelete = Array.from(state.selection);
        const res = await window.kvAPI.deleteFiles(filesToDelete);

        res.deleted.forEach(p => state.selection.delete(p));
        await scanDirectory();
        if (!res.success) alert('Not everything could be deleted. ' + res.error);
    });

if (btnBulkMove) btnBulkMove.addEventListener('click', () => {
        if (state.selection.size === 0) return;
        document.getElementById('modal-bulk-move').classList.remove('hidden');
    });

const btnCancelMove = document.getElementById('btn-cancel-bulk-move');

if (btnCancelMove) btnCancelMove.addEventListener('click', () => {
        document.getElementById('modal-bulk-move').classList.add('hidden');
    });

const btnConfirmMove = document.getElementById('btn-confirm-bulk-move');

if (btnConfirmMove) btnConfirmMove.addEventListener('click', async () => {
        const targetDir = document.getElementById('bulk-move-folder-select').value;
        if (!targetDir) {
            alert("Please select a target folder.");
            return;
        }

        const filesToMove = Array.from(state.selection);
        if (await moveRecipes(filesToMove, targetDir)) {
            state.selection.clear();
            document.getElementById('modal-bulk-move').classList.add('hidden');
            renderGrid();
        }
});
