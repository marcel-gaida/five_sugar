/**
 * KitchenKeeper: the open recipe: PDF, picture or saved web page.
 */

function setZoom(delta) {
    if (zoomLayout(delta)) return;
    const place = readScroll();
    if (delta === 0) {
        state.viewer.zoom = 0.75;
    } else {
        state.viewer.zoom = Math.max(0.25, Math.min(4, state.viewer.zoom + delta));
    }

    if (state.viewer.activeFile && state.viewer.activeFile.type === 'pdf') {
        renderPdfPage();
    } else if (isLink(state.viewer.activeFile)) {
        zoomLink();
    } else if (state.viewer.activeFile && state.viewer.activeFile.type === 'html') {
        const iframe = document.getElementById('html-view');
        if (iframe && iframe.contentDocument && iframe.contentDocument.body) {
            try { fitSavedPage(); } catch(e) {}
        }
    } else {
        sizePicture();
        setScroll(place);
    }
    placeMoved();

    const resetBtn = document.getElementById('btn-zoom-reset');
    if (resetBtn) resetBtn.textContent = Math.round(state.viewer.zoom * 100) + '%';
}

/** Fit an open picture to the panel, at the chosen zoom. */
function sizePicture() {
    const panelWidth = document.getElementById('viewer-canvas-container').clientWidth - 32;
    document.getElementById('image-view').style.width = (panelWidth * state.viewer.zoom) + 'px';
}

const PREPARE_PROBLEMS = {
    protected: 'This e-book is copy-protected, so only the app or reader it was bought for can open it.',
    password: 'This document needs a password, so it can\u2019t be opened here.',
    damaged: 'This file is damaged or not a real document of this kind, so it can\u2019t be opened.'
};

/** A message in place of the page. An empty text removes it. */
function showViewerMessage(text) {
    const box = document.getElementById('viewer-loading');
    box.textContent = text;
    box.classList.toggle('hidden', !text);
}

window.kvAPI.onPrepareProgress((path, done, total) => {
    const box = document.getElementById('viewer-loading');
    if (state.viewer.activeFile?.path !== path || box.classList.contains('hidden') || !(total > 1)) return;
    showViewerMessage(`Getting this e-book ready, part ${done} of ${total}. This is only needed the first time.`);
});

/** Turn a Word document or an e-book into pages. Quick when that was done before. */
async function prepareDocument(fileObj, isCurrent) {
    const slow = setTimeout(() => {
        if (isCurrent()) showViewerMessage(`Getting this ${fileObj.doc === 'epub' ? 'e-book' : 'document'} ready. This is only needed the first time.`);
    }, 300);
    const result = await window.kvAPI.prepareFile(fileObj.path);
    clearTimeout(slow);
    if (!result.success) throw Object.assign(new Error('Preparing failed'), { shown: PREPARE_PROBLEMS[result.reason] });
}

function closePdf() {
    if (state.viewer.renderTask) {
        try { state.viewer.renderTask.cancel(); } catch (err) {}
        state.viewer.renderTask = null;
    }
    if (state.viewer.pdfDoc) {
        closePdfFile(state.viewer.pdfDoc);
        state.viewer.pdfDoc = null;
    }
}

