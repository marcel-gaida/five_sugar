const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

// An editor or script that reads UTF-8 as Windows-1252 turns a star into three odd letters.
const DAMAGED = /\u00e2[\u20ac\u02dc\u0153\u2020\u201a]|\u00c2[\u00a0-\u00bf]|\u00c3[\u0080-\u00bf\u2014]|\ufffd/;
const root = path.join(__dirname, '..');
const files = fs.readdirSync(root).filter(f => /\.(js|html|css|json|md)$/.test(f) && !/\.min\.js$/.test(f));

test('no source file has damaged special characters', () => {
    assert.ok(files.includes('renderer.js'));
    const bad = files.filter(f => DAMAGED.test(fs.readFileSync(path.join(root, f), 'utf8')));
    assert.deepStrictEqual(bad, []);
});

test('the check notices a damaged star', () => {
    const star = new TextDecoder('windows-1252').decode(Buffer.from('\u2605'));
    assert.match(star, DAMAGED);
});
