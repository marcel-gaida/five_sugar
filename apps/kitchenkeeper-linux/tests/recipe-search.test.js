const test = require('node:test');
const assert = require('node:assert/strict');
const { match, reason, uses, prepare, splitWanted, parts } = require('../recipe-search');

const cake = prepare({ ingredients: ['2 eggs', '1 tsp vanilla extract', '200 g flour', 'Crème fraîche'], text: 'Whisk the eggs in one bowl. Bake in a springform tin for 40 minutes. Leave it to cool on a rack.' });
const find = (q, name = 'Lemon Cake', others = [], content = cake) => match(q, { name, others, content });

test('a name comes before an ingredient, and an ingredient before the text', () => {
  assert.equal(find('lemon').rank, 0);
  assert.equal(find('citrus', 'Lemon Cake', ['Citrus']).rank, 1);
  assert.equal(find('vanilla').rank, 2);
  assert.equal(find('vanilla').line, '1 tsp vanilla extract');
  assert.equal(find('springform').rank, 3);
  assert.match(reason(find('springform'), cake), /springform tin/);
  assert.equal(find('chocolate'), null);
});

test('words that are in every recipe only count in names', () => {
  assert.equal(find('one'), null);
  assert.equal(find('recipe'), null);
  assert.equal(find('one', 'One Pot Pasta').rank, 0);
  assert.equal(find('one', 'Scones'), null);
});

test('every word has to be found, in any place', () => {
  assert.equal(find('lemon vanilla').rank, 2);
  assert.equal(find('lemon chocolate'), null);
  assert.equal(find('cake lemon').rank, 0);
});

test('plural, accents and parts of a name', () => {
  assert.equal(find('egg').rank, 2);
  assert.equal(find('creme fraiche').rank, 2);
  assert.equal(find('strawberries', 'Strawberry Jam').rank, 0);
  assert.equal(find('tomatoes', 'Tomato Soup').rank, 0);
  assert.equal(find('cake', 'Cheesecake').rank, 1);
  assert.equal(find('eggs', 'Eggplant Bake', [], null), null);
  assert.equal(find('cookies', 'Oat Cookie').rank, 0);
  assert.equal(find('butter', 'Butternut Squash').rank, 1);
});

test('odd characters in a search do no harm', () => {
  for (const q of ['(', '*', '\\', '[a', '   ', '"']) assert.equal(find(q), null);
  assert.deepEqual(parts('A (b) c', '('), [['A (b) c', false]]);
});

test('the found words are marked', () => {
  assert.deepEqual(parts('Lemon Cheesecake', 'lemon'), [['Lemon', true], [' Cheesecake', false]]);
  assert.deepEqual(parts('Cheesecake', 'cake'), [['Cheese', false], ['cake', true]]);
});

test('what can I cook with', () => {
  assert.deepEqual(splitWanted('eggs, flour and butter, eggs'), ['eggs', 'flour', 'butter']);
  assert.deepEqual(uses(['eggs', 'flour', 'butter'], cake), ['eggs', 'flour']);
  assert.deepEqual(uses(['vanilla sugar'], cake), []);
  assert.deepEqual(uses(['springform'], cake), []);
  assert.deepEqual(uses(['egg', 'lemon'], prepare({ ingredients: ['1 eggplant', '1 cup lemonade', '2 lemons'] })), ['lemon']);
  assert.deepEqual(uses(['rice'], prepare({ text: 'Cook the rice.' })), ['rice']);
});