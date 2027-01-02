const test = require('node:test');
const assert = require('node:assert/strict');
const { setFactor, asWritten, whileAsWritten, madeNow, stepsWithAmounts, unchanged } = require('../cookbook-servings');
const { usedIn, assign } = require('../cookbook-text');

const recipe = () => ({ title: 'Soup', yield: '4 servings', ingredients: 'Soup:\n2 cups water\n1/3 cup cream\n3 eggs\nsalt to taste', steps: 'Soup:\nHeat 2 cups of the water for 10 minutes.\nStir.\nAdd 3 eggs at 350°F.', note: 'My note' });

test('a cookbook recipe for 4 is made for 2, and back as written', () => {
  const draft = recipe();
  setFactor(draft, 0.5);
  assert.equal(draft.yield, '2 servings');
  assert.deepEqual(draft.ingredients.split('\n').slice(0, 2), ['Soup:', '1 cup water']);
  assert.match(draft.ingredients, /1 ?[½1]\/?2? eggs/);
  assert.match(draft.note, /^My note\nThe ingredients are for 2 servings\. The original recipe makes 4 servings\./);
  assert.equal(draft.steps, recipe().steps);
  assert.deepEqual(madeNow(draft), { number: 2, unit: 'servings' });
  assert.equal(unchanged(draft), 1);
  setFactor(draft, 1);
  assert.deepEqual(draft, recipe());
});

test('changing the amount again starts from the original and not from rounded numbers', () => {
  const draft = recipe();
  for (const factor of [0.3, 0.7, 1.75, 0.1, 3]) setFactor(draft, factor);
  const direct = recipe();
  setFactor(direct, 3);
  assert.deepEqual(draft, direct);
  assert.equal(draft.note.split('\n').length, 2);
});

test('a line that was edited for the small version is kept and scaled from there', () => {
  const draft = recipe();
  setFactor(draft, 0.5);
  draft.ingredients = draft.ingredients.replace(/^.*eggs$/m, '2 small eggs');
  setFactor(draft, 1);
  assert.match(draft.ingredients, /^4 small eggs$/m);
  assert.match(draft.ingredients, /^1\/3 cup cream$/m);
  setFactor(draft, 0.5);
  assert.match(draft.ingredients, /^2 small eggs$/m);
});

test('the sentence in the note stays away when it was taken out', () => {
  const draft = recipe();
  setFactor(draft, 0.5);
  draft.note = 'My note';
  setFactor(draft, 2);
  assert.equal(draft.note, 'My note');
  whileAsWritten(draft, () => {});
  assert.equal(draft.note, 'My note');
  setFactor(draft, 3);
  assert.equal(draft.note, 'My note');
});

test('lines of the original are still found, and new ones get the chosen amount', () => {
  const draft = recipe();
  setFactor(draft, 0.5);
  const all = ['2 cups water', '1/3 cup cream', '3 eggs', 'salt to taste', '4 cups stock'].map(text => ({ text, para: true }));
  assert.equal(usedIn(draft, all[0].text, all, 0), '');
  assert.equal(usedIn(asWritten(draft), all[0].text, all, 0), 'ingredients');
  whileAsWritten(draft, () => assign(draft, 'ingredients', [all[4]], all, 4));
  assert.match(draft.ingredients, /^2 cups stock$/m);
  assert.match(draft.ingredients, /^1 cup water$/m);
  assert.equal(draft.note.split('\n').length, 2);
});

test('a corrected table changes with the recipe', () => {
  const draft = { ...recipe(), table: { prep: [], rows: [{ id: 'r1', text: '2 cups cold water', into: 's1' }], steps: [{ id: 's1', text: 'heat', into: '' }] } };
  setFactor(draft, 0.5);
  assert.equal(draft.table.rows[0].text, '1 cup cold water');
  setFactor(draft, 1);
  assert.equal(draft.table.rows[0].text, '2 cups cold water');
});

test('a recipe without a yield can be halved too', () => {
  const draft = { ingredients: '500 g Mehl' };
  setFactor(draft, 0.5);
  assert.equal(draft.ingredients, '250 g Mehl');
  assert.equal(madeNow(draft), null);
  assert.match(draft.note, /^The ingredients are for half the recipe\./);
});

test('steps that name an amount are found in four languages', () => {
  assert.deepEqual(stepsWithAmounts(recipe()), [1, 3]);
  assert.deepEqual(stepsWithAmounts({ steps: '200 g Mehl zugeben.\n20 Minuten backen.\nAjouter 2 cuillères de sucre.\nAñadir 3 huevos.\nBake at 350°F in a 9-inch pan.' }), [1, 3, 4]);
  const salad = { ingredients: '1 lemon, halved\n2 chicken breasts', steps: 'Fill the pot \u2154 full and wait 10 minutes.\nAdd the juice of \u00bd lemon.\nCook 2 chicken breasts.' };
  assert.deepEqual(stepsWithAmounts(salad), [2, 3]);
});
