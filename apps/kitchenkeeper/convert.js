/**
 * KitchenKeeper: makes PDF copies of Word documents and EPUB e-books, so they can be used like every other recipe.
 * The original is only read. A copy is made once and used until the original changes.
 *
 * Pages are laid out in a hidden window that can't reach the internet or other files,
 * and scripts inside an e-book never run.
 */
const { BrowserWindow, session } = require('electron');
const { Worker } = require('worker_threads');
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const { readEpub } = require('./epub');
const JSZip = require('./vendor/jszip.min.js');

const VERSION = 1; // raise this to make all copies again
const KEEP_DAYS = 90; // copies not used for this long are removed, and made again when needed
const KINDS = { '.docx': 'word', '.epub': 'epub' };
const SCHEME = 'kitchen-page';
const EPUB_PAGE = { width: 6, height: 9 }; // inches
const EPUB_MARGIN = 0.5;
const PIECE = 64 * 1024;
const COVER = 'kitchen-cover.xhtml';
const APP_FILES = {
  'app/word-page.html': 'word-page.html', 'app/word-page.js': 'word-page.js',
  'app/jszip.min.js': 'vendor/jszip.min.js', 'app/docx-preview.min.js': 'vendor/docx-preview.min.js'
};
const TYPES = {
  html: 'text/html', htm: 'text/html', xhtml: 'application/xhtml+xml', xml: 'application/xml', svg: 'image/svg+xml', css: 'text/css', js: 'text/javascript',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2'
};

/** 'word', 'epub', or null for files that need no copy. */
const documentKind = (file) => KINDS[path.extname(file).toLowerCase()] || null;
const typeOf = (name) => TYPES[name.split('.').pop().toLowerCase()] || 'application/octet-stream';
const urlPath = (name) => name.split('/').map(encodeURIComponent).join('/');

