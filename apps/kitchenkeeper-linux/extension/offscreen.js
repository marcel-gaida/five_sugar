chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.target === 'offscreen' && message.type === 'save-recipe') {
        saveRecipe(message.payload).then(res => sendResponse(res));
        return true; // Keep message channel open for async
    }
});

// While it is kept here, access given with "Allow this time" lasts until the browser closes.
let folder = null;

/** The same names the app gives its files. */
function fileStem(title) {
    const stem = String(title || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+/, '').slice(0, 120).replace(/[. ]+$/, '');
    return !stem || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(stem) ? 'Recipe' : stem;
}

async function exists(dir, name) {
    try {
        await dir.getFileHandle(name);
        return true;
    } catch (e) {
        if (e.name === 'NotFoundError') return false;
        if (e.name === 'TypeMismatchError') return true;
        throw e;
    }
}

/**
 * @param {object} payload  title, html and mode: 'ask' stops if the recipe is there, 'replace' or 'new'.
 */
async function saveRecipe({ title, html, mode }) {
    try {
        folder = await getDirectoryHandle();
        if (!folder) return { success: false, error: 'NO_DEFAULT_FOLDER' };

        // Check permissions (no prompts allowed in offscreen)
        if ((await folder.queryPermission({ mode: 'readwrite' })) !== 'granted') {
            return { success: false, error: 'PERMISSION_EXPIRED' };
        }

        const dir = await onlineFolder(folder);
        const stem = fileStem(title);
        // Older versions wrote "Apple_Pie.html" for "Apple Pie".
        const older = String(title).replace(/[\/\\?%*:|"<>. ]/g, '_') + '.html';
        let name = stem + '.html';
        const found = await exists(dir, name) ? name : (await exists(dir, older) ? older : null);
        if (found && mode !== 'new' && mode !== 'replace') return { success: false, error: 'EXISTS', name: found };
        if (found && mode === 'replace') name = found;
        if (found && mode === 'new') for (let i = 2; await exists(dir, name); i++) name = `${stem} (${i}).html`;

        // The browser writes to a second file first, so a failed save keeps the old recipe.
        const file = await dir.getFileHandle(name, { create: true });
        const writable = await file.createWritable();
        try {
            await writable.write(html);
            await writable.close();
        } catch (e) {
            await writable.abort().catch(() => {});
            if (!found || mode === 'new') await dir.removeEntry(name).catch(() => {});
            throw e;
        }
        return { success: true, name };
    } catch (e) {
        console.error("Offscreen write error:", e);
        return { success: false, error: e.message };
    }
}
