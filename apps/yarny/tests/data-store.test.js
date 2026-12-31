const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DataStore, renamePattern, movePatterns, photoName } = require('../data-store');

const tmp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yarny-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const put = (file, content = 'x') => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
  return file;
};
const open = (dir) => { const s = new DataStore(dir); s.load(); return s; };

test('moving never replaces a file with the same name', async (t) => {
  const d = tmp(t);
  const a = put(path.join(d, 'a', 'Bee.pdf'), 'mine');
  const c = put(path.join(d, 'a', 'Cat.pdf'), 'cat');
  put(path.join(d, 'b', 'Bee.pdf'), 'other');
  const res = await movePatterns([a, c], path.join(d, 'b'));
  assert.deepEqual(res.skipped, ['Bee.pdf']);
  assert.equal(res.newPaths.length, 1);
  assert.equal(fs.readFileSync(a, 'utf-8'), 'mine');
  assert.equal(fs.readFileSync(path.join(d, 'b', 'Bee.pdf'), 'utf-8'), 'other');
  assert.equal(fs.existsSync(c), false);
});

test('renaming works, keeps the extension, and refuses taken or invalid names', async (t) => {
  const d = tmp(t);
  const a = put(path.join(d, 'Bee.pdf'), 'bee');
  put(path.join(d, 'Cat.pdf'), 'cat');
  assert.equal((await renamePattern(a, 'Cat.pdf')).success, false);
  assert.equal((await renamePattern(a, '../Bee.pdf')).success, false);
  assert.equal((await renamePattern(a, '.pdf')).success, false);
  assert.equal(fs.readFileSync(path.join(d, 'Cat.pdf'), 'utf-8'), 'cat');
  const res = await renamePattern(a, 'Bumble v1.2');
  assert.equal(path.basename(res.newPath), 'Bumble v1.2.pdf');
  const cased = await renamePattern(res.newPath, 'BUMBLE v1.2.pdf');
  assert.equal(cased.success, true);
  assert.ok(fs.readdirSync(d).includes('BUMBLE v1.2.pdf'));
});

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
  put(path.join(d, 'yarny_data.json'), 'broken');
  assert.throws(() => new DataStore(d).load());
  assert.equal(fs.readFileSync(path.join(d, 'yarny_data.json'), 'utf-8'), 'broken');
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

test('import accepts full and older backups, rejects others, and saves a copy first', (t) => {
  const d = tmp(t);
  const s = open(d);
  s.savePhoto('abc.jpg', Buffer.from('photo'));
  s.update({ metadata: { tags: { a: ['1'] }, projects: { a: { photo: 'abc.jpg' } } }, settings: { theme: 'dark' } });
  const full = JSON.parse(JSON.stringify(s.exportAll()));
  s.importAll({ tags: { b: ['old'] }, ratings: {}, bookmarks: {} });
  assert.deepEqual(s.data.metadata.tags, { b: ['old'] });
  assert.ok(s.listBackups().some((n) => n.startsWith('before-import')));
  for (const bad of [{ hello: 1 }, [], null, 'x', { tags: 'nope' }]) assert.throws(() => s.importAll(bad));
  assert.deepEqual(s.data.metadata.tags, { b: ['old'] });
  fs.unlinkSync(s.photoPath('abc.jpg'));
  s.importAll(full);
  assert.deepEqual(s.data.metadata.tags, { a: ['1'] });
  assert.equal(fs.readFileSync(s.photoPath('abc.jpg'), 'utf-8'), 'photo');
  assert.equal(s.photoPath('../x.jpg'), null);
});

