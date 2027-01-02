/**
 * KitchenKeeper: the small window that asks for a name and saves the page.
 */
(() => {
    /** Same website: the page reads it. Other addresses: the extension reads it with your session. */
    async function getFile(url, kind) {
        const own = url.startsWith('blob:') || new URL(url).origin === location.origin;
        const here = () => KitchenKeeperFile.get(url, kind, 'same-origin').catch(() => null);
        const there = () => chrome.runtime.sendMessage({ action: 'get_file', url, kind });
        return own ? (await here() || (url.startsWith('blob:') ? null : there())) : (await there() || here());
    }

    function open(selectionText) {
        if (document.getElementById('kitchenvault-modal-container')) {
            return;
        }

        const container = document.createElement('div');
        container.id = 'kitchenvault-modal-container';
        container.style.cssText = 'position:fixed; inset:0; z-index:999999; display:flex; align-items:center; justify-content:center; font-family:-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;';

        const shadow = container.attachShadow({ mode: 'closed' });

        const style = document.createElement('style');
        style.textContent = `
            .window {
                position: fixed;
                inset: 0;
                width: 100%;
                height: 100%;
                max-width: none;
                max-height: none;
                margin: 0;
                padding: 0;
                border: none;
                background: none;
                box-sizing: border-box;
            }
            .window[open] {
                display: flex;
                align-items: center;
                justify-content: center;
            }
            .window::backdrop { background: none; }
            .overlay {
                position: absolute;
                inset: 0;
                background: rgba(0, 0, 0, 0.45);
                backdrop-filter: blur(4px);
                transition: opacity 0.2s ease;
            }
            .modal {
                position: relative;
                background: #ffffff;
                border-radius: 12px;
                box-shadow: 0 10px 25px rgba(0, 0, 0, 0.15);
                width: 380px;
                padding: 24px;
                display: flex;
                flex-direction: column;
                gap: 16px;
                animation: slideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1);
                border: 1px solid #e2ebd9;
            }
            @keyframes slideUp {
                from { transform: translateY(20px); opacity: 0; }
                to { transform: translateY(0); opacity: 1; }
            }
            .header {
                display: flex;
                align-items: center;
                gap: 8px;
                color: #2c5e43;
                font-weight: 700;
                font-size: 18px;
            }
            .logo-icon {
                font-size: 20px;
            }
            .title-label {
                font-size: 13px;
                color: #556b5c;
                font-weight: 600;
                margin-bottom: -8px;
            }
            .input-box {
                width: 100%;
                box-sizing: border-box;
                padding: 10px 12px;
                border: 1px solid #c9d6c7;
                border-radius: 6px;
                font-size: 14px;
                color: #2c3e35;
                background: #fafcfa;
                outline: none;
                transition: border-color 0.2s ease, box-shadow 0.2s ease;
            }
            .input-box:focus {
                border-color: #2c5e43;
                box-shadow: 0 0 0 3px rgba(44, 94, 67, 0.15);
            }
            .actions {
                display: flex;
                justify-content: flex-end;
                gap: 10px;
                margin-top: 4px;
            }
            .btn {
                padding: 9px 16px;
                font-size: 14px;
                font-weight: 600;
                border-radius: 6px;
                cursor: pointer;
                border: none;
                transition: all 0.2s ease;
            }
            .btn-cancel {
                background: #f1f5f0;
                color: #556b5c;
            }
            .btn-cancel:hover {
                background: #e4ece3;
            }
            .btn-save {
                background: #2c5e43;
                color: #ffffff;
            }
            .btn-save:hover {
                background: #204531;
            }
            .btn:disabled { opacity: 0.6; cursor: default; }
            .btn[hidden], .note:empty { display: none; }
            .note {
                font-size: 13px;
                line-height: 1.45;
                color: #556b5c;
                overflow-wrap: anywhere;
            }
            .note.problem { color: #c94a47; }
        `;

        const overlay = document.createElement('div');
        overlay.className = 'overlay';

        const modal = document.createElement('div');
        modal.className = 'modal';

        const header = document.createElement('div');
        header.className = 'header';
        const icon = document.createElement('img');
        icon.src = chrome.runtime.getURL('icon-48.png');
        icon.width = icon.height = 20;
        icon.alt = '';
        icon.style.cssText = 'border-radius: 4px; object-fit: contain;';
        header.append(icon, ' Send to KitchenKeeper');

        const label = document.createElement('div');
        label.className = 'title-label';
        label.textContent = 'Recipe Name';

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'input-box';
        input.placeholder = 'e.g. Tasty Lasagna';

        const prefilledValue = (selectionText || document.title || "").trim();
        input.value = prefilledValue;

        const actions = document.createElement('div');
        actions.className = 'actions';

        const btnCancel = document.createElement('button');
        btnCancel.className = 'btn btn-cancel';
        btnCancel.textContent = 'Cancel';

        const btnSave = document.createElement('button');
        btnSave.className = 'btn btn-save';
        btnSave.textContent = 'Save Recipe';

        const btnReplace = document.createElement('button');
        btnReplace.className = 'btn btn-cancel';
        btnReplace.textContent = 'Replace';
        btnReplace.hidden = true;

        const note = document.createElement('div');
        note.className = 'note';
        note.setAttribute('role', 'status');

        actions.appendChild(btnCancel);
        actions.appendChild(btnReplace);
        actions.appendChild(btnSave);

        modal.appendChild(header);
        modal.appendChild(label);
        modal.appendChild(input);
        modal.appendChild(note);
        modal.appendChild(actions);

        // A real dialog stays above the pop-ups of the page, and they can't take the keyboard.
        const box = document.createElement('dialog');
        box.className = 'window';
        box.append(overlay, modal);
        shadow.append(style, box);

        document.body.appendChild(container);
        box.showModal();
        box.addEventListener('close', cleanup);

        setTimeout(() => {
            input.focus();
            input.select();
        }, 50);

        let copy = null;
        let askedFor = '';
        let waitsForFolder = false;
        let choice = null; // "Save as New" or "Replace", when the browser asks for the folder in between
        let closeSetup = null;

        /** The tab with the folder may close now. Until then it keeps the access of the browser. */
        function finished() {
            closeSetup?.(true);
            closeSetup = null;
        }

        function cleanup() {
            finished();
            chrome.runtime?.onMessage?.removeListener(folderReady);
            container.remove();
        }

        /** The folder was allowed in the other tab: save without another click. */
        function folderReady(message, sender, sendResponse) {
            if (message.action !== 'folder_ready' || !waitsForFolder) return;
            waitsForFolder = false;
            closeSetup = sendResponse;
            submit(false, choice && choice.title === input.value.trim() ? choice.mode : '');
            return true;
        }
        chrome.runtime.onMessage.addListener(folderReady);

        function say(text, problem) {
            note.textContent = text;
            note.classList.toggle('problem', !!problem);
        }

        function waiting(on, label) {
            btnSave.disabled = btnReplace.disabled = input.disabled = on;
            btnSave.textContent = label;
        }

        function ready() {
            askedFor = '';
            btnReplace.hidden = true;
            waiting(false, 'Save Recipe');
            input.focus();
        }

        async function submit(replace, chosen) {
            const title = input.value.trim();
            if (!title) {
                input.style.borderColor = '#c94a47';
                input.focus();
                return;
            }
            const mode = chosen ? chosen : askedFor ? (replace ? 'replace' : 'new') : 'ask';
            say('');
            waitsForFolder = false;
            try {
                if (!copy) {
                    waiting(true, 'Collecting...');
                    copy = await KitchenKeeperClean.cleanPage({ getFile });
                }
                waiting(true, 'Saving...');
                // The browser can't pass on more than 64 MB at once.
                if (new Blob([copy.html]).size > 62 * 1024 * 1024) throw new Error('The page is too large to save. Its pictures are over 60 MB.');
                const res = await chrome.runtime.sendMessage({ action: 'save_recipe_details', title, html: copy.html, mode });
                if (res && res.success) {
                    askedFor = '';
                    btnReplace.hidden = true;
                    btnSave.textContent = 'Saved';
                    const lost = [
                        copy.missing && (copy.missing === 1 ? '1 picture' : copy.missing + ' pictures'),
                        copy.missingStyles && 'part of the layout'
                    ].filter(Boolean).join(' and ');
                    if (!lost && !res.note) { setTimeout(cleanup, 1200); return; }
                    say([lost && `Saved, but ${lost} could not be saved.`, res.note].filter(Boolean).join(' '), true);
                    btnCancel.textContent = 'Close';
                    return;
                }
                const error = res ? res.error : 'The browser gave no answer.';
                if (error === 'EXISTS') {
                    askedFor = title;
                    say(`"${res.name}" is already in your folder.`);
                    btnReplace.hidden = false;
                    waiting(false, 'Save as New');
                    btnSave.focus();
                    return;
                }
                ready();
                if (error === 'NO_DEFAULT_FOLDER' || error === 'PERMISSION_EXPIRED') {
                    say(error === 'PERMISSION_EXPIRED'
                        ? 'Your browser asks again for access to your recipe folder. Click "Allow Access" in the tab that opens now, and the recipe is saved.'
                        : 'Choose your recipe folder in the tab that opens now, and the recipe is saved.', true);
                    waitsForFolder = true;
                    choice = mode === 'ask' ? null : { title, mode };
                    chrome.runtime.sendMessage({ action: 'open_options' });
                    return;
                }
                throw new Error(error);
            } catch (e) {
                console.error(e);
                ready();
                say('Not saved. ' + (chrome.runtime?.id ? e.message : 'The extension was updated. Close this and right-click again.'), true);
            } finally {
                if (!askedFor) finished(); // not while "already in your folder" waits for an answer
            }
        }

        // Another name needs another check.
        input.addEventListener('input', () => { if (askedFor) { ready(); say(''); } });
        btnReplace.addEventListener('click', () => submit(true));
        btnCancel.addEventListener('click', cleanup);
        overlay.addEventListener('click', cleanup);
        btnSave.addEventListener('click', () => submit());

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                submit();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                cleanup();
            }
        });
    }

    globalThis.KitchenKeeperDialog = { open };
})();
