/**
 * KitchenKeeper: saves a recipe from a web address (main process).
 *
 * The page opens in a hidden window with its own empty session and no access to the app. The browser extension's
 * cleaning code then makes the copy, so both ways of saving give the same result.
 */
const { app, BrowserWindow, ipcMain, session } = require('electron');
const fs = require('fs');
const path = require('path');
const { titleFromUrl, cleanUrl, postOf } = require('./link-url');
const { postFrom } = require('./post-recipe');
const { readUpTo } = require('./web-links');

const WORLD = 999; // The preload script runs here. The page can't see it.
const LIMIT = 30 * 1024 * 1024;
const EXTENSION_HINT = 'Open it in your browser and use "Send to KitchenKeeper" there.';
const CHECK_PAGE = /^(just a moment|attention required|access denied|are you a robot|robot check|human verification|verifying)/i;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const isWeb = (url) => /^https?:\/\//i.test(url);

/** "example.com/pie" is fine too. Returns '' if it is no web address. */
function webUrl(text) {
  const value = String(text || '').trim();
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:(?!\d)/i.test(value) ? value : `https://${value}`);
    return isWeb(url.href) && (url.hostname.includes('.') || url.hostname === 'localhost') ? url.href : '';
  } catch { return ''; }
}

/** What to tell the user when the website does not show the page. */
function problem(status, title) {
  if (status === 404 || status === 410) return 'The website says this page does not exist.';
  if ([401, 402, 403, 429, 503].includes(status) || CHECK_PAGE.test(title)) return `This website does not let KitchenKeeper read the page. ${EXTENSION_HINT}`;
  if (status >= 400) return `The website answered with an error (${status}).`;
  return '';
}

/**
 * The name for the file, read inside the page: the name of its recipe, or else its title without the name of the website.
 * It runs in the page, so it can't use anything outside of itself.
 */
function recipeTitle(doc) {
  const plain = (text) => {
    const box = doc.implementation.createHTMLDocument('').createElement('textarea');
    box.innerHTML = String(text || ''); // "Grandma&#39;s"
    return box.value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  };
  const names = new Set();
  const look = (item) => {
    if (Array.isArray(item)) { item.forEach(look); return; }
    if (!item || typeof item !== 'object') return;
    if ([].concat(item['@type']).includes('Recipe') && typeof item.name === 'string' && plain(item.name)) names.add(plain(item.name));
    look(item['@graph']);
    look(item.mainEntity);
  };
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try { look(JSON.parse(script.textContent)); } catch { /* the next one */ }
  }
  if (names.size === 1) return [...names][0]; // a page with several recipes has its own title
  const meta = (name) => plain(doc.querySelector(`meta[property="${name}"]`)?.content);
  const title = meta('og:title') || plain(doc.title);
  const site = meta('og:site_name').toLowerCase();
  const parts = title.split(/\s+[|\u2013\u2014-]\s+/);
  if (site && parts.length > 1 && parts[parts.length - 1].toLowerCase() === site) return title.slice(0, title.lastIndexOf(parts[parts.length - 1])).replace(/[\s|\u2013\u2014-]+$/, '');
  return title;
}

class WebSaver {
  constructor() {
    this.session = null;
    this.windows = new Set();
  }

  /** True for the hidden windows, which may follow the redirects of a website. */
  owns(contents) {
    return !!this.session && contents.session === this.session;
  }

  start() {
    if (this.session) return;
    this.session = session.fromPartition('web-saver'); // Kept in memory only
    // Some websites turn away anything that is not a plain browser.
    this.session.setUserAgent(app.userAgentFallback.replace(/ (?:Electron|KitchenKeeper)\/\S+/gi, ''));
    this.session.setPermissionRequestHandler((contents, permission, callback) => callback(false));
    this.session.setPermissionCheckHandler(() => false);
    this.session.on('will-download', (event, item, contents) => {
      event.preventDefault();
      for (const win of this.windows) if (!win.isDestroyed() && win.webContents === contents) win.isDownload = true;
    });
    // Pictures, styles and fonts from other addresses. The page itself may not read those.
    ipcMain.handle('web-saver-file', async (event, url) => {
      if (!this.owns(event.sender) || event.senderFrame !== event.sender.mainFrame || !isWeb(url)) return null;
      // Picture servers often want to know the website. Like a browser, tell them only its name, and nothing on the way from https to http.
      const from = new URL(event.sender.getURL());
      const headers = from.protocol === 'https:' && !/^https:/i.test(url) ? {} : { Referer: `${from.origin}/` };
      const res = await this.session.fetch(url, { credentials: 'include', headers, signal: AbortSignal.timeout(20000) });
      const bytes = await readUpTo(res, LIMIT);
      return bytes && { status: res.status, type: res.headers.get('content-type') || '', bytes: new Uint8Array(bytes) };
    });
  }

  stop() {
    for (const win of this.windows) if (!win.isDestroyed()) win.destroy();
  }

