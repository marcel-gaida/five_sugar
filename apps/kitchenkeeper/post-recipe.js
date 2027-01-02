/**
 * KitchenKeeper: the recipe in the description of an Instagram post or a YouTube video, and the page it is saved as.
 * Used by the app and by the tests.
 *
 * A recipe is two texts with one line each: ingredients and steps. A line that ends with a colon starts a part, such as "Frosting:".
 * The cookbook uses the same rule.
 */
(function (root) {
    const node = typeof module !== 'undefined' && module.exports;
    const { clean, isAmount, HEADING } = node ? require('./ingredients.js') : root.KitchenIngredients;
    const { servingsIn } = node ? require('./recipe-text.js') : root.KitchenRecipe;
    const { cleanUrl } = node ? require('./link-url.js') : root.KitchenLinks;

    const PICTURES = '\\p{Extended_Pictographic}\\p{Emoji_Modifier}\\p{Regional_Indicator}\\u200d\\ufe0f\\u20e3\\ufffd\\p{Cs}';
    const START = new RegExp(`^(?:[\\s${PICTURES}•●○◦▪■□▢☐◆◇►▶➢➤✓✔∙·*~_]|[-–—](?=\\s))+`, 'u');
    const END = new RegExp(`[\\s${PICTURES}*~_]+$`, 'u');
    const INSTRUCTIONS = /^(?:(?:the )?(?:cooking |baking |recipe |step[- ]by[- ]step )?(?:directions?|instructions?|steps?|method|procedure|process)|preparation|how to (?:make|cook|prepare)\b.{0,40}|zubereitung|anleitung|pr[ée]paration)\s*:?$/i;
    const INGREDIENTS = /^ingredients?\b.{0,40}:$|^ingredients? (?:for|needed|you)\b.{0,40}$/i;
    const LIST_AFTER = /^(ingredients?|zutaten)\s*:\s*(\S.*)$/i; // the list goes on in the same line
    const OTHER = /^(?:(?:recipe |chef[’']s )?(?:notes?|tips?)|equipment|tools|nutrition\b.*|macros\b.*|chapters?|timestamps?|music|credits?|about\b.*)\s*:?$/i;
    const TALK = /\bhttps?:|\bwww\.|^(?:follow|subscribe|join|comment|tag|share|like|save) (?:me|us|this|to|my|our|for|and|if|a|your|below|\w+ and)\b|^(?:like|share|subscribe|follow)\s*[,&:]|\blet (?:me|us) know\b|\blink in (?:my |the )?bio\b|\bdon[’']t forget to\b|^(?:more\b.*\brecipes?|(?:get )?(?:the )?full recipe|recipe (?:below|link|in)|website|facebook|instagram|tiktok|pinterest|twitter|youtube|business)\b|^enjoy\b.{0,20}$|^@\S+$|^(?:click|tap|print|get|see|view|find)\b.{0,20}\brecipe\b/i;
    const DO = /\b(?:add|assemble|arrange|bake|beat|blend|boil|bring|brown|brush|chill|chop|coat|combine|cook|cool|cover|cream|cut|dice|dissolve|drain|drizzle|enjoy|fill|finish|flip|fold|freeze|frost|fry|garnish|grate|grease|grill|heat|knead|layer|let|marinate|mash|melt|microwave|mince|mix|peel|place|pour|preheat|press|put|reduce|refrigerate|remove|reserve|rest|rinse|roast|roll|saut[ée]|scoop|season|sear|serve|set|sift|simmer|slice|soak|spread|sprinkle|steam|stir|strain|stuff|take|toast|top|toss|transfer|turn|use|warm|wash|whip|whisk|geben|backen|r[üu]hren|mischen|kochen|ajouter|cuire|verser|m[ée]langer)\b/i;
    const COUNTER = /^(?:step\s*)?\d{1,2}\s?(?:[.):](?!\d)|[-–](?=\s))\s*|^step\s*\d{1,2}\s*/i;
    const NO_NAME = /^(?:(?:the |full |my |easy )?recipe\b.{0,12}|what you need|details)\s*:?$/i;

    const INVISIBLE = /[\u00ad\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;

    /** One line: text without bullets, emojis and hashtags at its ends. */
    function toLine(raw) {
        const line = raw.replace(/[\u00a0\u2000-\u200a\u2800]/g, ' ').replace(INVISIBLE, '');
        // A number in a box is a number, not an emoji
        const counted = line.replace(/(\d)\ufe0f?\u20e3/g, '$1. ').replace(/(?:^|\s)#[\p{L}\p{N}_]+/gu, '');
        const start = counted.match(START)?.[0] || '';
        const text = clean(counted.slice(start.length).replace(END, '')).replace(/:(?=\p{Lu}\p{Ll})/gu, ': ');
        const blank = !/[\p{L}\p{N}]/u.test(text);
        return { text: blank ? '' : text, bullet: !!start.trim(), talk: TALK.test(raw.trim()) || TALK.test(text) };
    }

    const isList = (t) => HEADING.test(t) || (INGREDIENTS.test(t) && !isAmount(t));
    const sentence = (t) => /[.!?…]$/.test(t);

    /** { name, ingredients, steps, servings } of a description. Without a recipe in it, both lists are empty. */
    function recipeFrom(description) {
        const lines = [];
        for (const raw of String(description || '').split(/\r?\n/)) {
            const line = toLine(raw);
            const list = line.text.match(LIST_AFTER);
            if (!list) { lines.push(line); continue; }
            lines.push({ ...line, text: list[1] }, ...list[2].split(/[,;]\s+(?=[\d½⅓⅔¼¾⅛])|\s[•·|]\s/).map(t => ({ text: clean(t), bullet: true, talk: false })));
        }
        const next = (i) => { do i++; while (lines[i] && !lines[i].text); return i; };
        const title = (i) => {
            const l = lines[i];
            return !!l?.text && !l.talk && l.text.length <= 70 && l.text.split(' ').length <= 10 && !sentence(l.text.replace(/\s*\([^)]*\)$/, '')) &&
                !isAmount(l.text) && !COUNTER.test(l.text) && !isList(l.text) && !INSTRUCTIONS.test(l.text) && !OTHER.test(l.text);
        };
        const isItem = (i) => !!lines[i] && !lines[i].talk && isAmount(lines[i].text) && !COUNTER.test(lines[i].text);

        const items = [], steps = []; // { part, text }
        let name = '', mode = '', headed = false, outer = '', part = '', listed = false, bulleted = false;
        for (let i = 0; i < lines.length; i++) {
            const { text, bullet, talk } = lines[i];
            if (!text) continue;
            if (talk) { if (!headed) mode = ''; continue; }
            if (isList(text)) { mode = 'items'; headed = listed = true; bulleted = false; part = outer; continue; }
            if (INSTRUCTIONS.test(text)) { mode = 'steps'; headed = true; part = outer; continue; }
            if (OTHER.test(text)) { mode = ''; headed = false; continue; }
            const n = next(i);
            const afterBlank = i > 0 && !lines[i - 1].text;

            // "Recipe:" below the ingredients: the steps follow, and they belong to all of them
            if (items.length && NO_NAME.test(text) && lines[n] && !isItem(n) && DO.test(lines[n].text)) { mode = 'steps'; headed = true; part = outer = ''; continue; }

            // ---- Names of the recipe and of its parts
            if (title(i) && (!bullet || /:$/.test(text) || (!items.length && isList(lines[n]?.text || '')))) {
                const colon = /:$/.test(text);
                const ends = headed && mode === 'items' && !afterBlank && !colon; // the last ingredient, not a name
                const block = lines[n] && (isList(lines[n].text) || INSTRUCTIONS.test(lines[n].text)) && !ends;
                const above = isItem(n) && (mode !== 'items' || afterBlank || colon || (bulleted && lines[n].bullet) || isList(lines[i - 1]?.text || ''));
                const named = mode === 'items' && /^for (?:the )?\S/i.test(text) && (afterBlank || colon);
                const action = n === i + 1 && (afterBlank || colon) && (mode || items.length) && text.split(' ').length <= 5 && !isItem(n) &&
                    DO.test(lines[n].text) && lines[n].text.length > text.length && !(headed && mode === 'items' && !colon);
                const first = !items.length && !steps.length;
                if (first && !name && !NO_NAME.test(text) && !colon && !listed && (block || (title(n) && isItem(next(n))))) { name = text; continue; }
                if (block || above || named || action) {
                    if (first && !name && !listed && NO_NAME.test(text)) continue;
                    part = text.replace(/\s*:$/, '');
                    if (block || !(headed && mode === 'items')) outer = part;
                    if (above) mode = 'items';
                    if (action) mode = 'steps';
                    if (!block && !listed) headed = false;
                    continue;
                }
            }

            // ---- Ingredients and steps
            const counted = COUNTER.test(text) && text.replace(COUNTER, '').length > 3;
            const step = text.replace(COUNTER, '');
            if (mode === 'steps' && headed) { if (!afterBlank || bullet || counted || DO.test(text)) steps.push({ part, text: step }); continue; }
            if (isItem(i) && !(sentence(text) && text.length > 60)) {
                items.push({ part, text });
                mode = 'items';
                bulleted = bullet;
                continue;
            }
            if (mode === 'items' && !counted && text.length < 70 && !sentence(text) && (bullet || (headed && !afterBlank) || /\bto taste\b/i.test(text))) { items.push({ part, text }); continue; }
            if (mode === 'items' && headed && items.length && !counted && !DO.test(text)) { mode = ''; continue; }
            if (items.length && DO.test(text) && (counted || mode)) { steps.push({ part, text: step }); mode = 'steps'; headed = false; continue; }
            if (afterBlank) mode = mode === 'steps' ? mode : '';
        }

        // Two amounts can also be in a story. A list has a heading, or more of them.
        if (items.length < (listed ? 2 : 3)) return { name: '', ingredients: '', steps: '', servings: null };
        const join = (list) => list.flatMap((x, i) => [...(x.part && x.part !== name && x.part !== list[i - 1]?.part ? [x.part + ':'] : []), x.text]).join('\n');
        const servings = lines.filter(l => l.text && l.text.length < 80).map(l => servingsIn(l.text)).find(Boolean) || null;
        return { name: tidyName(name), ingredients: join(items), steps: join(steps), servings };
    }

    /** A title without hashtags, emojis and what comes after "|". */
    function tidyName(title) {
        const plain = String(title || '').replace(INVISIBLE, '').split(/\s*[|｜]\s*/).find(t => /\p{L}{3}/u.test(t)) || '';
        return clean(plain.replace(/#[\p{L}\p{N}_]+/gu, ' ').replace(new RegExp(`[${PICTURES}]+`, 'gu'), ' ').replace(/\*+/g, '')).replace(/[\s!–—:,-]+$/, '');
    }

    /** A name for the recipe of a post: from its description, its title, or the start of the text. */
    function nameFor(post, found) {
        if (found.name) return found.name;
        const title = tidyName(post.title);
        if (title) return title;
        const first = String(post.text || '').split(/\r?\n/).map(t => tidyName(toLine(t).text)).find(Boolean) || '';
        const start = first.split(/(?<=[.!?…])\s/)[0].replace(/[.!…]+$/, '');
        return start.length > 80 ? start.slice(0, 80).replace(/\s+\S*$/, '') : start;
    }

    const ADDRESS = /(?:https?:\/\/|www\.)[^\s<>"]+|(?<![@\w.-])[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|co|uk|de|ca|au|blog|recipes|kitchen)\/[^\s<>"]+/gi;
    const NO_RECIPE_SITE = /(?:^|\.)(?:youtube\.com|youtu\.be|instagram\.com|facebook\.com|fb\.me|tiktok\.com|pinterest\.\w+|pin\.it|twitter\.com|x\.com|threads\.net|snapchat\.com|patreon\.com|discord\.\w+|twitch\.tv|spotify\.com|amazon\.[\w.]+|amzn\.\w+|etsy\.com|linktr\.ee|beacons\.ai|paypal\.\w+|ko-fi\.com|apple\.com|google\.com)$/i;
    const MANY = /\b(?:more|other|related|all (?:my|of)|similar|you (?:might|may|will)|previous)\b/i;
    const NO_RECIPE = /\b(?:e-?books?|cookbooks?|recipe books?|newsletter|subscribe|sign up|equipment|tools?|shop|buy|order|playlist|course|app|merch|music|sponsor\w*|discount|community|submit)\b/i;
    const ONE = /\brecipe\b|\brezept\b|\brecette\b|\bingredients\b|\binstructions\b/i;
    const ONE_FULL = /\b(?:full|printable|print|written|complete|detailed|get|find|here|this|step)\b/i;

    /** The page with the complete recipe, when the description links to one: "Full recipe: https://...". '' if it does not. */
    function recipeLinkIn(description, title = '') {
        const words = new Set(String(title).toLowerCase().match(/\p{L}{4,}/gu) || []);
        const lines = String(description || '').split(/\r?\n/).map(t => t.trim());
        let best = '', points = 0, many = false;
        lines.forEach((line, i) => {
            if (!line) { many = false; return; }
            const found = line.match(ADDRESS) || [];
            const text = line.replace(ADDRESS, ' ');
            if (MANY.test(text)) { many = !found.length || /:/.test(text); if (!/\bfor (?:the )?(?:full|this)\b/i.test(text)) return; }
            if (!found.length || many) return;
            // The address can have a line of its own, below "Get the recipe:"
            let label = text;
            if (!/[\p{L}]{2}/u.test(text)) {
                const above = lines.slice(Math.max(0, i - 2), i).filter(Boolean).pop() || '';
                label = above.match(ADDRESS) ? '' : above;
            }
            if (MANY.test(label) || NO_RECIPE.test(label)) return;
            for (const raw of found) {
                const url = cleanUrl(raw.replace(/[.,;:!?)\]'"’”*]+$/, ''));
                if (!url) continue;
                const { hostname, pathname, search } = new URL(url);
                if (NO_RECIPE_SITE.test(hostname) || (pathname === '/' && !search)) continue;
                const named = ONE.test(label), full = named && ONE_FULL.test(label);
                const inPath = /recipe|rezept|recette/i.test(pathname) && !/\/(?:recipes?|category|tag)\/?$/i.test(pathname);
                // Without a label, the address has to say the same as the title: /chewy-sugar-cookies/
                const same = (pathname.toLowerCase().match(/[a-z]{4,}/g) || []).filter(w => words.has(w)).length > 1;
                const score = full ? 3 : named ? 2 : inPath || same ? 1 : 0;
                if (score > points) { best = url; points = score; }
            }
        });
        return best;
    }

    // ---- The post ------------------------------------------------------------------

    const MARKS = { quot: '"', amp: '&', lt: '<', gt: '>', apos: "'", nbsp: ' ' };
    const decode = (text) => text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, number, hex, word) =>
        (word ? MARKS[word.toLowerCase()] ?? all : String.fromCodePoint(Math.min(0x10ffff, hex ? parseInt(hex, 16) : Number(number)))));

    /** The value of <meta property="name" content="...">. */
    function metaOf(html, name) {
        for (const [tag] of html.matchAll(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)) {
            if ((tag.match(/\b(?:property|name)=["']([^"']*)/i) || [])[1] === name) return decode((tag.match(/\bcontent=(?:"([^"]*)"|'([^']*)')/i) || []).slice(1).find(t => t !== undefined) || '');
        }
        return '';
    }

    /** { hasVideo, title, text, author, authorLink, pictures } from the HTML of an Instagram post or a YouTube video. What is not there stays empty. */
    function postFrom(html, site) {
        if (site === 'YouTube') {
            let video = {};
            try { video = JSON.parse(html.match(/ytInitialPlayerResponse\s*=\s*(\{.+?\});(?:\s*var |\s*<\/script>)/s)[1]).videoDetails || {}; } catch (e) { /* YouTube did not show the video */ }
            const picture = (name) => `https://i.ytimg.com/vi/${video.videoId}/${name}.jpg`;
            return {
                hasVideo: true, title: video.title || '', text: video.shortDescription || '', author: video.author || '',
                authorLink: video.channelId ? `https://www.youtube.com/channel/${video.channelId}` : '',
                pictures: video.videoId ? [picture('maxresdefault'), picture('hqdefault')] : []
            };
        }
        // Sonja on Instagram: "the complete description"
        const title = metaOf(html, 'og:title');
        const [from, to] = [title.indexOf('"'), title.lastIndexOf('"')];
        const text = from > 0 && to > from ? title.slice(from + 1, to) : '';
        const user = (metaOf(html, 'twitter:title').match(/\(@([\w.]+)\)/) || [])[1] || '';
        const author = text ? title.slice(0, from).replace(/\s+\S+\s+Instagram\s*:\s*$/, '').trim() : '';
        // "Sonja (@wick.d) • Instagram reel", or "Instagram photo"
        const hasVideo = !/\bInstagram photos?\b/i.test(metaOf(html, 'twitter:title'));
        return { hasVideo, title: '', text, author: author || user, authorLink: user ? `https://www.instagram.com/${user}/` : '', pictures: text ? [metaOf(html, 'og:image')].filter(Boolean) : [] };
    }

    // ---- The page ------------------------------------------------------------------

    const esc = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

    /** [{ name, lines }] of a text with parts. */
    function partsOf(text) {
        const parts = [{ name: '', lines: [] }];
        for (const line of String(text || '').split(/\r?\n/).map(t => t.trim()).filter(Boolean)) {
            if (/:$/.test(line)) parts.push({ name: line.replace(/\s*:$/, ''), lines: [] });
            else parts[parts.length - 1].lines.push(line);
        }
        return parts.filter(p => p.name || p.lines.length);
    }

    const STYLE = `body{margin:0;background:#fff;color:#222;font:16px/1.55 'Segoe UI',sans-serif}main{max-width:720px;margin:0 auto;padding:32px 24px 48px}
h1{margin:0 0 4px;font-size:30px;line-height:1.2}h2{margin:28px 0 8px;font-size:20px}h3{margin:18px 0 6px;font-size:16px}p{margin:0 0 8px}
a{color:#0f766e}img{display:block;max-width:100%;max-height:420px;margin:20px 0;border-radius:8px}ul,ol{margin:0;padding-left:22px}li{margin:4px 0}
details{margin-top:32px;padding-top:16px;border-top:1px solid #ddd;color:#555}summary{cursor:pointer}details p{margin-top:12px;white-space:pre-wrap;overflow-wrap:anywhere}`;

    /** The recipe as a page that works offline. post: { url, site, author, authorLink, text, picture }, recipe: { name, ingredients, steps, servings } */
    function recipePage(post, recipe) {
        const ingredients = partsOf(recipe.ingredients), steps = partsOf(recipe.steps);
        const data = {
            '@context': 'https://schema.org', '@type': 'Recipe', name: recipe.name, url: post.url,
            ...(post.author ? { author: { '@type': 'Person', name: post.author, ...(post.authorLink ? { url: post.authorLink } : {}) } } : {}),
            ...(recipe.servings ? { recipeYield: String(recipe.servings) } : {}),
            recipeIngredient: ingredients.flatMap(p => p.lines),
            recipeInstructions: steps.map(p => ({ '@type': 'HowToSection', name: p.name, itemListElement: p.lines.map(text => ({ '@type': 'HowToStep', text })) }))
        };
        const list = (parts, tag) => parts.map(p => (p.name ? `<h3>${esc(p.name)}</h3>\n` : '') + (p.lines.length ? `<${tag}>\n${p.lines.map(t => `<li>${esc(t)}</li>`).join('\n')}\n</${tag}>` : '')).join('\n');
        const author = post.authorLink ? `<a href="${esc(post.authorLink)}">${esc(post.author)}</a>` : esc(post.author);
        return `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<meta name="recipe-source-url" content="${esc(post.url)}">
<meta name="recipe-saved-date" content="${esc(new Date().toLocaleDateString())}">
<meta name="kk-clean" content="1">
<meta name="kk-post" content="1">
<meta name="kk-video" content="${esc(post.hasVideo === false ? '' : post.url)}">
<meta property="og:site_name" content="${esc(post.site)}">
<title>${esc(recipe.name)}</title>
<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
<style>${STYLE}</style></head>
<body><main>
<h1>${esc(recipe.name)}</h1>
<p>${author ? `By ${author}. ` : ''}<a href="${esc(post.url)}">Open on ${esc(post.site)}</a>${recipe.servings ? `. Serves ${esc(recipe.servings)}` : ''}</p>
${post.picture ? `<img data-kk-main alt="" src="${esc(post.picture)}">` : ''}
${ingredients.length ? `<section data-kk-list="ingredients">\n<h2>Ingredients</h2>\n${list(ingredients, 'ul')}\n</section>` : ''}
${steps.length ? `<section data-kk-list="steps">\n<h2>Instructions</h2>\n${list(steps, 'ol')}\n</section>` : ''}
${post.text ? `<details><summary>Original description</summary><p>${esc(post.text.trim())}</p></details>` : ''}
</main></body></html>`;
    }

    /** Adds the video to the saved page of a website: its picture, who made it, and its address for the player. */
    function addVideo(html, post) {
        if (!post || post.hasVideo === false) return html;
        const figure = `<figure data-kk-video style="display:block;max-width:720px;margin:20px auto;padding:0 16px;box-sizing:border-box;text-align:left">${post.picture ? `<img alt="" style="display:block;max-width:100%;max-height:420px" src="${esc(post.picture)}">` : ''}` +
            `<figcaption style="margin:0;font:14px/1.5 'Segoe UI',sans-serif;color:#555">Video${post.author ? ` by ${esc(post.author)}` : ''}: <a style="color:#0f766e" href="${esc(post.url)}">Open on ${esc(post.site)}</a></figcaption></figure>`;
        return html.replace(/<head\b[^>]*>/i, (tag) => `${tag}<meta name="kk-video" content="${esc(post.url)}">`).replace(/<body\b(?:[^>"']|"[^"]*"|'[^']*')*>/i, (tag) => tag + figure);
    }

    /** The texts with their parts again, from a page made here. null for every other page. */
    function recipeInPage(doc) {
        if (!doc.querySelector('meta[name="kk-post"], meta[name="kk-own"]')) return null;
        const read = (kind) => [...doc.querySelectorAll(`[data-kk-list="${kind}"] :is(h3, li)`)].map(el => el.textContent.trim() + (el.localName === 'h3' ? ':' : '')).join('\n');
        return { ingredients: read('ingredients'), steps: read('steps') };
    }

    const api = { recipeFrom, recipeLinkIn, nameFor, postFrom, recipePage, addVideo, recipeInPage };
    if (node) module.exports = api;
    else root.KitchenPosts = api;
})(typeof window !== 'undefined' ? window : globalThis);
