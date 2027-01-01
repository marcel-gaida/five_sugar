const test = require('node:test');
const assert = require('node:assert/strict');
const { gather, listedTwice, missing } = require('../shopping-parts');
const list = (...texts) => gather(texts.map(text => ({ text, checked: false, refs: [text] }))).map(r => r.text);

test('what is needed in several parts is one line with every amount', () => {
  assert.deepEqual(list('1 teaspoon sesame oil', '2 eggs', '2 tablespoons sesame oil'), ['Sesame oil (1 teaspoon; 2 tablespoons)', '2 eggs']);
  assert.deepEqual(list('1/2 teaspoon salt', 'Pinch of salt', 'Salt, to taste', 'Salt'), ['Salt (1/2 teaspoon; pinch; to taste; as needed)']);
  assert.deepEqual(list('½ tsp salt', '½ tsp salt'), ['Salt (½ tsp; ½ tsp)']);
  assert.deepEqual(list('1 cup butter, softened (227 g)', '½ cup butter (113 g)'), ['Butter (1 cup (227 g); ½ cup (113 g))']);
  assert.deepEqual(list('12g (1 tablespoon) canola oil, or other neutral oil', '1/4 cup canola oil, or other neutral oil for frying'), ['Canola oil (12g (1 tablespoon); 1/4 cup for frying)']);
  assert.deepEqual(list('2 cups flour, plus more for dusting', 'Flour: 100 g'), ['Flour (2 cups plus more for dusting; 100 g)']);
  assert.deepEqual(list('2 cloves garlic, peeled', '1 clove garlic'), ['Garlic (2 cloves; 1 clove)']);
  assert.deepEqual(list('3 large eggs', '1 egg'), ['Eggs (3 large; 1)']);
});

test('German, French and Spanish', () => {
  assert.deepEqual(list('250 g Mehl', '2 EL Mehl'), ['Mehl (250 g; 2 EL)']);
  assert.deepEqual(list('120 g de beurre mou', '30 g de beurre mou'), ['Beurre mou (120 g; 30 g)']);
  assert.deepEqual(list('1 taza de harina', '2 cucharadas de harina'), ['Harina (1 taza; 2 cucharadas)']);
});

test('different things and single lines stay as they are', () => {
  for (const pair of [['1 cup sugar', '1 cup brown sugar'], ['2 eggs', '2 egg yolks'], ['fresh ginger', '1 tsp ground ginger'], ['pinch salt + 1 tsp vanilla', '1 tsp vanilla'], ['1 (14-ounce) can tomatoes', '2 onions']]) assert.deepEqual(list(...pair), pair);
});

test('what is ticked stays apart, and every line can be found again', () => {
  const rows = gather([{ text: '1 tsp salt', checked: true, refs: [1] }, { text: '2 tsp salt', checked: false, refs: [2] }, { text: '3 tsp salt', checked: false, refs: [3] }]);
  assert.deepEqual(rows.map(r => [r.text, r.refs]), [['1 tsp salt', [1]], ['Salt (2 tsp; 3 tsp)', [2, 3]]]);
});

test('a list of everything before the parts is not bought twice', () => {
  const all = ['Flour: 360g', 'Sugar: 80g', 'Salt: 1/2 teaspoon', 'Sesame oil: 1 teaspoon', 'Chili sauce: optional', '360g bread flour', '74g sugar', '1/2 teaspoon salt', '1 teaspoon sugar', '1 teaspoon sesame oil'];
  assert.deepEqual([...listedTwice(all, { 5: 'DOUGH', 8: 'FILLING' })], [[0, [5]], [1, [6, 8]], [2, [7]], [3, [9]]]);
  // A cake without a name, and its frosting
  assert.equal(listedTwice(['2 cups flour', '1 cup sugar', '3 eggs', '1 cup milk', '1 lemon', '8 oz cream cheese', '1 cup sugar'], { 5: 'Frosting' }).size, 0);
  assert.equal(listedTwice(all, {}).size, 0);
  assert.ok(listedTwice([...all.slice(0, 4), 'Instant or active dry yeast: 1 teaspoon', '360g flour', '1 tsp sugar', '1 tsp salt', '1 teaspoon yeast'], { 5: 'DOUGH' }).has(4));
});

test('the same line twice is only missing as often as it is not there', () => {
  assert.deepEqual(missing(['1 tsp salt', '1 tsp salt', '1 egg'], [{ text: '1 tsp Salt' }]), ['1 tsp salt', '1 egg']);
});