function withLimit(promise, seconds, what) {
  let timer;
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${what} took too long`)), seconds * 1000); });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

class Converter {
  constructor(dir) {
    this.dir = dir;
    this.jobs = new Map(); // copy -> { job, listeners } while it is being made
    this.windows = new Set();
    this.count = 0;
  }

  /** Names the copy after the content, so it stays valid when the original is moved or renamed. */
  async copyPath(file) {
    const handle = await fs.open(file);
    try {
      const { size } = await handle.stat();
      const hash = crypto.createHash('sha256').update(`${VERSION}|${documentKind(file)}|${size}|`);
      // Both kinds are zip files. Their end lists every file inside with a checksum.
      for (const at of [0, Math.max(0, size - PIECE)]) {
        const { buffer, bytesRead } = await handle.read(Buffer.alloc(PIECE), 0, PIECE, at);
        hash.update(buffer.subarray(0, bytesRead));
      }
      return path.join(this.dir, `${hash.digest('hex').slice(0, 32)}.pdf`);
    } finally {
      await handle.close();
    }
  }

  /** The path of an up-to-date PDF copy. */
  async pdfFor(file, onProgress) {
    const copy = await this.copyPath(file);
    const now = new Date();
    if (await fs.utimes(copy, now, now).then(() => true, () => false)) return copy;
    if (!this.jobs.has(copy)) {
      const listeners = new Set();
      const report = (done, total) => listeners.forEach((fn) => fn(done, total));
      const job = this.make(file, copy, report).finally(() => this.jobs.delete(copy));
      this.jobs.set(copy, { job, listeners });
    }
    const { job, listeners } = this.jobs.get(copy);
    if (onProgress) listeners.add(onProgress);
    await job;
    return copy;
  }

  async make(file, copy, report) {
    const data = await fs.readFile(file);
    if (data.length > 4 && data.readUInt32BE(0) === 0xd0cf11e0) throw Object.assign(new Error('Password-protected document'), { reason: 'protected' });
    const work = `${copy}.${process.pid}.tmp`;
    await fs.mkdir(work, { recursive: true });
    const page = this.openPage(documentKind(file) === 'word');
    try {
      const made = documentKind(file) === 'word' ? await this.makeWord(page, data, work) : await this.makeEpub(page, data, work, report);
      await fs.rename(made, copy);
    } finally {
      page.close();
      await fs.rm(work, { recursive: true, force: true }).catch(() => {});
    }
  }

  /** A hidden window that only sees the files given to it. */
  openPage(word) {
    const page = { read: async () => null, chapter: '', asHtml: false };
    const ses = session.fromPartition(`kitchen-convert-${++this.count}`); // in memory only
    ses.protocol.handle(SCHEME, async (request) => {
      const name = decodeURIComponent(new URL(request.url).pathname).slice(1);
      const own = name.startsWith('app/');
      const inside = name.replace(/^book\//, '');
      let body = null, type = typeOf(name);
      try {
        if (!own) body = await page.read(inside);
        else if (APP_FILES[name]) body = await fs.readFile(path.join(__dirname, APP_FILES[name]));
      } catch (e) { console.warn('Could not read', name, e.message); }
      if (!body) return new Response('', { status: 404 });
      if (inside === page.chapter && type !== TYPES.svg) type = page.asHtml ? TYPES.html : TYPES.xhtml;
      return new Response(body, {
        headers: {
          'content-type': /^text|xml$/.test(type) ? `${type}; charset=utf-8` : type,
          'content-security-policy': `default-src 'none'; img-src 'self' data: blob:; font-src 'self' data: blob:; style-src 'self' data: 'unsafe-inline'; ` +
            (own ? `script-src 'self'; connect-src 'self'` : `script-src 'none'`)
        }
      });
    });
    ses.webRequest.onBeforeRequest((details, done) => done({ cancel: !/^(kitchen-page|data|blob):/.test(details.url) }));
    ses.setPermissionRequestHandler((contents, permission, done) => done(false));

    const win = new BrowserWindow({
      show: false, width: 800, height: 1000,
      webPreferences: {
        session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false,
        // Newer Word files use fonts such as Aptos that Windows may not have. Calibri is closer to them than Times.
        ...(word ? { defaultFontFamily: { standard: 'Calibri' } } : {})
      }
    });
    this.windows.add(win);
    win.on('closed', () => this.windows.delete(win));
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event) => event.preventDefault());
    page.load = (name) => withLimit(win.loadURL(`${SCHEME}://local/${urlPath(name)}`), 60, 'Opening the page');
    page.run = (code) => withLimit(win.webContents.executeJavaScript(code), 120, 'Laying out the page');
    page.print = (options) => withLimit(win.webContents.printToPDF({ printBackground: true, ...options }), 300, 'Making the PDF');
    page.close = () => { if (!win.isDestroyed()) win.destroy(); };
    return page;
  }

  async makeWord(page, data, work) {
    page.read = async (name) => (name === 'document' ? data : null);
    await page.load('app/word-page.html');
    await page.run('showWord()');
    await page.run(READY);
    const made = path.join(work, 'word.pdf');
    await fs.writeFile(made, await page.print({ preferCSSPageSize: true }));
    return made;
  }

  async makeEpub(page, data, work, report) {
    const zip = await JSZip.loadAsync(data);
    const names = new Map(Object.keys(zip.files).map((n) => [n.toLowerCase(), n]));
    const entry = (name) => zip.file(name) || zip.file(names.get(name.toLowerCase()) || '\0');
    const text = async (name) => (await entry(name)?.async('string'))?.replace(/^\ufeff/, '') ?? null;
    const book = await readEpub(text);
    page.read = async (name) => (name === COVER ? coverPage(book.cover) : await entry(name)?.async('nodebuffer') ?? null);

    const chapters = book.chapters.filter((name) => entry(name));
    if (!chapters.length) throw new Error('This e-book has no pages');
    // Some books keep their cover apart from the pages.
    if (book.cover && entry(book.cover) && !/<(?:\w+:)?(?:img|image)\b/i.test(await text(chapters[0]))) chapters.unshift(COVER);

    const files = [];
    for (const [i, name] of chapters.entries()) {
      report(i, chapters.length);
      const ids = [...new Set(book.contents.filter((e) => e.path === name && e.id).map((e) => e.id))];
      files.push(path.join(work, `${i}.pdf`));
      await fs.writeFile(files[i], await this.printChapter(page, name, ids, book.fixed));
    }
    report(chapters.length, chapters.length);

    const output = path.join(work, 'book.pdf');
    const contents = book.contents.map(({ title, level, id, path: name }) => ({ title, level, id, file: chapters.indexOf(name) })).filter((e) => e.file >= 0);
    await join({ files, output, contents, title: book.title });
    return output;
  }

  async printChapter(page, name, ids, fixed) {
    Object.assign(page, { chapter: name, asHtml: false });
    await page.load(`book/${name}`);
    // A chapter with mistakes in it is read the forgiving way, like a website.
    if (await page.run(`!!document.querySelector('parsererror')`)) {
      page.asHtml = true;
      await page.load(`book/${name}`);
    }
    const room = EPUB_PAGE.height - 2 * EPUB_MARGIN;
    const size = await page.run(`(${prepareChapter})(${JSON.stringify({ ids, fixed, room, margin: EPUB_MARGIN })})`);
    await page.run(READY);
    const sides = (m) => ({ marginType: 'custom', top: m, bottom: m, left: m, right: m });
    return size
      ? page.print({ pageSize: { width: size.width / 96, height: size.height / 96 }, margins: sides(0), pageRanges: '1' })
      : page.print({ pageSize: EPUB_PAGE, margins: sides(EPUB_MARGIN) });
  }

  /** Remove copies that were not used for a long time, and anything a crash left behind. */
  async clean() {
    for (const name of await fs.readdir(this.dir).catch(() => [])) {
      if (!/^[0-9a-f]{32}\.pdf(\.\d+\.tmp)?$/.test(name)) continue;
      const file = path.join(this.dir, name);
      const info = await fs.stat(file).catch(() => null);
      const unused = info && Date.now() - info.mtimeMs > KEEP_DAYS * 864e5;
      if (unused || name.endsWith('.tmp')) await fs.rm(file, { recursive: true, force: true }).catch(() => {});
    }
  }

  /** Hidden windows would keep the app running after the main window is closed. */
  stop() {
    this.windows.forEach((win) => { if (!win.isDestroyed()) win.destroy(); });
  }
}

