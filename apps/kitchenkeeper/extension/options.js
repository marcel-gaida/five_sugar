document.addEventListener('DOMContentLoaded', async () => {
    const btnSelectFolder = document.getElementById('btn-select-folder');
    const btnAllow = document.getElementById('btn-allow');
    const allowHint = document.getElementById('allow-hint');
    const folderNameDisplay = document.getElementById('current-folder-name');
    const successMsg = document.getElementById('success-msg');
    const recipeTab = parseInt(new URLSearchParams(location.search).get('tab'));
    const inPopup = chrome.extension.getViews({ type: 'popup' }).includes(window);
    let handle = null;

    async function show(granted) {
        const expired = !!handle && !granted;
        const online = handle && granted ? await onlineFolder(handle) : null;
        folderNameDisplay.textContent = !handle ? 'None' : online && online !== handle ? `${handle.name} > ${online.name}` : handle.name;
        if (expired) {
            const note = document.createElement('span');
            note.style.color = '#c94a47';
            note.textContent = ' (needs your OK again)';
            folderNameDisplay.append(note);
        }
        btnAllow.hidden = allowHint.hidden = !expired;
        btnSelectFolder.classList.toggle('quiet', expired);
        if (handle) btnSelectFolder.lastChild.textContent = ' Change Vault Folder';
    }

    /** The folder can be used. If a recipe is waiting in another tab, it is saved now. */
    async function ready() {
        await show(true);
        successMsg.style.display = 'flex';
        setTimeout(() => { successMsg.style.display = 'none'; }, 5000);
        if (!recipeTab) return;
        try {
            const saving = chrome.tabs.sendMessage(recipeTab, { action: 'folder_ready' });
            await chrome.tabs.update(recipeTab, { active: true });
            // This tab stays until the recipe is saved, because closing it can end the access.
            if (await saving) window.close();
        } catch (e) {
            console.error('The recipe tab is gone:', e);
        }
    }

    try {
        handle = await getDirectoryHandle() || null;
        await show(!!handle && await handle.queryPermission({ mode: 'readwrite' }) === 'granted');
    } catch (e) {
        console.error('Error loading handle on options load:', e);
    }

    btnAllow.addEventListener('click', async () => {
        // The browser shows its question only in a real tab, not in the small window of the toolbar button.
        if (inPopup) {
            chrome.tabs.create({ url: location.href });
            window.close();
            return;
        }
        try {
            if (await handle.requestPermission({ mode: 'readwrite' }) === 'granted') await ready();
        } catch (err) {
            console.error(err);
            alert('The folder can\'t be used: ' + err.message + '\nChoose it again with "Change Vault Folder".');
        }
    });

    btnSelectFolder.addEventListener('click', async () => {
        try {
            const chosen = await window.showDirectoryPicker({
                id: 'kitchenvault',
                mode: 'readwrite'
            });
            await saveDirectoryHandle(chosen);
            handle = chosen;
            await ready();
        } catch (err) {
            if (err.name !== 'AbortError') {
                console.error(err);
                alert("Failed to select folder: " + err.message);
            }
        }
    });
});
