const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { suggest } = require('../tag-words');
const { DataStore } = require('../data-store');

const tags = (name, options, text) => suggest({ name, text }, options).map(s => s.tag);

test('tags are suggested from the words in a recipe name', () => {
  assert.deepEqual(tags('Chicken_Tikka_Masala.pdf').sort(), ['Chicken', 'Indian']);
  assert.ok(tags('Chocolate Chip Cookies.html').includes('Dessert'));
  assert.ok(tags('Crème brûlée.pdf').includes('French'));
  assert.deepEqual(tags('IMG_2041.jpg'), []);
});

test('ingredients with a misleading name are not taken for a dish', () => {
  assert.deepEqual(tags('Chicken Stock.pdf'), []);
  assert.ok(!tags('Crab Cakes.pdf').includes('Dessert'));
  assert.ok(!tags('Blueberry Pancakes.pdf').includes('Dessert'));
});

test('a diet is only suggested when the recipe says so', () => {
  assert.ok(!tags('Lentil Soup.pdf').includes('Vegan'));
  assert.ok(tags('Vegan Lentil Soup.pdf').includes('Vegan'));
  assert.ok(tags('Lentil Soup.pdf', {}, 'An easy gluten-free soup').includes('Gluten-Free'));
});

test('your own tag names are used, and tags you have or closed are left out', () => {
  assert.ok(tags('Tomato Soup.pdf', { library: ['Soups & Stews'] }).includes('Soups & Stews'));
  assert.ok(tags('Apple Pie.pdf', { library: ['baking'] }).includes('baking'));
  assert.deepEqual(tags('Chicken Tikka Masala.pdf', { have: ['Chicken'], dismissed: ['Indian'] }), []);
});

function page() {
  const c = vm.createContext({ console, crypto: globalThis.crypto, window: { addEventListener() {} }, document: { getElementById: () => null, addEventListener() {} } });
  for (const f of ['state.js', 'ingredients.js', 'recipe-text.js', 'cookbook-text.js', 'storage.js', 'cooking.js', 'find.js', 'recipe-search.js', 'library.js']) { vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), c); Object.assign(c, c.window); }
  c.state.metadata = c.normalizeMetadata({});
  c.state.currentPath = c.state.absoluteRootPath = 'R';
  c.state.files = ['a', 'b', 'c'].map((k, i) => ({ path: k, name: k, parentPath: 'R', type: 'pdf', added: [2, 3, 1][i] }));
  c.names = (filters = {}) => { Object.assign(c.state.filters, { status: 'all', tags: [], untagged: false }, filters); return c.getFilteredFiles().map(f => f.name).join(''); };
  return c;
}

test('the search ignores the folders above the library, and puts names before ingredients', () => {
  const c = page();
  const { prepare } = require('../recipe-search');
  c.KitchenSearch = require('../recipe-search');
  c.recipeTexts = new Map([['b', { content: prepare({ ingredients: ['1 apple'] }) }]]);
  c.state.currentPath = c.state.absoluteRootPath = 'C:\\OneDrive\\R';
  c.state.files = [['b', 'Bread', ''], ['c', 'Cake', '\\Apples'], ['d', 'Apple Pie', '']].map(([k, name, f]) => ({ path: k, name, parentPath: 'C:\\OneDrive\\R' + f, type: 'pdf' }));
  const found = (q) => { c.state.searchQuery = q; return c.getFilteredFiles().map(f => f.path).join(''); };
  assert.equal(found('apple'), 'dcb');
  assert.equal(found('one'), '');
  assert.equal(found(' '), 'dbc');
});

test('an open folder shows the recipes in its subfolders', () => {
  const c = page();
  c.state.files = ['R\\A\\1', 'R\\A\\B\\2', 'R\\AB\\3'].map(p => ({ path: p, name: p.slice(-1), parentPath: p.slice(0, -2), type: 'pdf' }));
  c.state.currentPath = 'R\\A';
  assert.equal(c.names(), '12');
});

