// Firefox loads the files from its manifest instead.
if (typeof importScripts === 'function') importScripts('get-file.js');

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "send-to-kitchenkeeper",
    title: "Send to KitchenKeeper",
    contexts: ["page", "selection", "image", "link"]
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== "send-to-kitchenkeeper") return;
  const target = { tabId: tab.id };
  try {
    // Loaded only now, so pages opened before an update work without a refresh.
    await chrome.scripting.executeScript({ target, files: ['get-file.js', 'clean-page.js', 'content.js'] });
    await chrome.scripting.executeScript({ target, func: text => KitchenKeeperDialog.open(text), args: [info.selectionText || ''] });
    chrome.action.setBadgeText({ tabId: tab.id, text: '' });
  } catch (e) {
    // Browser pages, the extension store and PDF files don't allow it.
    console.error('This page can\'t be saved:', e);
    chrome.action.setBadgeText({ tabId: tab.id, text: '!' });
    chrome.action.setTitle({ tabId: tab.id, title: 'KitchenKeeper: the browser does not allow saving this page' });
  }
});

let creatingOffscreen;

async function setupOffscreenDocument(path) {
    const existing = await chrome.runtime.getContexts({
        contextTypes: ['OFFSCREEN_DOCUMENT'],
        documentUrls: [chrome.runtime.getURL(path)]
    });
    if (existing.length > 0) return;
    if (!creatingOffscreen) {
        creatingOffscreen = chrome.offscreen.createDocument({
            url: path,
            reasons: ['LOCAL_STORAGE'], // LOCAL_STORAGE fits for IndexedDB and FileSystemAccess
            justification: 'Write files via File System Access API using IndexedDB handle'
        }).finally(() => { creatingOffscreen = null; });
    }
    await creatingOffscreen;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'open_options') {
        // The page remembers the recipe tab, so saving goes on there once the folder is ready.
        chrome.tabs.create({ url: chrome.runtime.getURL('options.html') + (sender.tab ? '?tab=' + sender.tab.id : '') });
        return;
    }

    // Pictures, styles and fonts from other web addresses. The page itself may not read those.
    if (message.action === 'get_file') {
        KitchenKeeperFile.get(message.url, message.kind, 'include').then(sendResponse, () => sendResponse(null));
        return true;
    }

    if (message.action === 'save_recipe_details') {
        (async () => {
            try {
                if (globalThis.KitchenKeeperSave) { sendResponse(await KitchenKeeperSave(message)); return; } // Firefox
                await setupOffscreenDocument('offscreen.html');
                sendResponse(await chrome.runtime.sendMessage({
                    type: 'save-recipe',
                    target: 'offscreen',
                    payload: { title: message.title, html: message.html, mode: message.mode }
                }));
            } catch (err) {
                console.error("Saving failed:", err);
                sendResponse({ success: false, error: err.message });
            }
        })();
        return true; // Keep channel open for async response
    }
});
