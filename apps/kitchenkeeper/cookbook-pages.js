/**
 * KitchenKeeper: the pages of the personal cookbook, as a printable page and as an EPUB e-book.
 * No Electron here, so it can be tested on its own. Every text comes from a recipe and is escaped.
 *
 * book: { id, title, author, size, parts: [{ name, recipes: [recipe] }] }. A part without a name has no section page.
 * size: 'a4' or '6x9', nothing for US Letter. An e-book has no page size.
 * recipe: { title, yield, intro, ingredients, steps, note, author, authorLink, site, link, prep, cook, total }.
 * bookTable: its recipe table, see forBook in recipe-table.js. It gets its own page after the recipe.
 * Each is one text. In intro, ingredients, steps and note, every line is a paragraph or an ingredient.
 */
const JSZip = require('./vendor/jszip.min.js');

const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const LATIN_EXT = 'U+0100-0130,U+0132-0151,U+0154-02BA,U+02BD-02C5,U+02C7-02D9,U+02DB,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1EFF,U+2070-209F,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';
// Free fonts that look like the ones of the example. They are used where the originals are not installed.
const FACES = [
  { family: 'KK Title', file: 'jost', weight: 600, style: 'normal' },
  { family: 'KK Label', file: 'nunito-sans', weight: 400, style: 'normal' },
  { family: 'KK Text', file: 'eb-garamond', weight: 400, style: 'normal' },
  { family: 'KK Text', file: 'eb-garamond', weight: 400, style: 'italic' }
];
const FONT_FILES = FACES.flatMap((f) => ['latin', 'latin-ext'].map((set) => `${f.file}-${set}-${f.weight}-${f.style}.woff`));
// The fonts of the example, by the names Windows knows them. They are only used, never copied into the app.
const OWN = [
  ['Own Title', ['MTTMilano-Medium']], ['Own List', ['BrandonGrotesqueWeb-Medium']],
  ['Own Label', ['AvenirNextLTPro-Regular', 'Avenir Next LT Pro', 'Avenir Next LT Pro Regular']],
  ['Own Text', ['AGaramondPro-Regular', 'Adobe Garamond Pro']], ['Own Text', ['AGaramondPro-Italic', 'Adobe Garamond Pro Italic'], 'italic']
];
const ownFaces = () => OWN.map(([family, names, style = 'normal']) =>
  `@font-face { font-family: '${family}'; font-style: ${style}; font-weight: 400; src: ${names.map((n) => `local('${n}')`).join(', ')}; }`).join('\n');
const TITLE = `'Own Title', 'KK Title', sans-serif`;
const LABEL = `'Own Label', 'KK Label', sans-serif`;
const LIST = `'Own List', 'KK Title', sans-serif`;
const TEXT = `'Own Text', 'KK Text', serif`;

const fontFaces = () => FACES.flatMap((f) => [['latin', LATIN], ['latin-ext', LATIN_EXT]].map(([set, range]) =>
  `@font-face { font-family: '${f.family}'; font-style: ${f.style}; font-weight: ${f.file === 'jost' ? '100 900' : f.weight}; src: url(fonts/${f.file}-${set}-${f.weight}-${f.style}.woff) format('woff'); unicode-range: ${range}; }`)).join('\n');

// Characters that are not allowed in an e-book can come along with text from a PDF.
const esc = (text) => String(text ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '')
  .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const linesOf = (text) => String(text || '').split('\n').map((t) => t.trim()).filter(Boolean);
const paragraphs = (text, name) => linesOf(text).map((t) => `<p class="${name}">${esc(t)}</p>`).join('\n');
const webLink = (url) => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };

/** The lines at the end: "Author: Sally (Sally's Baking Addiction); Prep Time: 15 minutes Cook Time: 12 minutes;" and below it "Total Time: 3 hours; Yield: 16 cookies". */
function sourceLines(r) {
  const href = webLink(r.link);
  const link = (text, url) => (url ? `<a href="${esc(url)}">${esc(text)}</a>` : esc(text));
  const named = r.site || (href && !r.author ? new URL(href).hostname.replace(/^www\./, '') : '');
  const site = named === r.author ? '' : named;
  const from = r.author ? `Author: ${link(r.author, webLink(r.authorLink) || href)}${site ? ` (${link(site, href)})` : ''}` : site ? `Source: ${link(site, href)}` : '';
  const times = [r.prep && `Prep Time: ${esc(r.prep)}`, r.cook && `Cook Time: ${esc(r.cook)}`].filter(Boolean).join(' ');
  return [
    [from, times].filter(Boolean).map((t) => `${t};`).join(' '),
    [r.total && `Total Time: ${esc(r.total)}`, r.yield && `Yield: ${esc(r.yield)}`].filter(Boolean).join('; ')
  ].filter(Boolean);
}

