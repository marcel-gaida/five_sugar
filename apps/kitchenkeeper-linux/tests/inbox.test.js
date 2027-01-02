const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { collect } = require('../inbox');

const page = (text) => `<!DOCTYPE html>\n<html><head><meta charset="utf-8"><meta name="kk-clean" content="1"></head><body>${text}</body></html>`;

function folders(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-inbox-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const inbox = path.join(dir, 'in'), folder = path.join(dir, 'recipes');
  fs.mkdirSync(inbox);
  fs.mkdirSync(folder);
  return { inbox, folder };
}

test('recipes saved with Firefox are moved into the folder Online', async (t) => {
  const { inbox, folder } = folders(t);
  fs.writeFileSync(path.join(inbox, 'Apple Pie.html'), page('new'));
  const online = path.join(folder, 'Online');
  fs.mkdirSync(path.join(folder, 'Online Recipes'));
  fs.mkdirSync(online);
  fs.writeFileSync(path.join(online, 'Apple Pie.html'), 'old');
  const [first, second] = await Promise.all([collect(inbox, folder), collect(inbox, folder)]);
  assert.deepEqual([first.length, second.length], [1, 0]);
  assert.deepEqual(fs.readdirSync(online).sort(), ['Apple Pie (2).html', 'Apple Pie.html']);
  assert.equal(fs.readFileSync(path.join(online, 'Apple Pie.html'), 'utf8'), 'old');
  assert.deepEqual(fs.readdirSync(inbox), []);
});

test('unfinished files and other files stay in the download folder', async (t) => {
  const { inbox, folder } = folders(t);
  fs.writeFileSync(path.join(inbox, 'Empty.html'), '');
  fs.writeFileSync(path.join(inbox, 'Half.html'), page('x').slice(0, -8));
  fs.writeFileSync(path.join(inbox, 'Part.html'), page('x'));
  fs.writeFileSync(path.join(inbox, 'Part.html.part'), 'x');
  fs.writeFileSync(path.join(inbox, 'Other.html'), '<html></html>');
  fs.writeFileSync(path.join(inbox, 'Letter.pdf'), 'x');
  assert.deepEqual(await collect(inbox, folder), []);
  assert.equal(fs.readdirSync(inbox).length, 6);
});

test('a recipe waits when a folder is missing', async (t) => {
  const { inbox, folder } = folders(t);
  fs.writeFileSync(path.join(inbox, 'Tart.html'), page('x'));
  assert.deepEqual(await collect(inbox, path.join(folder, 'gone')), []);
  assert.deepEqual(fs.readdirSync(inbox), ['Tart.html']);
  assert.deepEqual(await collect(path.join(inbox, 'gone'), folder), []);
});

test('the folder for online recipes is made only when a recipe needs it', async (t) => {
  const { inbox, folder } = folders(t);
  await collect(inbox, folder);
  assert.deepEqual(fs.readdirSync(folder), []);
  fs.writeFileSync(path.join(inbox, 'Tart.html'), page('x'));
  assert.deepEqual(await collect(inbox, folder), [path.join(folder, 'Online Recipes', 'Tart.html')]);
});

test('the extension finds the same folder', async () => {
  const code = fs.readFileSync(path.join(__dirname, '../extension/db.js'), 'utf8');
  const onlineFolder = new Function(`${code}; return onlineFolder;`)();
  const dir = (name, ...items) => ({
    name, kind: 'directory',
    async *values() { yield* items; },
    getDirectoryHandle: async (made) => dir(made)
  });
  const nameIn = async (...names) => (await onlineFolder(dir('Recipes', ...names.map(n => dir(n))))).name;
  assert.equal(await nameIn('Baking', 'Online Recipes', 'Online'), 'Online');
  assert.equal(await nameIn('Online Recipes'), 'Online Recipes');
  assert.equal(await nameIn('Baking', 'Online Shopping'), 'Online Recipes'); // made
  const online = dir('Online', dir('Online Recipes'));
  assert.equal(await onlineFolder(online), online); // chosen directly
});
