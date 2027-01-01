const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { convert, additions, systemOf, withMeasures } = require('../recipe-units');
const { scaleLine } = require('../recipe-text');
const { combine } = require('../shopping-sum');
const table = new Function(fs.readFileSync(path.join(__dirname, '../conversionData.js'), 'utf8') + ';return KA_INGREDIENTS')();

const check = (native, lang, isStep, pairs) => {
  const options = { to: native === 'us' ? 'metric' : 'us', native, lang, table };
  for (const [text, expected = text] of pairs) assert.equal(convert(text, options, isStep), expected);
};

test('English cups, ounces and sticks get grams or milliliters', () => check('us', 'en', false, [
  ['2 cups all-purpose flour', '2 cups (240g) all-purpose flour'],
  ['2-3 cups milk', '2-3 cups (480-720ml) milk'],
  ['½ cup plus 1½ tablespoons water', '½ cup (120ml) plus 1½ tablespoons water'],
  ['1 1/2 sticks (3/4 cup) unsalted butter', '1 1/2 sticks (3/4 cup / 170g) unsalted butter'],
  ['1 (14.5-ounce) can tomatoes', '1 (14.5-ounce / 410g) can tomatoes'],
  ['1 lb, 8 ounces dough', '1 lb, 8 ounces (680g) dough'],
  ['1 cup warm water (110°F)', '1 cup (240ml) warm water (110°F / 43°C)'],
  ['½ cup burnt sugar syrup', '½ cup (120ml) burnt sugar syrup'],
  ['1 cup fresh basil leaves', '1 cup (240ml) fresh basil leaves'] // not known, and still right
]));

test('spoons, pieces and lines with both measures stay', () => check('us', 'en', false, [
  ['1 teaspoon salt'], ['6 Tablespoons unsalted butter'], ['3 eggs'], ['4 cinnamon sticks'],
  ['1 cup flour (120 g)'], ['2 and 1/2 cups (315g) all-purpose flour'], ['½ cup/113 grams butter'], ['1 cup butter, softened (227 g)']
]));

test('grams become cups, and ounces for what is not measured in cups', () => {
  check('metric', 'de', false, [
    ['240 g Mehl', '240 g (2 cups) Mehl'], ['Zucker: 100 g', 'Zucker: 100 g (1/2 cup)'], ['200 ml Milch', '200 ml (3/4 cup + 1 tbsp) Milch'],
    ['1,5 kg Kartoffeln', '1,5 kg (3,3 lb) Kartoffeln'], ['200 g Schweinefleisch', '200 g (7 oz) Schweinefleisch'], ['100 g Rotkohl', '100 g (3 1/2 oz) Rotkohl'],
    ['1.000 g Mehl', '1.000 g (8 1/3 cups) Mehl'], ['1 EL Zucker'], ['1 Prise Salz']
  ]);
  check('metric', 'en', false, [['12g (1 tablespoon) canola oil']]);
  check('metric', 'fr', false, [
    ['250 g de farine', '250 g (2 cups) de farine'], ['120 gr de beurre mou', '120 gr (1/2 cup) de beurre mou'], ['170 gr de chocolat noir', '170 gr (6 oz) de chocolat noir'],
    ['20 cl de crème liquide', '20 cl (3/4 cup + 1 tbsp) de crème liquide'], ['1 c. à soupe de sucre'], ['1 cuillère à café de sel']
  ]);
  check('metric', 'es', false, [['200 gramos de azúcar', '200 gramos (1 cup) de azúcar'], ['medio litro de agua', 'medio litro (2 cups) de agua'], ['2 cucharadas de aceite']]);
});

test('cups in German, French and Spanish', () => {
  check('us', 'de', false, [['2 Tassen Mehl', '2 Tassen (240g) Mehl'], ['eine halbe Tasse Zucker', 'eine halbe Tasse (100g) Zucker']]);
  check('us', 'fr', false, [['1 tasse 1/2 de sucre', '1 tasse 1/2 (300g) de sucre']]);
  check('us', 'es', false, [['1 taza y 1/2 de leche', '1 taza y 1/2 (360ml) de leche'], ['2 a 3 tazas de arroz', '2 a 3 tazas (400-590g) de arroz']]);
});

