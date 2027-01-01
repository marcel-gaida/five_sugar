/**
 * KitchenKeeper: opens and closes PDF files with PDF.js (vendor/pdfjs).
 * Everything that reads a PDF goes through here, so the settings are the same everywhere.
 */

/** data: a Uint8Array. PDF.js takes it over, so it can't be used again afterwards. */
function openPdf(data) {
    const folder = new URL('vendor/pdfjs/', document.baseURI).href;
    pdfjsLib.GlobalWorkerOptions.workerSrc = folder + 'pdf.worker.min.mjs';
    return pdfjsLib.getDocument({
        data,
        wasmUrl: folder + 'wasm/', // JPEG 2000 and JBIG2 pictures, common in scanned books
        cMapUrl: folder + 'cmaps/', // Chinese, Japanese and Korean text
        standardFontDataUrl: folder + 'standard_fonts/' // fonts that are not in the file
    }).promise;
}

/** Closing an open PDF frees its memory. */
function closePdfFile(pdf) {
    return pdf?.loadingTask.destroy();
}