/** The first column holds a little more, like in the example. */
function columnsOf(items) {
  const first = items.length < 4 ? items.length : Math.ceil(items.length * 0.55);
  return [items.slice(0, first), items.slice(first)];
}

/** On a small page both columns are equally wide, so they are made equally tall. */
function evenColumns(items, texts) {
  const tall = texts.map((t) => Math.ceil(t.length / 32));
  const sum = (list) => list.reduce((a, b) => a + b, 0);
  let first = items.length;
  while (first > 3 && sum(tall.slice(0, first - 1)) >= sum(tall.slice(first - 1))) first--;
  return [items.slice(0, first), items.slice(first)];
}

/** page: the size of the paper, nothing for an e-book. */
function recipeHtml(r, id, page) {
  const item = (t) => `<p class="${/:$/.test(t) ? 'item part' : 'item'}">${esc(t)}</p>`;
  const items = linesOf(r.ingredients).map(item);
  const list = !items.length ? '' : page
    ? `<div class="list">${(page.even ? evenColumns(items, linesOf(r.ingredients)) : columnsOf(items)).map((c) => `<div>${c.join('')}</div>`).join('')}</div>`
    : `<div class="list">${items.join('\n')}</div>`;
  const notes = linesOf(r.note);
  return `<section class="recipe" id="${id}">
<h1>${esc(r.title)}</h1>
${r.yield ? `<p class="yield">${esc(r.yield)}</p>` : ''}
${linesOf(r.intro).length ? `<div class="intro">${paragraphs(r.intro, 'text')}</div>` : ''}
${list}
<div class="steps">${linesOf(r.steps).map((t) => `<p class="${/^.{1,80}:$/.test(t) ? 'text part' : 'text'}">${esc(t)}</p>`).join('\n')}</div>
${notes.length ? `<div class="notes"><p class="label">${notes.length > 1 ? 'Notes' : 'Note'}</p>${paragraphs(r.note, 'text')}</div>` : ''}
<div class="source">${sourceLines(r).map((l) => `<p>${l}</p>`).join('')}</div>
</section>${r.bookTable ? `\n${tableHtml(r, page)}` : ''}`;
}

const span = (name, n) => (n > 1 ? ` ${name}="${n}"` : '');
/** The recipe as one table. In an e-book it follows the recipe in the same file, so its name is not repeated. */
function tableHtml(r, page) {
  const { prep, blocks, loose } = r.bookTable;
  const grid = (lines) => `<table>${lines.map((line) => `<tr>${line.map((c) => `<td${c.kind ? ` class="${c.kind}"` : ''}${span('rowspan', c.rows)}${span('colspan', c.columns)}>${esc(c.text)}</td>`).join('')}</tr>`).join('\n')}</table>`;
  const single = (texts, kind) => grid(texts.map((text) => [{ text, kind }]));
  return `<section class="table-page"><div class="sheet">
${page ? `<h1>${esc(r.title)}</h1>\n<p class="kind">Recipe table</p>` : '<h1>Recipe table</h1>'}
${prep.length ? single(prep, 'row') : ''}
${blocks.map((b) => `${b.title ? `<h2>${esc(b.title)}</h2>` : ''}${grid(b.lines)}`).join('\n')}
${loose.length ? `${blocks.length ? '<h2>Other ingredients</h2>' : ''}${single(loose, 'row')}` : ''}
</div></section>`;
}

/**
 * Runs in the page that is printed: every table gets as large as its page allows, in points. A wide one is set a little
 * smaller, then turned on its side. A table that is too long for both goes on over several pages.
 */
