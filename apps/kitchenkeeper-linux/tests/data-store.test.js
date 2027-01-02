const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DataStore, renameRecipe, renameFolder, createFolder, transferRecipes, saveNewFile } = require('../data-store');

const tmp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitchenkeeper-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  return dir;
};
const put = (file, content = 'x') => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
  return file;
};
const open = (dir) => { const s = new DataStore(dir); s.load(); return s; };

test('changes to different parts are all saved', (t) => {
  const d = tmp(t);
  const s = open(d);
  s.update({ metadata: { tags: { a: ['x'] } } });
  s.update({ tagLibrary: [{ label: 'x' }] });
  s.flush();
  const again = open(d);
  assert.deepEqual(again.data.metadata.tags.a, ['x']);
  assert.equal(again.data.tagLibrary.length, 1);
});

test('a damaged file is kept aside and the newest backup is restored', (t) => {
  const d = tmp(t);
  const s = open(d);
  s.update({ metadata: { tags: { a: ['good'] } } });
  s.flush();
  s.dailyBackup();
  fs.writeFileSync(s.file, '{"metadata": {"ta');
  const again = new DataStore(d);
  assert.equal(again.load().recovered, true);
  assert.deepEqual(again.data.metadata.tags.a, ['good']);
  assert.ok(fs.readdirSync(again.backupDir).some((n) => n.startsWith('damaged-')));
});

test('a damaged file without any backup is never overwritten', (t) => {
  const d = tmp(t);
  put(path.join(d, 'kv_data.json'), 'broken');
  assert.throws(() => new DataStore(d).load());
  assert.equal(fs.readFileSync(path.join(d, 'kv_data.json'), 'utf-8'), 'broken');
});

test('the daily backup holds the state before the first change, and old ones are removed', (t) => {
  const d = tmp(t);
  const s = open(d);
  s.data.metadata = { tags: { a: ['before'] } };
  s.dirty = true;
  s.flush();
  for (let i = 0; i < 35; i++) {
    const f = put(path.join(s.backupDir, `daily-2020-01-${i}.json`), {});
    fs.utimesSync(f, 1000 + i, 1000 + i);
  }
  s.update({ metadata: { tags: { a: ['after'] } } });
  s.flush();
  const daily = s.listBackups();
  assert.equal(daily.length, 30);
  assert.deepEqual(s.newestReadableBackup().metadata.tags.a, ['before']);
});

