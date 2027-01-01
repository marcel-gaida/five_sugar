const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { webUrl, noteFor } = require('../web-saver.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-web-'));
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const run = spawnSync(require('electron'), [path.join(__dirname, 'web-saver-window.js'), dir], { encoding: 'utf8', timeout: 120000, env });
const file = path.join(dir, 'result.json');
const result = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

test('only web addresses are accepted', () => {
    assert.strictEqual(webUrl(' example.com/pie '), 'https://example.com/pie');
    assert.strictEqual(webUrl('http://example.com:8080/a'), 'http://example.com:8080/a');
    assert.strictEqual(webUrl('example.com:8080/a'), 'https://example.com:8080/a');
    for (const bad of ['', 'pie', 'file:///C:/x', 'javascript:alert(1)', 'C:\\x.html']) assert.strictEqual(webUrl(bad), '', bad);
});

test('a recipe is saved from its address, clean and with its pictures', () => {
    assert.ok(result, run.stdout + run.stderr);
    const { html, missing, hasRecipe } = result.pie;
    assert.ok(html, JSON.stringify(result.pie));
    assert.ok(hasRecipe && html.includes('3 apples') && html.includes('Mix and bake'));
    for (const text of ['Buy now', '10% off', 'We use cookies', 'A gift', '<iframe', 'onclick=']) assert.ok(!html.includes(text), text);
    for (const name of ['hero', 'late', 'set']) assert.match(html, new RegExp(`class="${name}"[^>]*src="data:image/`));
    // One is broken for everybody, the other needs a login.
    assert.strictEqual(missing, 2);
    assert.strictEqual(noteFor(result.pie), 'Saved, but 2 pictures could not be saved.');
});

test('the recipe names the file, and a redirect is followed', () => {
    assert.strictEqual(result.pie.title, 'Apple Pie');
    assert.strictEqual(result.name.title, "Grandma's Soup");
    assert.strictEqual(result.list.title, '10 Soups - Easy');
    assert.strictEqual(result.plain.title, 'My plain cake');
    assert.ok(result.moved.html?.includes('3 apples'), JSON.stringify(result.moved).slice(0, 300));
});

test('a website can not reach the app', () => assert.strictEqual(result.spy.title, 'undefined,undefined,undefined,undefined'));

test('problems are explained and nothing stays open', () => {
    assert.match(result.gone.error, /does not exist/);
    assert.match(result.wall.error, /Send to KitchenKeeper/);
    assert.match(result['book.pdf'].error, /is a file/);
    assert.match(result.nowhere.error, /could not be opened/);
    assert.match(result.loginNote, /needs? your login/);
    assert.strictEqual(result.open, 0);
});