function fitTables({ width, room }) {
  const PX = 96 / 72;
  /** What does not fit goes on the next page, cut between two rows and never through a line of text. */
  const split = (section, sheet, isTurned) => {
    section.classList.toggle('turned', isTurned); // moves the title, so it comes before the measuring
    for (const td of sheet.querySelectorAll('td')) td.style.width = `${td.getBoundingClientRect().width}px`; // the columns stay as measured
    const top = sheet.getBoundingClientRect().top, high = (isTurned ? width : room) * PX - 2;
    const place = (box) => ({ from: box.top - top, to: box.bottom - top });
    const rows = [...sheet.querySelectorAll('tr')].map((tr) => place(tr.getBoundingClientRect()).to);
    const texts = [...sheet.querySelectorAll('td')].flatMap((td) => { const r = document.createRange(); r.selectNodeContents(td); return [...r.getClientRects()].map(place); });
    const pieces = [];
    let from = 0;
    for (const end = sheet.offsetHeight; end - from > high;) {
      const cuts = rows.filter((y) => y > from + 1 && y <= from + high);
      const to = cuts.findLast((y) => !texts.some((t) => t.from < y && t.to > y)) || cuts.at(-1) || from + high;
      pieces.push([from, to]);
      from = to;
    }
    pieces.push([from, sheet.offsetHeight]);
    section.classList.add('split');
    section.after(...pieces.slice(1).map(() => section.cloneNode(true)));
    for (const [start, end] of pieces) {
      section.style[isTurned ? 'width' : 'height'] = `${end - start + 2}px`;
      section.firstElementChild.style.transform = `${isTurned ? `translateY(${room}pt) rotate(-90deg) ` : ''}translateY(${1 - start}px)`;
      section = section.nextElementSibling;
    }
  };
  for (const section of document.querySelectorAll('.table-page')) {
    const sheet = section.firstElementChild;
    const fits = (scale, isTurned, anyHeight) => {
      const [w, h] = isTurned ? [room, width] : [width, room];
      sheet.style.width = `${w}pt`;
      sheet.style.fontSize = `${9 * scale}pt`;
      return sheet.scrollWidth <= w * PX + 1 && (anyHeight || sheet.offsetHeight <= h * PX);
    };
    /** The largest size that fits. */
    const fit = (from, to, isTurned, anyHeight) => {
      for (let size = from; size > to - 1; size -= 5) if (fits(size / 100, isTurned, anyHeight)) return size;
      return 0;
    };
    let isTurned = false, isLong = false;
    if (!fit(100, 80, false)) {
      const turned = fit(100, 60, true), upright = fit(75, 60, false);
      // Too long for one page: good to read over several pages is better than tiny on one.
      isLong = !turned && !upright;
      isTurned = turned > upright || (isLong && !fit(90, 60, false, true));
      if (isTurned) fit(turned || 85, turned || 40, true, isLong);
    }
    if (isTurned || isLong) split(section, sheet, isTurned);
    else sheet.style.width = '';
  }
  return true;
}

const sectionsOf = (book) => book.parts.filter((p) => p.name).map((p) => p.name);
/** Long titles are set smaller, so they stay on a few lines. */
const coverSize = (title) => (title.length > 48 ? 26 : title.length > 24 ? 32 : 40);

/** The recipes are by other people, so the name on the cover only says who chose them. */
const collectedBy = (book) => `Collection by ${book.author}`;

/** The text as it was typed, in the middle of its own page. A line that starts with a dash is the name below it. */
const dedicationHtml = (text) => `<section class="dedication"><div>${text.trim().split(/\n\s*\n/).map((part) => part.split('\n').map((t) => t.trim()).filter(Boolean)
  .map((t) => (/^[-\u2013\u2014]\s*\S/.test(t) ? `<p class="from">${esc(t.replace(/^[-\u2013\u2014]\s*/, ''))}</p>` : `<p>${esc(t)}</p>`)).join('')).map((t) => `<div class="part">${t}</div>`).join('')}</div></section>`;

/** where(id of a recipe) gives the links behind a word. */
function indexHtml(book, where) {
  let letter = '';
  return `<section class="index" id="index"><h1>Index</h1><div class="words">${book.index.map(({ word, recipes }) => {
    const first = word.normalize('NFD').charAt(0).toUpperCase();
    const starts = letter && first !== letter;
    letter = first;
    return `<p${starts ? ' class="next"' : ''}>${esc(word)} ${where(recipes)}</p>`;
  }).join('\n')}</div></section>`;
}
const MADE_WITH = 'Generated with KitchenKeeper';

