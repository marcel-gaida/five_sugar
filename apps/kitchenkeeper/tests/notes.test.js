const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

/** The page scripts in one place, without a window. */
function load(...files) {
    const nothing = { addEventListener() {}, classList: { add() {}, remove() {}, toggle() {} } };
    const box = vm.createContext({ document: { addEventListener() {}, getElementById: () => nothing }, saveMetadata() {}, window: {}, console });
    box.state = { metadata: { recipes: {}, contents: {}, ratings: {}, tags: {} }, filters: { tags: [], rating: '0', status: 'all' }, files: [], tagLibrary: [] };
    for (const f of files) vm.runInContext(read(f), box);
    return box;
}

test('a note on a web page is found by the words around it', () => {
    const { locateQuote } = load('page-notes.js');
    const text = 'Add 1 cup sugar to the bowl. Later add 1 cup sugar to the pan.';
    const second = text.lastIndexOf('1 cup sugar');
    assert.strictEqual(locateQuote(text, { quote: '1 cup sugar', before: 'Later add ', after: ' to the pan.' }), second);
    assert.strictEqual(locateQuote(text, { quote: '1 cup sugar', before: 'Add ', after: ' to the bowl' }), 4);
    assert.strictEqual(locateQuote(text, { quote: 'flour' }), -1);
    assert.strictEqual(locateQuote(text, { quote: ' ' }), -1);
});

const PATH = 'C:\\r\\book.pdf';
function book() {
    const box = load('library.js', 'books.js', 'book-recipes.js', 'find.js', 'tags.js', 'tag-manager.js');
    box.state.metadata.contents[PATH] = { auto: [{ title: 'Cakes', page: 1, level: 0 }, { title: 'Apple Cake', page: 2, level: 1 }, { title: 'Plum Cake', page: 4, level: 1 }] };
    box.state.metadata.recipes[PATH] = { '4|Plum Cake': { stars: 5, tags: ['Autumn'], note: 'less sugar' } };
    return { box, find: (query = '', filters = {}) => { Object.assign(box.state.filters, filters); return Array.from(box.findEntries({ path: PATH }, query), h => h.title); } };
}

test('recipes in books are found by their tags, note and stars', () => {
    assert.deepStrictEqual(book().find('autumn'), ['Plum Cake']);
    assert.deepStrictEqual(book().find('less sugar'), ['Plum Cake']);
    assert.deepStrictEqual(book().find('apple'), ['Apple Cake']);
    assert.deepStrictEqual(book().find('', { tags: ['Autumn'] }), ['Plum Cake']);
    assert.deepStrictEqual(book().find('', { rating: '4+' }), ['Plum Cake']);
    assert.deepStrictEqual(book().find('', { rating: '3' }), []);
    assert.deepStrictEqual(book().find(''), []);
    assert.deepStrictEqual(book().find('', { tags: ['Winter'] }), []);
});

test('merging and deleting a tag covers books, closed suggestions and filters, and can be undone', () => {
    const { box } = book();
    const m = box.state.metadata;
    m.tags = { a: ['Cookie', 'Sweet'], b: ['Cookies', 'Cookie'], c: ['Soup'] };
    m.dismissedTags = { c: ['Cookie'] };
    m.recipes[PATH]['4|Plum Cake'].tags = ['Autumn', 'Cookie'];
    box.state.filters.tags = ['Cookie'];
    box.state.files = [{ path: 'a' }, { path: 'b' }, { path: 'c' }, { path: PATH }];
    const before = JSON.stringify([m.tags, m.recipes, m.dismissedTags]);
    assert.strictEqual(box.tagUse('Cookie'), 3);
    const undo = box.replaceTag('Cookie', 'Cookies');
    assert.strictEqual(JSON.stringify([m.tags, m.recipes[PATH]['4|Plum Cake'].tags, m.dismissedTags, box.state.filters.tags]),
        JSON.stringify([{ a: ['Cookies', 'Sweet'], b: ['Cookies'], c: ['Soup'] }, ['Autumn', 'Cookies'], { c: ['Cookies'] }, ['Cookies']]));
    assert.strictEqual(box.tagUse('Cookie'), 0);
    undo();
    assert.strictEqual(JSON.stringify([m.tags, m.recipes, m.dismissedTags]), before);
    box.replaceTag('Cookie', '')();
    assert.strictEqual(JSON.stringify([m.tags, m.recipes, m.dismissedTags]), before);
});

test('details of a recipe in a book are removed when they are empty', () => {
    const { box } = book();
    Object.assign(box.state.metadata, { tags: {}, dismissedTags: {} });
    box.replaceTag('Autumn', '');
    assert.deepStrictEqual(Array.from(box.state.metadata.recipes[PATH]['4|Plum Cake'].tags), []);
    box.editEntry({ path: PATH, entry: { title: 'Plum Cake', page: 4 } }, { stars: 0, note: '' });
    assert.ok(!(PATH in box.state.metadata.recipes));
});