test('several tags narrow the list down, and untagged recipes can be found', () => {
  const c = page();
  c.state.metadata.tags = { a: ['Soup', 'Vegan'], b: ['Soup'], c: [] };
  assert.equal(c.names({ tags: ['Soup'] }), 'ab');
  assert.equal(c.names({ tags: ['Soup', 'Vegan'] }), 'a');
  assert.equal(c.names({ untagged: true }), 'c');
});

test('a cooked recipe leaves the "Want to cook" list', () => {
  const c = page();
  c.editCooking('a', { want: true });
  assert.equal(c.names({ status: 'want' }), 'a');
  c.addCookedDate('a', '2026-12-30');
  c.addCookedDate('a', '2026-12-31');
  c.addCookedDate('a', '2026-12-30');
  assert.equal(c.names({ status: 'want' }), '');
  assert.equal(c.names({ status: 'cooked' }), 'a');
  assert.equal(c.names({ status: 'never' }), 'bc');
  assert.deepEqual([...c.state.metadata.cooking.a.cooked], ['2026-12-31', '2026-12-30']);
  c.editCooking('b', { note: 'x' });
  c.editCooking('b', { note: '' });
  assert.equal('b' in c.state.metadata.cooking, false);
});

test('sorting by date added and last opened does not change the library order', () => {
  const c = page();
  c.state.metadata.progress = { c: { openedAt: 5 }, a: { openedAt: 9 } };
  c.state.sortBy = 'added-desc';
  assert.equal(c.names(), 'bac');
  c.state.sortBy = 'added-asc';
  assert.equal(c.names(), 'cab');
  c.state.sortBy = 'opened';
  assert.equal(c.names(), 'acb');
  assert.equal(c.state.files.map(f => f.name).join(''), 'abc');
});

test('Continue cooking only knows the last three recipes, and no older one moves up', () => {
  const c = page();
  const now = Date.now();
  c.state.files = ['a', 'b', 'c', 'd', 'e'].map(k => ({ path: k, name: k, parentPath: 'R', type: 'pdf' }));
  c.state.metadata.progress = Object.fromEntries(['a', 'b', 'c', 'd'].map((k, i) => [k, { openedAt: now - i * 1000 }]));
  const shown = () => c.continueFiles().map(f => f.path).join('');
  assert.equal(shown(), 'abc');
  c.editCooking('b', { doneAt: now });
  assert.equal(shown(), 'ac');
  for (const k of ['a', 'c']) c.editCooking(k, { doneAt: now });
  assert.equal(shown(), '');
  c.state.metadata.progress.e = { openedAt: now + 1000 };
  assert.equal(shown(), 'e');
  c.state.metadata.progress.b = { openedAt: now + 2000 };
  assert.equal(shown(), 'be');
});

test('photos of dishes are in the export and come back with the import', () => {
  const dir = () => { const s = new DataStore(fs.mkdtempSync(path.join(os.tmpdir(), 'kk-photo-'))); s.load(); return s; };
  const one = dir(), two = dir();
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]);
  const name = one.savePhoto(jpg);
  one.update({ metadata: { ...one.data.metadata, cooking: { 'C:\\Pie.pdf': { photo: name } } } });
  const exported = JSON.parse(JSON.stringify(one.exportAll()));
  exported.photos['../evil.jpg'] = jpg.toString('base64');
  two.importAll(exported);
  assert.deepEqual(two.readPhoto(name), jpg);
  assert.equal(two.readPhoto('../evil.jpg'), null);
  assert.equal(fs.existsSync(path.join(two.dir, 'evil.jpg')), false);
  assert.equal('photos' in two.data, false);
  assert.throws(() => one.savePhoto(Buffer.from('text')));
  one.flush(); two.flush();
  for (const s of [one, two]) fs.rmSync(s.dir, { recursive: true, force: true });
});
