const test = require('node:test');
const assert = require('node:assert');
const P = require('../post-recipe.js');
const { postOf } = require('../link-url.js');

const CAKE = `If someone makes you this cake… they love you. 🤎🔥
For Black History Month, I’m bringing back Burnt Sugar Cake, a historic celebration cake.

Burnt Sugar Cake
Burnt Sugar Syrup
• 1 cup granulated sugar (200 g)
• 1 cup boiling water (240 ml)
Melt sugar over medium heat until deep amber (do not stir, swirl pan).
Carefully add boiling water, stir smooth, simmer 3–5 min. Cool.

Cake
• 1 cup butter, softened (227 g)
• 4 eggs
• ½ cup burnt sugar syrup
Heat oven to 350°F / 175°C. Grease three 8-inch pans.
Bake 25–30 min. Cool completely.

Traditional Burnt Sugar Frosting (work fast!)
• ½ cup burnt sugar syrup
• pinch salt + 1 tsp vanilla
Boil butter, brown sugar, syrup & milk 2 minutes.

Assemble
Fill and frost cake with traditional burnt sugar frosting.
Finish with rustic swoops and swirls.

Follow me for more recipes!
#cake #burntsugar`;

test('a recipe with several parts is found in a description', () => {
    const r = P.recipeFrom(CAKE);
    assert.equal(r.name, 'Burnt Sugar Cake');
    assert.deepEqual(r.ingredients.split('\n'), ['Burnt Sugar Syrup:', '1 cup granulated sugar (200 g)', '1 cup boiling water (240 ml)', 'Cake:', '1 cup butter, softened (227 g)', '4 eggs', '½ cup burnt sugar syrup',
        'Traditional Burnt Sugar Frosting (work fast!):', '½ cup burnt sugar syrup', 'pinch salt + 1 tsp vanilla']);
    assert.deepEqual(r.steps.split('\n').filter(t => t.endsWith(':')), ['Burnt Sugar Syrup:', 'Cake:', 'Traditional Burnt Sugar Frosting (work fast!):', 'Assemble:']);
    assert.ok(r.steps.endsWith('Finish with rustic swoops and swirls.'));
});

test('headings, emojis and numbers are understood', () => {
    const r = P.recipeFrom('🍝 Vodka Pasta\n\n🍅INGREDIENTS:🍅\n🔹 12 oz rigatoni\n🔹 Salt\n\nFor Garnish\nFresh parsley\nCrushed red pepper flakes\n\nInstructions\n\n1️⃣ Cook the rigatoni.\n\n2. Add the sauce.\n\nNotes\nKeeps for 2 days.\n\nMore recipes: https://a.com');
    assert.equal(r.name, 'Vodka Pasta');
    assert.equal(r.ingredients, '12 oz rigatoni\nSalt\nFor Garnish:\nFresh parsley\nCrushed red pepper flakes');
    assert.equal(r.steps, 'Cook the rigatoni.\nAdd the sauce.');
});

test('a description without a recipe gives none', () => {
    for (const text of ['', 'Full recipe: https://a.com/cake\n#shorts', 'This easy chicken needs 4 hours.\nCook it on low until it is done.\nSubscribe for more.', 'Chapters\n0:00 Intro\n1:20 Mix\n4:10 Bake'])
        assert.deepEqual([P.recipeFrom(text).ingredients, P.recipeFrom(text).steps], ['', ''], text);
});

test('without a name in the text, the title of the video is used', () => {
    const none = P.recipeFrom('');
    assert.equal(P.nameFor({ title: 'Burnt Sugar Caramel Cake | Sally’s Baking #cake', text: '' }, none), 'Burnt Sugar Caramel Cake');
    assert.equal(P.nameFor({ title: '', text: '🍲 My best soup. You will love it.' }, none), 'My best soup');
});

test('the description, author and picture are read from the page of a post', () => {
    const insta = '<meta property="og:title" content="Sonja N. on Instagram: &quot;My &quot;best&quot; cake &#x1f90e;&#10;\n1 cup &gt; sugar&quot;"/><meta content="https://a.com/p.jpg?a=1&amp;b=2" property="og:image"/><meta name="twitter:title" content="Sonja N. (&#064;wick.d) &#x2022; Instagram reel"/>';
    const p = P.postFrom(insta, 'Instagram');
    assert.equal(p.text, 'My "best" cake 🤎\n\n1 cup > sugar');
    assert.deepEqual([p.author, p.authorLink, p.pictures], ['Sonja N.', 'https://www.instagram.com/wick.d/', ['https://a.com/p.jpg?a=1&b=2']]);
    assert.equal(P.postFrom('<meta property="og:title" content="Instagram">', 'Instagram').text, '');

    const video = { videoDetails: { videoId: 'abc123', title: 'Pie', author: 'Ann', channelId: 'UC1', shortDescription: 'Mix {it};\n2 eggs' } };
    const y = P.postFrom(`<script>var ytInitialPlayerResponse = ${JSON.stringify(video)};var meta = 1;</script>`, 'YouTube');
    assert.deepEqual([y.title, y.text, y.author, y.authorLink, y.pictures.length], ['Pie', 'Mix {it};\n2 eggs', 'Ann', 'https://www.youtube.com/channel/UC1', 2]);
    assert.equal(P.postFrom('<html>', 'YouTube').title, '');
});

