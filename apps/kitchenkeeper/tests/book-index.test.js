const { test } = require('node:test');
const assert = require('node:assert');
const { buildIndex, longChapters, tidy } = require('../book-index.js');

const item = (text, h, y, x = 50, font = 'body') => ({ text, x, y, w: text.length * h * 0.5, h, font });
const page = (n, ...items) => ({ page: n, items: [...items, item('Whisk the eggs with the sugar until thick and pale. '.repeat(4), 10, 300)] });
const list = (index) => index.map(e => `${e.level} ${e.title} ${e.page}`);

test('uses the contents list in the file and leaves out the title pages', () => {
    const outline = [['Cover', 1], ['Copyright', 2], ['Cold Desserts', 5], ['Sorbet', 6], ['Granita', 12]]
        .map(([title, p]) => ({ title, page: p, level: ['Sorbet', 'Granita'].includes(title) ? 1 : 0 }));
    assert.deepStrictEqual(list(buildIndex({ numPages: 20, outline })), ['0 Cold Desserts 5', '1 Sorbet 6', '1 Granita 12']);
});

test('parts of every recipe are not listed, a chapter with such a name is', () => {
    const outline = [{ title: 'Ingredients', page: 2, level: 0 }];
    ['Carrot\nSoup', 'Lentil Soup', 'Rice'].forEach((title, i) => outline.push({ title, page: i + 5, level: 0 }, { title: 'Method', page: i + 5, level: 1 }));
    assert.deepStrictEqual(list(buildIndex({ numPages: 9, outline })), ['0 Ingredients 2', '0 Carrot Soup 5', '0 Lentil Soup 6', '0 Rice 7']);
});

test('finds the recipes inside a long chapter', () => {
    const outline = [['Tools', 1], ['Recipes', 5], ['Thanks', 45]].map(([title, p]) => ({ title, page: p, level: 0 }));
    assert.deepStrictEqual(longChapters(outline, 46).map(c => [c.from, c.to]), [[5, 44]]);
    const pages = Array.from({ length: 46 }, (_, i) => i === 7
        ? page(8, item('HENRIETTA', 25, 80, 50, 'title'), item('THE HONEY CAKE', 19, 105, 50, 'title'))
        : i === 19 ? page(20, item('GELATO', 25, 80, 50, 'title')) : page(i + 1, item('INGREDIENTS', 25, 80)));
    assert.deepStrictEqual(list(buildIndex({ numPages: 46, outline, pages })),
        ['0 Tools 1', '0 Recipes 5', '1 Henrietta the Honey Cake 8', '1 Gelato 20', '0 Thanks 45']);
});

test('without a contents list, large titles become the list and parts are left out', () => {
    const names = ['Owl', 'Cat', 'Toad', 'Dragon', 'Phoenix', 'Unicorn', 'Rabbit', 'Spider', 'Snake'];
    const pages = Array.from({ length: 60 }, (_, i) => page(i + 1));
    names.forEach((n, i) => {
        pages[i * 5 + 4] = page(i * 5 + 5, item(`The ${n}`, 32, 80), item('Behind the Oven', 22, 200));
        for (let k = 0; k < 3; k++) pages[i * 5 + 5 + k] = page(i * 5 + 6 + k, item(`${n} part ${'abc'[k]}`, 17, 80));
    });
    pages[0] = page(1, item('My Big Book', 60, 80));
    pages[9] = page(10, item('The Cat of', 32, 80), item('the House', 32, 115));
    assert.deepStrictEqual(buildIndex({ numPages: 60, pages }).map(e => `${e.title} ${e.page}`),
        ['The Owl 5', 'The Cat of the House 10', ...names.slice(2).map((n, i) => `The ${n} ${i * 5 + 15}`)]);
});

test('a printed contents page is matched to the pages of the file', () => {
    const names = ['Socks', 'Swan Cushion', 'Delft Bag', 'Bunting', 'Blanket', 'Shawl'];
    const pages = Array.from({ length: 30 }, (_, i) => page(i + 1));
    pages[2] = page(3, item('CONTENTS', 42, 60), ...names.flatMap((n, i) => [item(String(i * 4 + 5), 11, 100 + i * 20, 40), item(n.toUpperCase(), 11, 100 + i * 20, 70)]));
    names.forEach((n, i) => { pages[i * 4 + 5] = page(i * 4 + 6, item(n, 24, 40)); });
    assert.deepStrictEqual(buildIndex({ numPages: 30, pages }).map(e => `${e.title} ${e.page}`), names.map((n, i) => `${n} ${i * 4 + 6}`));
});

test('a name with its translation below becomes one entry, and large first letters are not titles', () => {
    const outline = [['Tools', 1], ['i Classici (the Classics)', 3], ['Index', 40]].map(([title, p]) => ({ title, page: p, level: 0 }));
    const pages = Array.from({ length: 40 }, (_, i) => page(i + 1));
    const names = [['cannella', 'Cinnamon'], ['cassata', 'Sicilian Cake'], ['tiramisu', 'tiramisu'], ['riso', 'Rice'], ['menta', 'Mint']];
    pages[2] = page(3, item('i classici', 59, 144), item('the Classics', 25, 174));
    names.forEach(([a, b], i) => {
        pages[i * 2 + 4] = page(i * 2 + 5, { ...item('T', 36, 280), w: 18 }, item('his gelato is bold and sweet. It is one of', 11, 280, 68), item(a, i % 2 ? 54 : 59, 169), item(b, 25, 199));
    });
    assert.deepStrictEqual(buildIndex({ numPages: 40, outline, pages }).slice(2, -1).map(e => `${e.level} ${e.title} ${e.page}`),
        ['1 Cannella (Cinnamon) 5', '1 Cassata (Sicilian Cake) 7', '1 Tiramisu 9', '1 Riso (Rice) 11', '1 Menta (Mint) 13']);
});

test('a file without titles gives an empty list', () => {
    assert.deepStrictEqual(buildIndex({ numPages: 3, pages: [page(1), page(2), page(3)] }), []);
    assert.deepStrictEqual(buildIndex({ numPages: 2, pages: [] }), []);
});

test('titles are easy to read', () => {
    assert.strictEqual(tidy('SAMSON & SCOUT THE SPIDERS'), 'Samson & Scout the Spiders');
    assert.strictEqual(tidy('BODY BODY'), 'Body');
    assert.strictEqual(tidy('BlACk COFFee ICe CreAm'), 'Black Coffee Ice Cream');
    assert.strictEqual(tidy('Old McDonald OTT Shake'), 'Old McDonald OTT Shake');
    assert.strictEqual(tidy('cioccolato e Peperoncino'), 'Cioccolato e Peperoncino');
    assert.strictEqual(tidy('Honeydew, \ufffd Cayenne'), 'Honeydew, Cayenne');
    assert.strictEqual(tidy('JOURNAL: PONY MCTATE'), 'Journal: Pony McTate');
    assert.strictEqual(tidy('Ron\u2019s Sweater'), 'Ron\u2019s Sweater');
});