const coverPage = (image) => Buffer.from(
  `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Cover</title></head><body style="text-align:center"><img alt="" style="width:100%" src="/book/${urlPath(image).replace(/&/g, '&amp;')}"/></body></html>`);

/** Wait for all pictures and fonts. A missing one does not hold up the rest. */
const READY = `Promise.race([
  Promise.all([document.fonts.ready, ...[...document.querySelectorAll('img')].map((i) => { i.loading = 'eager'; return i.decode().catch(() => {}); })]),
  new Promise((r) => setTimeout(r, 60000))
]).then(() => true)`;

/** Runs inside the page. Returns the page size of a page with a fixed layout. */
function prepareChapter({ ids, fixed, room, margin }) {
  const make = (name) => document.createElementNS('http://www.w3.org/1999/xhtml', name);
  const root = document.querySelector('body') || document.documentElement;
  const view = document.querySelector('meta[name="viewport"]')?.getAttribute('content') || '';
  const [width, height] = ['width', 'height'].map((n) => parseFloat(view.match(new RegExp(`${n}\\s*=\\s*([\\d.]+)`))?.[1]));
  const size = fixed && width > 50 && height > 50 ? { width, height } : null;
  const style = make('style');
  style.textContent = size
    ? `@page { size: ${width}px ${height}px; margin: 0; } html, body { margin: 0 !important; width: ${width}px; height: ${height}px; overflow: hidden; }`
    : `@page { margin: ${margin}in !important; }
       html, body { margin: 0 !important; padding: 0 !important; width: auto !important; max-width: none !important; height: auto !important; overflow: visible !important; font-variant-ligatures: none; }
       img, svg, video { max-width: 100% !important; max-height: ${room}in !important; object-fit: contain; }
       img, svg, tr, figure { break-inside: avoid; }
       h1, h2, h3, h4 { break-after: avoid; }
       pre { white-space: pre-wrap; }`;
  (document.querySelector('head') || root).appendChild(style);
  // A PDF only remembers the places that something links to.
  const links = make('div');
  links.setAttribute('style', 'display:none');
  ids.forEach((id) => {
    const a = make('a');
    a.setAttribute('href', `#${encodeURIComponent(id)}`);
    links.appendChild(a);
  });
  if (ids.length) root.appendChild(links);
  return size;
}

function join(workerData) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, 'join-pdf.js'), { workerData });
    worker.on('message', (m) => (m.ok ? resolve() : reject(new Error(m.error))));
    worker.on('error', reject);
    worker.on('exit', () => reject(new Error('The book could not be put together'))); // no effect once it is done
  });
}

module.exports = { Converter, documentKind, SCHEME };
