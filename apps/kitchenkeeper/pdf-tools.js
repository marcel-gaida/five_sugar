/**
 * KitchenKeeper: links and contents of a PDF, for e-books that are put together and for the cookbook.
 */
const { PDFName, PDFDict, PDFArray, PDFHexString, PDFNumber } = require('./vendor/pdf-lib.min.js');

/** Where links inside a PDF lead: id -> page, starting at 0. */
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

/** @param entries [{ title, level, page }] with pages starting at 0 */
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

module.exports = { linkTargets, addOutline };
