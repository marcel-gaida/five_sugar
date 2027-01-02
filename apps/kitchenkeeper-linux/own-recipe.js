/**
 * KitchenKeeper: the page of a recipe that was written here. It looks like a page of the cookbook and works offline.
 * Every text is typed by the user and is escaped. The page also holds the texts themselves, so it can be edited again.
 *
 * recipe: { title, yield, intro, ingredients, steps, note, author, authorLink, site, link, prep, cook, total }. Each is one text with lines.
 * cover: { kind: 'drawn' or 'picture', look, src }. src is the picture as a data address, look belongs to cover-art.js.
 * fonts: { file name: base64 } of vendor/cookbook-fonts.
 */
(function (root) {
    const KEYS = ['title', 'yield', 'intro', 'ingredients', 'steps', 'note', 'author', 'authorLink', 'site', 'link', 'prep', 'cook', 'total'];
    const FACES = [['KK Title', 'jost', 600, 'normal'], ['KK Label', 'nunito-sans', 400, 'normal'], ['KK Text', 'eb-garamond', 400, 'normal'], ['KK Text', 'eb-garamond', 400, 'italic']];
    const OTHER_LETTERS = /[\u0100-\u0130\u0132-\u0151\u0154-\u02ba\u1e00-\u1eff]/; // such as in "Kołaczki"

    const esc = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
    const linesOf = (text) => String(text || '').split(/\r?\n/).map(t => t.trim()).filter(Boolean);
    const inScript = (data) => JSON.stringify(data).replace(/</g, '\\u003c');
    /** "example.com/cake" is fine too. Anything that is not a website is left out. */
    function webLink(text) {
        const typed = String(text || '').trim();
        if (!typed) return '';
        try {
            const url = new URL(/^[a-z][\w+.-]*:/i.test(typed) ? typed : `https://${typed}`);
            return /^https?:$/.test(url.protocol) && url.hostname.includes('.') ? url.href : '';
        } catch (e) { return ''; }
    }

    /** [{ name, lines }] of a text with parts. */
    function partsOf(text) {
        const parts = [{ name: '', lines: [] }];
        for (const line of linesOf(text)) {
            if (/:$/.test(line)) parts.push({ name: line.replace(/\s*:$/, ''), lines: [] });
            else parts[parts.length - 1].lines.push(line);
        }
        return parts.filter(p => p.name || p.lines.length);
    }

    /** The same lines as at the end of a recipe in the cookbook. */
    function sourceLines(r) {
        const href = webLink(r.link);
        const link = (text, url) => (url ? `<a href="${esc(url)}">${esc(text)}</a>` : esc(text));
        const named = r.site || (href && !r.author ? new URL(href).hostname.replace(/^www\./, '') : '');
        const site = named === r.author ? '' : named;
        const from = r.author ? `Author: ${link(r.author, webLink(r.authorLink) || href)}${site ? ` (${link(site, href)})` : ''}` : site ? `Source: ${link(site, href)}` : '';
        const times = [r.prep && `Prep Time: ${esc(r.prep)}`, r.cook && `Cook Time: ${esc(r.cook)}`].filter(Boolean).join(' ');
        return [
            [from, times].filter(Boolean).map(t => `${t};`).join(' '),
            [r.total && `Total Time: ${esc(r.total)}`, r.yield && `Yield: ${esc(r.yield)}`].filter(Boolean).join('; ')
        ].filter(Boolean);
    }

    const STYLE = `*{margin:0;padding:0;box-sizing:border-box}
html{background:#fff;color:#000;font:20px/1.36 'KK Text',Georgia,serif}
body{overflow-wrap:break-word}
main{max-width:820px;margin:0 auto;padding-bottom:64px}
a{color:inherit;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:3px}
.cover{display:block;width:100%;aspect-ratio:3/2;object-fit:cover}
.text{padding:0 64px}
h1{margin-top:44px;font:600 32px/1.35 'KK Title',sans-serif;text-transform:uppercase}
h1.in-cover{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.yield{margin-top:14px;font:15px/1.5 'KK Label',sans-serif;text-transform:uppercase}
.in-cover + .yield{margin-top:40px}
.intro{margin-top:30px}
.intro p + p{margin-top:10px}
li{list-style:none}
h2{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
[data-kk-list="ingredients"]{columns:2;column-gap:56px;margin:48px 0 0 40px;font:600 16px/1.45 'KK Title',sans-serif}
[data-kk-list="ingredients"] li{padding-left:28px;text-indent:-28px;break-inside:avoid}
[data-kk-list="ingredients"] h3{font:inherit;break-after:avoid}
[data-kk-list="ingredients"] h3::after,[data-kk-list="steps"] h3::after{content:':'}
ul + h3{margin-top:10px!important}
[data-kk-list="steps"],.notes{margin:46px 40px 0}
[data-kk-list="steps"] li + li{margin-top:20px}
[data-kk-list="steps"] h3{margin:0 0 4px;font:inherit}
ol + h3{margin-top:20px!important}
.notes{margin-top:34px;font-style:italic}
.notes h3{margin-bottom:8px;font:15px/1.5 'KK Label',sans-serif;text-transform:uppercase}
.notes p + p{margin-top:8px}
.source{margin-top:56px;font:12px/2.1 'KK Label',sans-serif;text-transform:uppercase}
@media (max-width:640px){.text{padding:0 24px}[data-kk-list="ingredients"]{columns:1;margin-left:0}[data-kk-list="steps"],.notes{margin-left:0;margin-right:0}h1{font-size:27px}}
@page{margin:16mm}
@media print{html{font-size:11pt}main{max-width:none;padding:0}.text{padding:0}.cover{width:auto;max-width:100%;height:80mm;margin:0 auto}}`;

    function fontFaces(fonts, recipe) {
        const sets = OTHER_LETTERS.test(KEYS.map(k => recipe[k] || '').join('')) ? ['latin-ext', 'latin'] : ['latin'];
        return FACES.flatMap(([family, file, weight, style]) => sets.filter(set => fonts[`${file}-${set}-${weight}-${style}.woff`]).map(set =>
            `@font-face{font-family:'${family}';font-weight:${weight};font-style:${style};src:url(data:font/woff;base64,${fonts[`${file}-${set}-${weight}-${style}.woff`]}) format('woff')${set === 'latin-ext' ? ';unicode-range:U+0100-0130,U+0132-0151,U+0154-02BA,U+1E00-1EFF' : sets.length > 1 ? ';unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02DC,U+2000-22FF' : ''}}`)).join('\n');
    }

    function page(typed, cover, fonts = {}) {
        const recipe = Object.fromEntries(KEYS.map(k => [k, String(typed[k] || '').trim()]));
        for (const k of ['link', 'authorLink']) recipe[k] = webLink(recipe[k]) || recipe[k];
        const ingredients = partsOf(recipe.ingredients), steps = partsOf(recipe.steps), notes = linesOf(recipe.note);
        const source = webLink(recipe.link);
        const data = {
            '@context': 'https://schema.org', '@type': 'Recipe', name: recipe.title,
            ...(source ? { url: source } : {}),
            ...(recipe.intro ? { description: recipe.intro } : {}),
            ...(recipe.author ? { author: { '@type': 'Person', name: recipe.author } } : {}),
            ...(recipe.yield ? { recipeYield: recipe.yield } : {}),
            recipeIngredient: ingredients.flatMap(p => p.lines),
            recipeInstructions: steps.map(p => ({ '@type': 'HowToSection', name: p.name, itemListElement: p.lines.map(text => ({ '@type': 'HowToStep', text })) }))
        };
        const list = (parts, tag) => parts.map(p => (p.name ? `<h3>${esc(p.name)}</h3>\n` : '') + (p.lines.length ? `<${tag}>\n${p.lines.map(t => `<li>${esc(t)}</li>`).join('\n')}\n</${tag}>` : '')).join('\n');
        const texts = (lines) => lines.map(t => `<p>${esc(t)}</p>`).join('\n');
        // A drawn cover already shows the name.
        const isDrawn = cover?.src && cover.kind === 'drawn';
        return `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<meta name="kk-own" content="1">
<meta name="kk-clean" content="1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; form-action 'none'; base-uri 'none'">
<meta name="viewport" content="width=device-width">
${source ? `<meta name="recipe-source-url" content="${esc(source)}">\n` : ''}<title>${esc(recipe.title)}</title>
<script type="application/ld+json">${inScript(data)}</script>
<script type="application/json" id="kk-own-recipe">${inScript({ recipe, cover: { kind: isDrawn ? 'drawn' : 'picture', look: cover?.look || 0 } })}</script>
<style>${fontFaces(fonts, recipe)}
${STYLE}</style></head>
<body><main>
${cover?.src ? `<img class="cover" data-kk-main alt="${isDrawn ? '' : esc(recipe.title)}" src="${esc(cover.src)}">` : ''}
<div class="text">
<h1${isDrawn ? ' class="in-cover"' : ''}>${esc(recipe.title)}</h1>
${recipe.yield ? `<p class="yield">${esc(recipe.yield)}</p>` : ''}
${recipe.intro ? `<div class="intro">${texts(linesOf(recipe.intro))}</div>` : ''}
${ingredients.length ? `<section data-kk-list="ingredients">\n<h2>Ingredients</h2>\n${list(ingredients, 'ul')}\n</section>` : ''}
${steps.length ? `<section data-kk-list="steps">\n<h2>Instructions</h2>\n${list(steps, 'ol')}\n</section>` : ''}
${notes.length ? `<div class="notes"><h3>${notes.length > 1 ? 'Notes' : 'Note'}</h3>${texts(notes)}</div>` : ''}
<div class="source">${sourceLines(recipe).map(l => `<p>${l}</p>`).join('\n')}</div>
</div></main></body></html>`;
    }

    /** { recipe, cover } from a page made here. null for every other page. */
    function readPage(doc) {
        if (!doc.querySelector('meta[name="kk-own"]')) return null;
        try {
            const { recipe, cover } = JSON.parse(doc.getElementById('kk-own-recipe').textContent);
            const src = doc.querySelector('img[data-kk-main]')?.getAttribute('src') || '';
            return {
                recipe: Object.fromEntries(KEYS.map(k => [k, typeof recipe[k] === 'string' ? recipe[k] : ''])),
                cover: { kind: cover?.kind === 'picture' ? 'picture' : 'drawn', look: Math.abs(parseInt(cover?.look, 10)) || 0, src: src.startsWith('data:image/') ? src : '' }
            };
        } catch (e) { return null; }
    }

    /** Somebody has to be named: an author, a source or a web address. */
    const hasSource = (r) => [r.author, r.site].some(t => /[\p{L}\p{N}]/u.test(t || '')) || !!webLink(r.link);

    const api = { KEYS, page, readPage, hasSource };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.KitchenOwnRecipe = api;
})(typeof window !== 'undefined' ? window : globalThis);
