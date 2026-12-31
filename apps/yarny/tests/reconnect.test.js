const test = require('node:test');
const assert = require('node:assert');
const { matchMoved, movedFolder } = require('../reconnect');

const file = (path, size = 0, modified = 0) => ({ path, size, modified });
const gone = (path, ...info) => ({ path, info: info.length ? info : undefined });

test('a renamed file is found by its size and date', () => {
    const r = matchMoved([gone('C:\\L\\Bee.pdf', 500, 1e12)], [file('C:\\L\\Bumble bee.pdf', 500, 1e12), file('C:\\L\\Cat.pdf', 501, 1e12)]);
    assert.deepStrictEqual(r.matches, [{ from: 'C:\\L\\Bee.pdf', to: 'C:\\L\\Bumble bee.pdf', why: 'renamed' }]);
});

test('a moved file is found by its name, also without size and date', () => {
    const r = matchMoved([gone('C:\\L\\Bee.pdf')], [file('C:\\L\\Sub\\bee.pdf', 9, 9)]);
    assert.strictEqual(r.matches[0].to, 'C:\\L\\Sub\\bee.pdf');
    assert.strictEqual(r.matches[0].why, 'moved');
});

test('a whole library keeps equal names in different folders apart', () => {
    const r = matchMoved([gone('C:\\L\\A\\Bee.pdf'), gone('C:\\L\\B\\Bee.pdf')], [file('D:\\New\\B\\Bee.pdf'), file('D:\\New\\A\\Bee.pdf')]);
    assert.deepStrictEqual(r.matches.map(m => m.to), ['D:\\New\\A\\Bee.pdf', 'D:\\New\\B\\Bee.pdf']);
    assert.deepStrictEqual(movedFolder(r.matches), ['C:\\L', 'D:\\New']);
});

test('nothing is guessed when it is not clear', () => {
    const two = matchMoved([gone('C:\\L\\Bee.pdf')], [file('C:\\X\\Bee.pdf'), file('C:\\Y\\Bee.pdf')]);
    assert.deepStrictEqual([two.matches.length, two.unsure.length], [0, 1]);
    const rivals = matchMoved([gone('C:\\A\\Bee.pdf'), gone('C:\\B\\Bee.pdf')], [file('C:\\Z\\Bee.pdf')]);
    assert.strictEqual(rivals.matches.length, 0);
    assert.deepStrictEqual(matchMoved([gone('C:\\L\\Bee.pdf', 1, 1)], [file('C:\\L\\Cat.pdf', 2, 2)]).lost, ['C:\\L\\Bee.pdf']);
});

test('the same file wins over another file with the same name', () => {
    const r = matchMoved([gone('C:\\L\\Bee.pdf', 500, 1e12)], [file('C:\\L\\Old\\Bee.pdf', 7, 7), file('C:\\L\\Bee 2.pdf', 500, 1e12)]);
    assert.strictEqual(r.matches[0].to, 'C:\\L\\Bee 2.pdf');
});

test('two identical copies are not guessed', () => {
    const r = matchMoved([gone('C:\\L\\Bee.pdf', 500, 1e12)], [file('C:\\L\\Sub\\Bee.pdf', 500, 1e12), file('C:\\L\\Bumble.pdf', 500, 1e12)]);
    assert.deepStrictEqual([r.matches.length, r.unsure.length], [0, 1]);
});
