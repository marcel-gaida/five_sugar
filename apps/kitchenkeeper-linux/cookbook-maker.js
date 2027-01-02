/**
 * KitchenKeeper: makes the PDF and the EPUB of the personal cookbook, in a hidden window without internet.
 */
const fs = require('fs/promises');
const path = require('path');
const { PDFDocument, rgb } = require('./vendor/pdf-lib.min.js');
const { linkTargets, addOutline } = require('./pdf-tools');
const { bookPage, recipePage, madeWithPage, fitTables, tableRoom, collectedBy, makeEpub, placesOf, FONT_FILES } = require('./cookbook-pages');

const FONTS = path.join(__dirname, 'vendor', 'cookbook-fonts');
const BORDER = 24; // points from the edge of the page
const KEEP_OPEN = 60000; // ms, so the preview is quick while a recipe is edited

class CookbookMaker {
  constructor(converter) {
    this.converter = converter;
    this.page = null;
    this.last = Promise.resolve();
  }

  /** One at a time, because they share a window. */
  inTurn(work) {
    const job = this.last.then(work);
    this.last = job.catch(() => {});
    return job;
  }

  async print(html, size) {
    clearTimeout(this.timer);
    this.page ||= this.converter.openPage(false);
    const { page } = this;
    try {
      page.read = async (name) => (name === 'cookbook.html' ? Buffer.from(html)
        : name.startsWith('fonts/') && FONT_FILES.includes(name.slice(6)) ? fs.readFile(path.join(FONTS, name.slice(6))) : null);
      await page.load('book/cookbook.html');
      await page.run('document.fonts.ready.then(() => true)');
      if (html.includes('class="table-page"')) await page.run(`(${fitTables})(${JSON.stringify(tableRoom(size))})`);
      return await PDFDocument.load(await page.print({ preferCSSPageSize: true }), { updateMetadata: false });
    } catch (e) {
      this.close();
      throw e;
    } finally {
      this.timer = setTimeout(() => this.close(), KEEP_OPEN);
      this.timer.unref?.();
    }
  }

  close() {
    this.page?.close();
    this.page = null;
  }

  /** The PDF of the book as bytes. */
  pdf(book) {
    return this.inTurn(async () => {
      // The page numbers for the contents are only known once everything is laid out.
      let pages = new Map(), pdf = null;
      for (let round = 0; round < 3; round++) {
        pdf = await this.print(bookPage(book, new Map([...pages].map(([id, n]) => [id, n + 1]))), book.size);
        const found = linkTargets(pdf);
        const same = [...found].every(([id, n]) => pages.get(id) === n);
        pages = found;
        if (same) break;
      }
      addOutline(pdf, placesOf(book).filter((p) => pages.has(p.id)).map((p) => ({ title: p.title, level: p.level, page: pages.get(p.id) })));
      pdf.setTitle(book.title);
      if (book.author) pdf.setAuthor(collectedBy(book));
      const [line] = await pdf.embedPdf(await this.print(madeWithPage(book.size)), [0]);
      pdf.getPages().at(-1).drawPage(line, { x: 0, y: 0 });
      return finish(pdf, book.frame);
    });
  }

  /** Only the pages of one recipe or the dedication, to look at while it is edited. */
  recipe(recipe, frame, size) {
    return this.inTurn(async () => finish(await this.print(recipePage(recipe, size), size), frame));
  }

  async epub(book, cover) {
    const fonts = await Promise.all(FONT_FILES.map(async (name) => ({ name, data: await fs.readFile(path.join(FONTS, name)) })));
    return makeEpub(book, Buffer.from(cover), fonts);
  }
}

/** frame: the thin dash-dot line around every page, the printing margins. */
function finish(pdf, frame) {
  for (const page of frame ? pdf.getPages() : []) {
    const { width, height } = page.getSize();
    page.drawRectangle({
      x: BORDER, y: BORDER, width: width - 2 * BORDER, height: height - 2 * BORDER,
      borderColor: rgb(0, 0, 0), borderWidth: 0.24, borderDashArray: [0.72, 0.24, 0.24, 0.24]
    });
  }
  pdf.setProducer('KitchenKeeper');
  return pdf.save();
}

module.exports = { CookbookMaker };