/** Without startPage, the recipe opens where it was left. */
async function openViewer(fileObj, startPage) {
    endPlace();
    const isCurrent = () => state.viewer.activeFile === fileObj;
    closePdf();
    showContents(false);
    stopThumbPicker();
    closeNote();
    setNoteMode(false);
    closeLinkPage();
    endPlayer();
    state.viewer.activeFile = fileObj;
    showEditRecipe(null);
    layoutPassed = '';
    document.getElementById('btn-add-note').classList.toggle('hidden', isLink(fileObj));
    const firstPage = beginPlace(fileObj, startPage);
    showCookingPanel(false);

    if (typeof resetConverterPanel === 'function') {
        resetConverterPanel();
    }
    if (typeof resetAltitudePanel === 'function') {
        resetAltitudePanel();
    }

    const sourceBanner = document.getElementById('source-banner');
    if (sourceBanner) {
        sourceBanner.classList.add('hidden');
        sourceBanner.innerHTML = '';
    }

    renderViewerHeader();
    renderViewerTags();
    renderBookmarks();

    document.getElementById('pdf-controls').classList.add('hidden');
    showContentsControls();
    showViewerMessage('');
    document.getElementById('pdf-canvas').classList.add('hidden');
    document.getElementById('image-view').classList.add('hidden');
    document.getElementById('html-view').classList.add('hidden');

    const overlay = document.getElementById('panel-overlay');
    if (overlay) { overlay.classList.remove('hidden'); overlay.classList.add('visible'); }
    document.getElementById('viewer-panel').classList.add('open');

    if (isLink(fileObj)) {
        openLinkPage(fileObj);
        renderAnnotationPanel();
        updateAnnotationsPanelVisibility();
        readForSuggestions();
        renderNotes();
        return;
    }

    try {
        if (fileObj.doc) await prepareDocument(fileObj, isCurrent);
        if (!isCurrent()) return;
        const buffer = await window.kvAPI.readFileBuffer(fileObj.path);
        if (!isCurrent()) return;
        if (!buffer) throw new Error("Could not read file from OS");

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

        if (fileObj.type === 'pdf') {
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await openPdf(new Uint8Array(arrayBuffer));
            if (!isCurrent()) { closePdfFile(pdf); return; }
            state.viewer.pdfDoc = pdf;
            showViewerMessage('');
            document.getElementById('pdf-controls').classList.toggle('hidden', pdf.numPages < 2);
            document.getElementById('page-count').textContent = state.viewer.pdfDoc.numPages;
            state.viewer.pageNum = Math.min(Math.max(1, firstPage), pdf.numPages);
            document.getElementById('page-num-input').max = state.viewer.pdfDoc.numPages;
            document.getElementById('viewer-canvas-container').scrollTop = 0;
            await renderPdfPage();
            if (!isCurrent()) return;
            placeIsShown();
            openContents();
        } else if (fileObj.type === 'html') {
            const iframe = document.getElementById('html-view');

            iframe.onload = () => {
                try { prepareSavedPage(iframe); } catch (e) { console.error('Preparing the saved page failed:', e); }
                if (!isCurrent()) return;
                placeIsShown();
                showEditRecipe(iframe.contentDocument);
                renderLayoutSwitch();
                startWebNotes(iframe);
                readForSuggestions();
            };

            const text = await file.text();
            if (state.viewer.activeFile !== fileObj) return;
            if (iframe.src.startsWith('blob:')) URL.revokeObjectURL(iframe.src);
            iframe.src = URL.createObjectURL(file);
            iframe.classList.remove('hidden');
            showSource(readSource(text));
        } else {
            const img = document.getElementById('image-view');
            img.onload = () => { if (isCurrent()) { placeIsShown(); renderNotes(); } };
            img.src = URL.createObjectURL(file);
            img.classList.remove('hidden');
            sizePicture();
        }
    } catch (e) {
        if (!isCurrent()) return;
        console.error("Error rendering file in viewer", e);
        showViewerMessage(e.shown || 'This file can\u2019t be opened. It may be damaged, or it was moved.');
    }

    renderAnnotationPanel();
    updateAnnotationsPanelVisibility();

    renderNotes();
    if (state.viewer.pdfDoc) readForSuggestions();
}

function renderViewerHeader() {
    const f = state.viewer.activeFile;
    if(!f) return;
    const title = document.getElementById('viewer-title');
    title.textContent = title.title = shownName(f);
    document.getElementById('viewer-type').textContent = fileTypeLabel(f);

    const rating = state.metadata.ratings[f.path] || 0;
    drawStars(document.getElementById('viewer-rating'), f.path, rating);
    renderCookbookButtons();
}

function closeViewer() {
    endPlace();
    stopCooking();
    document.getElementById('print-view').classList.add('hidden');
    showCookingPanel(false);
    closeShoppingList();
    closeNote();
    setNoteMode(false);
    closeLinkPage();
    endPlayer();
    const overlay = document.getElementById('panel-overlay');
    if (overlay) { overlay.classList.remove('visible'); overlay.classList.add('hidden'); }
    document.getElementById('viewer-panel').classList.remove('open');
    document.getElementById('annotations-panel').classList.remove('open');

    const sourceBanner = document.getElementById('source-banner');
    if (sourceBanner) {
        sourceBanner.classList.add('hidden');
        sourceBanner.innerHTML = '';
    }
    if (typeof resetConverterPanel === 'function') {
        resetConverterPanel();
    }
    if (typeof resetAltitudePanel === 'function') {
        resetAltitudePanel();
    }
    state.viewer.activeFile = null;
    renderLayoutSwitch();
    stopThumbPicker();
    closePdf();
    showContents(false);
    showViewerMessage('');
    const iframe = document.getElementById('html-view');
    if (iframe) {
        if (iframe.src.startsWith('blob:')) URL.revokeObjectURL(iframe.src);
        iframe.onload = null;
        iframe.src = 'about:blank';
    }

    renderContinue();
}

/** Go to a page of the open PDF, e-book or document, and start at its top. */
function goToPage(number) {
    const pages = state.viewer.pdfDoc?.numPages;
    if (!pages || !Number.isInteger(number)) return;
    const page = Math.min(Math.max(1, number), pages);
    closeNote();
    if (page !== state.viewer.pageNum) document.getElementById('viewer-canvas-container').scrollTop = 0;
    state.viewer.pageNum = page;
    renderPdfPage();
}

