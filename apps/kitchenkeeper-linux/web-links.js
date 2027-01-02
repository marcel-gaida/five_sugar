/**
 * KitchenKeeper, main process: links saved as standard Windows .url files, page titles, and the rules for pages shown in KitchenKeeper.
 * Only the address is saved. The page itself always comes from its own website.
 */
const fs = require('fs/promises');
const path = require('path');
const { cleanUrl, videoId, fileTitle, titleFromUrl } = require('./link-url');

const PARTITION = 'persist:web'; // cookies of websites, kept apart from KitchenKeeper's own data
const MAX_LINK_FILE = 64 * 1024;
const MAX_PAGE_HEAD = 1024 * 1024; // the title is at the start of a page
const TITLE_TIME = 10000;
const MAX_PICTURE = 10 * 1024 * 1024;

// ---- .url files -------------------------------------------------------------

function readLinkText(buffer) {
  const text = buffer[0] === 0xff && buffer[1] === 0xfe ? buffer.toString('utf16le') : buffer.toString('utf8');
  const section = text.replace(/^\ufeff/, '').split(/^\s*\[InternetShortcut\]\s*$/im)[1];
  const line = section && section.split(/^\s*\[/m)[0].match(/^\s*URL\s*=\s*(\S+)\s*$/im);
  return line && /^https?:/i.test(line[1]) ? cleanUrl(line[1]) : '';
}

/** The web address in a .url file, or '' if it is a shortcut to something else. */
async function readLinkFile(file) {
  try {
    if ((await fs.stat(file)).size > MAX_LINK_FILE) return '';
    return readLinkText(await fs.readFile(file));
  } catch (e) { return ''; }
}

/** Save a link in a folder. Never replaces another file. */
async function addLink(dir, title, address) {
  const url = cleanUrl(address);
  if (!url) return { success: false, error: 'This is not a web address.' };
  const name = fileTitle(title, Math.max(20, Math.min(120, 235 - dir.length))) || fileTitle(titleFromUrl(url)) || 'Link';
  await fs.mkdir(dir).catch(() => {}); // the folder for links is made with the first one; other problems show up below
  for (let n = 1; n < 1000; n++) {
    const file = path.join(dir, `${name}${n > 1 ? ` (${n})` : ''}.url`);
    try {
      await fs.writeFile(file, `[InternetShortcut]\r\nURL=${url}\r\n`, { flag: 'wx' });
      return { success: true, path: file };
    } catch (e) {
      if (e.code !== 'EEXIST') return { success: false, error: 'KitchenKeeper can\'t save files in this folder.' };
    }
  }
  return { success: false, error: 'There are too many links with this name.' };
}

// ---- Titles -----------------------------------------------------------------

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ', ndash: '-', mdash: '-', hellip: '...', lsquo: '\'', rsquo: '\'', ldquo: '"', rdquo: '"' };
const plainText = (html) => html.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, code) => {
  if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? all;
  const n = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
}).replace(/\s+/g, ' ').trim();