const coverHtml = (book) => `<section class="cover">
<div class="cover-name"><h1 style="font-size:${coverSize(book.title) * sizeOf(book.size).title}pt">${esc(book.title)}</h1><hr/>${book.author ? `<p>${esc(collectedBy(book))}</p>` : ''}</div>
<p class="cover-parts">${sectionsOf(book).map((s) => `<span>${esc(s)}</span>`).join(' ')}</p>
</section>`;

/** Every place in the book, in order: { id, title, level }. */
function placesOf(book) {
  return [...book.parts.flatMap((part, p) => [
    ...(part.name ? [{ id: `s${p}`, title: part.name, level: 0, section: true }] : []),
    ...part.recipes.map((r, i) => ({ id: `r${p}-${i}`, title: r.title, level: part.name ? 1 : 0, recipe: r }))
  ]), ...(book.index?.length ? [{ id: 'index', title: 'Index', level: 0, index: true }] : [])];
}

// In points. US Letter is measured from the example, every distance and size as in the Word file. The others follow it.
const LETTER = { width: 612, height: 792, top: 54.45, side: 71.45, head: 32.6, list: 33.85, first: 179.25, gap: 54.65, second: 158, left: 28.35, right: 29.65, cover: 400, title: 1, dedication: 330, words: 36 };
const PAGE_SIZES = {
  letter: LETTER,
  a4: { ...LETTER, width: 595.28, height: 841.89 },
  '6x9': { width: 432, height: 648, top: 46, side: 44, head: 20, list: 10, first: 160, gap: 16, second: 158, left: 10, right: 10, cover: 340, title: 0.8, dedication: 270, words: 24, even: true }
};
const sizeOf = (name) => (Object.hasOwn(PAGE_SIZES, name || '') ? PAGE_SIZES[name] : LETTER);
const roomOf = (p) => Math.floor(p.height - 2 * p.top); // the height inside the margins
/** The space for a table in points. The line on the last page needs a little of it. */
const tableRoom = (p) => ({ width: p.width - 2 * p.side, room: roomOf(p) - 14 });
const printStyle = (p) => `
@page { size: ${p.width}pt ${p.height}pt; margin: ${p.top}pt ${p.side}pt; @bottom-center { content: counter(page); font: 7pt ${LABEL}; padding-bottom: 14pt; } }
@page plain { @bottom-center { content: none; } }
* { margin: 0; padding: 0; box-sizing: border-box; }
html { color: #000; background: #fff; font: 11pt/13.97pt ${TEXT}; }
body { overflow-wrap: break-word; }
* { font-variant-ligatures: none !important; } /* so words can be found and copied from the PDF */
a { color: inherit; text-decoration: none; }
section { break-before: page; }
section:first-child { break-before: auto; }
h1 { font: bold 18pt/24.9pt ${TITLE}; text-transform: uppercase; padding-top: ${p.head}pt; break-after: avoid; }
.text { text-align: justify; orphans: 2; widows: 2; }
.yield { font: 9pt/22.5pt ${LABEL}; text-transform: uppercase; padding-top: 3pt; break-after: avoid; }
.intro { margin-top: 19.5pt; }
.intro .text + .text { margin-top: 6pt; }
.list { display: flex; margin: 33.7pt 0 0 ${p.list}pt; font: bold 9pt/12.87pt ${LIST}; }
.list > div { width: ${p.first}pt; margin-right: ${p.gap}pt; }
.list > div + div { width: ${p.second}pt; margin-right: 0; }
.item { padding-left: 16.05pt; text-indent: -16.05pt; break-inside: avoid; }
.item.part { break-after: avoid; }
.item + .part { margin-top: 6pt; }
.steps, .notes { margin: 31.6pt ${p.right}pt 0 ${p.left}pt; }
.text + .text { margin-top: 14pt; }
.steps .part { break-after: avoid; }
.steps .part + .text { margin-top: 3pt; }
.steps .text:last-child, .notes .text:last-child { break-inside: avoid; } /* no single line on the last page */
.notes { margin-top: 22pt; }
.notes .label { font: 9pt/13.97pt ${LABEL}; text-transform: uppercase; margin-bottom: 5pt; break-after: avoid; }
.notes .text { font-style: italic; }
.notes .text + .text { margin-top: 6pt; }
.source { margin-top: 38.2pt; font: 6pt/16.5pt ${LABEL}; text-transform: uppercase; break-inside: avoid; break-before: avoid; } /* the end of the recipe comes along, so the source is never alone on a page */
.contents { page: plain; }
.contents h1 { margin-bottom: 14pt; }
.contents a { display: flex; justify-content: space-between; gap: 24pt; margin-left: ${p.left}pt; line-height: 20pt; break-inside: avoid; }
.contents a.loose { margin-left: 0; }
.contents a:not(.loose) + .loose { margin-top: 18pt; }
.contents a.section { margin: 18pt 0 2pt; font: 9pt/20pt ${LABEL}; text-transform: uppercase; break-after: avoid; }
.divider, .cover { page: plain; height: ${roomOf(p)}pt; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
.divider h1 { font-size: 28pt; line-height: 36pt; padding: 0 0 80pt; overflow-wrap: anywhere; }
.cover-name { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; }
.cover h1 { line-height: 1.25; padding: 0; max-width: ${p.cover}pt; text-wrap: balance; overflow-wrap: anywhere; }
.cover hr { width: 72pt; margin: 26pt 0 22pt; border: 0; border-top: 0.5pt solid #000; }
.cover-name p { font: 9pt/16pt ${LABEL}; text-transform: uppercase; }
.cover-parts { max-width: ${p.cover}pt; padding-bottom: 12pt; font: 8pt/16pt ${LABEL}; text-transform: uppercase; }
.cover-parts span { margin: 0 9pt; white-space: nowrap; }
.dedication { page: plain; min-height: ${roomOf(p)}pt; display: flex; align-items: center; justify-content: center; text-align: center; }
.dedication > div { max-width: ${p.dedication}pt; padding-bottom: 80pt; font: italic 13pt/19pt ${TEXT}; }
.dedication .part + .part { margin-top: 13pt; }
.dedication .from { margin-top: 16pt; font: 9pt/16pt ${LABEL}; text-transform: uppercase; }
.words { columns: 2; column-gap: ${p.words}pt; margin-top: 20pt; font: 10pt/15pt ${TEXT}; }
.words p { padding-left: 12pt; text-indent: -12pt; break-inside: avoid; }
.words .next { margin-top: 9pt; }
.table-page { position: relative; }
.table-page.turned { height: ${tableRoom(p).room}pt; }
.table-page.split { overflow: hidden; contain: size; } /* in one piece, the cuts are made by fitTables */
.split .sheet { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.sheet { font: 9pt/1.35 ${LABEL}; text-rendering: geometricPrecision; } /* lines break on paper where fitTables measured them */
.turned h1 { padding-top: 0; }
.sheet .kind { font: 9pt/22.5pt ${LABEL}; text-transform: uppercase; margin-bottom: 6pt; break-after: avoid; }
.sheet h2 { font: bold 1.1em/1.4 ${TITLE}; margin: 1.2em 0 0.5em; break-after: avoid; }
.sheet table { width: 100%; border-collapse: collapse; }
.sheet table + table { margin-top: 1.2em; }
.sheet tr { break-inside: avoid; }
.sheet td { min-width: 5.5em; padding: 0.4em 0.6em; border: 0.5pt solid #000; vertical-align: middle; overflow-wrap: normal; }
.sheet td.row { min-width: 11em; }
.sheet td.step { text-align: center; }
.made { position: fixed; right: 0; bottom: 0; font: 6pt/8pt ${LABEL}; }
`;

