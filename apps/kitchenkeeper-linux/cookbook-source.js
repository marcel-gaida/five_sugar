/**
 * KitchenKeeper: reads a recipe for the personal cookbook, also from a file that is not open.
 * The original is only read.
 */

const MOST_PAGES = 12; // read for one recipe

const recipeName = (file) => shownName(file).replace(/\.(?:html?|pdf|epub|docx|jpe?g|png|webp|url)$/i, '').replace(/[_\s]+/g, ' ').trim();

/** The recipe data that websites keep for search engines: the recipe itself and everything it points to. */
function recipeData(doc) {
    const byId = new Map();
    let recipe = null;
    const visit = (node) => {
        if (Array.isArray(node)) { node.forEach(visit); return; }
        if (!node || typeof node !== 'object') return;
        if (node['@id'] && (node.name || !byId.has(node['@id']))) byId.set(node['@id'], node);
        if ([node['@type']].flat().includes('Recipe')) recipe ||= node;
        Object.values(node).forEach(visit);
    };
    doc.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
        try { visit(JSON.parse(s.textContent)); } catch (e) { /* not readable, look at the page itself */ }
    });
    const follow = (value) => {
        const node = [value].flat()[0];
        return typeof node === 'string' ? { name: node } : node?.name ? node : byId.get(node?.['@id']) || {};
    };
    return { recipe: recipe || {}, follow };
}

/** Everything the cookbook needs from a web page. url: where the page is from. */
function readWebRecipe(doc, url) {
    const { isoTime, tidyTime, factsIn, hostOf } = KitchenCookbook;
    const { clean, plainText } = KitchenIngredients;
    const { recipe, follow } = recipeData(doc);
    const text = (value) => clean(plainText(doc, String(value ?? '')));
    const card = (selector) => clean(doc.querySelector(selector)?.textContent || '');
    const meta = (name) => clean(doc.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.getAttribute('content') || '');
    const lines = KitchenRecipe.linesOf(doc).map(t => ({ text: t, para: true }));
    const own = KitchenOwnRecipe.readPage(doc); // written in KitchenKeeper, so nothing has to be guessed
    if (own) return { ...own.recipe, name: own.recipe.title, lines };
    const facts = factsIn(lines);
    const author = follow(recipe.author);
    const post = KitchenPosts.recipeInPage(doc); // a recipe with its parts
    const link = KitchenCookbook.original(url) || webAddress(meta('og:url')) || webAddress(doc.querySelector('link[rel="canonical"]')?.getAttribute('href') || '');
    const time = (iso, selector, found) => isoTime(iso) || tidyTime(card(selector)) || found;
    const yields = [recipe.recipeYield].flat().map(text).filter(Boolean).sort((a, b) => b.length - a.length)[0] || '';
    return {
        lines,
        yield: KitchenCookbook.tidyYield(yields) || facts.yield,
        intro: text(recipe.description) || card('.wprm-recipe-summary, .tasty-recipes-description-body, .mv-create-description'),
        ingredients: post ? post.ingredients : KitchenIngredients.fromDocument(doc).join('\n'),
        steps: post ? post.steps : KitchenRecipe.stepsFromDocument(doc).steps.filter(t => !/^(?:photograph(?:y|s)?|photos?|styling|food styling) by\b/i.test(t)).join('\n'),
        author: text(author.name) || card('.wprm-recipe-author, .tasty-recipes-author-name') || (meta('author').length < 60 ? meta('author') : '') || card('[rel="author"]').slice(0, 60),
        authorLink: webAddress([author.url].flat()[0] || ''),
        site: [meta('og:site_name'), text(follow(recipe.publisher).name)].find(t => t && !/^archive\.\w+$|wayback/i.test(t)) || hostOf(link),
        link,
        prep: time(recipe.prepTime, '.wprm-recipe-prep-time-container .wprm-recipe-time, .tasty-recipes-prep-time', facts.prep),
        cook: time(recipe.cookTime, '.wprm-recipe-cook-time-container .wprm-recipe-time, .tasty-recipes-cook-time', facts.cook),
        total: time(recipe.totalTime, '.wprm-recipe-total-time-container .wprm-recipe-time, .tasty-recipes-total-time', facts.total)
    };
}

