const { test } = require('node:test');
const assert = require('node:assert');
const { fromPage, isAmount, keepParts } = require('../ingredients.js');

const line = (text, y, x = 50, h = 10) => ({ text, x, y, w: text.length * h * 0.5, h });
const list = (...lines) => fromPage(lines).items;

test('knows amounts from steps, times and servings', () => {
    for (const t of ['2 cups flour', '½ cup sugar', '1 1/2 tsp salt', '360g flour', '1½ cups (375ml) cream', 'Pinch of salt', '2 lemons', 'Sugar: 80g (1/4 cup)', '120 gr de beurre mou', '2-3 cloves garlic']) assert.ok(isAmount(t), t);
    for (const t of ['1. Whisk the eggs', '30 minutes', '4 servings', '350° oven', 'Add 2 cups of milk', '2 of 5']) assert.ok(!isAmount(t), t);
});

test('a list without a heading is found and the steps are left out', () => {
    assert.deepStrictEqual(list(line('LEMON SORBET', 20, 50, 20), line('Makes about 1 quart', 40), line('2 cups water', 80), line('1 cup sugar', 98),
        line('2 lemons, preferably', 116), line('unsprayed', 128), line('1. Mix 1 cup of the water', 170, 50, 14)),
    ['2 cups water', '1 cup sugar', '2 lemons, preferably unsprayed']);
});

test('two columns and parts of a list stay in order', () => {
    assert.deepStrictEqual(list(line('INGREDIENTS', 20, 50, 11), line('• 360g flour', 40), line('• 1 teaspoon yeast', 40, 300), line('FILLING', 58, 50, 11), line('• 1 onion', 76),
        line('• Pepper, to taste', 58, 300), line('DIRECTIONS', 110), line('Combine 2 cups', 130)),
    ['360g flour', '1 teaspoon yeast', 'Pepper, to taste', '1 onion']);
});

test('fractions printed as separate small text are put together', () => {
    assert.deepStrictEqual(list(line('1', 77, 53, 6), line('1\ufffd4 cups cream', 80), line('2', 97, 50, 6), line('\ufffd3 cup sugar', 100), line('2 cups milk', 120)),
        ['1 1/4 cups cream', '2/3 cup sugar', '2 cups milk']);
});

test('text without a list gives nothing', () => {
    assert.deepStrictEqual(list(line('In 1995 I moved to Paris', 20), line('and ate ice cream every day.', 34), line('2 years later I opened a shop.', 48)), []);
});

test('the names of the parts are kept, and a second column stays with its part', () => {
    const page = fromPage([line('INGREDIENTS', 4, 50, 11), line('DOUGH', 20, 50, 11), line('360g flour', 40), line('80g sugar', 54), line('1 teaspoon yeast', 40, 300), line('236g milk', 54, 300), line('12g oil', 68, 300),
        line('FILLING', 100, 50, 11), line('1 onion', 120), line('350g pork', 134), line('2 cloves garlic', 148)]);
    assert.deepStrictEqual(page.items, ['360g flour', '80g sugar', '1 teaspoon yeast', '236g milk', '12g oil', '1 onion', '350g pork', '2 cloves garlic']);
    assert.deepStrictEqual(page.names, { 0: 'DOUGH', 5: 'FILLING' });
});

test('a repeated line stays when it is in another part', () => {
    const butter = { text: '1 cup butter' };
    assert.deepStrictEqual(keepParts([{ ...butter, part: 'Cake' }, butter, { ...butter, part: 'Frosting:' }], true), { lines: ['1 cup butter', '1 cup butter'], names: { 0: 'Cake', 1: 'Frosting' } });
    assert.deepStrictEqual(keepParts([{ ...butter, part: 'Cake' }], true).names, {});
});
