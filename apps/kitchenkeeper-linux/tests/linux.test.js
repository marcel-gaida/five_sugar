const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { appFolder } = require('../app-folder.js');
const { movedFolder, matchMoved } = require('../reconnect.js');
const { renameRecipe } = require('../data-store.js');
const { askWhere } = require('../save-dialog.js');

test('the separator belongs to the path, not to this computer', () => {
  const c = vm.createContext({ window: {}, console });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'state.js'), 'utf8'), c);
  const sepOf = (p) => vm.runInContext(`sepOf(${JSON.stringify(p)})`, c);
  assert.equal(sepOf('/home/a/Recipes'), '/');
  assert.equal(sepOf('C:\\Recipes'), '\\');
  assert.equal(sepOf('\\\\nas\\Recipes'), '\\');
});

test('a library from Windows is reconnected on Linux, with its folders', () => {
  const missing = [{ path: 'C:\\Stuff\\Recipes\\Soups\\Leek.pdf', info: [500, 1e12] }, { path: 'C:\\Stuff\\Recipes\\Cake.pdf', info: [700, 2e12] }];
  const files = [{ path: '/home/me/Recipes/Soups/Leek.pdf', size: 500, modified: 1e12 }, { path: '/home/me/Recipes/Cake.pdf', size: 700, modified: 2e12 }];
  const { matches } = matchMoved(missing, files);
  assert.deepEqual(matches.map((m) => m.to), files.map((f) => f.path));
  assert.deepEqual(movedFolder(matches), ['C:\\Stuff', '/home/me']);
});

test('the data folder is next to the program', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-folder-'));
  const base = { isPackaged: true, source: '/src', home: path.join(dir, 'home') };
  assert.equal(appFolder({ ...base, isPackaged: false, platform: 'linux', env: {}, exe: '/x/electron' }), '/src');
  assert.equal(appFolder({ ...base, platform: 'win32', env: { PORTABLE_EXECUTABLE_DIR: 'D:\\KK' }, exe: 'x' }), 'D:\\KK');
  assert.equal(appFolder({ ...base, platform: 'linux', env: { APPIMAGE: path.join(dir, 'K.AppImage') }, exe: '/tmp/mount/kitchenkeeper' }), dir);
  const away = { APPIMAGE: path.join(dir, 'missing', 'K.AppImage') };
  assert.equal(appFolder({ ...base, platform: 'linux', env: away, exe: 'x' }), path.join(dir, 'home', '.local', 'share', 'KitchenKeeper'));
  fs.rmSync(dir, { recursive: true });
});

test('a new name that differs only in capital letters never replaces another file', { skip: process.platform !== 'linux' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-case-'));
  fs.writeFileSync(path.join(dir, 'Soup.pdf'), 'one');
  fs.writeFileSync(path.join(dir, 'soup.pdf'), 'two');
  assert.equal((await renameRecipe(path.join(dir, 'Soup.pdf'), 'soup')).success, false);
  assert.equal(fs.readFileSync(path.join(dir, 'soup.pdf'), 'utf8'), 'two');
  assert.equal((await renameRecipe(path.join(dir, 'Soup.pdf'), 'SOUP')).success, true);
  fs.rmSync(dir, { recursive: true });
});

test('a saved file gets its ending on Linux, and another file is never replaced without a question', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-save-'));
  const typed = (name) => path.join(dir, name);
  const ask = async (names, answers = [], platform = 'linux') => {
    const asked = [];
    const dialog = {
      showSaveDialog: async () => { const n = names.shift(); return n ? { filePath: typed(n) } : { canceled: true, filePath: '' }; },
      showMessageBox: async (w, o) => { asked.push(path.basename(o.detail)); return { response: answers.shift() }; }
    };
    const file = await askWhere(dialog, null, { filters: [{ name: 'PDF', extensions: ['pdf'] }] }, platform);
    return [file && path.basename(file), asked];
  };
  fs.writeFileSync(typed('Old.pdf'), 'x');
  assert.deepEqual(await ask(['Soup']), ['Soup.pdf', []]);
  assert.deepEqual(await ask(['Soup.PDF']), ['Soup.PDF', []]);
  assert.deepEqual(await ask(['Soup 1.5']), ['Soup 1.5.pdf', []]);
  assert.deepEqual(await ask(['Old.pdf'], [0]), ['Old.pdf', ['Old.pdf']]);
  assert.deepEqual(await ask(['Old'], [0]), ['Old.pdf', ['Old.pdf']]);
  assert.deepEqual(await ask(['Old', 'New'], [1]), ['New.pdf', ['Old.pdf']]);
  assert.deepEqual(await ask(['Old', null], [1]), [null, ['Old.pdf']]);
  assert.deepEqual(await ask(['Old.pdf'], [], 'win32'), ['Old.pdf', []]); // Windows asked already
  fs.rmSync(dir, { recursive: true });
});