/** Which pages of a book belong to a recipe, and the name of the next one. */
function pagesOfEntry(path, entry, numPages) {
    const list = contentsOf(path);
    const at = list.findIndex(e => e.page === entry.page && e.title === entry.title);
    if (at < 0) return { from: entry.page, to: entry.page, next: null };
    const next = list.slice(at + 1).find(e => e.level <= list[at].level && e.page >= entry.page) || null;
    // The end of a recipe can stand above the next one, so that page is looked at too.
    return { from: entry.page, to: Math.min(next ? next.page : numPages, entry.page + SHORT_PDF - 1), next };
}

/** Where a name stands on a page. */
function findTitle(items, title) {
    const { plain } = KitchenCookbook;
    const wanted = plain(title);
    if (wanted.length < 3) return null;
    return KitchenIngredients.toLines(items).filter((l) => {
        const t = plain(l.text);
        return t.length > 2 && (t === wanted || (t.length > 5 && wanted.startsWith(t)) || (t.startsWith(wanted) && t.length < wanted.length + 6));
    }).sort((a, b) => b.h - a.h || a.y - b.y)[0] || null;
}

/** Only the part of a page that belongs to the recipe, when several are on it. */
function cutPage(items, height, start, next, isNextPage) {
    let part = items;
    const top = start && findTitle(items, start);
    const end = next && findTitle(items, next);
    if (isNextPage && !end) return [];
    if (isNextPage && end.y < height * 0.3) return [];
    const beside = top && end && Math.abs(top.y - end.y) < Math.max(top.h, end.h) * 3 && Math.abs(top.x - end.x) > 60;
    if (beside) part = part.filter(i => (end.x > top.x ? i.x < end.x - 4 : i.x > top.x - 4));
    if (top) part = part.filter(i => i.y > top.y - top.h * 0.7);
    if (end && !beside && (!top || end.y > top.y)) part = part.filter(i => i.y < end.y - end.h * 0.7);
    return part;
}

/** Read pages of an open PDF. want: { entry } a recipe of a book, { page } one page, or nothing for the whole file. */
async function readPdfRecipe(file, pdf, want = {}) {
    const { pageLines, factsIn, introIn, largestText } = KitchenCookbook;
    const range = want.entry ? pagesOfEntry(file.path, want.entry, pdf.numPages)
        : want.page ? { from: want.page, to: want.page } : { from: 1, to: Math.min(pdf.numPages, MOST_PAGES) };
    if (want.to) range.to = Math.min(pdf.numPages, want.to);
    const lines = [], ingredients = [], steps = [];
    let picture = false, last = range.from;
    for (let n = range.from; n <= range.to; n++) {
        const page = await readablePage(file, pdf, n);
        const { height } = (await pdf.getPage(n)).getViewport({ scale: 1 });
        const items = want.entry && !want.to ? cutPage(page.items, height, n === range.from && want.entry.title, range.next?.page === n && range.next.title, range.next?.page === n && n > range.from) : page.items;
        if (!items.length) continue;
        last = n;
        picture ||= page.picture;
        lines.push(...pageLines(items, page.picture).map((l, i) => ({ ...l, ...(i ? {} : { page: n }) })));
        ingredients.push(...KitchenIngredients.fromPage(items, page.picture).items);
        steps.push(KitchenRecipe.stepsFromPage(items, page.picture));
    }
    const found = KitchenIngredients.unique(ingredients);
    // The web address that browsers print on every page
    const link = want.entry || want.page ? '' : webAddress(lines.map(l => l.text.match(/\bhttps?:\/\/[^\s)]+/)?.[0]).find(Boolean) || '');
    const isPart = !!(want.entry || want.page);
    const info = isPart ? (await pdf.getMetadata().catch(() => null))?.info : null;
    const book = KitchenCookbook.bookName(recipeName(file));
    const author = info?.Author?.trim() || '';
    const isName = author && author.length < 60 && !/^(?:unknown|user|admin|calibre|microsoft|adobe)\b/i.test(author);
    return {
        lines, picture, pages: [range.from, last],
        name: want.page ? largestText(lines) : '',
        ...factsIn(lines),
        intro: introIn(want.entry ? lines.slice(1) : lines),
        ingredients: found.join('\n'),
        steps: KitchenCookbook.finishSteps(KitchenRecipe.joinPages(steps).steps.filter(t => !found.includes(t)), lines).join('\n'),
        author: isName ? KitchenCookbook.tidyAuthor(author) : isPart ? book.author : '',
        authorLink: '',
        site: isPart ? `${book.title}, page ${range.from}` : KitchenCookbook.hostOf(link),
        link
    };
}

