/**
 * KitchenKeeper: the text of the open recipe, for the shopping list and for cooking.
 * Pictures and scanned pages are read by the text recognition in Windows, on this computer. Linux has none.
 */

const FEW_WORDS = 8; // a page with less text is a scan
const READ_SIDE = 2400; // pixels
const READ_WIDTH = 612; // pictures are measured like a page of this width
const pagesRead = new Map(); // path and page to text, so a page is only recognized once

const notRead = new Set(); // paths of recipes with a picture that could not be read on Linux
/** On Linux: why nothing was found. Otherwise the usual text. */
const orNoReader = (file, text) => notRead.has(file?.path) ? 'This is a photo or a scan. KitchenKeeper for Linux can\u2019t read the text in pictures yet.' : text;

async function readCanvas(canvas, width) {
    const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.92));
    const res = await window.kvAPI.readPicture(new Uint8Array(await blob.arrayBuffer()));
    if (!res.success) throw new Error(res.error);
    const s = canvas.width / width;
    return res.items.map(i => ({ text: i.text, x: i.x / s, y: i.y / s, w: i.w / s, h: i.h / s }));
}

function readOnce(key, read) {
    if (!pagesRead.has(key)) {
        const work = read();
        pagesRead.set(key, work);
        work.catch(() => pagesRead.delete(key));
    }
    return pagesRead.get(key);
}

/** { items, picture } of a page. picture: the text was recognized, so it may have mistakes. */
async function readablePage(file, pdf, number) {
    const page = await pdf.getPage(number);
    const { items } = await pageText(page);
    if (items.length >= FEW_WORDS) return { items, picture: false };
    if (window.kvAPI.isLinux) { notRead.add(file.path); return { items, picture: false }; }
    const read = await readOnce(`${file.path}|${number}`, async () => {
        const plain = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: READ_SIDE / Math.max(plain.width, plain.height) });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        return readCanvas(canvas, plain.width);
    });
    return { items: read, picture: read.length > 0 };
}

async function readableImage(file, img = document.getElementById('image-view')) {
    await img.decode();
    if (window.kvAPI.isLinux) { notRead.add(file.path); return { items: [], picture: true }; }
    const items = await readOnce(file.path, () => {
        const scale = READ_SIDE / Math.max(img.naturalWidth, img.naturalHeight);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        return readCanvas(canvas, READ_WIDTH);
    });
    return { items, picture: true };
}

/** The lists of several pages as one, with the names of the parts. */
function itemsOnce(pages) {
    const { lines, names } = KitchenIngredients.keepParts(pages.flatMap(p => p.items.map((text, i) => ({ text, part: p.names?.[i] }))), true);
    return { items: lines, itemParts: names };
}

/** The list on the open page of a book, or the page before or after it. Short recipes are read completely. */
async function ingredientsOfPdf(file, pdf) {
    let picture = false;
    const read = async (n) => {
        if (n < 1 || n > pdf.numPages) return { items: [] };
        const page = await readablePage(file, pdf, n);
        const found = KitchenIngredients.fromPage(page.items, page.picture);
        if (found.items.length && page.picture) picture = true;
        return found;
    };
    if (pdf.numPages <= SHORT_PDF) {
        const pages = [];
        for (let n = 1; n <= pdf.numPages; n++) pages.push(await read(n));
        return { ...itemsOnce(pages), picture };
    }
    const open = state.viewer.pageNum;
    for (const page of [open, open + 1, open - 1]) {
        const found = await read(page);
        if (!found.items.length) continue;
        const next = found.open ? await read(page + 1) : null;
        return { ...itemsOnce(next?.goesOn ? [found, next] : [found]), page, picture };
    }
    return { items: [], picture };
}

const SHORT_PDF = 6; // pages

/** { items, itemParts, page, picture } of the open recipe. */
async function readIngredients() {
    const file = state.viewer.activeFile;
    if (file.type === 'html') return KitchenParts.ingredientsIn(document.getElementById('html-view').contentDocument);
    if (isLink(file)) return KitchenParts.ingredientsIn(await linkDocument());
    if (file.type === 'image') return { ...itemsOnce([KitchenIngredients.fromPage((await readableImage(file)).items, true)]), picture: true };
    return state.viewer.pdfDoc ? ingredientsOfPdf(file, state.viewer.pdfDoc) : { items: [] };
}

/** { steps, stepParts, servings, picture } of the open recipe. In a book, from the page with the ingredients on. */
async function readSteps(ingredientsPage) {
    const file = state.viewer.activeFile;
    if (file.type === 'html') return KitchenParts.stepsIn(document.getElementById('html-view').contentDocument);
    if (isLink(file)) return KitchenParts.stepsIn(await linkDocument());
    if (file.type === 'image') return { ...KitchenRecipe.joinPages([KitchenRecipe.stepsFromPage((await readableImage(file)).items, true)]), picture: true };
    const pdf = state.viewer.pdfDoc;
    if (!pdf) return { steps: [], servings: null };
    const pages = [];
    let picture = false;
    const isBookFile = pdf.numPages > SHORT_PDF;
    const from = isBookFile ? ingredientsPage || state.viewer.pageNum : 1;
    for (let n = from; n <= Math.min(pdf.numPages, isBookFile ? from + 2 : SHORT_PDF); n++) {
        const page = await readablePage(file, pdf, n);
        const found = KitchenRecipe.stepsFromPage(page.items, page.picture);
        const before = pages[pages.length - 1];
        // The next page of a book belongs to this recipe only when its steps count on.
        if (isBookFile && before?.steps.length && !(before.numbered && found.numbered?.[0].number === before.numbered[before.numbered.length - 1].number + 1)) break;
        if (found.steps.length && page.picture) picture = true;
        pages.push(found);
    }
    return { ...KitchenRecipe.joinPages(pages), picture };
}
