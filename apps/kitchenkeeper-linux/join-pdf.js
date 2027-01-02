/**
 * KitchenKeeper: joins the chapters of an e-book into one PDF and adds its table of contents.
 * Runs in a worker, so the app stays quick while a large book is put together.
 * workerData: { files: [path], output, title, contents: [{ title, level, file, id }] }
 */
const { parentPort, workerData } = require('worker_threads');
const fs = require('fs');
const { PDFDocument } = require('./vendor/pdf-lib.min.js');
const { linkTargets, addOutline } = require('./pdf-tools');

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