test('a failed save is tried again without another change', async (t) => {
  const d = tmp(t);
  const s = open(d);
  const block = s.file + '.tmp';
  fs.rmSync(block, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  fs.mkdirSync(block);
  t.mock.method(console, 'error', () => {});
  s.update({ metadata: { tags: { a: ['kept'] } } });
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(s.dirty, true);
  fs.rmdirSync(block);
  await new Promise((r) => setTimeout(r, 3300));
  assert.equal(s.dirty, false);
  assert.deepEqual(open(d).data.metadata.tags.a, ['kept']);
});

test('data restored from a backup is written back at once', (t) => {
  const d = tmp(t);
  const s = open(d);
  s.update({ metadata: { tags: { a: ['good'] } } });
  s.flush();
  s.dailyBackup();
  fs.rmSync(s.file);
  new DataStore(d).load();
  assert.deepEqual(JSON.parse(fs.readFileSync(s.file, 'utf-8')).metadata.tags.a, ['good']);
});

test('the data file of the older version is kept once, untouched', (t) => {
  const d = tmp(t);
  const old = '{"metadata":{"tags":{"a":["x"]}},"settings":{"theme":"dark"}}';
  put(path.join(d, 'kv_data.json'), old);
  const s = open(d);
  s.update({ metadata: {} });
  s.flush();
  open(d);
  assert.equal(fs.readFileSync(path.join(d, 'kv_data-before-1.4.0.json'), 'utf-8'), old);
  assert.equal(s.data.settings.theme, 'dark');
});

test('import accepts full and older backups, rejects others, and saves a copy first', (t) => {
  const s = open(tmp(t));
  s.update({ metadata: { tags: { a: ['1'] }, annotations: { a: { page_1: 'less salt' } }, hiddenFolders: ['h'] }, tagLibrary: [{ label: '1' }], settings: { theme: 'dark', resolvedAbsolutePath: 'C:\\Mine' } });
  const full = JSON.parse(JSON.stringify(s.exportAll()));
  s.importAll({ tags: { b: ['old'] }, ratings: {}, bookmarks: {} });
  assert.deepEqual(s.data.metadata.tags, { b: ['old'] });
  assert.equal(s.data.settings.theme, 'dark');
  assert.ok(s.listBackups().some((n) => n.startsWith('before-import')));
  for (const bad of [{ hello: 1 }, [], null, 'x', { tags: 'nope' }, { metadata: {} }]) assert.throws(() => s.importAll(bad));
  assert.deepEqual(s.data.metadata.tags, { b: ['old'] });
  full.settings.resolvedAbsolutePath = 'X:\\Other computer';
  s.importAll(full);
  assert.equal(s.data.metadata.annotations.a.page_1, 'less salt');
  assert.deepEqual(s.data.metadata.hiddenFolders, ['h']);
  assert.equal(s.data.settings.resolvedAbsolutePath, 'C:\\Mine');
});

test('moving and copying never replace a file with the same name', async (t) => {
  const d = tmp(t);
  const a = put(path.join(d, 'a', 'Pie.pdf'), 'mine');
  const c = put(path.join(d, 'a', 'Soup.pdf'), 'soup');
  put(path.join(d, 'b', 'Pie.pdf'), 'other');
  const copied = await transferRecipes([a], path.join(d, 'b'), true);
  const res = await transferRecipes([a, c], path.join(d, 'b'));
  assert.deepEqual([copied.skipped, res.skipped], [['Pie.pdf'], ['Pie.pdf']]);
  assert.equal(res.newPaths.length, 1);
  assert.equal(fs.readFileSync(a, 'utf-8'), 'mine');
  assert.equal(fs.readFileSync(path.join(d, 'b', 'Pie.pdf'), 'utf-8'), 'other');
  assert.equal(fs.existsSync(c), false);
});

test('a move to another drive copies the file and then removes the original', async (t) => {
  const d = tmp(t);
  const a = put(path.join(d, 'a', 'Pie.pdf'), 'mine');
  t.mock.method(fs.promises, 'rename', async () => { throw Object.assign(new Error('other drive'), { code: 'EXDEV' }); });
  const res = await transferRecipes([a], path.join(d, 'b'));
  assert.equal(res.newPaths.length, 1);
  assert.equal(fs.readFileSync(path.join(d, 'b', 'Pie.pdf'), 'utf-8'), 'mine');
  assert.equal(fs.existsSync(a), false);
});

test('renaming keeps spaces and dots, and refuses taken or invalid names', async (t) => {
  const d = tmp(t);
  const a = put(path.join(d, 'Pie.pdf'), 'pie');
  put(path.join(d, 'Soup.pdf'), 'soup');
  // On Linux "soup" and "Soup" are two different names.
  const taken = process.platform === 'linux' ? ['Soup'] : ['Soup', 'soup.PDF'];
  for (const bad of [...taken, '../Pie', '.pdf', '', '.hidden', 'a:b', 'con']) {
    assert.equal((await renameRecipe(a, bad)).success, false, bad);
  }
  assert.equal(fs.readFileSync(path.join(d, 'Soup.pdf'), 'utf-8'), 'soup');
  const res = await renameRecipe(a, 'Apple Pie v1.2');
  assert.equal(path.basename(res.newPath), 'Apple Pie v1.2.pdf');
  assert.equal((await renameRecipe(res.newPath, 'APPLE Pie v1.2')).success, true);
  assert.ok(fs.readdirSync(d).includes('APPLE Pie v1.2.pdf'));
});

test('folders are renamed and created without touching another folder', async (t) => {
  const d = tmp(t);
  put(path.join(d, 'Cakes', 'Pie.pdf'));
  put(path.join(d, 'Soups', 'Soup.pdf'));
  assert.equal((await renameFolder(path.join(d, 'Cakes'), process.platform === 'linux' ? 'Soups' : 'soups')).success, false);
  assert.equal((await renameFolder(path.join(d, 'Cakes'), 'Cakes.')).success, false);
  assert.equal((await renameFolder(path.join(d, 'Cakes'), 'Cakes & Pies')).newPath, path.join(d, 'Cakes & Pies'));
  assert.ok(fs.existsSync(path.join(d, 'Cakes & Pies', 'Pie.pdf')));
  assert.equal((await createFolder(d, 'Main dishes')).success, true);
  assert.equal((await createFolder(d, 'Soups')).success, false);
  assert.equal((await createFolder(d, '..\\Out')).success, false);
});

test('a web page with a known title is saved beside the earlier one', async (t) => {
  const d = tmp(t);
  const one = await saveNewFile(d, 'Best Pie? | My "Blog"', '.html', '1');
  const two = await saveNewFile(d, 'Best Pie? | My "Blog"', '.html', '2');
  assert.deepEqual([one, two].map((f) => path.basename(f)), ['Best Pie My Blog.html', 'Best Pie My Blog (2).html']);
  assert.deepEqual([one, two].map((f) => fs.readFileSync(f, 'utf-8')), ['1', '2']);
  assert.equal(path.basename(await saveNewFile(d, '...', '.html', '')), 'Recipe.html');
  assert.equal(path.dirname(await saveNewFile(d, '../../Out', '.html', '')), d);
});
