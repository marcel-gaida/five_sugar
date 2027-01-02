const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const JSZip = require('../vendor/jszip.min.js');
const K = require('../cookbook-text.js');
const { bookPage, recipePage, makeEpub, placesOf } = require('../cookbook-pages.js');
const { stepsFromPage } = require('../recipe-text.js');

const book = () => K.normalizeCookbook({
  title: 'Ours', author: 'Marcel',
  sections: [{ id: 'a', name: 'Dessert', sort: 'name' }, { id: 'b', name: 'Main', sort: 'name' }],
  recipes: ['Tart', 'apple 10', 'Apple 2'].map((title, i) => ({ id: `r${i}`, section: 'a', title })).concat({ id: 'x', section: 'gone', title: 'Loose' })
}, () => 'id');
const names = (b, s) => K.recipesIn(b, s).map((r) => r.title);

test('sections are in the alphabet until recipes are moved by hand, and keep your order', () => {
  const b = book(), [a, main] = b.sections;
  assert.deepEqual(names(b, a), ['Apple 2', 'apple 10', 'Tart']);
  assert.deepEqual(names(b, null), ['Loose']);
  K.placeRecipes(b, ['r0'], a, 'r2', true);
  assert.deepEqual(names(b, a), ['Tart', 'Apple 2', 'apple 10']);
  K.sortSection(b, a, 'name');
  assert.deepEqual(names(b, a), ['Apple 2', 'apple 10', 'Tart']);
  K.placeRecipes(b, ['x'], a);
  K.sortSection(b, a, 'own');
  assert.deepEqual(names(b, a), ['Tart', 'Apple 2', 'apple 10', 'Loose']);
  K.placeRecipes(b, ['r0', 'x'], main);
  assert.deepEqual(names(b, main), ['Loose', 'Tart']);
  assert.equal(b.recipes.length, 4);
});

test('empty sections stay out of the book', () => {
  assert.deepEqual(K.bookParts(book()).parts.map((p) => p.name), ['Dessert', '']);
});

test('times, yields and sources are written the same way', () => {
  for (const [from, to] of [['1 hr 30 mins', '1 hour, 30 minutes'], ['15 minutes mins', '15 minutes'], ['0 minutes', ''], ['1 min', '1 minute']]) assert.equal(K.tidyTime(from), to, from);
  assert.equal(K.isoTime('PT90M'), '1 hour, 30 minutes');
  for (const [from, to] of [['4 serving(s)', '4 servings'], ['Serves 4', '4 servings'], ['1', '1 serving'], ['Makes: 16 cookies', '16 cookies']]) assert.equal(K.tidyYield(from), to, from);
  assert.equal(K.original('https://web.archive.org/web/2020/https://site.com/pie'), 'https://site.com/pie');
  assert.equal(K.original('https://site.com/pie'), 'https://site.com/pie');
  assert.deepEqual(K.bookName('David Lebovitz - The Perfect Scoop (2018, Ten Speed)'), { author: 'David Lebovitz', title: 'The Perfect Scoop' });
  assert.equal(K.tidyAuthor('Weir, Caroline, author; Weir, Robin, author'), 'Caroline Weir, Robin Weir');
});

test('steps go on over the end of a page', () => {
  const lines = ['Stir the custard until it', '51', 'coats the back of a spoon.', 'Next recipe.'].map((text) => ({ text }));
  assert.deepEqual(K.finishSteps(['Mix it all. Cool', 'Stir the custard until it'], lines), ['Mix it all.', 'Stir the custard until it coats the back of a spoon.']);
});

test('the name of the recipe is not a step', () => {
  assert.equal(K.withoutName('Mix.\nCrinkle Cookies\nBake.', "Crinkle Cookies America's Test Kitchen"), 'Mix.\nBake.');
});