function titleInPage(html) {
  const meta = (html.match(/<meta\b[^>]*>/gi) || []).find((m) => /(?:property|name)\s*=\s*["']?og:title["'\s>]/i.test(m));
  const content = meta && meta.match(/content\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  const title = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  return plainText((content && (content[1] ?? content[2])) || (title && title[1]) || '');
}

async function readHead(response) {
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    chunks.push(Buffer.from(chunk));
    size += chunk.length;
    if (size > MAX_PAGE_HEAD) break;
  }
  const bytes = Buffer.concat(chunks);
  const charset = ((response.headers.get('content-type') || '').match(/charset=["']?([\w-]+)/i) ||
    bytes.toString('latin1', 0, 4096).match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1];
  try { return new TextDecoder(charset || 'utf-8').decode(bytes); } catch (e) { return bytes.toString('utf8'); }
}

/** The whole answer, or null if it is larger than the limit. Websites don't always say the size before. */
async function readUpTo(response, limit) {
  if (Number(response.headers.get('content-length')) > limit) return null;
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body || []) {
    size += chunk.length;
    if (size > limit) return null; // leaving the loop also stops the download
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

/** Ask the website for the title of a page. Without an answer, the address gives the name. */
async function linkTitle(address, fetch) {
  const url = cleanUrl(address);
  if (!url) return { title: '', found: false };
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TITLE_TIME);
  try {
    let title = '';
    if (videoId(url)) {
      const watch = `https://www.youtube.com/watch?v=${videoId(url)}`;
      const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watch)}`, { signal: stop.signal });
      if (res.ok) title = plainText(String((await res.json()).title || ''));
    } else {
      const res = await fetch(url, { signal: stop.signal, headers: { accept: 'text/html' } });
      if (res.ok && /html/i.test(res.headers.get('content-type') || '')) title = titleInPage(await readHead(res));
    }
    if (fileTitle(title)) return { title: fileTitle(title), found: true };
  } catch (e) { /* offline, too slow, or the site does not answer */
  } finally {
    clearTimeout(timer);
    stop.abort();
  }
  return { title: fileTitle(titleFromUrl(url)), found: false };
}

/** The preview picture of a video or a page, or null. */
async function linkPicture(address, fetch) {
  const url = cleanUrl(address);
  if (!url) return null;
  try {
    const signal = AbortSignal.timeout(TITLE_TIME);
    let picture = videoId(url) && `https://i.ytimg.com/vi/${videoId(url)}/hqdefault.jpg`;
    if (!picture) {
      const res = await fetch(url, { signal, headers: { accept: 'text/html' } });
      if (!res.ok || !/html/i.test(res.headers.get('content-type') || '')) return null;
      const meta = ((await readHead(res)).match(/<meta\b[^>]*>/gi) || []).find((m) => /(?:property|name)\s*=\s*["']?og:image["'\s>]/i.test(m));
      const content = meta && meta.match(/content\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      if (!content) return null;
      picture = new URL(plainText(content[1] ?? content[2]), url).href;
      if (!isWeb(picture)) return null;
    }
    const res = await fetch(picture, { signal });
    const bytes = res.ok ? await readUpTo(res, MAX_PICTURE) : null;
    return bytes && new Uint8Array(bytes);
  } catch (e) { return null; }
}

// ---- Pages shown in KitchenKeeper ---------------------------------------------------

const isWeb = (url) => /^https?:\/\//i.test(url || '');

/** Pages run closed off: no access to KitchenKeeper, to files or to devices. New windows and downloads go to the browser. */
function guardPages(app, session, openExternal) {
  const web = session.fromPartition(PARTITION);
  const lastClick = new WeakMap(); // so a page can't open browser windows by itself
  /** One click opens one window at most. */
  const clickedJustNow = (contents) => {
    if (!contents || Date.now() - (lastClick.get(contents) || 0) >= 3000) return false;
    lastClick.delete(contents);
    return true;
  };

  web.setPermissionRequestHandler((contents, permission, answer) => answer(permission === 'fullscreen'));
  web.setPermissionCheckHandler((contents, permission) => permission === 'fullscreen');
  web.on('will-download', (event, item, contents) => {
    event.preventDefault();
    if (isWeb(item.getURL()) && clickedJustNow(contents)) openExternal(item.getURL());
  });

  app.on('web-contents-created', (event, contents) => {
    contents.on('will-attach-webview', (e, preferences, params) => {
      delete preferences.preload;
      Object.assign(preferences, { nodeIntegration: false, nodeIntegrationInSubFrames: false, contextIsolation: true, sandbox: true, webSecurity: true });
      if (params.partition !== PARTITION || !isWeb(params.src)) e.preventDefault();
    });
    if (contents.getType() !== 'webview') return;
    contents.on('input-event', (e, input) => {
      if (['mouseDown', 'mouseUp', 'keyDown', 'rawKeyDown', 'gestureTap'].includes(input.type)) lastClick.set(contents, Date.now());
    });
    contents.on('did-navigate', () => lastClick.delete(contents)); // the click was meant for the page before
    contents.on('will-navigate', (e) => { if (!isWeb(e.url)) e.preventDefault(); });
    contents.setWindowOpenHandler(({ url }) => {
      if (isWeb(url) && clickedJustNow(contents)) openExternal(url);
      return { action: 'deny' };
    });
  });
}

async function clearWebsiteData(session) {
  const web = session.fromPartition(PARTITION);
  await web.clearStorageData();
  await web.clearCache();
}

module.exports = { readLinkText, readLinkFile, addLink, titleInPage, readUpTo, linkTitle, linkPicture, guardPages, clearWebsiteData };
