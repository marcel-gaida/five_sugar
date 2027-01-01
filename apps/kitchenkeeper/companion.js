/**
 * KitchenKeeper: setting up the browser extension.
 */

document.addEventListener('DOMContentLoaded', () => {
    // COMPANION SETUP MODAL LOGIC
    const elBtnInstallNative = document.getElementById('btn-install-native');
    const elBtnOpenExtFolder = document.getElementById('btn-open-ext-folder');
    const elCompanionInstallModal = document.getElementById('companion-install-modal');
    const elBtnCloseCompanionModal = document.getElementById('btn-close-companion-modal');


    if (elBtnInstallNative) {
        elBtnInstallNative.addEventListener('click', async () => {
            elBtnInstallNative.textContent = "Setting up...";
            const success = await window.kvAPI.setupExtension();
            if (success) {
                elBtnInstallNative.textContent = "Set Up Browser Companion";

                document.getElementById('settings-window').close(); // it would cover the steps
                if (elCompanionInstallModal) {
                    elCompanionInstallModal.classList.remove('hidden');
                }
            } else {
                elBtnInstallNative.textContent = "Setup Failed";
                setTimeout(() => elBtnInstallNative.textContent = "Set Up Browser Companion", 2000);
            }
        });
    }

    if (elBtnCloseCompanionModal) {
        elBtnCloseCompanionModal.addEventListener('click', () => {
            elCompanionInstallModal.classList.add('hidden');
        });
    }

    if (elBtnOpenExtFolder) {
        elBtnOpenExtFolder.addEventListener('click', () => {
            window.kvAPI.openExtensionFolder();
        });
    }

    // An app can't open these pages of a browser, so a click copies the address.
    for (const link of document.querySelectorAll('.copy-address')) {
        const address = link.textContent;
        link.addEventListener('click', async (e) => {
            e.preventDefault();
            await navigator.clipboard.writeText(address);
            link.textContent = 'Copied to clipboard';
            setTimeout(() => { link.textContent = address; }, 1500);
        });
    }
});