test('marked lines go to their part, in the order of the original', () => {
  const all = ['1 cup sugar', '2 cups flour', '3 large eggs', 'Beat the eggs with the sugar.', 'Serves 4', 'https://site.com/cake'].map((text) => ({ text, para: true }));
  const d = { title: 'Cake', ingredients: '1 cup sugar\n3 large eggs', steps: '2 cups flour', note: '' };
  K.assign(d, 'ingredients', [all[1]], all, 1);
  assert.equal(d.ingredients, '1 cup sugar\n2 cups flour\n3 large eggs');
  assert.equal(d.steps, '');
  K.assign(d, 'steps', [all[3]], all, 3);
  K.assign(d, 'yield', [all[4]], all, 4);
  K.assign(d, 'site', [all[5]], all, 5);
  assert.deepEqual([d.steps, d.yield, d.site, d.link], ['Beat the eggs with the sugar.', '4 servings', 'site.com', 'https://site.com/cake']);
  assert.equal(K.usedIn(d, '2 cups flour'), 'ingredients');
  assert.equal(K.usedIn(d, 'CAKE'), 'title');
  K.takeOut(d, ['3 large eggs']);
  assert.equal(d.ingredients, '1 cup sugar\n2 cups flour');
});

const recipe = { id: 'r', section: 'a', title: 'Chewy <b> Cookies', yield: '16 cookies', intro: 'Soft & good.', ingredients: '1 cup flour\n1 egg', steps: 'Mix.\nBake.', note: 'Less sugar', author: 'Sally', site: "Sally's Baking", link: 'https://site.com/c', prep: '15 minutes', cook: '12 minutes', total: '3 hours' };
const parts = () => K.bookParts({ ...book(), recipes: [recipe] });