test('temperatures and sizes in steps, and nothing else', () => {
  check('us', 'en', true, [
    ['Preheat to 350°F. Bake 25 minutes.', 'Preheat to 350°F (175°C). Bake 25 minutes.'], ['Bake at 350 degrees, then rotate the pan 180 degrees.', 'Bake at 350 degrees (175°C), then rotate the pan 180 degrees.'],
    ['Use a 9x13-inch pan.', 'Use a 9x13-inch (23 x 33cm) pan.'], ['a 9" pie dish', 'a 9" (23cm) pie dish'],
    ['Bake at 375°F/190°C.'], ['Bake at 350 degrees F (175 degrees C).'], ['Add 1 cup of water'], ['He said "add 2" and left']
  ]);
  check('metric', 'de', true, [['Auf 180 °C Ober-/Unterhitze (160 °C Umluft) heizen.', 'Auf 180 °C (350°F) Ober-/Unterhitze (160 °C / 325°F Umluft) heizen.'], ['Bei 200 Grad backen', 'Bei 200 Grad (400°F) backen']]);
  check('metric', 'fr', true, [['un moule de 24 cm', 'un moule de 24 cm (9 1/2 inches)'], ['Cuire à 200 degrés', 'Cuire à 200 degrés (400°F)']]);
  check('metric', 'es', true, [['Hornear a 180 ºC.', 'Hornear a 180 ºC (350°F).'], ['de 160 a 180 grados', 'de 160 a 180 grados (325-350°F)']]);
});

test('the measures and the language of a recipe', () => {
  assert.deepEqual(systemOf({ ingredients: '500 g Mehl\n2 Eier', steps: 'In den Ofen' }), { lang: 'de', native: 'metric' });
  assert.deepEqual(systemOf({ ingredients: '2 tazas de harina\n1 pizca de sal' }), { lang: 'es', native: 'us' });
  assert.deepEqual(systemOf({ ingredients: '120 gr de beurre\n2 oeufs' }), { lang: 'fr', native: 'metric' });
  assert.deepEqual(systemOf({ ingredients: '2 eggs', steps: 'Bake at 180°C' }), { lang: 'en', native: 'metric' });
  assert.deepEqual(systemOf({}), { lang: 'en', native: 'us' });
  assert.deepEqual(additions('2 cups flour', { to: '', native: 'us', lang: 'en', table }), []);
});

test('a recipe for a finished cookbook', () => {
  const cake = { id: '1', title: 'Cake', yield: 'one 9-inch cake', ingredients: 'Cake:\n2 cups flour\n1 tsp salt', steps: 'Bake at 350°F.\nAdd 1 cup of water.' };
  const made = withMeasures(cake, 'metric', table);
  assert.equal(made.ingredients, 'Cake:\n2 cups (240g) flour\n1 tsp salt');
  assert.equal(made.steps, 'Bake at 350°F (175°C).\nAdd 1 cup of water.');
  assert.equal(made.yield, 'one 9-inch (23cm) cake');
  assert.equal(cake.ingredients, 'Cake:\n2 cups flour\n1 tsp salt'); // the recipe itself stays
  assert.equal(withMeasures(cake, 'us', table), cake);
  assert.equal(withMeasures(cake, undefined, table), cake);
});

test('other amounts first, then the other measures', () => {
  const [de, es] = ['de', 'es'].map(lang => (line, factor) => convert(scaleLine(line, factor), { to: 'metric', native: 'us', lang, table }));
  assert.equal(de('1 Tasse Mehl', 2), '2 Tassen (240g) Mehl');
  assert.equal(es('1 taza y 1/2 de leche', 2), '3 tazas (720ml) de leche');
  assert.equal(scaleLine('1.000 g Mehl', 2), '2000 g Mehl');
});

test('a sum on the shopping list has both measures again', () => {
  const sum = (...texts) => combine(texts.map(text => ({ text })), table).map(r => r.text);
  assert.deepEqual(sum('1 cup (120g) flour', '2 cups (240g) flour'), ['3 cups (360g) flour']);
  assert.deepEqual(sum('120 g (1 cup) Mehl', '120 g (1 cup) Mehl'), ['240 g (2 cups) Mehl']);
  assert.deepEqual(sum('1 cup flour', '2 cups flour'), ['3 cups flour']);
});