test('older data files are combined once, with moved patterns found and unknown ones kept', (t) => {
  const d = tmp(t);
  const lib = path.join(d, 'Docs', 'Crochet');
  const bee = put(path.join(lib, 'Bee.pdf'));
  const cat = put(path.join(lib, 'Sub', 'Cat.pdf'));
  put(path.join(lib, 'One', 'Twin.pdf'));
  put(path.join(lib, 'Two', 'Twin.pdf'));
  const old = put(path.join(d, 'old.json'), {
    metadata: {
      tags: { 'Crochet/Bee.pdf': ['Insect'], 'Crochet/Cat.pdf': ['Pet'], 'Crochet/Twin.pdf': ['T'], 'Crochet/Gone.pdf': ['G'], [bee]: [] },
      bookmarks: { 'Crochet/Bee.pdf': [{ label: 'A', posData: { page: 1 } }] }
    }, tagLibrary: [{ label: 'Pet', color: '#111111' }], prevFolderName: 'Crochet', settings: { theme: 'dark' }
  });
  const recent = put(path.join(d, 'new.json'), {
    metadata: { tags: { [bee]: ['Yellow'] }, bookmarks: { [bee]: [{ label: 'A', posData: { page: 1 } }, { label: 'B', posData: { page: 2 } }] }, rowCounts: { [bee]: 5 } },
    tagLibrary: null, prevFolderName: lib, settings: { theme: 'light' }
  });
  fs.utimesSync(old, 1000, 1000);
  const s = open(path.join(d, 'store'));
  const report = s.importLegacy([recent, old]);
  const m = s.data.metadata;
  assert.deepEqual(m.tags[bee], ['Insect', 'Yellow']);
  assert.deepEqual(m.tags[cat], ['Pet']);
  assert.deepEqual(m.bookmarks[bee].map((b) => b.label), ['A', 'B']);
  assert.equal(m.rowCounts[bee], 5);
  assert.deepEqual(report.unmatched.sort(), ['Crochet/Gone.pdf', 'Crochet/Twin.pdf']);
  assert.deepEqual(s.data.unmatchedLegacy['Crochet/Gone.pdf'], { tags: ['G'] });
  assert.equal(s.data.prevFolderName, lib);
  assert.equal(s.data.settings.theme, 'light');
  assert.ok(s.data.tagLibrary.some((x) => x.label === 'Insect'));
  assert.equal(s.importLegacy([recent, old]), null);
});

test('photo files get a readable, safe name', () => {
  assert.equal(photoName('Lulu the Éléphant!.pdf', 'ab12cd34'), 'lulu-the-elephant-ab12cd34.jpg');
  assert.equal(photoName('../..\\x.pdf', '1'), 'x-1.jpg');
  assert.equal(photoName('かぎ針.pdf', '1'), 'project-1.jpg');
  const s = new DataStore('d');
  for (const n of ['A'.repeat(200) + '.pdf', 'con.pdf', '']) assert.ok(s.photoPath(photoName(n, 'ff')));
});

test('the photo folder can be changed, photos move along, and a failed change leaves everything as it was', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'yarny-photos-'));
  try {
    const s = new DataStore(path.join(root, 'library'));
    s.load();
    s.savePhoto('cat-ab12cd34.jpg', Buffer.from('cat'));
    s.savePhoto('dog-ab12cd34.jpg', Buffer.from('dog'));
    s.update({ metadata: { projects: { a: { photo: 'cat-ab12cd34.jpg' }, b: { photo: 'dog-ab12cd34.jpg' }, c: { photo: 'gone-1.jpg' } } } });
    const mine = path.join(root, 'My photos');
    fs.mkdirSync(mine);
    fs.writeFileSync(path.join(mine, 'holiday.jpg'), 'mine');

    // A different file with the same name: nothing changes.
    fs.writeFileSync(path.join(mine, 'dog-ab12cd34.jpg'), 'other');
    assert.throws(() => s.setPhotoFolder(mine), /already exists/);
    assert.equal(s.photoDir, s.defaultPhotoDir);
    assert.deepEqual(fs.readdirSync(mine).sort(), ['dog-ab12cd34.jpg', 'holiday.jpg']);
    assert.equal(fs.readdirSync(s.defaultPhotoDir).length, 2);
    fs.unlinkSync(path.join(mine, 'dog-ab12cd34.jpg'));

    assert.deepEqual(s.setPhotoFolder(mine), { moved: 2, missing: 1 });
    assert.equal(fs.readdirSync(s.defaultPhotoDir).length, 0);
    assert.equal(fs.readFileSync(s.findPhoto('cat-ab12cd34.jpg'), 'utf-8'), 'cat');
    assert.ok(s.isOwnPhoto(path.join(mine, 'cat-ab12cd34.jpg')) && !s.isOwnPhoto(path.join(mine, 'holiday.jpg')));
    assert.equal(Object.keys(s.exportAll().photos).length, 2);

    // Remembered after a restart, and the user's own photos stay when moving on.
    const again = new DataStore(s.dir);
    again.load();
    assert.equal(again.photoDir, mine);
    assert.throws(() => again.setPhotoFolder(path.join(mine, 'holiday.jpg')));
    assert.equal(again.photoDir, mine);
    assert.deepEqual(again.setPhotoFolder(null), { moved: 2, missing: 1 });
    assert.deepEqual(fs.readdirSync(mine), ['holiday.jpg']);
    assert.equal(again.data.photoFolder, null);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a failed save is tried again without another change', async (t) => {
  const d = tmp(t);
  const s = open(d);
  const block = s.file + '.tmp';
  fs.rmSync(block, { recursive: true, force: true });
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