test('a page has every part and the source, and no code from a recipe', () => {
  const html = recipePage(recipe);
  const text = html.slice(html.indexOf('<body>')).replace(/<[^>]+>/g, '');
  assert.match(text, /Author: Sally \(Sally&#?\w+;s Baking\); Prep Time: 15 minutes Cook Time: 12 minutes;/);
  assert.match(text, /Total Time: 3 hours; Yield: 16 cookies/);
  assert.ok(html.includes('href="https://site.com/c"') && text.includes('Less sugar') && !html.includes('<b>'));
  assert.ok(!recipePage({ ...recipe, link: 'javascript:alert(1)' }).includes('javascript:'));
});

test('the book starts with a cover and the contents', () => {
  const html = bookPage(parts());
  const at = ['class="cover"', 'class="contents"', 'class="divider"', 'class="recipe"'].map((t) => html.indexOf(t));
  assert.ok(at.every((n, i) => n > 0 && (!i || n > at[i - 1])), String(at));
  assert.deepEqual(placesOf(parts()).map((p) => p.title), ['Dessert', recipe.title]);
});

test('the EPUB is a complete e-book', async () => {
  const fonts = fs.readdirSync(path.join(__dirname, '../vendor/cookbook-fonts')).filter((f) => f.endsWith('.woff')).map((name) => ({ name, data: Buffer.from('x') }));
  const data = await makeEpub(parts(), Buffer.from('jpg'), fonts);
  const buffer = Buffer.from(data);
  assert.equal(buffer.toString('latin1', 30, 58), 'mimetypeapplication/epub+zip'); // first and not packed
  const zip = await JSZip.loadAsync(buffer);
  const opf = await zip.file('book/book.opf').async('string');
  for (const [, href] of opf.matchAll(/href="([^"]+)"/g)) assert.ok(zip.file('book/' + href), href);
  assert.match(await zip.file('book/contents.xhtml').async('string'), /Chewy &lt;b&gt; Cookies/);
});

test('a moved recipe file keeps its place in the cookbook', () => {
  const c = vm.createContext({ console, crypto: globalThis.crypto, document: { getElementById: () => null, addEventListener() {} } });
  for (const f of ['state.js', 'ingredients.js', 'recipe-text.js', 'cookbook-text.js', 'storage.js', 'bulk.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), c);
  c.state.metadata = c.normalizeMetadata({ cookbook: { recipes: [{ id: '1', path: 'C:\\R\\Pie.pdf' }, { id: '2', path: 'C:\\R\\Cakes\\a.pdf' }] } });
  c.moveDetails('C:\\R\\Pie.pdf', 'C:\\R\\Tart.pdf');
  c.moveFolderDetails('C:\\R\\Cakes', 'C:\\R\\Baking');
  assert.deepEqual([...c.state.metadata.cookbooks[0].recipes].map((r) => r.path), ['C:\\R\\Tart.pdf', 'C:\\R\\Baking\\a.pdf']);
});

test('a step that names an amount stays a step', () => {
  const line = (text, y) => ({ text, x: 50, y, w: text.length * 5, h: 10 });
  const found = stepsFromPage([line('1. Warm the milk, sugar, 1 cup (250ml) of the cream and salt.', 100), line('2. Whisk together the egg yolks in a bowl.', 130), line('3. Stir the custard over an ice bath.', 160)], 400);
  assert.match(JSON.stringify(found), /Warm the milk/);
});

const I = require('../cookbook-index.js');
const withIndex = () => K.normalizeCookbook({
  title: 'Ours', author: 'Marcel', dedication: 'For <you>\n\n- Marcel', index: { on: true, added: ['Oven'], removed: ['Sugar'] },
  recipes: [
    { id: 'p', title: 'Apple Pie', ingredients: '2 cups flour\n1 cup sugar\n3 apples', steps: 'Heat the oven.', author: 'Ann', index: 'Grandma' },
    { id: 'c', title: 'Cookies', ingredients: '1 cup flour\n1 cup sugar', steps: 'Mix.', site: 'Site' },
    { id: 'd', title: 'Soup', ingredients: '1 onion', steps: 'Cook.' }
  ]
}, () => 'id');

test('the cookbook of an older version becomes the first of several cookbooks', () => {
  const data = { cookbook: { title: 'Home', recipes: [{ id: 'r', title: 'Pie' }] } };
  let n = 0;
  K.normalizeShelf(data, () => `id${n++}`);
  assert.equal('cookbook' in data, false);
  assert.deepEqual(data.cookbooks.map((b) => [b.title, b.recipes.length]), [['Home', 1]]);
  assert.equal(data.cookbookId, data.cookbooks[0].id);
  const before = JSON.stringify(data);
  K.normalizeShelf(data, () => 'new');
  assert.equal(JSON.stringify(data), before);
  const empty = {};
  K.normalizeShelf(empty, () => 'one');
  assert.equal(empty.cookbooks.length, 1);
});

test('the index has shared words, own words and marked words, and not what was left out', () => {
  const b = withIndex();
  const words = Object.fromEntries(I.indexOf(b).map((w) => [w.word, w.recipes]));
  assert.deepEqual(words.Flour, ['p', 'c']);
  assert.deepEqual(words.Oven, ['p']);
  assert.deepEqual(words.Grandma, ['p']);
  assert.equal(words.Sugar, undefined);
  I.restoreWord(b, 'Sugar');
  assert.ok(I.indexOf(b).some((w) => w.word === 'Sugar'));
  I.removeWord(b, 'Flour');
  assert.ok(!I.indexOf(b).some((w) => w.word === 'Flour'));
  I.unhide(b, 'flour');
  assert.ok(I.indexOf(b).some((w) => w.word === 'Flour'));
  b.index.on = false;
  assert.deepEqual(K.bookParts(b).index, []);
});

test('upper and lower case make one entry in the index', () => {
  const b = K.normalizeCookbook({ title: 'C', index: { on: true, added: [], removed: [] }, recipes: [
    { id: 'a', title: 'CHOCOLATE CAKE', ingredients: '1 cup CHOCOLATE chips', index: 'CHOCOLATE, BBQ' },
    { id: 'b', title: 'Cookies', ingredients: '2 cups chocolate', index: 'chocolate' },
    { id: 'c', title: 'Mousse', ingredients: '100 g Chocolate' }
  ] }, () => 'id');
  const rows = () => I.indexOf(b).filter((w) => /choc/i.test(w.word) && !w.word.includes(' '));
  assert.deepEqual(rows().map((w) => [w.word, w.recipes]), [['Chocolate', ['a', 'b', 'c']]]);
  assert.ok(I.indexOf(b).some((w) => w.word === 'BBQ'));
  assert.deepEqual(K.bookParts(b).index.filter((w) => w.word.toLowerCase() === 'chocolate').length, 1);
  I.takeOut(b, 'chocolate');
  assert.deepEqual(rows(), []);
  assert.ok(I.settingsOf(b).removed.includes('Chocolate'));
  I.markWord(b, b.recipes[2], 'CHOCOLATE');
  assert.deepEqual(rows().map((w) => [w.word, w.recipes]), [['Chocolate', ['a', 'b', 'c']]]);
  assert.equal(b.recipes[2].index, 'Chocolate');
  // a word that was marked by mistake leaves the entry of the other recipes as it was
  const milk = K.normalizeCookbook({ title: 'C', index: { on: true, added: [], removed: [] }, recipes: [
    { id: 'a', title: 'A', ingredients: '1 cup milk' }, { id: 'b', title: 'B', ingredients: '2 cups milk' }, { id: 'c', title: 'C', ingredients: '3 eggs' }
  ] }, () => 'id');
  const leads = () => I.indexOf(milk).find((w) => w.word === 'Milk')?.recipes;
  I.markWord(milk, milk.recipes[2], 'MILK');
  assert.deepEqual(leads(), ['a', 'b', 'c']);
  I.takeOut(milk, 'milk', milk.recipes[2]);
  assert.deepEqual(leads(), ['a', 'b']);
  I.takeOut(milk, 'milk', milk.recipes[0]);
  assert.equal(leads(), undefined);
});

test('index words are found in a text', () => {
  const text = 'CHOCOLATE Chips and the chocolate\u2019s crumbs, 2 cookies';
  const words = new Map([['chocolate', 1], ['chocolate chip', 1], ['cookie', 1]]);
  assert.deepEqual(I.placesOf(text, words).map((p) => text.slice(p.from, p.to)), ['CHOCOLATE Chips', 'chocolate', 'cookies']);
  assert.equal(I.wholeWords(text, 3), 'CHOCOLATE');
  assert.equal(I.wholeWords(text, 5, 12), 'CHOCOLATE Chips');
  assert.equal(I.wholeWords('1 / 2', 2), '');
});

test('every recipe needs an author or a source', () => {
  for (const [r, ok] of [[{}, false], [{ author: ' - ', site: '.' }, false], [{ author: 'Ann' }, true], [{ site: 'Site' }, true], [{ link: 'https://a.com' }, true]]) assert.equal(K.hasSource(r), ok);
});

test('dedication, index and the credit are in the PDF pages and in the EPUB', async () => {
  const parts = K.bookParts(withIndex());
  const html = bookPage(parts, new Map([['r-p', 4]]));
  assert.match(html, /Collection by Marcel/);
  assert.match(html, /For &lt;you&gt;/);
  assert.match(html, /<p class="from">Marcel<\/p>/);
  assert.equal(placesOf(parts).at(-1).id, 'index');
  const zip = await JSZip.loadAsync(await makeEpub(parts, Buffer.from('x'), []));
  const files = Object.keys(zip.files);
  const read = (end) => zip.file(files.find((f) => f.endsWith(end))).async('string');
  const opf = await read('.opf');
  assert.match(opf, /property="role"[^>]*>com</);
  assert.match(await read('dedication.xhtml'), /Marcel/);
  const last = await read('index.xhtml');
  assert.match(last, /Flour/);
  assert.match(last, /Generated with KitchenKeeper<\/p>\s*<\/body>/);
});

test('notes that changed in the library are added to what is already in the cookbook', () => {
  let library = 'Less salt\nTry pears';
  const c = vm.createContext({ document: { addEventListener() {} }, ownNotes: () => library, wantOf: () => ({}), draftFile: () => true });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../cookbook-shelf.js'), 'utf8') + ';this.api = { hasNewNotes, settleNotes };', c);
  const own = { note: 'Less salt\nMy own line', noteFrom: 'Less salt' };
  assert.equal(c.api.hasNewNotes(own), true);
  c.api.settleNotes(own, true);
  assert.equal(own.note, 'Less salt\nMy own line\nTry pears');
  assert.equal(c.api.hasNewNotes(own), false);
  const same = { note: 'Less salt', noteFrom: 'Less salt' };
  c.api.settleNotes(same, true);
  assert.equal(same.note, library);
  const ignored = { note: 'Less salt', noteFrom: 'Less salt' };
  c.api.settleNotes(ignored, false);
  assert.equal(ignored.note, 'Less salt');
  assert.equal(c.api.hasNewNotes(ignored), false);
  library = '';
  assert.equal(c.api.hasNewNotes(own), false);
});

const iceCream = [
  ['1. Whisk together the cream, cocoa powder, sugar, and salt in a large', true], ['saucepan. Heat the mixture, whisking frequently, until it comes to a boil.', false],
  ['2. Pour the mixture into a blender and blend for 30 seconds, until very', true], ['smooth.', false],
  ['3. Chill the mixture thoroughly, then freeze it in your ice', true], ['cream maker.', false]
].map(([text, para]) => ({ text, para }));
const iceSteps = 'Whisk together the cream, cocoa powder, sugar, and salt in a large saucepan. Heat the mixture, whisking frequently, until it comes to a boil.\nPour the mixture into a blender and blend for 30 seconds, until very smooth.\nChill the mixture thoroughly, then freeze it in your ice cream maker.';

test('every line of a numbered step is shown as used', () => {
  assert.equal(K.joinWrapped(iceCream, 'steps').join('\n'), iceSteps);
  assert.deepEqual(iceCream.map((l, i) => K.usedIn({ steps: iceSteps }, l.text, iceCream, i)), Array(6).fill('steps'));
});

test('marking lines that are already used adds nothing', () => {
  for (const [from, to] of [[0, 1], [3, 4], [0, 2], [4, 6], [0, 6]]) {
    const d = { title: '', steps: iceSteps };
    K.assign(d, 'steps', iceCream.slice(from, to), iceCream, from);
    assert.equal(d.steps, iceSteps);
  }
});

test('extra lines from marking twice are removed', () => {
  const d = { title: '', steps: `smooth.\nWhisk together the cream, cocoa powder, sugar, and salt in a large\n${iceSteps}` };
  K.assign(d, 'steps', [iceCream[0]], iceCream, 0);
  assert.equal(d.steps, iceSteps);
});

test('half a step can be left out, moved and put back', () => {
  for (const i of iceCream.keys()) {
    const d = { title: '', steps: iceSteps };
    K.takeOut(d, [iceCream[i]], iceCream);
    assert.equal(K.usedIn(d, iceCream[i].text, iceCream, i), '');
    K.assign(d, 'steps', [iceCream[i]], iceCream, i);
    assert.equal(d.steps, iceSteps);
    K.assign(d, 'note', [iceCream[i]], iceCream, i);
    assert.equal(K.usedIn(d, iceCream[i].text, iceCream, i), 'note');
  }
  const d = { title: '', steps: iceSteps };
  K.takeOut(d, iceCream.slice(2, 4), iceCream);
  assert.equal(d.steps, [0, 2].map(n => iceSteps.split('\n')[n]).join('\n'));
});

test('an ingredient on two lines is used once', () => {
  const all = [['1 cup (240 ml) heavy cream, very cold and', true], ['whipped', false], ['2 eggs', true]].map(([text, para]) => ({ text, para }));
  const d = { title: '', ingredients: K.joinWrapped(all, 'ingredients').join('\n') };
  const was = d.ingredients;
  assert.equal(K.usedIn(d, 'whipped', all, 1), 'ingredients');
  K.assign(d, 'ingredients', [all[0]], all, 0);
  assert.equal(d.ingredients, was);
});

test('the printing margins can be turned off', () => {
  assert.equal(K.bookParts(book()).frame, true);
  assert.equal(K.bookParts({ ...book(), frame: false }).frame, false);
});

test('the cookbook layout is found for an open recipe, also on its later pages', () => {
  const one = { id: 'one', recipes: [{ id: 'a', path: 'Tart.html' }] };
  const two = { id: 'two', recipes: [{ id: 'b', path: 'Book.pdf', page: 5, to: 6 }, { id: 'c', path: 'Tart.html' }] };
  let want = {}, open = one;
  const c = vm.createContext({
    document: { addEventListener() {}, getElementById: () => ({ addEventListener() {} }) }, window: { addEventListener() {} },
    state: { viewer: { activeFile: null } }, wantedNow: () => want, myBook: () => open, allBooks: () => [one, two],
    inCookbook: (file, w, book) => book.recipes.find((r) => r.path === file && r.page === w.page),
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../cookbook-view.js'), 'utf8') + ';this.find = layoutDraft; this.use = cookbookUse;', c);
  const at = (file, page) => { c.state.viewer.activeFile = { path: file }; want = { page }; return c.find()?.id; };
  assert.equal(c.find(), null);
  assert.equal(at('Tart.html'), 'a');
  open = two; // the open cookbook comes first
  assert.equal(at('Tart.html'), 'c');
  assert.deepEqual([4, 5, 6, 7].map((n) => at('Book.pdf', n)), [undefined, 'b', 'b', undefined]);
  assert.equal(at('Other.html'), undefined);
  // The mark on the card: the whole recipe, or how many recipes of a book
  const use = (file) => { const { whole, part } = c.use(file); return [whole, part]; };
  two.recipes.push({ id: 'd', path: 'Book.pdf', page: 9 });
  one.recipes.push({ id: 'e', path: 'Book.pdf', page: 9 }); // the same recipe in a second cookbook
  assert.deepEqual([use('Tart.html'), use('Book.pdf'), use('Other.html')], [[true, 0], [false, 2], [false, 0]]);
});

test('the page size is US Letter unless another one is chosen', async () => {
  const paper = (html) => html.match(/@page \{ size: ([^;]+);/)[1];
  assert.equal(paper(bookPage(parts())), '612pt 792pt');
  assert.equal(paper(bookPage({ ...parts(), size: 'a4' })), '595.28pt 841.89pt');
  assert.equal(paper(recipePage(recipe, '6x9')), '432pt 648pt');
  assert.equal(paper(recipePage(recipe, 'toString')), '612pt 792pt');
  assert.equal(K.bookParts({ ...book(), size: '6x9', recipes: [recipe] }).size, '6x9');
  // On a small page no column is much longer than the other, and nothing is lost.
  const items = Array.from({ length: 21 }, (_, i) => `${i + 1} cups ${i < 6 ? 'of something with a long name that needs two lines' : 'flour'}`);
  const html = recipePage({ ...recipe, ingredients: items.join('\n') }, '6x9');
  const columns = html.slice(html.indexOf('<div class="list">')).split('<div class="steps">')[0].split('</div><div>').map((c) => (c.match(/class="item"/g) || []).length);
  assert.deepEqual(columns, [8, 13]);
});

test('a recipe table follows its recipe, and only when it is there', async () => {
  const bookTable = { prep: ['Heat <b>'], blocks: [{ title: 'Cake', lines: [[{ text: 'flour & salt', kind: 'row', rows: 1, columns: 1 }, { text: 'mix', kind: 'step', rows: 2, columns: 1 }], [{ text: 'egg', kind: 'row', rows: 1, columns: 1 }]] }], loose: ['pepper'] };
  assert.ok(!bookPage(parts()).includes('<table'));
  const html = recipePage({ ...recipe, bookTable }, '6x9');
  assert.ok(html.indexOf('class="table-page"') > html.indexOf('class="source"'));
  for (const text of ['Heat &lt;b&gt;', '<h2>Cake</h2>', '<td class="row">flour &amp; salt</td><td class="step" rowspan="2">mix</td>', '<h2>Other ingredients</h2>']) assert.ok(html.includes(text), text);
  const book = parts();
  book.parts[0].recipes[0] = { ...book.parts[0].recipes[0], bookTable };
  const zip = await require('../vendor/jszip.min.js').loadAsync(await makeEpub(book, Buffer.from('x'), []));
  const pages = await Promise.all(Object.keys(zip.files).filter((n) => n.endsWith('.xhtml')).map((n) => zip.file(n).async('string')));
  assert.equal(pages.filter((p) => p.includes('<h1>Recipe table</h1>')).length, 1);
});
