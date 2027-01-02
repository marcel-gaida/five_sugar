const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Worker } = require('worker_threads');
const { readEpub, resolveLink } = require('../epub');
const { PDFDocument, PDFName } = require('../vendor/pdf-lib.min.js');

const CONTAINER = '<container><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>';
const opf = (items, spine, meta = '') => `<package><metadata><dc:title id="t">Hats &amp; Mitts</dc:title>${meta}</metadata><manifest>${items}</manifest><spine>${spine}</spine></package>`;
const CHAPTERS = '<item id="a" href="ch%201.xhtml" media-type="application/xhtml+xml"/><item media-type="application/xhtml+xml" id="b" href="text/b.html"/>';
const SPINE = '<itemref idref="b"/><itemref idref="a"/><itemref idref="missing"/>';
const read = (files) => readEpub(async (name) => ({ 'META-INF/container.xml': CONTAINER, ...files })[name] ?? null);

test('links inside a book are resolved', () => {
  assert.deepEqual(resolveLink('OPS/text/a.html', '../my%20pics/x.png#top'), { path: 'OPS/my pics/x.png', id: 'top' });
  assert.deepEqual(resolveLink('OPS/a.html', '#here'), { path: 'OPS/a.html', id: 'here' });
  assert.equal(resolveLink('OPS/a.html', 'https://example.com/a'), null);
});

test('chapters follow the reading order, not the file list', async () => {
  const book = await read({ 'OPS/book.opf': opf(CHAPTERS, SPINE) });
  assert.deepEqual(book.chapters, ['OPS/text/b.html', 'OPS/ch 1.xhtml']);
  assert.equal(book.title, 'Hats & Mitts');
  assert.equal(book.cover, null);
  assert.equal(book.fixed, false);
});

test('EPUB 3: reads the table of contents and skips other lists', async () => {
  const nav = `<nav epub:type="landmarks"><ol><li><a href="x.html">No</a></li></ol></nav>
    <nav epub:type="toc"><ol><li><span>Part One</span><ol><li><a href="text/b.html#s1">Bear <i>&#8211; small</i></a></li></ol></li><li><a href="ch%201.xhtml">Cat</a></li></ol></nav>`;
  const book = await read({
    'OPS/book.opf': opf(CHAPTERS + '<item id="n" properties="nav" href="nav.xhtml" media-type="application/xhtml+xml"/><item id="c" properties="cover-image" href="c.jpg" media-type="image/jpeg"/>', SPINE,
      '<meta property="rendition:layout">pre-paginated</meta>'),
    'OPS/nav.xhtml': nav
  });
  assert.deepEqual(book.contents, [
    { title: 'Part One', level: 0, path: 'OPS/text/b.html', id: 's1' },
    { title: 'Bear \u2013 small', level: 1, path: 'OPS/text/b.html', id: 's1' },
    { title: 'Cat', level: 0, path: 'OPS/ch 1.xhtml', id: '' }
  ]);
  assert.equal(book.cover, 'OPS/c.jpg');
  assert.equal(book.fixed, true);
});

test('EPUB 2: reads the older table of contents and cover', async () => {
  const ncx = `<ncx><docTitle><text>Not an entry</text></docTitle><navMap>
    <navPoint><navLabel><text>Hats</text></navLabel><content src="text/b.html"/><navPoint><navLabel><text>Beanie</text></navLabel><content src="text/b.html#be"/></navPoint></navPoint>
    <navPoint><navLabel><text>Mittens</text></navLabel><content src="ch%201.xhtml"/></navPoint></navMap></ncx>`;
  const book = await read({
    'OPS/book.opf': opf(CHAPTERS + '<item id="x" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="cov" href="c.png" media-type="image/png"/>', SPINE, '<meta name="cover" content="cov"/>'),
    'OPS/toc.ncx': ncx
  });
  assert.deepEqual(book.contents.map((e) => [e.title, e.level, e.id]), [['Hats', 0, ''], ['Beanie', 1, 'be'], ['Mittens', 0, '']]);
  assert.equal(book.cover, 'OPS/c.png');
});

test('locked books are refused, scrambled fonts are fine', async () => {
  const locked = (algorithm) => read({
    'OPS/book.opf': opf(CHAPTERS, SPINE), 'META-INF/encryption.xml': `<enc:EncryptionMethod Algorithm="${algorithm}"/>`
  });
  await assert.rejects(locked('http://www.w3.org/2001/04/xmlenc#aes256-cbc'), { reason: 'protected' });
  assert.equal((await locked('http://www.idpf.org/2008/embedding')).chapters.length, 2);
  assert.equal((await locked('http://ns.adobe.com/pdf/enc#RC')).chapters.length, 2);
});

test('a file without a book in it gives an error', async () => {
  await assert.rejects(readEpub(async () => null), /No book/);
  await assert.rejects(read({ 'OPS/book.opf': opf(CHAPTERS, '') }), /no pages/);
});

test('chapters are joined and the contents lead to the right pages', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitchen-join-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const files = [];
  for (const count of [2, 3]) {
    const pdf = await PDFDocument.create();
    for (let i = 0; i < count; i++) pdf.addPage([100 + files.length * 100 + i, 200]);
    const last = pdf.getPage(count - 1).ref;
    pdf.catalog.set(PDFName.of('Dests'), pdf.context.obj({ 'caf%C3%A9': [last, 'XYZ', 0, 0, 0] }));
    files.push(path.join(dir, `${files.length}.pdf`));
    fs.writeFileSync(files[files.length - 1], await pdf.save());
  }
  const output = path.join(dir, 'book.pdf');
  const contents = [{ title: 'Hats', level: 0, file: 0, id: '' }, { title: 'Bear \u2013 small', level: 1, file: 1, id: 'caf\u00e9' }, { title: 'End', level: 0, file: 1, id: 'unknown' }];
  const result = await new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, '..', 'join-pdf.js'), { workerData: { files, output, contents, title: 'Book' } });
    worker.on('message', resolve).on('error', reject);
  });
  assert.deepEqual(result, { ok: true });
  const book = await PDFDocument.load(fs.readFileSync(output));
  assert.deepEqual(book.getPages().map((p) => p.getWidth()), [100, 101, 200, 201, 202]);
  const pageOf = (item) => book.getPages().findIndex((p) => p.ref === item.lookup(PDFName.of('Dest')).get(0)) + 1;
  const title = (item) => item.lookup(PDFName.of('Title')).decodeText();
  const first = book.catalog.lookup(PDFName.of('Outlines')).lookup(PDFName.of('First'));
  const child = first.lookup(PDFName.of('First')), next = first.lookup(PDFName.of('Next'));
  assert.deepEqual([first, child, next].map((i) => [title(i), pageOf(i)]), [['Hats', 1], ['Bear \u2013 small', 5], ['End', 3]]);
});
