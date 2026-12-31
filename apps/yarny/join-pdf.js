/**
 * Yarny: joins the chapters of an e-book into one PDF and adds its table of contents.
 * Runs in a worker, so the app stays quick while a large book is put together.
 * workerData: { files: [path], output, title, contents: [{ title, level, file, id }] }
 */
const { parentPort, workerData } = require('worker_threads');
const fs = require('fs');
const { PDFDocument, PDFName, PDFDict, PDFArray, PDFHexString, PDFNumber } = require('./vendor/pdf-lib.min.js');

/** Where links inside a chapter lead: id -> page of that chapter, starting at 0. */
function linkTargets(pdf) {
  const pages = new Map(pdf.getPages().map((p, i) => [p.ref.toString(), i]));
  const found = new Map();
  const add = (name, value) => {
    let dest = pdf.context.lookup(value);
    if (dest instanceof PDFDict) dest = dest.lookup(PDFName.of('D'));
    const page = dest instanceof PDFArray ? pages.get(dest.get(0).toString()) : undefined;
    if (page === undefined) return;
    found.set(name, page);
    try { found.set(decodeURIComponent(name), page); } catch { /* a name with a stray % */ }
  };
  const dests = pdf.catalog.lookup(PDFName.of('Dests'));
  if (dests instanceof PDFDict) for (const [name, value] of dests.entries()) add(name.decodeText(), value);
  const walk = (node) => {
    if (!(node instanceof PDFDict)) return;
    const names = node.lookup(PDFName.of('Names'));
    if (names instanceof PDFArray) for (let i = 0; i + 1 < names.size(); i += 2) add(names.lookup(i).decodeText(), names.get(i + 1));
    const kids = node.lookup(PDFName.of('Kids'));
    if (kids instanceof PDFArray) for (let i = 0; i < kids.size(); i++) walk(kids.lookup(i));
  };
  const tree = pdf.catalog.lookup(PDFName.of('Names'));
  if (tree instanceof PDFDict) walk(tree.lookup(PDFName.of('Dests')));
  return found;
}

function addOutline(pdf, entries) {
  if (!entries.length) return;
  const { context } = pdf;
  const pages = pdf.getPages();
  const root = { ref: context.nextRef(), level: -1, kids: [] };
  const open = [root];
  for (const e of entries) {
    while (open[open.length - 1].level >= e.level) open.pop();
    const parent = open[open.length - 1];
    const item = { ...e, ref: context.nextRef(), parent, kids: [] };
    parent.kids.push(item);
    open.push(item);
  }
  const write = (item) => {
    const dict = context.obj({});
    const set = (key, value) => dict.set(PDFName.of(key), value);
    if (item.parent) {
      const line = item.parent.kids, at = line.indexOf(item);
      set('Title', PDFHexString.fromText(item.title));
      set('Parent', item.parent.ref);
      set('Dest', context.obj([pages[item.page].ref, PDFName.of('Fit')]));
      if (line[at - 1]) set('Prev', line[at - 1].ref);
      if (line[at + 1]) set('Next', line[at + 1].ref);
    }
    if (item.kids.length) {
      set('First', item.kids[0].ref);
      set('Last', item.kids[item.kids.length - 1].ref);
      set('Count', PDFNumber.of(item.kids.length));
    }
    context.assign(item.ref, dict);
    item.kids.forEach(write);
  };
  write(root);
  pdf.catalog.set(PDFName.of('Outlines'), root.ref);
}

async function join({ files, output, contents, title }) {
  const book = await PDFDocument.create();
  if (title) book.setTitle(title);
  const starts = [], targets = [];
  for (const file of files) {
    const part = await PDFDocument.load(fs.readFileSync(file), { updateMetadata: false });
    starts.push(book.getPageCount());
    targets.push(linkTargets(part));
    for (const page of await book.copyPages(part, part.getPageIndices())) book.addPage(page);
  }
  addOutline(book, contents.map((e) => ({ title: e.title, level: e.level, page: starts[e.file] + (targets[e.file].get(e.id) || 0) })));
  fs.writeFileSync(output, await book.save({ useObjectStreams: false, addDefaultPage: false }));
}

join(workerData).then(() => parentPort.postMessage({ ok: true }), (e) => parentPort.postMessage({ error: e.message }));