  /** Opens the page, passes the window to work(), and always closes it again. */
  async withPage(address, work) {
    const url = webUrl(address);
    if (!url) throw new Error('This is not a web address.');
    this.start();
    const win = new BrowserWindow({
      show: false, width: 1280, height: 900, skipTaskbar: true,
      webPreferences: { session: this.session, preload: path.join(__dirname, 'web-saver-preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false }
    });
    this.windows.add(win);
    const page = win.webContents;
    page.setAudioMuted(true);
    page.setWindowOpenHandler(() => ({ action: 'deny' }));
    // A website's "Leave this page?" question must not keep the window open.
    page.on('will-prevent-unload', (event) => event.preventDefault());

    let status = 0;
    let ready = false;
    let stopped = false;
    let failure = '';
    page.on('did-navigate', (event, to, code) => { status = code; ready = false; stopped = false; failure = ''; });
    page.on('dom-ready', () => { ready = true; });
    page.on('did-stop-loading', () => { stopped = true; });
    page.on('did-fail-load', (event, code, text, to, isMainFrame) => { if (isMainFrame && code !== -3) failure = text; });
    const until = async (done, ms) => {
      for (const end = Date.now() + ms; Date.now() < end && !win.isDestroyed(); await wait(100)) if (done()) return true;
      return false;
    };

    try {
      win.loadURL(url).catch(() => { /* the events above tell more */ });
      await until(() => ready || failure || win.isDownload, 45000);
      if (win.isDestroyed()) throw new Error('KitchenKeeper was closed.');
      if (win.isDownload) throw new Error('This address is a file, not a web page. Download it in your browser and put it into your recipe folder.');
      if (failure) throw new Error('The page could not be opened. Check the address and your internet connection.');
      if (!ready) throw new Error('The website did not answer in time.');
      // Ads can load forever, so there is a limit. A short check by the website often passes by itself.
      await until(() => stopped, 12000);
      const blocked = () => problem(status, page.getTitle());
      if (blocked() && status !== 404 && status !== 410) await until(() => ready && !blocked(), 8000);
      if (win.isDestroyed()) throw new Error('KitchenKeeper was closed.');
      if (blocked()) throw new Error(blocked());
      return await work(page);
    } finally {
      this.windows.delete(win);
      if (!win.isDestroyed()) win.destroy();
    }
  }

  /** A picture as text, so the page needs no internet for it. '' if none of the addresses works. */
  async picture(addresses) {
    for (const url of addresses.filter(isWeb)) {
      try {
        const res = await this.session.fetch(url, { signal: AbortSignal.timeout(20000) });
        const type = (res.headers.get('content-type') || '').split(';')[0];
        if (!res.ok || !/^image\/(jpeg|png|webp|gif|avif)$/.test(type)) continue;
        const bytes = await readUpTo(res, LIMIT);
        if (bytes?.length) return `data:${type};base64,${bytes.toString('base64')}`;
      } catch { /* the next one */ }
    }
    return '';
  }

  /**
   * An Instagram post or a YouTube video: { site, url, hasVideo, title, text, author, authorLink, picture }. null for every other address.
   * Both put the complete description into the page, so nothing has to be played. text is '' if the website does not show it.
   */
  async post(address) {
    const post = postOf(cleanUrl(address));
    if (!post) return null;
    this.start();
    let found = postFrom('', post.site);
    try {
      const res = await this.session.fetch(post.url, { headers: { 'Accept-Language': 'en' }, signal: AbortSignal.timeout(20000) });
      found = postFrom(String(await readUpTo(res, LIMIT) || ''), post.site);
    } catch { /* try it as a page */ }
    if (!found.text && !found.title) {
      try {
        found = postFrom(await this.withPage(post.url, (page) => page.executeJavaScriptInIsolatedWorld(WORLD, [{ code: 'document.documentElement.outerHTML' }])), post.site);
      } catch (e) { console.error('Could not read the post:', e.message); }
    }
    const { pictures, ...rest } = found;
    return { ...post, ...rest, picture: await this.picture(pictures) };
  }

  /** The clean copy and the name of the recipe. */
  copy(address) {
    return this.withPage(address, async (page) => {
      const run = (code) => page.executeJavaScriptInIsolatedWorld(WORLD, [{ code }]);
      const read = (name) => fs.promises.readFile(path.join(__dirname, 'extension', name), 'utf-8');
      await run(`${await read('get-file.js')};0`);
      await run(`${await read('clean-page.js')};0`);
      const work = run(`(async () => {
        // Many pages add their pictures and the recipe card only while you scroll.
        for (let y = 0, n = 0; y < document.documentElement.scrollHeight && n < 40; y += 800, n++) {
          window.scrollTo(0, y);
          await new Promise(r => setTimeout(r, 60));
        }
        window.scrollTo(0, 0);
        await new Promise(r => setTimeout(r, 300));
        const login = [...document.querySelectorAll('input[type="password"]')].some(el => el.getClientRects().length);
        let title = '';
        try { title = (${recipeTitle})(document); } catch { title = document.title; }
        const { html, missing, missingStyles, hasRecipe } = await KitchenKeeperClean.cleanPage({
          getFile: (url, kind) => KitchenKeeperFile.get(url, kind, 'include').catch(() => null)
        });
        // Some websites have no recipe card, but name the ingredients in their data.
        return { html, title, missing, missingStyles, hasRecipe: hasRecipe || html.includes('"recipeIngredient"'), login };
      })()`);
      let timer;
      const late = new Promise((resolve, reject) => { timer = setTimeout(() => reject(new Error('Saving the page took too long.')), 180000); });
      const closed = new Promise((resolve, reject) => page.once('destroyed', () => reject(new Error('KitchenKeeper was closed.'))));
      closed.catch(() => {});
      work.catch(() => {});
      try {
        const copy = await Promise.race([work, late, closed]);
        return { ...copy, url: page.getURL(), title: copy.title || titleFromUrl(address) };
      } finally {
        clearTimeout(timer);
      }
    });
  }
}

/** Something the user should look at after saving, or ''. */
function noteFor({ missing, missingStyles, hasRecipe, login }) {
  if (!hasRecipe) return `Saved, but no ingredients were found on the page. ${login ? 'It may need your login. ' : ''}If the recipe is missing: ${EXTENSION_HINT}`;
  const lost = [missing && (missing === 1 ? '1 picture' : `${missing} pictures`), missingStyles && 'part of the layout'].filter(Boolean).join(' and ');
  return lost ? `Saved, but ${lost} could not be saved.` : '';
}

module.exports = { WebSaver, webUrl, noteFor };