function updatePager() {
    const page = state.viewer.pageNum;
    document.getElementById('page-num-input').value = page;
    document.getElementById('btn-prev-page').disabled = page <= 1;
    document.getElementById('btn-next-page').disabled = page >= state.viewer.pdfDoc.numPages;
    markCurrentEntry();
    renderCookbookButtons();
    placeMoved();
}

async function renderPdfPage() {
    const pdf = state.viewer.pdfDoc;
    if (!pdf) return;
    const number = state.viewer.pageNum;
    updatePager();
    const page = await pdf.getPage(number);
    if (state.viewer.pdfDoc !== pdf || state.viewer.pageNum !== number) return; // turned on meanwhile

    if (state.viewer.renderTask) {
        try {
            state.viewer.renderTask.cancel();
        } catch (err) {
            // Ignore if task was already finished
        }
        state.viewer.renderTask = null;
    }

    const canvas = document.getElementById('pdf-canvas');
    const ctx = canvas.getContext('2d');

    const panelWidth = document.getElementById('viewer-canvas-container').clientWidth - 32;
    const unscaledViewport = page.getViewport({ scale: 1.0 });
    const scale = (panelWidth / unscaledViewport.width) * state.viewer.zoom;
    const viewport = page.getViewport({ scale: scale });

    // The same page at another size stays where it is.
    const place = state.viewer.drawn?.pdf === pdf && state.viewer.drawn.number === number ? readScroll() : null;
    state.viewer.drawn = { pdf, number };
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    canvas.classList.remove('hidden');
    if (place) setScroll(place);
    if (!openNote) renderNotes();

    const renderContext = {
        canvasContext: ctx,
        viewport: viewport
    };

    state.viewer.renderTask = page.render(renderContext);
    try {
        await state.viewer.renderTask.promise;
    } catch (err) {
        if (err.name === 'HeadingTaskCancelledException' || err.name === 'RenderingCancelledException') {
            // Render was cancelled, ignore
            return;
        }
        console.error("PDF render error:", err);
    }

    renderAnnotationPanel();
    updateAnnotationsPanelVisibility();
}

// The window or the panel gets wider or narrower: a page or picture is fitted again once the size is quiet.
// The outer width is compared, because the scroll bar of a page that was just fitted changes the inner one.
{
    const box = document.getElementById('viewer-canvas-container');
    let width = box.offsetWidth, timer = null;
    new ResizeObserver(() => {
        clearTimeout(timer);
        timer = setTimeout(() => {
            if (!box.offsetWidth || box.offsetWidth === width) return; // hidden, or only the height changed
            width = box.offsetWidth;
            if (state.viewer.pdfDoc) renderPdfPage();
            else if (!document.getElementById('image-view').classList.contains('hidden')) {
                const place = readScroll();
                sizePicture();
                setScroll(place);
            }
        }, 150);
    }).observe(box);
}

/**
 * Hide a recipe. The file and everything stored for it stay, and Settings can show it again.
 * @param {object} fileObj  The state.files entry to hide.
 */
async function hideRecipe(fileObj) {
    state.metadata.hiddenRecipes.push(fileObj.path);
    state.files = state.files.filter(f => f.path !== fileObj.path);
    state.selection.delete(fileObj.path);
    await saveMetadata();
}

/** Ask how a recipe is removed: hide it, or move its file to the Recycle Bin. */
function showDeleteRecipeModal(fileObj) {
    const modal = document.getElementById('modal-delete');
    document.getElementById('delete-name').textContent = shownName(fileObj);
    const dismiss = () => modal.classList.add('hidden');
    document.getElementById('btn-delete-cancel').onclick = dismiss;
    modal.onclick = (e) => { if (e.target === modal) dismiss(); };
    modal.onkeydown = (e) => { if (e.key === 'Escape') dismiss(); };

    // Hide the recipe, keep the file
    document.getElementById('btn-delete-hide').onclick = async () => {
        dismiss();
        closeViewer();
        await hideRecipe(fileObj);
        renderApp();
    };

    // Move the file to the Recycle Bin. Its details stay, so a restored file has them again.
    document.getElementById('btn-delete-file').onclick = async () => {
        dismiss();
        const res = await window.kvAPI.deleteFiles([fileObj.path]);
        if (!res.success) {
            alert('The file was not deleted. It may be open in another program.\n\n' + res.error);
            return;
        }
        closeViewer();
        await scanDirectory();
    };
    modal.classList.remove('hidden');
    document.getElementById('btn-delete-cancel').focus();
}