/** The whole book as one page for printing. numbers: id -> page number, known after the first round. */
function bookPage(book, numbers = new Map()) {
  const places = placesOf(book);
  const contents = `<section class="contents"><h1>Contents</h1>
${places.map((p) => `<a href="#${p.id}"${p.section ? ' class="section"' : p.level ? '' : ' class="loose"'}><span>${esc(p.title)}</span><span>${numbers.get(p.id) || ''}</span></a>`).join('\n')}</section>`;
  const linksTo = (ids) => places.filter((p) => p.recipe && ids.includes(p.recipe.id)).map((p) => `<a href="#${p.id}">${numbers.get(p.id) || ''}</a>`).join(', ');
  const pages = places.map((p) => (p.index ? indexHtml(book, linksTo) : p.section ? `<section class="divider" id="${p.id}"><h1>${esc(p.title)}</h1></section>` : recipeHtml(p.recipe, p.id, sizeOf(book.size))));
  return printPage(book.title, [coverHtml(book), book.dedication ? dedicationHtml(book.dedication) : '', contents, ...pages].join('\n'), book.size);
}
/** One recipe or the dedication on its own, to look at while it is edited. */
const recipePage = (part, size) => (part.dedication !== undefined ? printPage('Dedication', dedicationHtml(part.dedication), size) : printPage(part.title, recipeHtml(part, 'r', sizeOf(size)), size));
/** An empty page with the line that is put on the last page of the book. */
const madeWithPage = (size) => printPage(MADE_WITH, `<p class="made">${MADE_WITH}</p>`, size).replace('</style>', '@page { @bottom-center { content: none; } } html { background: none; }</style>');
const printPage = (title, body, size) => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${ownFaces()}\n${fontFaces()}${printStyle(sizeOf(size))}</style></head><body>${body}</body></html>`;

// ---- EPUB ------------------------------------------------------------------------

// Sizes follow the reader's own text size, so only the proportions are set.
const EPUB_STYLE = `
body { font-family: ${TEXT}; line-height: 1.3; margin: 0 4%; }
a { color: inherit; text-decoration: none; }
p { margin: 0; }
h1 { font-family: ${TITLE}; font-size: 1.6em; line-height: 1.25; text-transform: uppercase; margin: 1.5em 0 0.4em; text-align: left; page-break-after: avoid; break-after: avoid; }
.text { text-align: justify; }
.yield { font-family: ${LABEL}; font-size: 0.82em; text-transform: uppercase; margin: 0.4em 0 1.6em; }
.intro { margin: 1.2em 0; }
.intro .text + .text, .notes .text + .text { margin-top: 0.5em; }
.list { font-family: ${LIST}; font-weight: bold; font-size: 0.85em; line-height: 1.45; margin: 2em 0 2em 1.5em; columns: 2 14em; column-gap: 2em; }
.item { padding-left: 1.5em; text-indent: -1.5em; page-break-inside: avoid; break-inside: avoid; }
.item + .part { margin-top: 0.6em; }
.steps, .notes { margin: 1.5em 1.5em 0; }
.steps .text + .text { margin-top: 1.2em; }
.steps .part { page-break-after: avoid; break-after: avoid; }
.steps .part + .text { margin-top: 0.3em; }
.notes .label { font-family: ${LABEL}; font-size: 0.82em; text-transform: uppercase; margin-bottom: 0.4em; page-break-after: avoid; break-after: avoid; }
.notes .text { font-style: italic; }
.source { font-family: ${LABEL}; font-size: 0.65em; line-height: 1.8; text-transform: uppercase; margin: 4em 0 2em; }
.divider { text-align: center; padding-top: 30%; }
.divider h1 { font-size: 2em; text-align: center; }
nav ol { list-style: none; padding: 0; margin: 0; }
nav ol ol { margin: 0 1.5em 1.2em; }
nav li { margin: 0.35em 0; }
nav .section { font-family: ${LABEL}; font-size: 0.82em; text-transform: uppercase; }
.dedication { text-align: center; font-style: italic; font-size: 1.15em; padding: 30% 10% 0; }
.dedication .part { margin-bottom: 1em; }
.dedication .from { margin-top: 1.2em; font-family: ${LABEL}; font-style: normal; font-size: 0.7em; text-transform: uppercase; }
.words p { margin: 0.35em 0; padding-left: 1.2em; text-indent: -1.2em; }
.words .next { margin-top: 1.1em; }
.table-page { page-break-before: always; break-before: page; font-family: ${LABEL}; }
.table-page h2 { font-family: ${TITLE}; font-size: 1em; margin: 1.2em 0 0.4em; page-break-after: avoid; break-after: avoid; }
.table-page table { width: 100%; border-collapse: collapse; margin-bottom: 1em; font-size: 0.7em; line-height: 1.3; }
.table-page td { padding: 0.35em 0.45em; border: 1px solid; vertical-align: middle; }
.table-page td.step { text-align: center; }
.made { margin-top: 4em; text-align: right; font-family: ${LABEL}; font-size: 0.6em; }
.cover-page { margin: 0; padding: 0; text-align: center; }
.cover-page img { max-width: 100%; max-height: 100%; height: 100vh; }
`;

const xhtml = (title, body, extra = '') => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en">
<head><meta charset="UTF-8"/><title>${esc(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body${extra}>
${body}
</body>
</html>`;