/** A photo or picture file. */
async function readPictureRecipe(file, data) {
    const url = URL.createObjectURL(new Blob([data]));
    try {
        const img = new Image();
        img.src = url;
        const { items } = await readableImage(file, img);
        const lines = KitchenCookbook.pageLines(items, true);
        return {
            lines, picture: true, ...KitchenCookbook.factsIn(lines), intro: KitchenCookbook.introIn(lines),
            ingredients: KitchenIngredients.unique(KitchenIngredients.fromPage(items, true).items).join('\n'),
            steps: KitchenRecipe.stepsFromPage(items, true).steps.join('\n'), author: '', authorLink: '', site: '', link: ''
        };
    } finally { URL.revokeObjectURL(url); }
}

/** Notes, page notes and what was written while cooking, as text for the cookbook. */
function ownNotes(path, entry, pages) {
    const inside = (n) => !pages || (n >= pages[0] && n <= pages[1]);
    const texts = [
        ...(entry ? [entryDetails(path, entry).note] : pages ? [] : [cookingOf(path).note]),
        ...Object.entries(state.metadata.annotations[path] || {}).filter(([key]) => inside(Number(key.replace('page_', '')))).map(([, text]) => text),
        ...notesOf(path).filter(n => inside(n.page || 1)).map(n => n.text)
    ];
    return [...new Set(texts.flatMap(t => String(t || '').split('\n')).map(t => t.trim()).filter(Boolean))].join('\n');
}

/**
 * Read a recipe. want: { entry }, { page }, { page, to } or nothing.
 * Returns { found } with its parts and lines, { book: true } for a whole book, or throws when the file is not there.
 * work(pdf) runs while the PDF is still open.
 */
async function readForCookbook(file, want = {}, work) {
    if (isLink(file)) {
        const doc = state.viewer.activeFile?.path === file.path ? await linkDocument() : new DOMParser().parseFromString('', 'text/html');
        const found = readWebRecipe(doc, file.url);
        return { found: { ...found, site: found.site || KitchenCookbook.hostOf(file.url) } };
    }
    const data = await window.kvAPI.readFileBuffer(file.path);
    if (!data) throw new Error('The file could not be read.');
    if (file.type === 'html') {
        const text = new TextDecoder().decode(data);
        return { found: readWebRecipe(new DOMParser().parseFromString(text, 'text/html'), readSource(text).url) };
    }
    if (file.type === 'image') return { found: await readPictureRecipe(file, data) };
    const pdf = await openPdf(data);
    try {
        const isWhole = !want.entry && !want.page;
        if (isWhole && (pdf.numPages > BOOK_PAGES || contentsOf(file.path).length > 1)) return { book: true };
        const found = await readPdfRecipe(file, pdf, want);
        if (work) await work(pdf, found);
        return { found };
    } finally {
        closePdfFile(pdf);
    }
}

/** A new entry for the cookbook. */
function newDraft(file, want, found) {
    const draft = { id: crypto.randomUUID(), section: '', path: file.path, title: want.entry?.title || found.name || recipeName(file) };
    if (want.entry) draft.entry = want.entry.title;
    if (want.entry || want.page) [draft.page, draft.to] = [want.entry?.page || want.page, found.pages[1]];
    for (const key of [...KitchenCookbook.FIELDS, 'authorLink', 'link']) draft[key] = found[key] || '';
    draft.steps = KitchenCookbook.withoutName(draft.steps, draft.title);
    draft.noteFrom = ownNotes(file.path, want.entry, draft.page ? found.pages : null);
    draft.note = [found.note, draft.noteFrom].filter(Boolean).join('\n');
    return draft;
}
