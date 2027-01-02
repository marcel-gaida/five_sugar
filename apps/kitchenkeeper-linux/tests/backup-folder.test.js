const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DataStore } = require('../data-store.js');

const setup = (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kitchenkeeper-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const lib = path.join(root, 'library');
  const chosen = path.join(root, 'My backups');
  const s = new DataStore(lib);
  s.load();
  s.data = { metadata: { tags: { a: ['good'] } } };
  s.dirty = true;
  s.flush();
  s.dailyBackup();
  return { root, lib, chosen, s };
};
const reopen = (lib) => { const s = new DataStore(lib); return Object.assign(s, { result: s.load() }); };
const names = (dir) => fs.readdirSync(dir).sort();

test('existing backups move to the chosen folder and new ones go there', (t) => {
  const { lib, chosen, s } = setup(t);
  s.safetyBackup('clear');
  fs.writeFileSync(path.join(s.defaultBackupDir, 'damaged-2026-01-02_030405-006.json'), 'x');
  fs.writeFileSync(path.join(s.defaultBackupDir, 'daily-2020-01-05.json'), '{}');
  fs.utimesSync(path.join(s.defaultBackupDir, 'daily-2020-01-05.json'), 5000, 5000);
  const before = names(s.defaultBackupDir);
  assert.deepEqual(s.setBackupFolder(chosen), { moved: 4, unreachable: false });
  assert.deepEqual(names(chosen), before);
  assert.deepEqual(names(s.defaultBackupDir), []);
  assert.equal(fs.statSync(path.join(chosen, 'daily-2020-01-05.json')).mtimeMs, 5000000);
  const again = reopen(lib);
  assert.deepEqual(again.backupStatus(), { path: chosen, isDefault: false, available: true });
  assert.equal(path.dirname(again.safetyBackup('import')), chosen);
  again.setBackupFolder(null);
  assert.deepEqual(names(chosen), []);
  assert.equal(reopen(lib).backupStatus().isDefault, true);
});

test('files already in the chosen folder are kept, whatever they are', (t) => {
  const { chosen, s } = setup(t);
  const daily = names(s.defaultBackupDir)[0];
  fs.mkdirSync(chosen);
  fs.writeFileSync(path.join(chosen, daily), '{"other":1}');
  fs.writeFileSync(path.join(chosen, 'daily-notes.json'), 'mine');
  s.setBackupFolder(chosen);
  assert.deepEqual(names(chosen), [daily, daily.replace('.json', '-2.json'), 'daily-notes.json'].sort());
  assert.equal(fs.readFileSync(path.join(chosen, daily), 'utf-8'), '{"other":1}');
  assert.ok(!s.listBackups().includes('daily-notes.json'));
  s.prune('daily-', 0);
  assert.deepEqual(names(chosen), ['daily-notes.json']);
});

test('a failed move changes nothing', (t) => {
  const { root, s } = setup(t);
  const file = path.join(root, 'a file');
  fs.writeFileSync(file, 'x');
  const before = names(s.defaultBackupDir);
  assert.throws(() => s.setBackupFolder(file));
  assert.equal(s.backupDir, s.defaultBackupDir);
  // Copies are taken back when the new location can't be saved.
  const chosen = path.join(root, 'New');
  s.locationsFile = path.join(root, 'missing', 'locations.json');
  assert.throws(() => s.setBackupFolder(chosen));
  assert.deepEqual(names(chosen), []);
  assert.deepEqual(names(s.defaultBackupDir), before);
});

test('an unplugged backup drive never blocks saving, and waiting backups move over later', (t) => {
  const { root, lib, chosen, s } = setup(t);
  s.setBackupFolder(chosen);
  fs.renameSync(chosen, path.join(root, 'away'));
  fs.writeFileSync(chosen, 'in the way'); // the folder can't be created or used
  const off = reopen(lib);
  assert.equal(off.backupStatus().available, false);
  off.update({ metadata: { tags: { a: ['later'] } } });
  off.flush();
  assert.equal(path.dirname(off.safetyBackup('clear')), off.defaultBackupDir);
  assert.equal(names(off.defaultBackupDir).length, 2);
  fs.unlinkSync(chosen);
  fs.renameSync(path.join(root, 'away'), chosen);
  const on = reopen(lib);
  assert.deepEqual(names(on.defaultBackupDir), []);
  assert.equal(names(chosen).length, 2); // the identical daily copy is kept once
});

test('a damaged data file is restored from the chosen folder', (t) => {
  const { lib, chosen, s } = setup(t);
  s.setBackupFolder(chosen);
  fs.writeFileSync(s.file, '{"meta');
  const again = reopen(lib);
  assert.equal(again.result.recovered, true);
  assert.deepEqual(again.data.metadata.tags.a, ['good']);
  assert.ok(names(chosen).some((n) => n.startsWith('damaged-')));
});
