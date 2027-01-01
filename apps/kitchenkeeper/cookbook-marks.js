/**
 * KitchenKeeper: index words in the text of a recipe. Every word of the index is colored where it stands.
 * While "Mark for index" is on, a click on a word puts it in the index, and another click takes it out.
 */

let indexMode = false;

/** The words of the index that lead to the edited recipe. Without an index in the book, only the ones the user chose. */
function indexWordsHere() {
    return KitchenIndex.indexOf(myBook()).filter(w => w.recipes.includes(editedDraft.id) && (w.own || myBook().index?.on));
}

/** Color the words in the original, and list them above it. */
function showIndexMarks() {
    if (!editedDraft) return;
    const words = indexWordsHere();
    const own = new Map(words.map(w => [KitchenIndex.keyOf(w.word), w]));
    for (const row of document.querySelectorAll('.draft-line')) {
        const { text } = sourceLinesNow[row.dataset.index];
        const parts = [];
        let at = 0;
        for (const { from, to, key } of KitchenIndex.placesOf(text, own)) {
            const mark = document.createElement('mark');
            mark.textContent = text.slice(from, to);
            mark.classList.toggle('found', !own.get(key).own);
            mark.title = `In the index: ${own.get(key).word}`;
            parts.push(text.slice(at, from), mark);
            at = to;
        }
        row.firstChild.replaceChildren(...parts, text.slice(at));
    }
    bookEl('draft-index-bar').classList.toggle('hidden', !indexMode);
    bookEl('btn-draft-index').classList.toggle('active', indexMode);
    bookEl('btn-draft-index').setAttribute('aria-pressed', indexMode);
    bookEl('draft-lines').classList.toggle('index-mode', indexMode);
    if (!indexMode) return;
    bookEl('draft-index-off').classList.toggle('hidden', !!myBook().index?.on);
    const box = bookEl('draft-index-words');
    box.innerHTML = '';
    for (const { word, own: chosen } of words) {
        const button = document.createElement('button');
        button.className = `index-word${chosen ? ' own' : ''}`;
        button.title = 'Take it out of the index';
        button.setAttribute('aria-label', `Take ${word} out of the index`);
        button.append(word, Object.assign(document.createElement('span'), { textContent: '\u00d7' }));
        button.onclick = () => { setIndexWord(word, false); box.querySelector('button')?.focus(); };
        box.appendChild(button);
    }
}

function setIndexMode(on) {
    if (indexMode === on) return;
    indexMode = on;
    markedLines = new Set();
    getSelection().removeAllRanges();
    showUsed();
    showIndexMarks();
}

/** Put a word in the index or take it out, and say where it leads now. */
function setIndexWord(word, on) {
    const book = myBook();
    if (on) KitchenIndex.markWord(book, editedDraft, word);
    else KitchenIndex.takeOut(book, word, editedDraft);
    keepBook();
    showIndexMarks();
    const entry = KitchenIndex.indexOf(book).find(w => KitchenIndex.keyOf(w.word) === KitchenIndex.keyOf(word));
    const n = entry?.recipes.length;
    bookStatus(on ? `\u201c${entry.word}\u201d is in the index and leads to ${n} ${n === 1 ? 'recipe' : 'recipes'}.` : `\u201c${KitchenIndex.written(word)}\u201d ${entry && book.index?.on ? 'does not lead to this recipe anymore' : 'is not in the index anymore'}.`);
}

const isIndexWord = (word) => indexWordsHere().some(w => KitchenIndex.keyOf(w.word) === KitchenIndex.keyOf(word));
const tidyWord = (text) => text.replace(/[\s,]+/g, ' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

/** The button. Words that are already selected are marked at once. */
function pressIndexButton() {
    const field = document.activeElement;
    const typed = /^draft-(?:title|intro|ingredients|steps|note)$/.test(field?.id || '') ? field.value.slice(field.selectionStart, field.selectionEnd) : '';
    const chosen = typed || selectedWords()?.text || '';
    const word = tidyWord(chosen);
    if (!chosen) { setIndexMode(!indexMode); return; }
    setIndexMode(true);
    if (!KitchenIndex.keyOf(word) || word.length > 60) { bookStatus('An index entry is a word or a few words.'); return; }
    setIndexWord(word, true);
}

/** Where a place in the window is in the text of its line, or -1. */
function placeInLine(row, node, offset) {
    if (!row.firstChild.contains(node)) return -1;
    const before = document.createRange();
    before.setStart(row.firstChild, 0);
    before.setEnd(node, offset);
    return before.toString().length;
}

/** A click on a word, or words that were dragged over, while "Mark for index" is on. */
function indexReleased(e) {
    if (e.detail > 1) { getSelection().removeAllRanges(); return; } // the first click of a double click has done it
    const selection = getSelection();
    const lineOf = (n) => (n?.nodeType === 1 ? n : n?.parentElement)?.closest?.('.draft-line');
    let row, from, to;
    if (!selection.isCollapsed) {
        const range = selection.getRangeAt(0);
        row = lineOf(range.startContainer);
        if (!row || row !== lineOf(range.endContainer)) { selection.removeAllRanges(); bookStatus('An index entry is a word or a few words in one line.'); return; }
        from = placeInLine(row, range.startContainer, range.startOffset);
        to = placeInLine(row, range.endContainer, range.endOffset);
        selection.removeAllRanges();
    } else {
        const spot = document.caretRangeFromPoint(e.clientX, e.clientY);
        row = lineOf(spot?.startContainer);
        if (!row) return;
        from = to = placeInLine(row, spot.startContainer, spot.startOffset);
    }
    if (from < 0) return;
    if (to < 0) to = sourceLinesNow[row.dataset.index].text.length;
    const { text } = sourceLinesNow[row.dataset.index];
    const marked = from === to && KitchenIndex.placesOf(text, new Map(indexWordsHere().map(w => [KitchenIndex.keyOf(w.word), w]))).find(p => p.from <= from && p.to >= from);
    const word = marked ? text.slice(marked.from, marked.to) : KitchenIndex.wholeWords(text, from, to);
    if (word) setIndexWord(word, !isIndexWord(word));
}

function addWordHere() {
    const field = bookEl('draft-index-new');
    const word = tidyWord(field.value);
    if (!KitchenIndex.keyOf(word)) return;
    setIndexWord(word, true);
    field.value = '';
}

document.addEventListener('DOMContentLoaded', () => {
    const on = (id, type, fn) => bookEl(id).addEventListener(type, fn);
    on('btn-draft-index', 'mousedown', (e) => e.preventDefault()); // keeps the selected words
    on('btn-draft-index', 'click', pressIndexButton);
    on('btn-draft-index-done', 'click', () => { setIndexMode(false); bookEl('btn-draft-index').focus(); });
    on('btn-draft-index-on', 'click', () => {
        myBook().index = { ...KitchenIndex.settingsOf(myBook()), on: true };
        keepBook();
        showIndexMarks();
        bookStatus('Your book has an index now. Words that several recipes share are in it already.');
    });
    on('draft-index-new', 'keydown', (e) => {
        if (e.key === 'Enter') addWordHere();
    });
    on('cookbook-editor', 'keydown', (e) => {
        if (e.key !== 'Escape' || !indexMode) return;
        e.preventDefault();
        e.stopPropagation(); // the recipe stays open
        setIndexMode(false);
        bookEl('btn-draft-index').focus();
    });
});
