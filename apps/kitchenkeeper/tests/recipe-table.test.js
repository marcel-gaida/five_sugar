const test = require('node:test');
const assert = require('node:assert');
const T = require('../recipe-table.js');

/** "bake(fold(eggs, flour))" with the start of every ingredient. */
const show = (t, n) => (n.id[0] === 'i' ? n.text : `${n.text}[${[...t.rows, ...t.steps].filter(k => k.into === n.id).map(k => show(t, k)).join(' | ')}]`);
const roots = (t) => t.steps.filter(s => !s.into).map(s => show(t, s));
const make = (ingredients, steps) => T.fromRecipe({ ingredients: ingredients.join('\n'), steps: steps.join('\n') });

const BREAD = [['1/2 cup butter, softened', '1 cup sugar', '2 eggs', '3 ripe bananas, mashed', '1 tsp vanilla extract', '2 cups flour', '1 tsp baking soda', '1/2 tsp salt'],
  ['Preheat oven to 350°F. Grease a loaf pan.', 'Cream the butter and sugar. Beat in the eggs.', 'In a small bowl, stir together the bananas and vanilla, then add to the butter mixture.',
    'Whisk together the flour, baking soda, and salt. Fold the dry ingredients into the batter.', 'Pour into the pan and bake for 60 minutes.']];

test('bowls are made apart and come together', () => {
  const t = make(...BREAD);
  assert.deepStrictEqual(t.prep, ['Preheat oven to 350°F', 'Grease a loaf pan']);
  assert.deepStrictEqual(roots(t), ['bake, 60 min[fold[add[beat in[2 eggs | cream[1/2 cup butter, softened | 1 cup sugar]] | stir together[3 ripe bananas, mashed | 1 tsp vanilla extract]] | whisk together[2 cups flour | 1 tsp baking soda | 1/2 tsp salt]]]']);
  assert.deepStrictEqual(T.layout(t).loose, []);
});

test('every place of the table is filled once', () => {
  const t = make(...BREAD);
  T.addStep(t, 'i3');
  for (const block of T.layout(t).blocks) {
    const filled = block.lines.map(() => Array(block.columns).fill(0));
    block.lines.forEach((line, y) => {
      for (const c of line) {
        const x = filled[y].indexOf(0); // where the browser puts it
        for (let i = 0; i < c.rows; i++) for (let k = 0; k < c.columns; k++) filled[y + i][x + k]++;
      }
    });
    assert.ok(filled.flat().every(n => n === 1));
  }
});

test('parts, groups of ingredients and short notes', () => {
  const t = make(['Cake:', '1 cup butter', '2 cups sugar', '3 cups cake flour', '1 tbsp baking powder', '1 cup milk', 'Frosting:', '1/2 cup butter', '1 cup brown sugar'],
    ['Cake:', 'Cream butter + sugar 3-5 min.', 'Whisk dry ingredients. Alternate dry ingredients + milk into batter.', 'Bake 25 min.', 'Frosting:', 'Boil butter, brown sugar 2 minutes.', 'Assemble:', 'Frost cake with the frosting.']);
  assert.deepStrictEqual(roots(t), ['frost[bake, 25 min[alternate[1 cup milk | cream, 3-5 min[1 cup butter | 2 cups sugar] | whisk[3 cups cake flour | 1 tbsp baking powder]]] | boil, 2 min[1/2 cup butter | 1 cup brown sugar]]']);
  assert.strictEqual(T.layout(t).blocks[0].title, 'Cake'); // and not "Assemble"
});

test('French: the noun comes first', () => {
  const t = make(['120 gr de beurre mou', '90 gr de sucre glace', "30 gr de poudre d'amande", '150 gr de crème liquide'],
    ["Pétrir le beurre en incorporant le sucre glace. Ajouter la poudre d'amande.", 'Dans une casserole, porter à ébullition la crème.']);
  assert.deepStrictEqual(t.rows.map(r => r.into), ['s1', 's1', 's2', 's3']);
  assert.strictEqual(t.steps[2].text, 'porter à ébullition');
});

