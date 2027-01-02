const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const O = require('../own-recipe.js');
const C = require('../cover-art.js');
const { replaceOwnRecipe } = require('../data-store.js');

const CAKE = {
  title: 'Oma\'s Apple Cake', yield: '12 pieces', intro: 'For Sundays.', ingredients: '3 apples\nTopping:\n1 cup sugar\n', steps: 'Peel the apples.\nTopping:\nMix it.',
  note: 'Use <fresh> apples.', author: 'Marcel', authorLink: '', site: '', link: '', prep: '20 minutes', cook: '1 hour', total: ''
};
const cover = { kind: 'drawn', look: 5, src: 'data:image/png;base64,AAAA' };
const stored = (html) => JSON.parse(html.match(/id="kk-own-recipe">(.+?)<\/script>/)[1]);

test('the page shows the recipe with its parts and its author', () => {
  const html = O.page(CAKE, cover);
  assert.match(html, /<h3>Topping<\/h3>\n<ul>\n<li>1 cup sugar<\/li>/);
  assert.match(html, /<h3>Topping<\/h3>\n<ol>\n<li>Mix it\.<\/li>/);
  assert.match(html, /Author: Marcel; Prep Time: 20 minutes Cook Time: 1 hour;/);
  assert.match(html, /data-kk-main alt="" src="data:image\/png/);
  assert.match(html, /<h1 class="in-cover">/);
  assert.match(O.page(CAKE, { ...cover, kind: 'picture' }), /<h1>Oma/);
});

test('typed text can not become a part of the page, and comes back unchanged', () => {
  const title = '</script><script>alert(1)</script>';
  const html = O.page({ ...CAKE, title, link: 'javascript:alert(1)', site: '"><img src=x>' }, cover);
  assert.ok(!html.includes('<script>alert') && !html.includes('<img src=x') && !/href="javascript/.test(html) && !html.includes('recipe-source-url'));
  assert.equal(stored(html).recipe.title, title);
  assert.equal(stored(O.page(CAKE, cover)).recipe.note, CAKE.note);
  assert.deepEqual(stored(O.page(CAKE, cover)).cover, { kind: 'drawn', look: 5 });
});

test('a web address works without https, and is the source of the page', () => {
  const html = O.page({ ...CAKE, author: '', link: 'www.example.com/cake' }, cover);
  assert.match(html, /recipe-source-url" content="https:\/\/www\.example\.com\/cake"/);
  assert.match(html, /Source: <a [^>]+>example\.com<\/a>/);
});

test('an author or a source is needed', () => {
  assert.ok(O.hasSource(CAKE) && O.hasSource({ site: 'Family book' }) && O.hasSource({ link: 'example.com/a' }));
  assert.ok(!O.hasSource({}) && !O.hasSource({ author: ' - ' }) && !O.hasSource({ link: 'somewhere' }));
});

test('more letters bring their own font', () => {
  const fonts = { 'jost-latin-600-normal.woff': 'AA', 'jost-latin-ext-600-normal.woff': 'BB' };
  assert.ok(!O.page(CAKE, cover, fonts).includes('base64,BB'));
  assert.ok(O.page({ ...CAKE, title: 'Ko\u0142aczki' }, cover, fonts).includes('base64,BB'));
});

test('the name chooses the drawings of the cover', () => {
  const first = (title) => C.drawingsFor(title)[0];
  for (const [title, art] of [['Oma\'s Apple Cake', 'cake'], ['Blueberry Pancakes', 'pancakes'], ['Chicken Noodle Soup', 'pot'], ['Lemon Garlic Salmon', 'fish'], ['Salmon with Lemon Sauce', 'fish'],
    ['Milchreis', 'rice'], ['Kartoffelsalat', 'salad'], ['K\u00e4sekuchen', 'cake'], ['Crab Cakes', 'pan'], ['Vanilleeis', 'icecream'], ['Gr\u00fcne Bohnen', 'beans'], ['Eggplant', 'table'], ['', 'table']]) assert.equal(first(title), art, title);
  assert.deepEqual(C.drawingsFor('Oma\'s Apple Cake'), ['cake', 'apple']);
  assert.ok(C.drawingsFor('Chocolate Banana Nut Bread with Cherries').length <= 3);
});

test('every drawing that a word can choose exists', () => {
  const source = fs.readFileSync(path.join(__dirname, '../cover-art.js'), 'utf8');
  const names = [...source.matchAll(/^ {8}\['(\w+)', \//gm)].map(m => m[1]);
  assert.ok(names.length > 40);
  for (const name of names) assert.ok(C.ART[name], name);
});

test('only a recipe that was written here is replaced', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-own-'));
  const own = path.join(dir, 'Cake.html'), other = path.join(dir, 'Saved.html');
  const html = O.page(CAKE, cover);
  fs.writeFileSync(own, html);
  fs.writeFileSync(other, '<html>A saved page</html>');
  await replaceOwnRecipe(own, O.page({ ...CAKE, title: 'New' }, cover));
  assert.equal(stored(fs.readFileSync(own, 'utf8')).recipe.title, 'New');
  await assert.rejects(replaceOwnRecipe(other, html));
  await assert.rejects(replaceOwnRecipe(path.join(dir, 'none.html'), html));
  assert.equal(fs.readFileSync(other, 'utf8'), '<html>A saved page</html>');
  assert.deepEqual(fs.readdirSync(dir).sort(), ['Cake.html', 'Saved.html']);
  fs.rmSync(dir, { recursive: true });
});
