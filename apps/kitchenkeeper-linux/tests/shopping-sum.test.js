const test = require('node:test');
const assert = require('node:assert/strict');
const { combine } = require('../shopping-sum');
const list = (...texts) => combine(texts.map(t => ({ text: t, checked: false }))).map(r => r.text);

test('the same ingredient in the same unit is added up', () => {
  assert.deepEqual(list('2 eggs', '1 egg'), ['3 eggs']);
  assert.deepEqual(list('1 cup flour', '1 1/2 cups flour'), ['2 1/2 cups flour']);
  assert.deepEqual(list('100 g sugar', '50 grams sugar'), ['150 g sugar']);
  assert.deepEqual(list('3 large eggs', '4 large eggs, at room temperature'), ['7 large eggs']);
  assert.deepEqual(list('½ cup unsalted butter', '1/2 cup (8 Tbsp; 113g) unsalted butter, softened'), ['1 cup unsalted butter']);
  assert.deepEqual(list('½ cup/113 grams butter', '1 cup butter'), ['1 1/2 cups butter']);
});

test('different units and different things stay apart', () => {
  assert.deepEqual(list('1 cup sugar', '100 g sugar').length, 2);
  assert.deepEqual(list('2 eggs', '2 egg yolks').length, 2);
  assert.deepEqual(list('1 cup sugar', '1 cup brown sugar').length, 2);
});

test('an unclear amount is never added', () => {
  assert.deepEqual(list('2-3 carrots', '1 carrot').length, 2);
  assert.deepEqual(list('1 (14-ounce) can tomatoes', '1 (28-ounce) can tomatoes').length, 2);
  assert.deepEqual(list('1 cup sugar, plus 2 tablespoons', '1 cup sugar').length, 2);
  assert.deepEqual(list('1 4-inch piece ginger', '1 piece ginger').length, 2);
});

test('lines without an amount appear once', () => {
  assert.deepEqual(list('Salt', 'salt'), ['Salt']);
});

test('one line keeps its full text, and what is ticked stays out of the sum', () => {
  assert.deepEqual(list('2 eggs, beaten'), ['2 eggs, beaten']);
  const rows = combine([{ text: '2 eggs', checked: true }, { text: '1 egg', checked: false }, { text: '3 eggs', checked: false }]);
  assert.deepEqual(rows.map(r => [r.text, r.checked, r.items.length]), [['4 eggs', false, 2], ['2 eggs', true, 1]]);
});

test('butter is next to unsalted butter', () => {
  assert.deepEqual(list('1 cup unsalted butter', '1 cup rice', '1 tbsp butter').map(t => t.split(' ').pop()), ['butter', 'butter', 'rice']);
});
