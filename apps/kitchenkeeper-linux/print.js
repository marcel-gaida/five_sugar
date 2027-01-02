/**
 * KitchenKeeper: one clean sheet with the picture, ingredients, steps and note of the open recipe, to print or save as a PDF.
 * It uses the same text and servings as the cooking screen.
 */

let printNow = null; // { file, title, session }

/** The servings are only shown when the recipe names them. */
function printServings({ servings, factor }) {
    const times = Math.round(factor * 100) / 100;
    if (servings) return `Servings: ${Math.round(servings * factor * 100) / 100}`;
    return factor === 1 ? '' : `Amounts for ${times} times the recipe`;
}

/** The photo of the dish, the picture of the page, or the chosen thumbnail: the first one that can be shown. */
async function printPicture(file) {
    const sources = [];
    const { photo } = cookingOf(file.path);
    const bytes = photo && await window.kvAPI.readPhoto(photo);
    if (bytes) sources.push(URL.createObjectURL(new Blob([bytes])));
    if (file.type === 'html') sources.push(...pageThumbnails(document.getElementById('html-view').contentDocument));
    if (state.metadata.customThumbnails[file.path]) sources.push(state.metadata.customThumbnails[file.path]);
    for (const src of sources) {
        const img = new Image();
        img.src = src;
        try {
            await img.decode();
            if (img.naturalWidth > 100) return src;
        } catch (e) { /* the next one */ }
    }
    return '';
}

function printSource(file) {
    const address = file.url || document.querySelector('#source-banner .kv-source-link')?.textContent;
    const page = file.type === 'html' && document.getElementById('html-view').contentDocument;
    const { author, site } = page ? readWebRecipe(page, address || '') : {};
    if (author || site) return [...new Set([author, site])].filter(Boolean).join(', ');
    try { return address ? new URL(address).hostname.replace(/^www\./, '') : ''; } catch (e) { return ''; }
}

async function openPrint() {
    const file = state.viewer.activeFile;
    if (!file) return;
    const isOpen = () => state.viewer.activeFile === file && !document.getElementById('print-view').classList.contains('hidden');
    document.getElementById('print-view').classList.remove('hidden');
    showPrintMessage('Reading the recipe\u2026');
    printNow = null;
    let session = null;
    try {
        session = await cookSession();
    } catch (e) {
        console.error('Reading the recipe failed:', e);
    }
    if (!isOpen()) return;
    if (!session) {
        showPrintMessage(state.viewer.pdfDoc?.numPages > SHORT_PDF
            ? 'No recipe was found here. Go to the page with the ingredients and try again.'
            : orNoReader(state.viewer.activeFile, 'This recipe can\u2019t be read.') + ' To print it as it is, use \u201cShow in Folder\u201d and print the file from there.');
        return;
    }
    const book = state.viewer.pdfDoc?.numPages > SHORT_PDF && shownEntry?.path === file.path ? shownEntry.entry : null;
    const title = book?.title || shownName(file).replace(/\.(?:html?|pdf|epub|docx|jpe?g|png|webp|url)$/i, '');
    session.factor = openFactor(session.factor);
    printNow = { file, title, session, source: book ? shownName(file).replace(/\.[^.]+$/, '') : printSource(file) };
    const notes = [cookingOf(file.path).note, book && entryDetails(file.path, book).note].filter(Boolean).join('\n');
    document.getElementById('print-title').textContent = title;
    document.getElementById('print-note').textContent = notes;
    document.getElementById('print-with-note').checked = true;
    document.getElementById('print-with-note').parentElement.classList.toggle('hidden', !notes);
    const picture = book ? '' : await printPicture(file).catch(() => '');
    if (!isOpen()) return;
    const img = document.getElementById('print-picture');
    if (picture) img.src = picture;
    else img.removeAttribute('src');
    document.getElementById('print-with-picture').checked = true;
    document.getElementById('print-with-picture').parentElement.classList.toggle('hidden', !picture);
    showPrintMessage('');
    renderPrint();
    document.getElementById('btn-print').focus();
}

function showPrintMessage(text) {
    const box = document.getElementById('print-message');
    box.textContent = text;
    box.classList.toggle('hidden', !text);
    for (const id of ['print-options', 'print-sheet']) document.getElementById(id).classList.toggle('hidden', !!text);
}

function renderPrint() {
    const { session, source } = printNow;
    const { ingredients, steps, itemParts, stepParts, servings, factor, picture } = session;
    const on = (id) => document.getElementById(id).checked;
    document.getElementById('print-picture').classList.toggle('hidden', !on('print-with-picture') || !document.getElementById('print-picture').hasAttribute('src'));
    document.getElementById('print-note-box').classList.toggle('hidden', !on('print-with-note') || !document.getElementById('print-note').textContent);
    document.getElementById('print-servings-label').textContent = servings ? 'Servings' : 'Times';
    document.getElementById('print-servings').value = Math.round((servings || 1) * factor * 100) / 100;
    document.getElementById('print-info').textContent = [printServings(session), source].filter(Boolean).join(' \u00b7 ');
    const fill = (id, lines, parts) => {
        const list = document.getElementById(id);
        list.innerHTML = '';
        lines.forEach((line, i) => {
            if (parts[i]) list.appendChild(partHeading(parts[i], 'li'));
            list.appendChild(document.createElement('li')).textContent = line;
        });
        list.parentElement.classList.toggle('hidden', !lines.length);
    };
    const convert = openConverter();
    fill('print-ingredients', ingredients.map(line => convert(KitchenRecipe.scaleLine(line, factor))), itemParts);
    fill('print-steps', steps.map(line => convert(line, true)), stepParts);
    document.getElementById('print-hint').textContent = [
        picture ? 'Read from a picture. Compare the amounts with the recipe.' : '',
        factor !== 1 && steps.length ? 'Amounts and times in the steps are for the original recipe.' : ''
    ].filter(Boolean).join(' ');
}

const closePrint = () => {
    document.getElementById('print-view').classList.add('hidden');
    document.getElementById('btn-menu-file').focus();
};

document.addEventListener('DOMContentLoaded', () => {
    const on = (id, type, fn) => document.getElementById(id).addEventListener(type, fn);
    on('btn-print-recipe', 'click', openPrint);
    on('btn-print-close', 'click', closePrint);
    on('print-with-picture', 'change', renderPrint);
    on('print-with-note', 'change', renderPrint);
    on('print-servings', 'change', (e) => {
        const factor = Number(e.target.value) / (printNow.session.servings || 1);
        if (factor > 0 && factor <= 100) { printNow.session.factor = factor; keepFactor(factor); }
        renderPrint();
    });
    on('btn-print', 'click', async () => {
        if (!await askForCoffee('Print', 'Your recipe is ready to be printed.')) return;
        const res = await window.kvAPI.printRecipe();
        if (!res.success && !res.canceled) alert('The recipe could not be printed. ' + res.error);
    });
    on('btn-print-pdf', 'click', async () => {
        const button = document.getElementById('btn-print-pdf');
        if (!await askForCoffee('Save as PDF', 'Your recipe is ready to be saved.')) return;
        const res = await window.kvAPI.saveRecipePdf(printNow.title);
        if (res.canceled) return;
        if (!res.success) { alert('The PDF could not be saved. It may be open in another program.\n\n' + res.error); return; }
        button.textContent = 'Saved';
        setTimeout(() => { button.textContent = 'Save as PDF'; }, 1800);
    });
    on('print-view', 'keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closePrint(); } });
});
