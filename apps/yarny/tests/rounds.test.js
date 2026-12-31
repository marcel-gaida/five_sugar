const test = require('node:test');
const assert = require('node:assert');
const { findRounds, readLabel, countGaps } = require('../rounds');

const line = (text, y, x = 50, h = 12) => ({ text, x, y, w: text.length * h * 0.5, h });
const page = (...items) => ({ width: 600, height: 800, items });
const numbers = (list) => list.map(r => (r.to > r.from ? `${r.from}-${r.to}` : `${r.from}`)).join(' ');

test('reads the usual ways to write a round', () => {
    const from = (t) => { const l = readLabel(t); return l && [l.from, l.to]; };
    assert.deepStrictEqual(from('Rnd 5. 6 inc (12)'), [5, 5]);
    assert.deepStrictEqual(from('Rnd2. 6 inc'), [2, 2]);
    assert.deepStrictEqual(from('Rounds 6 - 10: sc around'), [6, 10]);
    assert.deepStrictEqual(from('Row 3: ch 1, turn'), [3, 3]);
    assert.deepStrictEqual(from('R7 8sc'), [7, 7]);
    assert.deepStrictEqual(from('Rl Start 6 sc'), [1, 1]);
    for (const t of ['rounds are worked', 'Rope 3', 'Repeat round 4', '4 rounds', 'red 3']) assert.ok(!readLabel(t)?.from, t);
});

test('finds rounds with their place on the page', () => {
    const r = findRounds(page(line('HEAD', 80, 50, 20), line('Rnd 1. 6 sc in a magic loop', 100), line('Rnd 2. 6 inc (12) and then', 120), line('some more on a second line', 134), line('Rnds 3-5. 12 sc', 154)));
    assert.strictEqual(numbers(r), '1 2 3-5');
    assert.ok(r[1].height > r[0].height * 1.6, 'includes the second line');
    assert.strictEqual(r[0].width, undefined);
});

test('unclear letters are settled by the round before', () => {
    assert.strictEqual(numbers(findRounds(page(line('Rnd 4. a', 100), line('RndS. b', 120), line('Rnd 6. c', 140)))), '4 5 6');
    assert.strictEqual(numbers(findRounds(page(line('R7 a', 100), line('RS b', 120), line('R9 c', 140)))), '7 8 9');
    assert.strictEqual(numbers(findRounds(page(line('RS facing you', 100)))), '');
});

test('columns are read from left to right, and each part starts again at 1', () => {
    const r = findRounds(page(line('Rnd 1. a', 100), line('Rnd 1. arm', 100, 330), line('Rnd 2. b', 120), line('Rnd 2. arm', 120, 330)));
    assert.strictEqual(numbers(r), '1 2 1 2');
    assert.ok(r[0].left < 0.1 && r[0].left + r[0].width < 0.56);
    assert.ok(r[2].left > 0.5);
});

test('leaves out examples and mentions', () => {
    assert.strictEqual(findRounds(page(line('HOW TO READ A PATTERN', 60, 50, 20), line('Rnd 3. [sc, inc] x 6 (18)', 100))).length, 0);
    assert.strictEqual(numbers(findRounds(page(line('Rnd 1. a', 100), line('Rnd 2. b', 120), line('Rnd 3. repeat', 140), line('rnds 1-2 until it fits', 154), line('Rnd 4. c', 180)))), '1 2 3 4');
});

test('an unreadable number is filled in only when its neighbors make it certain', () => {
    assert.strictEqual(numbers(findRounds(page(line('Rnd t. start', 100), line('Rnd 2. a', 120), line('E Rnd SC, b', 140), line('Rnd 4. c', 160)))), '1 2 3 4');
    assert.strictEqual(numbers(findRounds(page(line('Rnd 4. a', 100), line('Rnd xx b', 120), line('Rnd 9. c', 140)))), '4 9');
    assert.strictEqual(numbers(findRounds(page(line('Round the edge', 100)))), '');
});

test('counts missing rounds', () => {
    const gaps = (...list) => countGaps(list.map(n => [].concat(n)).map(([from, to = from]) => ({ from, to })));
    assert.strictEqual(gaps(1, 2, [3, 5], 6, 1, 2), 0);
    assert.strictEqual(gaps(12, 13), 0, 'goes on from the page before');
    assert.strictEqual(gaps(2, 3, 5), 2);
});
