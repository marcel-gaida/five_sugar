const { test } = require('node:test');
const assert = require('node:assert');
const { findMaterials } = require('../materials');
const { toItems } = require('../ocr');

// Text at x, y with a size; the width is about half the size per letter.
const t = (text, x, y, h = 16) => ({ text, x, y, w: text.length * h * 0.5, h });
const read = (...items) => findMaterials([{ page: 2, width: 1080, items }]);

test('captions under pictures become separate items', () => {
  const r = read(
    t('SETUP', 120, 100, 40), t('MATERIALS', 120, 160, 24),
    t('4mm crochet hook', 100, 400), t('Tapestry needle', 400, 400), t('Stuffing', 700, 400), t('Scissors', 900, 400),
    t('(not included)', 105, 424), t('(not included)', 405, 424), t('(not included)', 890, 424),
    t('Light Brown medium-', 100, 600), t('Brown medium-weight', 400, 600), t('Orange medium-weight', 556, 600),
    t('weight yarn (13 yds)', 100, 624), t('yarn (3 yds)', 430, 624), t('yarn (3 yds)', 590, 624),
    t('HOW TO READ A WOOBLES PATTERN', 120, 800, 24), t('Yarn needle is not part of this section', 120, 840));
  assert.equal(r.hook, '4 mm');
  assert.deepEqual(r.yarn, ['Light Brown medium-weight yarn (13 yds)', 'Brown medium-weight yarn (3 yds)', 'Orange medium-weight yarn (3 yds)']);
  assert.deepEqual(r.materials, ['Tapestry needle', 'Stuffing', 'Scissors']);
  assert.equal(r.page, 2);
});

test('numbered lists beside another column keep wrapped lines together', () => {
  const r = read(
    t('Materials:', 56, 90, 20), t('Abbreviations:', 600, 90, 20),
    t('1. Yarn: any cotton in', 56, 120), t('MR: magic ring', 600, 120), t('green and white', 56, 144), t('st: stitch', 600, 144),
    t('2. Hook: Size 2,5mm', 56, 168), t('3. Fiberfill', 56, 192), t('4. White felt to make', 56, 216), t('the eyes', 56, 240));
  assert.deepEqual(r, { page: 2, hook: '2.5 mm', yarn: ['Yarn: any cotton in green and white'], materials: ['Fiberfill', 'White felt to make the eyes'] });
});

test('broken words are repaired and pages without a list give nothing', () => {
  const r = read(t('Materials', 50, 50, 24), t('Black med i um-weight yarn', 50, 90), t('Tapestry n.eedle', 50, 120), t('Stuffihg', 50, 150));
  assert.deepEqual(r.yarn, ['Black medium-weight yarn']);
  assert.deepEqual(r.materials, ['Tapestry needle', 'Stuffing']);
  assert.equal(read(t('Round 1', 50, 50), t('6 sc in a magic ring with yarn', 50, 80)), null);
  assert.equal(read(t('Materials in this book are protected', 50, 50)), null);
  assert.equal(findMaterials([]), null);
});

test('recognized words get one baseline and text size per line', () => {
  const items = toItems([[['Stuffing', 10, 100, 80, 19], ['needs', 100, 100, 50, 15]], []]);
  assert.equal(items.length, 2);
  assert.equal(items[0].y, items[1].y);
  assert.ok(items[0].h > 15 && items[0].h < 30);
});