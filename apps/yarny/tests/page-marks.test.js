const test = require('node:test');
const assert = require('node:assert');
const { locate, source } = require('../page-marks');

const rounds = (list) => 'Tiny Fox free pattern. Head. ' + list.map((t, i) => `Round ${i + 1}: ${t}`).join(' ') + ' Stuff the head and close.';
const page = rounds(['6 sc in a magic ring (6)', 'inc in each st (12)', 'sc in each st (12)', 'sc in each st (12)', 'sc in each st (12)', 'dec around (6)']);
const mark = (text, quote, nth = 0) => {
    let i = -1;
    for (let n = 0; n <= nth; n++) i = text.indexOf(quote, i + 1);
    return { at: { quote, before: text.slice(Math.max(0, i - 60), i), after: text.slice(i + quote.length, i + quote.length + 60), nth: 0 }, i };
};

test('the same words in another round are not mixed up', () => {
    for (const n of [0, 1, 2]) { const { at, i } = mark(page, 'sc in each st (12)', n); assert.equal(locate(page, at), i); }
});
test('text added far above does not matter', () => {
    const { at, i } = mark(page, 'sc in each st (12)', 1);
    assert.equal(locate('A new sale starts today. ' + page, at), i + 25);
});
test('a changed round is reported, not marked somewhere else', () => {
    const { at } = mark(page, 'Round 4: sc in each st (12)');
    assert.equal(locate(page.replace('Round 4: sc', 'Round 4: hdc'), at), -1);
});
test('a short quote does not jump to the same words in another round', () => {
    const { at } = mark(page, 'dec around (6)');
    const changed = page.replace('dec around (6)', 'close it with a needle') + ' Ears, make two of them in brown yarn. dec around (6) and leave a long tail for sewing.';
    assert.equal(locate(changed, at), -1);
});
test('a small change next to the words is fine', () => {
    const { at } = mark(page, 'inc in each st (12)');
    assert.ok(locate(page.replace('magic ring', 'magic loop'), at) > 0);
});
test('exact copies are told apart by their number', () => {
    const block = 'x'.repeat(70) + ' work even ' + 'y'.repeat(70), text = `${block} ${block}`;
    const at = { ...mark(text, 'work even').at, nth: 1 };
    assert.equal(locate(text, at), text.lastIndexOf('work even'));
});
test('empty marks and pages', () => {
    assert.equal(locate('', { quote: 'a' }), -1);
    assert.equal(locate('abc', { quote: ' ' }), -1);
});
test('the part for the page is complete', () => { assert.doesNotThrow(() => new Function(source)); });
