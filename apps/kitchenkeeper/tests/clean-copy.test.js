const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-clean-'));
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const run = spawnSync(require('electron'), [path.join(__dirname, 'clean-copy-window.js'), dir], { encoding: 'utf8', timeout: 60000, env });
const file = path.join(dir, 'result.json');
const result = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });

test('the sample page can be saved', () => assert.ok(result, run.stdout + run.stderr));

test('the copy has the recipe and nothing that runs or advertises', () => {
    const { html } = result;
    for (const text of ['3 apples', 'Mix and bake', 'A long story', '"@type":"Recipe"']) assert.ok(html.includes(text), text);
    for (const text of ['Buy now', '10% off', 'Sign up', 'We use cookies', 'A gift', 'Advertisement', '<iframe', 'onclick=', 'Ad Corp']) assert.ok(!html.includes(text), text);
    assert.doesNotMatch(html, /<script(?! type="application\/ld\+json")/);
});

test('pictures and fonts are inside the copy, and a lost picture is counted', () => {
    assert.doesNotMatch(result.html, /<(img|source|link)[^>]*(src|srcset|href)="https?:/);
    assert.doesNotMatch(result.html, /url\(["']?https?:/);
    for (const name of ['hero', 'late', 'set', 'member']) assert.match(result.html, new RegExp(`class="${name}"[^>]*src="data:image/`));
    assert.strictEqual(result.missing, 1);
});

test('the open page is not changed', () => assert.ok(result.untouched));

test('"Jump to Recipe" lands on the recipe in the app', () => assert.ok(result.jump < 40, String(result.jump)));

test('the copy knows where it came from', () => assert.strictEqual(result.source.url, result.site + '/recipes/pie'));

test('scripts in a saved page never run, and only web links open', () => {
    assert.deepStrictEqual(result.unsafe, { ran: 0, opened: ['https://example.com/'] });
});

test('a saved page grows with a wide window, and nothing is cut off', () => {
    assert.equal(result.fit.narrow.zoom, 0.75);
    assert.equal(result.fit.wide.zoom, 1.5);
    assert.ok(result.fit.fixed.zoom > 0.75 && result.fit.fixed.zoom <= 1);
    assert.ok(result.fit.fixed.over <= 1);
});
