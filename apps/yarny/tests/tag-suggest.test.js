const test = require('node:test');
const assert = require('node:assert/strict');
const { suggest, nameIsEnough } = require('../tag-suggest.js');

const tags = (name, options, text) => suggest({ name, text }, options).map((s) => s.tag);

test('topics come from the file name', () => {
  assert.deepEqual(tags('Ana the Sunflower.pdf'), ['Plants']);
  assert.deepEqual(tags('Tiny Corgi.pdf'), ['Pets']);
  assert.deepEqual(tags('Lulu the Elephant.pdf'), ['Animals']);
  assert.deepEqual(tags('Billy the Octopus.pdf'), ['Sea Creatures']);
  assert.deepEqual(tags('Alice the Strawberry.pdf'), ['Fruit', 'Food']);
});

test('longer phrases win over the words inside them', () => {
  assert.deepEqual(tags('Hot Dog.pdf'), ['Food']);
  assert.ok(!tags('Starfish.pdf').includes('Space'));
  assert.ok(!tags('Lee - Harry Potter Crochet Pattern Book.pdf').includes('Toys & Props'));
});

test('your own tag names are used, and existing or dismissed ones are left out', () => {
  const mine = { library: ['Plant', 'Plants', 'Amigurumi'], used: { Plant: 15, Plants: 2 } };
  assert.deepEqual(tags('Cactus.pdf', mine), ['Plant']);
  assert.deepEqual(tags('Cactus.pdf', { ...mine, have: ['Plants'] }), []);
  assert.deepEqual(tags('Cactus.pdf', { ...mine, dismissed: ['Plant'] }), []);
  assert.deepEqual(tags('Amigurumi basics.pdf', mine), []);
});

test('the text is used only when the name says nothing', () => {
  const otter = 'Sew the walrus. The walrus has tusks. Finish the walrus.';
  assert.equal(nameIsEnough('Pattern 12.pdf'), false);
  assert.deepEqual(suggest({ name: 'Pattern 12.pdf', text: otter }), [{ tag: 'Sea Creatures', reason: '"walrus" in the text' }]);
  assert.deepEqual(tags('Tiny Cactus.pdf', {}, otter), ['Plants']);
  assert.deepEqual(tags('Pattern 12.pdf', {}, 'Meet the walrus. Sew it.'), [], 'one mention is not enough');
  assert.deepEqual(tags('Pattern 12.pdf', {}, 'Work the shell stitch. Popcorn stitch. Attach safety eyes, 4 mm hook. Leave a tail.'), []);
});

test('filler words in the text count for nothing, rare words decide', () => {
  const filler = 'Hat egg hen ball toy book yarn 2 mm hook safety eyes needle. '.repeat(20);
  assert.deepEqual(tags('Pattern 12.pdf', {}, filler), []);
  assert.deepEqual(tags('Pattern 12.pdf', {}, filler + 'Sew the stork. The stork is done.'), ['Birds']);
  assert.deepEqual(tags('Pattern 12.pdf', {}, 'The cat has a tail. Give the cat ears. Now the cat is done.'), ['Pets']);
});

test('several guesses from the text are ranked, and the top one is marked', () => {
  const list = suggest({ name: 'Pattern 12.pdf', text: 'Otter, otter, otter, koala, koala. Stork, stork, stork.' });
  assert.deepEqual(list.map((s) => [s.tag, !!s.best]), [['Animals', true], ['Birds', false]]);
  const book = 'walrus walrus koala koala stork stork cactus cactus pizza pizza';
  assert.ok(suggest({ name: 'Pattern 12.pdf', text: book }).length <= 3);
});
