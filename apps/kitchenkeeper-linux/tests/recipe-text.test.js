const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { scaleLine, scaleYield, yieldNumber, gramsOf, servingsIn, timesIn, stepsFromPage, joinPages } = require('../recipe-text.js');
const table = new Function(fs.readFileSync(path.join(__dirname, '../conversionData.js'), 'utf8') + ';return KA_INGREDIENTS')();

const line = (text, y, x = 50, h = 10) => ({ text, x, y, w: text.length * h * 0.5, h });

test('ingredients are scaled', () => {
    for (const [from, factor, to] of [
        ['2 cups flour', 2, '4 cups flour'], ['1 cup sugar', 0.5, '1/2 cup sugar'], ['1/2 cup milk', 2, '1 cup milk'], ['1 cup milk', 2, '2 cups milk'],
        ['1½ cups (375ml) cream', 2, '3 cups (750ml) cream'], ['1 1/2 tsp salt', 2, '1 tbsp salt'], ['1/4 cup oil', 0.5, '2 tablespoons oil'],
        ['1 tablespoon honey', 0.5, '1 1/2 teaspoons honey'], ['360g flour', 1.5, '540g flour'], ['1,5 kg Mehl', 2, '3 kg Mehl'], ['1,000 g flour', 2, '2000 g flour'],
        ['2-3 cloves garlic', 2, '4-6 cloves garlic'], ['1 (14-ounce) can tomatoes', 2, '2 (14-ounce) cans tomatoes'], ['2 cans (14 oz) beans', 0.5, '1 can (14 oz) beans'],
        ['2 x 400 g tins tomatoes', 2, '4 x 400 g tins tomatoes'], ['1 egg', 2, '2 eggs'], ['2 large eggs', 0.5, '1 large egg'], ['1 egg yolk', 2, '2 egg yolks'],
        ['1 cup plus 2 tablespoons sugar', 2, '2 cups plus 1/4 cup sugar'], ['Sugar: 80g (1/4 cup)', 2, 'Sugar: 160g (1/2 cup)'], ['Salt to taste', 2, 'Salt to taste'],
        ['1 cup butter, cut into 1-inch cubes', 2, '2 cups butter, cut into 1-inch cubes'], ['3 chicken breasts (6 oz each)', 2, '6 chicken breasts (6 oz each)'], ['1 stick (113g) butter', 2, '2 sticks (226g) butter'],
        ['2 cups flour', 1, '2 cups flour'], ['1 cup sugar', 1 / 3, '1/3 cup sugar'],
        ['1/4 + 1/8 cup sugar', 2, '3/4 cup sugar'],
        ['1 onion (about 3 ounces/½ cup)', 2, '2 onions (about 6 ounces/1 cup)'],
        ['1 medium zucchini (about 6 ounces/1 ½ cups)', 2, '2 medium zucchinis (about 12 ounces/3 cups)'],
        ['100g/3½ oz sugar', 2, '200g/7 oz sugar'],
        ['2 and 1/2 cups (315g) flour', 0.5, '1 1/4 cups (158g) flour'], ['2 and 1/2 cups (315g) flour', 3, '7 1/2 cups (945g) flour'],
        ['Garlic: 2 cloves', 3, 'Garlic: 6 cloves'], ['1 bunch parsley', 2, '2 bunches parsley'], ['Onion, yellow or white: 1 medium', 2, 'Onion, yellow or white: 2 medium'],
        ['0.7 ounce / 20 grams starch', 2, '1.4 ounces / 40 grams starch'], ['6.35 ounces / 180 grams sugar', 2, '12.7 ounces / 360 grams sugar'],
        ['3–4 cups powdered sugar (360–480 g)', 0.5, '1 1/2–2 cups powdered sugar (180–240 g)'], ['pinch salt + 1 tsp vanilla', 2, 'pinch salt + 2 tsp vanilla'],
        ['60g (1/4 cup+ 1 tablespoon) oil', 2, '120g (1/2 cup+ 2 tablespoons) oil'], ['2” piece ginger', 2, '2” piece ginger'], ['Pinch of salt', 3, 'Pinch of salt'],
        ['1/2 teaspoon salt', 20 / 14, '3/4 teaspoon salt'], ['3 cups flour', 20 / 14, '4 1/4 cups flour'], ['1/8 teaspoon salt', 0.5, '0.06 teaspoon salt'], ['2 cloves garlic', 20 / 14, '2 7/8 cloves garlic'],
    ]) assert.strictEqual(scaleLine(from, factor), to, from);
});

test('how much a recipe makes', () => {
    for (const [from, factor, to] of [
        ['14 BUNS', 2, '28 BUNS'], ['4 servings', 0.5, '2 servings'], ['2 servings', 0.5, '1 serving'], ['1 serving', 3, '3 servings'], ['1 loaf', 2, '2 loaves'],
        ['2 pie crusts (1 lb, 8 ounces dough total)', 2, '4 pie crusts (2 lb, 16 ounces dough total)'], ['2 pie crusts', 0.5, '1 pie crust'],
        ['About 1 quart / 950 milliliters', 2, 'About 2 quarts / 1900 milliliters'], ['about 1 quart (1l)', 3, 'about 3 quarts (3l)'],
        ['4 layer cake', 2, '4 layer cake × 2'], ['One 9-inch pie', 0.5, 'One 9-inch pie × 1/2'], ['Serves 4', 2, 'Serves 8'], ['12-16 cookies', 2, '24-32 cookies'], ['', 2, ''], ['6', 2, '12']
    ]) assert.strictEqual(scaleYield(from, factor), to, from);
    assert.deepStrictEqual(yieldNumber('14 BUNS'), { number: 14, unit: 'buns' });
    assert.deepStrictEqual(yieldNumber('About 1 quart / 950 milliliters'), { number: 1, unit: 'quart' });
    assert.deepStrictEqual(yieldNumber('Serves 4'), { number: 4, unit: '' });
    for (const t of ['', '4 layer cake', '12-16 cookies', '4 to 6 servings', '1 1/2 cups', '1½ cups', 'One pie', undefined]) assert.strictEqual(yieldNumber(t), null, String(t));
});

