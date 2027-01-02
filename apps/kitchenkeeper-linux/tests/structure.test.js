const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const page = read('index.html');
const listed = require('../package.json').build.files;
const scripts = [...page.matchAll(/<script (?:type="module" )?src="([^"]+)"/g)].map(m => m[1]);
const own = scripts.filter(f => !['conversionData.js', 'fuse.js', 'vendor/pdfjs/pdf.min.mjs'].includes(f));

test('every script in the page exists and is part of the built app', () => {
    assert.ok(own.length > 10);
    for (const f of scripts) {
        assert.ok(fs.existsSync(path.join(root, f)), f);
        assert.ok(listed.includes(f) || (f.startsWith('vendor/') && listed.includes('vendor/**/*')), f + ' is missing from the files list');
    }
});

test('the built app contains no recipe data', () => {
    assert.ok(!listed.some(f => /^(data(\/|$)|\*)/.test(f)));
});

test('the scripts load after everything they connect', () => {
    assert.ok(page.lastIndexOf(' id="') < page.indexOf('<script src='));
});

test('no function or top-level name exists twice', () => {
    const seen = new Map();
    const twice = [];
    for (const f of own) {
        for (const m of read(f).matchAll(/^(?:(?:async )?function|var|let|const) +(\w+)/gm)) {
            if (seen.has(m[1])) twice.push(m[1] + ' in ' + seen.get(m[1]) + ' and ' + f);
            seen.set(m[1], f);
        }
    }
    assert.deepStrictEqual(twice, []);
});

test('the page only calls functions that preload.js offers', () => {
    const offered = new Set([...read('preload.js').matchAll(/^\s+(\w+): (?:\(|process\.platform)/gm)].map(m => m[1]));
    const missing = new Set();
    for (const f of own) {
        for (const m of read(f).matchAll(/kvAPI\.(\w+)/g)) if (!offered.has(m[1])) missing.add(m[1]);
    }
    assert.deepStrictEqual([...missing], []);
});

test('each button is connected once at startup', () => {
    const ids = [...read('renderer.js').matchAll(/getElementById\('(btn-[\w-]+)'\);\r?\n\s*(?:\r?\n\s*)?if/g)].map(m => m[1]);
    assert.ok(ids.length > 20);
    assert.deepStrictEqual(ids.filter((x, i) => ids.indexOf(x) !== i), []);
});

test('the version is the same everywhere', () => {
    const version = require('../package.json').version;
    assert.match(page, new RegExp('id="about-version">' + version.replace(/\./g, '\\.') + '<'));
    assert.strictEqual(require('../package-lock.json').version, version);
    assert.ok(read('CHANGELOG.md').includes('## [' + version + ']'));
});

test('saved pages and PDFs open without running scripts', () => {
    assert.match(page, /<iframe[^>]*sandbox="allow-same-origin"/);
    assert.match(page, /http-equiv="Content-Security-Policy"[^>]*script-src 'self'/);
    assert.doesNotMatch(page, /\son\w+="/);
    // Versions of PDF.js before 4.2 could be made to run code from a harmful file.
    const [major] = read('vendor/pdfjs/pdf.min.mjs').match(/pdfjsVersion = (\d+)/).slice(1).map(Number);
    assert.ok(major >= 6);
});

test('PDFs are opened and closed in one place, with everything the reader needs', () => {
    for (const f of own.filter(f => f !== 'pdf-reader.js')) assert.doesNotMatch(read(f), /getDocument\(|\bpdf(Doc)?\??\.destroy\(/, f);
    const reader = read('pdf-reader.js');
    const named = [...reader.matchAll(/folder \+ '([^']+)'/g)].map(m => 'vendor/pdfjs/' + m[1]);
    assert.strictEqual(named.length, 4);
    for (const f of named) assert.ok(fs.existsSync(path.join(root, f)), f);
    const version = f => read('vendor/pdfjs/' + f).match(/pdfjsVersion = ([\d.]+)/)[1];
    assert.strictEqual(version('pdf.min.mjs'), version('pdf.worker.min.mjs'));
});

test('the app runs no local server', () => {
    const main = read('main.js');
    assert.doesNotMatch(main, /createServer|require\('http'\)/);
    assert.ok(!fs.existsSync(path.join(root, 'host')));
    assert.ok(!listed.some(f => /^(host|companion)(\/|$)/.test(f)));
});

test('the browser extension is complete', () => {
    const manifest = JSON.parse(read('extension/manifest.json'));
    const background = read('extension/background.js');
    const named = [manifest.background.service_worker, ...Object.values(manifest.icons), manifest.options_page || manifest.options_ui.page,
        ...[...background.matchAll(/'([\w-]+\.(?:js|html))'/g)].map(m => m[1])];
    for (const f of named) assert.ok(fs.existsSync(path.join(root, 'extension', f)), f);
});

test('the Firefox extension is complete and has the same version', () => {
    const manifest = JSON.parse(read('firefox/manifest.json'));
    assert.strictEqual(manifest.version, JSON.parse(read('extension/manifest.json')).version);
    const shared = read('main.js').match(/'firefox', \[([^\]]+)\]/)[1].match(/[\w-]+\.\w+/g);
    for (const f of shared) assert.ok(fs.existsSync(path.join(root, 'extension', f)), f);
    const there = [...shared, ...fs.readdirSync(path.join(root, 'firefox'))];
    const injected = read('extension/background.js').match(/files: \[([^\]]+)\]/)[1].match(/[\w-]+\.js/g);
    for (const f of [...manifest.background.scripts, ...Object.values(manifest.icons), manifest.options_ui.page, manifest.action.default_popup, ...injected]) assert.ok(there.includes(f), f);
});

test('only the window of KitchenKeeper can ask for files and data', () => {
    const main = read('main.js');
    // Once each, in the two functions that check who is asking
    assert.strictEqual(main.match(/ipcMain\.(handle|on)\(/g).length, 2);
    assert.match(main, /if \(!isApp\(event\)\) throw/);
    assert.match(main, /sandbox: true,\s*webviewTag/);
});

test('the built app can not be started as a plain script runner or with changed code', () => {
    const fuses = require('../package.json').build.electronFuses;
    assert.deepStrictEqual(fuses, { runAsNode: false, enableNodeOptionsEnvironmentVariable: false, enableNodeCliInspectArguments: false, enableEmbeddedAsarIntegrityValidation: true, onlyLoadAppFromAsar: true });
});