test('only posts and videos are read this way', () => {
    assert.deepEqual(postOf('https://www.instagram.com/p/DUc0VlDDgF4/?igsh=x'), { site: 'Instagram', url: 'https://www.instagram.com/p/DUc0VlDDgF4/' });
    assert.equal(postOf('https://www.instagram.com/some.one/reel/DUc0VlDDgF4/').url, 'https://www.instagram.com/reel/DUc0VlDDgF4/');
    assert.equal(postOf('https://youtu.be/oorUtxRezpM?t=4').url, 'https://www.youtube.com/watch?v=oorUtxRezpM');
    for (const url of ['https://www.instagram.com/someone/', 'https://example.com/p/DUc0VlDDgF4/', '']) assert.equal(postOf(url), null, url);
});

test('"click for recipe" is not the name', () => {
    const r = P.recipeFrom('\ufffd CLICK FOR RECIPE\n\nIngredients:\n1 onion\n2 carrots\n3 cups stock');
    assert.equal(r.name, '');
    assert.equal(P.nameFor({ title: 'Noodle Soup', text: '' }, r), 'Noodle Soup');
    // With an invisible character in front, as on YouTube
    assert.equal(P.recipeFrom('___\u00ad\u2b07\ufe0f\u2b07\ufe0f CLICK FOR RECIPE \u2b07\ufe0f ___\n\nIngredients:\n1 onion\n2 carrots\n3 cups stock').name, '');
});

test('a link to the complete recipe is found, and no other link', () => {
    const link = P.recipeLinkIn;
    assert.equal(link('Subscribe: https://youtube.com/@a\nFull recipe: https://a.com/burnt-cake/.\nMy pans: https://b.com/pans'), 'https://a.com/burnt-cake/');
    assert.equal(link('GET THE RECIPE ➡️\nhttps://a.com/cake'), 'https://a.com/cake');
    assert.equal(link('Print the recipe here: a.com/cake'), 'https://a.com/cake');
    assert.equal(link('Try it\nhttps://a.com/best-cake-recipe/?x=1'), 'https://a.com/best-cake-recipe/?x=1');
    assert.equal(link('https://a.com/chewy-sugar-cookies/', 'Soft & Chewy Sugar Cookies!'), 'https://a.com/chewy-sugar-cookies/');
    for (const text of ['', 'More recipes: https://a.com/recipes/pie', 'Other recipes you may like:\nLemon recipe: https://a.com/lemon', 'Recipe: https://www.instagram.com/p/abcdef/', 'Recipes: https://a.com', 'My recipe book: https://a.com/book', 'Knife: https://a.com/knife'])
        assert.equal(link(text), '', text);
});

test('the video is added to the page of a website', () => {
    const post = { url: 'https://www.youtube.com/watch?v=abcdef1', site: 'YouTube', author: 'A <b>', picture: 'data:image/png;base64,AA' };
    const html = P.addVideo('<html><head><title>x</title></head><body class="a>b"><h1>Pie</h1></body></html>', post);
    assert.match(html, /<head><meta name="kk-video" content="https:\/\/www\.youtube\.com\/watch\?v=abcdef1">/);
    assert.match(html, /<body class="a>b"><figure data-kk-video/);
    assert.ok(!html.includes('A <b>'));
    assert.equal(P.addVideo('<body>', null), '<body>');
});

test('the saved page names its source and can not run anything', () => {
    const post = { url: 'https://www.instagram.com/p/x/', site: 'Instagram', author: 'A <b>', authorLink: 'https://www.instagram.com/a/', text: '<img onerror=1>', picture: 'data:image/png;base64,AA' };
    const html = P.recipePage(post, { name: 'Cake </script>', ingredients: 'Cake:\n1 egg\nFrosting:\n1 egg', steps: 'Mix.', servings: 4 });
    const data = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
    assert.deepEqual([data.name, data.author.name, data.recipeIngredient, data.recipeYield], ['Cake </script>', 'A <b>', ['1 egg', '1 egg'], '4']);
    assert.ok(html.includes('<h3>Frosting</h3>') && html.includes('recipe-source-url" content="https://www.instagram.com/p/x/"') && html.includes("default-src 'none'"));
    assert.ok(!html.includes('<img onerror') && !html.includes('A <b>') && !html.includes('Cake </script>'));
});

test('steps below "Recipe:" do not belong to the last part of the ingredients', () => {
    const r = P.recipeFrom('Dry Ingredients:\n- 1.5 Cups Flour\n- 2 Tsp Baking Powder\nWet Ingredients:\n- 2 Large Eggs\n- 1 Cup of Milk\n\nRecipe:\n1. Combine all dry ingredients and set aside.\n2. Combine all wet ingredients.\n3. Fry until golden.');
    assert.equal(r.steps, 'Combine all dry ingredients and set aside.\nCombine all wet ingredients.\nFry until golden.');
    assert.deepEqual(r.ingredients.split('\n').filter(t => t.endsWith(':')), ['Dry Ingredients:', 'Wet Ingredients:']);
});