test('weights only where they are known', () => {
    assert.strictEqual(gramsOf('2 cups all-purpose flour', table), '240 g');
    assert.strictEqual(gramsOf('1/2 cup butter, softened', table), '115 g');
    assert.strictEqual(gramsOf('1 tablespoon honey', table), '21 g'.replace('21', '20'));
    for (const t of ['2 cups almond flour', '1 cup (120 g) flour', '3 eggs', '1 cup plus 1 tbsp sugar', '1 cup milk or cream', '1 cup peanut chunks']) assert.strictEqual(gramsOf(t, table), null, t);
});

test('servings are found', () => {
    for (const [t, n] of [['Serves 4 to 6', 4], ['Servings: 8', 8], ['Yield: 12 cookies', 12], ['Makes about 1 quart', null], ['6 servings', 6], ['Serving size 30 g', null], ['Makes 1 1/2 cups', null]]) assert.strictEqual(servingsIn(t), n, t);
});

test('times in a step', () => {
    const t = (s) => timesIn(s).map(x => [x.text, x.seconds]);
    assert.deepStrictEqual(t('Bake for 25 minutes, then cool 1 hour.'), [['25 minutes', 1500], ['1 hour', 3600]]);
    assert.deepStrictEqual(t('Bake 25 to 30 minutes at 350 degrees'), [['25 to 30 minutes', 1500]]);
    assert.deepStrictEqual(t('Roast for 1 hour and 15 minutes'), [['1 hour and 15 minutes', 4500]]);
    assert.deepStrictEqual(t('Rest 1 1/2 hours or half an hour'), [['1 1/2 hours', 5400], ['half an hour', 1800]]);
    assert.deepStrictEqual(t('Knead for 5-minute rounds; stir for an hour and 2 eggs'), [['5-minute', 300], ['an hour', 3600]]);
    assert.deepStrictEqual(t('Use a 12-inch pan and 3 eggs, minced'), []);
});

test('numbered steps on a page', () => {
    const page = [line('INGREDIENTS', 20), line('2 cups flour', 40), line('1 cup sugar', 54), line('3 eggs', 68), line('DIRECTIONS', 100), line('1. Mix the flour and the sugar', 120), line('in a large bowl.', 132),
        line('2. Add the eggs and bake for 25 minutes.', 150), line('NOTES', 180), line('This keeps for two days in a tin.', 200)];
    const found = stepsFromPage(page);
    assert.deepStrictEqual(found.steps, ['Mix the flour and the sugar in a large bowl.', 'Add the eggs and bake for 25 minutes.']);
    assert.strictEqual(found.numbered.length, 2);
});

test('two lists side by side go on over the page', () => {
    const page = (a, b) => stepsFromPage([line(a, 20), line(b, 20, 320)]);
    assert.deepStrictEqual(joinPages([page('1. Mix the dough well', '1. Heat the frying pan'), page('2. Knead the dough well', '2. Cook the filling now')]).steps,
        ['Mix the dough well', 'Knead the dough well', 'Heat the frying pan', 'Cook the filling now']);
});

test('paragraphs under a heading are steps', () => {
    assert.deepStrictEqual(stepsFromPage([line('Method', 20), line('Melt the butter in a small pan', 40), line('over low heat.', 52), line('Stir in the flour and cook gently.', 80)]).steps,
        ['Melt the butter in a small pan over low heat.', 'Stir in the flour and cook gently.']);
});

test('ingredients from a photo survive small reading mistakes', () => {
    const { fromPage } = require('../ingredients.js');
    const items = ['I NGREDIENTS', 'Ü Flour: 3609 (3 cups)', 'Ü Milk: I cup', 'Ü Eggs: 2', 'Ü Instant yeast: I teaspoon']
        .map((text, i) => ({ text, x: 50, y: 100 + i * 17, w: 200, h: [10, 11, 13, 9, 11][i] }));
    assert.deepStrictEqual(fromPage(items, true).items, ['Flour: 360g (3 cups)', 'Milk: 1 cup', 'Eggs: 2', 'Instant yeast: 1 teaspoon']);
});

test('steps under an indented heading, up to a title in capitals', () => {
    const line = (text, x, y) => ({ text, x, y, w: 300, h: 10 });
    const { steps } = stepsFromPage([line('Directions', 50, 80), line('Beat the butter and the sugar together.', 90, 100), line('ASSEMBLY', 90, 130)]);
    assert.deepStrictEqual(steps, ['Beat the butter and the sugar together.']);
});

test('steps keep the name of their part, a broken sentence is not a name', () => {
    const at = (text, y) => ({ text, x: 50, y, w: text.length * 5, h: 10 });
    const { named } = stepsFromPage([at('Directions', 10), at('Dough', 40), at('Mix the flour with the milk and knead it until it is smooth and soft.', 60),
        at('Filling', 90), at('Chop the onion and fry it slowly in the oil, then pour the hot', 110), at('cream over the onion', 122)]);
    assert.deepStrictEqual(named.map(s => s.part || ''), ['Dough', 'Filling']);
    assert.match(named[1].text, /hot cream over the onion$/);
});
