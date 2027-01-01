const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

/** The page scripts that hold and move the details, without a window. */
function page() {
  const c = vm.createContext({ console, crypto: globalThis.crypto, document: { getElementById: () => null, addEventListener() {} } });
  for (const f of ['state.js', 'ingredients.js', 'recipe-text.js', 'cookbook-text.js', 'storage.js', 'bulk.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), c);
  c.state.metadata = c.normalizeMetadata({});
  return c;
}
const plain = (x) => JSON.parse(JSON.stringify(x));

test('the page and the data store know the same kinds of details', () => {
  assert.deepEqual(plain(page().PATH_MAPS), require('../data-store').PATH_MAPS);
});

test('every kind of detail follows a renamed or moved recipe', () => {
  const c = page();
  for (const k of c.PATH_MAPS) c.state.metadata[k] = { 'C:\\R\\Pie.pdf': k, 'C:\\R\\Other.pdf': 'other' };
  c.state.metadata.hiddenRecipes = ['C:\\R\\Pie.pdf'];
  c.state.selection.add('C:\\R\\Pie.pdf');
  c.state.viewer.activeFile = { path: 'C:\\R\\Pie.pdf', name: 'Pie.pdf', parentPath: 'C:\\R' };
  c.moveDetails('C:\\R\\Pie.pdf', 'C:\\R\\Cakes\\Tart.pdf');
  for (const k of c.PATH_MAPS) assert.deepEqual(plain(c.state.metadata[k]), { 'C:\\R\\Cakes\\Tart.pdf': k, 'C:\\R\\Other.pdf': 'other' });
  assert.deepEqual(plain(c.state.metadata.hiddenRecipes), ['C:\\R\\Cakes\\Tart.pdf']);
  assert.deepEqual([...c.state.selection], ['C:\\R\\Cakes\\Tart.pdf']);
  assert.deepEqual(plain(c.state.viewer.activeFile), { path: 'C:\\R\\Cakes\\Tart.pdf', name: 'Tart.pdf', parentPath: 'C:\\R\\Cakes' });
});

test('details of a deleted file never stick to another recipe', () => {
  const c = page();
  c.state.metadata.tags = { 'C:\\R\\New.pdf': ['deleted recipe'] };
  c.moveDetails('C:\\R\\Pie.pdf', 'C:\\R\\New.pdf');
  assert.deepEqual(plain(c.state.metadata.tags), {});
});

test('a renamed folder keeps the details, icons and settings of everything in it', () => {
  const c = page();
  c.state.metadata.tags = { 'C:\\R\\Cakes\\a.pdf': ['1'], 'C:\\R\\Cakes\\Tall\\b.pdf': ['2'], 'C:\\R\\Cakes 2\\c.pdf': ['3'] };
  c.state.metadata.folderIcons = { 'C:\\R\\Cakes': 'x', 'C:\\R\\Cakes 2': 'y' };
  c.state.metadata.hiddenFolders = ['C:\\R\\Cakes\\Tall'];
  c.state.settings.defaultWebRecipePath = 'C:\\R\\Cakes\\Tall';
  c.state.currentPath = 'C:\\R\\Cakes';
  for (const name of ['Baking', 'BAKING']) {
    c.moveFolderDetails(c.state.currentPath, 'C:\\R\\' + name);
    assert.deepEqual(plain(c.state.metadata.tags), { ['C:\\R\\' + name + '\\a.pdf']: ['1'], ['C:\\R\\' + name + '\\Tall\\b.pdf']: ['2'], 'C:\\R\\Cakes 2\\c.pdf': ['3'] });
    assert.deepEqual(plain(c.state.metadata.folderIcons), { ['C:\\R\\' + name]: 'x', 'C:\\R\\Cakes 2': 'y' });
    assert.deepEqual(plain(c.state.metadata.hiddenFolders), ['C:\\R\\' + name + '\\Tall']);
    assert.equal(c.state.settings.defaultWebRecipePath, 'C:\\R\\' + name + '\\Tall');
    assert.equal(c.state.currentPath, 'C:\\R\\' + name);
  }
});

test('recipes without stars come last in both directions, and the filter knows exact, minimum and none', () => {
  const c = page();
  c.window = { addEventListener() {} };
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'library.js'), 'utf8'), c);
  for (const f of ['cooking.js', 'find.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), c);
  c.state.currentPath = c.state.absoluteRootPath = 'C:\\R';
  const stars = { a: 0, b: 5, c: 1, d: 3, e: 0 };
  c.state.files = Object.keys(stars).map(k => ({ path: 'C:\\R\\' + k + '.pdf', name: k + '.pdf', ext: '.pdf', parentPath: 'C:\\R' }));
  for (const f of c.state.files) if (stars[f.name[0]]) c.state.metadata.ratings[f.path] = stars[f.name[0]];
  const list = (sort, rating = '0') => { c.state.sortBy = sort; c.state.filters.rating = rating; return c.getFilteredFiles().map(f => f.name[0]).join(''); };
  assert.equal(list('rating-asc'), 'cdbae');
  assert.equal(list('rating-desc'), 'bdcae');
  assert.equal(list('name-asc', '3'), 'd');
  assert.equal(list('name-asc', '3+'), 'bd');
  assert.equal(list('name-asc', '1+'), 'bcd');
  assert.equal(list('name-asc', 'none'), 'ae');
});

test('a cover from an imported backup is only ever a picture', () => {
  const good = 'data:image/jpeg;base64,/9j/4AAQ+w==';
  const { customThumbnails } = page().normalizeMetadata({ customThumbnails: {
    a: good, b: 'https://example.com/spy.png', c: 'data:image/png;base64,AA" onerror="x', d: 'data:image/svg+xml;base64,AAAA', e: 5
  } });
  assert.deepEqual(plain(customThumbnails), { a: good });
});
