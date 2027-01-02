/**
 * KitchenKeeper: saving in Firefox. Firefox lets an extension write only into the download folder,
 * so the recipe goes to "KitchenKeeper" in there. The app moves it into the recipe folder (see inbox.js).
 */
(() => {
    /** The same names the app gives its files. */
    function fileStem(title) {
        const stem = String(title || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+/, '').slice(0, 120).replace(/[. ]+$/, '');
        return !stem || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(stem) ? 'Recipe' : stem;
    }

    /** Resolves when the file is complete. */
    function finished(id) {
        return new Promise((resolve, reject) => {
            const look = async () => {
                const [item] = await chrome.downloads.search({ id });
                if (item && item.state === 'in_progress') return;
                chrome.downloads.onChanged.removeListener(changed);
                if (item && item.state === 'complete') resolve(item);
                else reject(new Error('Firefox stopped the download.'));
            };
            const changed = (change) => { if (change.id === id) look().catch(reject); };
            chrome.downloads.onChanged.addListener(changed);
            look().catch(reject);
        });
    }

    globalThis.KitchenKeeperSave = async ({ title, html }) => {
        const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
        try {
            const id = await chrome.downloads.download({ url, filename: `KitchenKeeper/${fileStem(title)}.html`, saveAs: false, conflictAction: 'uniquify' });
            const { filename } = await finished(id);
            // With another download folder in the settings of Firefox, the app may not find the recipe.
            const found = /[\\/](?:Downloads|T\u00e9l\u00e9chargements|Descargas)[\\/]KitchenKeeper[\\/][^\\/]+$/i.test(filename);
            return { success: true, note: found ? '' : `Saved as ${filename}. If it does not appear in KitchenKeeper, move this file into your recipe folder.` };
        } finally { URL.revokeObjectURL(url); }
    };
})();
