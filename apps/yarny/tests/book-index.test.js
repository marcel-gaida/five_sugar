const { test } = require('node:test');
const assert = require('node:assert');
const { buildIndex, longChapters, tidy } = require('../book-index.js');

const item = (text, h, y, x = 50, font = 'body') => ({ text, x, y, w: text.length * h * 0.5, h, font });
const page = (n, ...items) => ({ page: n, items: [...items, item('Round 1: 6 sc in a magic ring, then pull it tight. '.repeat(4), 10, 300)] });
const list = (index) => index.map(e => `${e.level} ${e.title} ${e.page}`);

test('uses the contents list in the file and leaves out the title pages', () => {
    const outline = [['Cover', 1], ['Copyright', 2], ['Ocean Pals', 5], ['Otter', 6], ['Whale', 12]]
        .map(([title, p]) => ({ title, page: p, level: ['Otter', 'Whale'].includes(title) ? 1 : 0 }));
    assert.deepStrictEqual(list(buildIndex({ numPages: 20, outline })), ['0 Ocean Pals 5', '1 Otter 6', '1 Whale 12']);
});

test('finds the patterns inside a long chapter', () => {
    const outline = [['Tools', 1], ['Patterns', 5], ['Thanks', 45]].map(([title, p]) => ({ title, page: p, level: 0 }));
    assert.deepStrictEqual(longChapters(outline, 46).map(c => [c.from, c.to]), [[5, 44]]);
    const pages = Array.from({ length: 46 }, (_, i) => i === 7
        ? page(8, item('GERTRUDE', 25, 80, 50, 'title'), item('THE GRUMPY CHICK', 19, 105, 50, 'title'))
        : i === 19 ? page(20, item('JOEY', 25, 80, 50, 'title')) : page(i + 1, item('MATERIALS', 25, 80)));
    assert.deepStrictEqual(list(buildIndex({ numPages: 46, outline, pages })),
        ['0 Tools 1', '0 Patterns 5', '1 Gertrude the Grumpy Chick 8', '1 Joey 20', '0 Thanks 45']);
});

test('without a contents list, large titles become the list and parts are left out', () => {
    const names = ['Owl', 'Cat', 'Toad', 'Dragon', 'Phoenix', 'Unicorn', 'Rabbit', 'Spider', 'Snake'];
    const pages = Array.from({ length: 60 }, (_, i) => page(i + 1));
    names.forEach((n, i) => {
        pages[i * 5 + 4] = page(i * 5 + 5, item(`The ${n}`, 32, 80), item('Behind the Magic', 22, 200));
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

test('a file without titles gives an empty list', () => {
    assert.deepStrictEqual(buildIndex({ numPages: 3, pages: [page(1), page(2), page(3)] }), []);
    assert.deepStrictEqual(buildIndex({ numPages: 2, pages: [] }), []);
});

test('titles are easy to read', () => {
    assert.strictEqual(tidy('SAMSON & SCOUT THE SPIDERS'), 'Samson & Scout the Spiders');
    assert.strictEqual(tidy('BODY BODY'), 'Body');
    assert.strictEqual(tidy('JOURNAL: PONY MCTATE'), 'Journal: Pony McTate');
    assert.strictEqual(tidy('Ron\u2019s Sweater'), 'Ron\u2019s Sweater');
});
