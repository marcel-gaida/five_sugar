/**
 * KitchenKeeper: making the small pictures for the grid, one after another.
 */

var thumbnailQueue = [];
var isProcessingThumbnails = false;
var indexingCancelled = false;
var totalThumbsToProcess = 0;
var processedThumbsCount = 0;

/** Put a thumbnail on its card. One that was chosen by hand always wins. */
function showThumb(path, src) {
    const safePath = path.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const img = document.querySelector(`.card-thumb[data-path="${safePath}"]`);
    if (img) img.src = state.metadata.customThumbnails[path] || src;
}

function setupLazyThumbnails(files) {
    if (!state.settings.showThumbnails) return;
    checkUncachedAndQueue(files);
}

async function checkUncachedAndQueue(files) {
    const db = await openDB();
    const tx = db.transaction('thumbnails', 'readonly');
    const store = tx.objectStore('thumbnails');

    let uncached = [];
    for (let f of files) {
        const req = store.get(f.path);
        const res = await new Promise(r => req.onsuccess = () => r(req.result));
        if (!res) uncached.push(f.path);
        else {
            // Apply cached thumbnail to grid if already present
            showThumb(f.path, res);
        }
    }

    if (uncached.length > 0) {
        thumbnailQueue = uncached;
        totalThumbsToProcess = uncached.length;
        processedThumbsCount = 0;

        document.getElementById('indexing-banner').classList.remove('hidden');
        document.getElementById('indexing-banner-text').textContent = `Indexing thumbnails... 0 / ${totalThumbsToProcess}`;
        document.getElementById('indexing-progress-fill').style.width = '0%';
        document.getElementById('btn-indexing-stop').classList.remove('hidden');
        document.getElementById('btn-indexing-resume').classList.add('hidden');
        document.getElementById('btn-indexing-dismiss').classList.add('hidden');

        if (!isProcessingThumbnails) {
            processQueue();
        }
    } else {
        document.getElementById('indexing-banner').classList.add('hidden');
    }
}

function updateProgressUI() {
    const p = Math.round((processedThumbsCount / Math.max(1, totalThumbsToProcess)) * 100) || 0;
    document.getElementById('indexing-progress-fill').style.width = p + '%';

    if (indexingCancelled) {
        document.getElementById('indexing-banner-text').textContent = `Indexing paused at ${processedThumbsCount} / ${totalThumbsToProcess}`;
    } else {
        document.getElementById('indexing-banner-text').textContent = `Indexing thumbnails... ${processedThumbsCount} / ${totalThumbsToProcess}`;
        if (processedThumbsCount >= totalThumbsToProcess) {
             document.getElementById('indexing-banner-text').textContent = `Indexing complete!`;
             setTimeout(() => {
                 document.getElementById('indexing-banner').classList.add('hidden');
             }, 2000);
        }
    }
}

async function processQueue() {
    if (isProcessingThumbnails) return;
    isProcessingThumbnails = true;
    indexingCancelled = false;

    while (thumbnailQueue.length > 0) {
        if (indexingCancelled) {
            isProcessingThumbnails = false;
            updateProgressUI();
            document.getElementById('btn-indexing-stop').classList.add('hidden');
            document.getElementById('btn-indexing-resume').classList.remove('hidden');
            document.getElementById('btn-indexing-dismiss').classList.remove('hidden');
            return;
        }

        const path = thumbnailQueue.shift();

        await generateAndCacheThumb(path);

        processedThumbsCount++;
        updateProgressUI();

        // Yield to UI thread after EVERY single file
        await new Promise(r => setTimeout(r, 0));
    }

    isProcessingThumbnails = false;
}

const linksAsked = new Set();
/** The preview picture from the website. Asked for once while the app is open. */
async function linkPictureOnce({ url }) {
    if (linksAsked.has(url)) return null;
    linksAsked.add(url);
    return window.kvAPI.linkPicture(url);
}

async function generateAndCacheThumb(path) {
    try {
        const cached = await getCachedThumb(path);
        if (cached) {
            showThumb(path, cached);
            return cached;
        }

        const fileObj = state.files.find(f => f.path === path);
        if (!fileObj) return null;

        const buffer = isLink(fileObj) ? await linkPictureOnce(fileObj) : await window.kvAPI.readFileBuffer(fileObj.path);
        if (!buffer) return null;

        let validBuffer;
        if (buffer instanceof Uint8Array) {
            validBuffer = buffer;
        } else if (buffer && buffer.type === 'Buffer' && Array.isArray(buffer.data)) {
            validBuffer = new Uint8Array(buffer.data);
        } else {
            validBuffer = new Uint8Array(buffer);
        }

        let mimeType = '';
        if (fileObj.type === 'pdf') mimeType = 'application/pdf';
        else if (fileObj.type === 'html') mimeType = 'text/html';
        const file = new Blob([validBuffer], { type: mimeType });
        const canvas = document.createElement('canvas');
        canvas.getContext('2d', { willReadFrequently: true }); // drawn without the graphics card, because some drivers give back a black picture

        if (fileObj.type === 'image' || isLink(fileObj)) {
            const img = new Image();
            img.src = URL.createObjectURL(file);
            await new Promise((resolve, reject) => {
                img.onload = resolve;
                img.onerror = reject;
            });
            const maxW = 200;
            const scale = Math.min(1, maxW / img.width);
            canvas.width = img.width * scale;
            canvas.height = img.height * scale;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            URL.revokeObjectURL(img.src);
        } else if (fileObj.type === 'pdf') {
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await openPdf(new Uint8Array(arrayBuffer));
            const page = await pdf.getPage(1);

            // Pages of e-books are small, so they are drawn larger.
            const viewport = page.getViewport({ scale: fileObj.doc ? 245 / page.getViewport({ scale: 1 }).width : 0.4 });
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            const renderContext = {
                canvasContext: canvas.getContext('2d'),
                viewport: viewport
            };
            await page.render(renderContext).promise;
            closePdfFile(pdf);
        } else if (fileObj.type === 'html') {
            // Web Recipe HTML thumbnail extraction
            const arrayBuffer = await file.arrayBuffer();
            const decoder = new TextDecoder('utf-8');
            const htmlText = decoder.decode(arrayBuffer);

            const parser = new DOMParser();
            const doc = parser.parseFromString(htmlText, 'text/html');

            const img = new Image();
            let found = false;
            for (const url of pageThumbnails(doc)) {
                try {
                    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
                    if (!res.ok) continue;
                    img.src = URL.createObjectURL(await res.blob());
                    await img.decode();
                    found = true;
                    break;
                } catch (e) {
                    // Offline or gone. The next one may be in the file itself.
                    URL.revokeObjectURL(img.src);
                }
            }
            if (!found) return null; // The placeholder stays

            const cover = KitchenOwnRecipe.readPage(doc)?.cover;
            if (cover?.kind === 'drawn') {
                KitchenCovers.drawForCard(canvas, img, cover.look);
            } else {
                const scale = Math.min(1, 200 / img.width);
                canvas.width = img.width * scale;
                canvas.height = img.height * scale;
                canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            }
            URL.revokeObjectURL(img.src);
        } else {
            return null;
        }

        const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
        await cacheThumb(path, dataUrl);

        showThumb(path, dataUrl);

        return dataUrl;
    } catch (e) {
        console.error("Error generating thumbnail for", path, e);
        return null;
    }
}
