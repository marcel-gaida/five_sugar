/**
 * KitchenKeeper: reads the structure of an EPUB e-book: its chapters in reading order and its table of contents.
 * No Electron here, so it can be tested on its own.
 */

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '\u2013', mdash: '\u2014', hellip: '\u2026',
  rsquo: '\u2019', lsquo: '\u2018', ldquo: '\u201c', rdquo: '\u201d', eacute: '\u00e9', copy: '\u00a9', reg: '\u00ae', trade: '\u2122'
};
const decode = (text) => text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
  if (name) return ENTITIES[name.toLowerCase()] ?? all;
  const code = parseInt(hex || dec, hex ? 16 : 10);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
});
const plain = (html) => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

/** The attributes of one tag, with lower-case names. */
function attributes(tag) {
  const found = {};
  for (const [, name, a, b] of tag.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) found[name.toLowerCase()] = decode(a ?? b ?? '');
  return found;
}
const tags = (xml, name) => [...xml.matchAll(new RegExp(`<(?:\\w+:)?${name}\\b[^>]*>`, 'gi'))].map((m) => attributes(m[0]));

/** A link inside the book as { path, id }. The path starts at the top of the zip file. */
function resolveLink(from, href) {
  const [file, id = ''] = String(href).split('#');
  const safe = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
  if (/^[a-z][a-z\d+.-]*:/i.test(file)) return null; // a website
  if (!file) return { path: from, id: safe(id) };
  const parts = from.split('/').slice(0, -1);
  for (const part of safe(file.split('?')[0]).split('/')) {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  return { path: parts.join('/'), id: safe(id) };
}

/** A heading without a link of its own leads to its first entry. */
function fillHeadings(entries) {
  for (let i = entries.length - 1; i >= 0; i--) {
    const next = entries[i + 1];
    if (!entries[i].path && next?.path && next.level > entries[i].level) Object.assign(entries[i], { path: next.path, id: next.id });
  }
  return entries.filter((e) => e.path && e.title);
}

/** EPUB 3 table of contents. */
function readNav(html, from) {
  const navs = [...html.matchAll(/<(?:\w+:)?nav\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?nav>/gi)];
  const nav = navs.find((m) => /(?:type|role)\s*=\s*["'][^"']*\btoc\b/i.test(m[1])) || navs[0];
  if (!nav) return [];
  const entries = [];
  let depth = -1;
  const list = /<ol\b[^>]*>|<\/ol>|<a\b([^>]*)>([\s\S]*?)<\/a>|<span\b[^>]*>([\s\S]*?)<\/span>/gi;
  for (const [tag, link, linkText, heading] of nav[2].matchAll(list)) {
    const level = Math.max(0, depth);
    if (/^<ol/i.test(tag)) depth++;
    else if (/^<\/ol/i.test(tag)) depth--;
    else if (link === undefined) entries.push({ title: plain(heading), level, path: null, id: '' });
    else entries.push({ title: plain(linkText), level, path: null, id: '', ...resolveLink(from, attributes(link).href || '') });
  }
  return fillHeadings(entries);
}

/** EPUB 2 table of contents. */
function readNcx(xml, from) {
  const entries = [];
  let depth = -1;
  const map = xml.match(/<(?:\w+:)?navMap\b[\s\S]*?<\/(?:\w+:)?navMap>/i)?.[0] || '';
  const list = /<(?:\w+:)?navPoint\b[^>]*>|<\/(?:\w+:)?navPoint>|<(?:\w+:)?text\b[^>]*>([\s\S]*?)<\/(?:\w+:)?text>|<(?:\w+:)?content\b([^>]*)>/gi;
  for (const [tag, text, content] of map.matchAll(list)) {
    const last = entries[entries.length - 1];
    if (text !== undefined) { if (last) last.title ||= plain(text); }
    else if (content !== undefined) { if (last) Object.assign(last, resolveLink(from, attributes(content).src || '')); }
    else if (tag.startsWith('</')) depth--;
    else entries.push({ title: '', level: ++depth, path: null, id: '' });
  }
  return fillHeadings(entries);
}

/** @param read returns the text of a file inside the e-book, or null. */
async function readEpub(read) {
  const encryption = await read('META-INF/encryption.xml');
  // Scrambled fonts are common and harmless. Anything else means the book is locked.
  const locked = encryption && tags(encryption, 'EncryptionMethod').some((m) => !/idpf\.org\/2008\/embedding|ns\.adobe\.com\/pdf\/enc#RC/i.test(m.algorithm || ''));
  if (locked) throw Object.assign(new Error('Copy-protected e-book'), { reason: 'protected' });

  const container = await read('META-INF/container.xml');
  const opfPath = container && tags(container, 'rootfile').map((r) => r['full-path']).find(Boolean);
  const opf = opfPath && (await read(opfPath))?.replace(/<!--[\s\S]*?-->/g, '');
  if (!opf) throw new Error('No book was found in this file');

  const items = new Map();
  for (const item of tags(opf, 'item')) {
    const link = item.href && resolveLink(opfPath, item.href);
    if (item.id && link) items.set(item.id, { path: link.path, type: item['media-type'] || '', properties: item.properties || '' });
  }
  const chapters = tags(opf, 'itemref').map((ref) => items.get(ref.idref)).filter((item) => item && /html|svg|xml/.test(item.type));
  if (!chapters.length) throw new Error('This e-book has no pages');

  const all = [...items.values()];
  const coverId = tags(opf, 'meta').find((m) => m.name === 'cover')?.content;
  const cover = all.find((i) => /\bcover-image\b/.test(i.properties)) || items.get(coverId);

  const nav = all.find((i) => /\bnav\b/.test(i.properties));
  const ncx = all.find((i) => /dtbncx/.test(i.type));
  let contents = nav ? readNav(await read(nav.path) || '', nav.path) : [];
  if (contents.length < 2 && ncx) contents = readNcx(await read(ncx.path) || '', ncx.path);

  return {
    title: plain(opf.match(/<(?:\w+:)?title\b[^>]*>([\s\S]*?)<\/(?:\w+:)?title>/i)?.[1] || ''),
    chapters: chapters.map((c) => c.path),
    contents,
    cover: cover && /^image\//.test(cover.type) ? cover.path : null,
    fixed: /rendition:layout["'][^>]*>\s*pre-paginated/i.test(opf)
  };
}

module.exports = { readEpub, resolveLink };