/** @param cover JPG of the first page. @param fonts [{ name, data }]. Returns the EPUB file as a Buffer. */
async function makeEpub(book, cover, fonts, date = new Date()) {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' }); // has to be the first file, not packed
  zip.file('META-INF/container.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  const places = placesOf(book).map((p) => ({ ...p, file: `${p.id}.xhtml` }));
  const id = `urn:uuid:${book.id}`;

  // Sections with their recipes inside
  const tree = [];
  for (const p of places) (p.level ? tree[tree.length - 1].kids : tree).push({ ...p, kids: [] });
  const list = (items) => `<ol>${items.map((p) => `<li><a href="${p.file}"${p.section ? ' class="section"' : ''}>${esc(p.title)}</a>${p.kids.length ? list(p.kids) : ''}</li>`).join('\n')}</ol>`;
  // Page numbers depend on the reader, so the index names the recipes.
  const linksTo = (ids) => `<br/>${places.filter((p) => p.recipe && ids.includes(p.recipe.id)).map((p) => `<a href="${p.file}">${esc(p.title)}</a>`).join('<br/>')}`;
  let order = 0;
  const points = (items) => items.map((p) => `<navPoint id="n${++order}" playOrder="${order}"><navLabel><text>${esc(p.title)}</text></navLabel><content src="${p.file}"/>${points(p.kids)}</navPoint>`).join('');

  const files = [
    { id: 'cover', name: 'cover.xhtml', type: 'application/xhtml+xml', data: xhtml(book.title, `<img src="cover.jpg" alt="${esc(book.title)}"/>`, ' class="cover-page" epub:type="cover"'), page: true },
    { id: 'nav', name: 'contents.xhtml', type: 'application/xhtml+xml', data: xhtml('Contents', `<nav epub:type="toc" id="toc"><h1>Contents</h1>${list(tree)}</nav>`), page: true, more: ' properties="nav"' },
    ...(book.dedication ? [{ id: 'dedication', name: 'dedication.xhtml', type: 'application/xhtml+xml', data: xhtml('Dedication', dedicationHtml(book.dedication)), page: true }] : []),
    ...places.map((p, i) => ({ id: p.id, name: p.file, type: 'application/xhtml+xml', page: true, data: xhtml(p.title, (p.section ? `<section class="divider"><h1>${esc(p.title)}</h1></section>` : p.index ? indexHtml(book, linksTo) : recipeHtml(p.recipe, 'recipe')) + (i === places.length - 1 ? `\n<p class="made">${MADE_WITH}</p>` : '')) })),
    { id: 'cover-image', name: 'cover.jpg', type: 'image/jpeg', data: cover, more: ' properties="cover-image"' },
    { id: 'style', name: 'style.css', type: 'text/css', data: fontFaces() + EPUB_STYLE },
    { id: 'ncx', name: 'contents.ncx', type: 'application/x-dtbncx+xml', data: `<?xml version="1.0" encoding="UTF-8"?>\n<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${id}"/></head><docTitle><text>${esc(book.title)}</text></docTitle><navMap>${points(tree)}</navMap></ncx>` },
    ...fonts.map((f, i) => ({ id: `font${i}`, name: `fonts/${f.name}`, type: 'font/woff', data: f.data }))
  ];
  for (const f of files) zip.file(`book/${f.name}`, f.data);
  zip.file('book/book.opf', `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id" xml:lang="en">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="id">${id}</dc:identifier><dc:title>${esc(book.title)}</dc:title><dc:language>en</dc:language>
${book.author ? `<dc:creator id="by">${esc(book.author)}</dc:creator><meta refines="#by" property="role" scheme="marc:relators">com</meta>` : ''}<meta property="dcterms:modified">${date.toISOString().replace(/\.\d+/, '')}</meta><meta name="cover" content="cover-image"/>
</metadata>
<manifest>
${files.map((f) => `<item id="${f.id}" href="${f.name}" media-type="${f.type}"${f.more || ''}/>`).join('\n')}
</manifest>
<spine toc="ncx">
${files.filter((f) => f.page).map((f) => `<itemref idref="${f.id}"/>`).join('\n')}
</spine>
</package>`);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', mimeType: 'application/epub+zip' });
}

module.exports = { bookPage, recipePage, fitTables, tableRoom: (size) => tableRoom(sizeOf(size)), madeWithPage, collectedBy, makeEpub, placesOf, sourceLines, columnsOf, FONT_FILES };