test('the right one of two similar ingredients', () => {
  const t = make(['1 tsp sesame oil', '1/4 cup canola oil', '2 tbsp peanut butter', '1 tbsp butter', '8 ounces noodles'], ['Heat the vegetable oil and butter.', 'Add the noodles.', 'Stir in the peanut butter and sesame oil.']);
  assert.deepStrictEqual(t.rows.map(r => r.into), ['s3', 's1', 's3', 's1', 's2']);
});

test('lines that are there twice, and an ingredient that no step names', () => {
  const t = make(['Flour: 360g', 'Salt: 1 tsp', 'Milk: 1 cup', 'Parsley: some', '360g flour', '1 tsp salt', '1 cup milk', '1 handful parsley'],
    ['Whisk the flour and salt in a', 'Whisk the flour and salt in a bowl.', 'Add the milk.', 'Add the milk.']);
  assert.deepStrictEqual(t.rows.map(r => r.text), ['360g flour', '1 tsp salt', '1 cup milk', '1 handful parsley']);
  assert.strictEqual(t.steps.length, 2);
  assert.deepStrictEqual(T.layout(t).loose.map(r => r.text), ['1 handful parsley']);
});

test('nothing can go into itself, and removing a step keeps what was in it', () => {
  const t = make(...BREAD);
  const last = t.steps.find(s => !s.into);
  assert.deepStrictEqual(T.targets(t, last.id), []);
  const cream = t.rows[0].into, next = T.find(t, cream).into;
  assert.ok(!T.targets(t, next).some(s => s.id === cream));
  T.remove(t, cream);
  assert.strictEqual(t.rows[0].into, next);
  const row = T.addRow(t, 'i1');
  assert.deepStrictEqual([row.into, t.rows[1]], [next, row]);
  const end = T.addStep(t);
  assert.strictEqual(last.into, end.id);
  assert.strictEqual(new Set([...t.rows, ...t.steps].map(n => n.id)).size, t.rows.length + t.steps.length);
});

test('texts without a recipe do not fail', () => {
  for (const r of [{}, { ingredients: '', steps: 'Mix.' }, { ingredients: 'Salt', steps: '' }]) {
    const t = T.fromRecipe(r);
    assert.ok(T.layout(t));
  }
});

test('the table for a page of a cookbook has every box with its own text, and its corrections', () => {
  const table = { prep: ['Heat the oven.'], rows: [{ id: 'i1', text: '2 cups flour', into: 's1' }, { id: 'i2', text: '1 egg', into: 's2' }, { id: 'i3', text: 'Salt', into: '' }],
    steps: [{ id: 's1', text: 'sift', into: 's2' }, { id: 's2', text: 'bake, 350\u00b0F', into: '', title: 'Cake' }] };
  const made = T.forBook({ ingredients: 'x', steps: 'y', table }, (text, isStep) => `${isStep ? 's' : 'r'}:${text}`);
  assert.deepEqual(made.prep, ['s:Heat the oven.']);
  assert.deepEqual(made.loose, ['r:Salt']);
  assert.equal(made.blocks[0].title, 'Cake');
  assert.deepEqual(made.blocks[0].lines.map((l) => l.map((c) => `${c.text} ${c.rows}x${c.columns}`)), [['r:2 cups flour 1x1', 's:sift 1x1', 's:bake, 350\u00b0F 2x1'], ['r:1 egg 1x2']]);
  assert.equal(T.forBook({ ingredients: '1 egg', steps: 'Beat the egg.' }).blocks[0].lines[0][0].text, '1 egg');
});

test('"Halve" is a step', () => {
    assert.match(roots(make(['2 tomatoes', '1 tsp salt'], ['Halve the tomatoes.', 'Mix the tomatoes and the salt.']))[0], /halve\[2 tomatoes\]/);
});
