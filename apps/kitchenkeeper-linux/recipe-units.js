/**
 * KitchenKeeper: the other measures next to the ones in a recipe, "2 cups (240g) flour" or "240 g (2 cups) flour".
 * For English, German, French and Spanish recipes. The text itself is never changed, something is only put in.
 * Spoons stay as they are. Weights come from conversionData.js. Used by the app and by the tests.
 */
(function (root) {
    const node = typeof module !== 'undefined' && module.exports;
    const { NUMBER, toNumber, showNumber } = node ? require('./recipe-text.js') : root.KitchenRecipe;

    // ---- Words for ingredients ---------------------------------------------------------

    const ML = 'ml'; // something that is poured
    const HEAVY = true; // weighed in ounces and pounds in the US, not measured in cups

    /**
     * Without accents and in small letters: [words, name in conversionData.js or ML, HEAVY].
     * The words that come first in the line count. When two start at the same place, the upper one here.
     */
    const THINGS = [
        [/cream of tartar|weinstein(?!back)|creme de tartre|ice cream|water ?melons?|wassermelonen?|water chestnuts?|sugar snaps?|zuckerschoten?|cocoa butter|kakaobutter|beurre de cacao|manteca de cacao/, null],
        [/fresh yeast|frische hefe|hefe,? frisch|hefewurfel|levure fraiche|levure de boulanger fraiche|levadura fresca/, null],
        // Dairy
        [/(?:sweetened )?condensed milk|gezuckerte kondensmilch|lait concentre sucre|leche condensada/, 'Sweetened condensed milk'],
        [/(?:dry|dried|powdered|nonfat dry) milk|milk powder|(?:voll|mager)?milchpulver|lait en poudre|poudre de lait|leche en polvo/, 'Dried whole milk (powdered)'],
        [/milk chocolate|(?:voll)?milchschokolade/, 'Chocolate (chopped)', HEAVY],
        [/cream cheese|(?:doppelrahm)?frischkase|fromage (?:frais|a tartiner)|queso (?:crema|philadelphia)/, 'Cream cheese', HEAVY],
        [/sour cream|saure sahne|sauerrahm|schmand|creme aigre|(?:crema|nata) agria/, 'Sour cream'],
        [/creme fraiche (?:liquide|fluide)|creme liquide/, ML], [/creme fraiche/, 'Crème fraiche'],
        [/buttermilk|buttermilch|babeurre|lait ribot|lait fermente|suero de (?:mantequilla|leche)/, ML],
        [/(?:coconut|almond|soy|oat|rice|cashew) (?:milk|cream)/, ML],
        [/(?:heavy |whipping |double |single |light |thick )*cream|half[ -](?:and|&)[ -]half|(?:schlag|koch|kaffee)?sahne|(?:schlag)?rahm|(?:schlag)?obers|creme|nata|crema/, ML],
        [/yogh?urt|(?:natur)?joghurt|yaourt|yogur/, 'Yogurt'], [/cottage cheese|(?:mager|speise)?quark|topfen|huttenkase|fromage blanc|requeson/, 'Cottage cheese', HEAVY],
        [/ricotta/, 'Cheese (Ricotta)', HEAVY], [/mascarpone/, 'Mascarpone cheese', HEAVY], [/parmesan\w*|parmigiano|pecorino/, 'Cheese (grated Parmesan)', HEAVY], [/feta/, 'Cheese (Feta)', HEAVY],
        [/cheddar|mozzarella|gruyere|emmenth?al\w*|gouda|monterey jack|swiss cheese|cheese|\w*kase|fromage|queso/, 'Cheese (grated cheddar, jack, mozzarella, or Swiss)', HEAVY],
        [/milk|(?:voll|mager|kokos|mandel|hafer|soja|h-|frisch)?milch|lait|leche/, ML],
        // Things that are poured
        [/(?:peanut|sesame|coconut|olive|vegetable|canola|sunflower|neutral|corn|grapeseed|avocado|walnut|cooking|frying) oil/, ML],
        [/oil|(?:oliven|raps|sonnenblumen|pflanzen|speise|sesam|erdnuss|kokos|walnuss|keim|brat|frittier|traubenkern)?ol|huile|aceite/, ML],
        [/water|(?:leitungs|mineral|eis|salz)?wasser|eau|agua/, ML],
        [/(?:\w+ )?(?:broth|stock)|\w*bruhe|(?:gemuse|kalbs|fisch|geflugel|huhner|rinder)fond|bouillon|fumet|caldo/, ML],
        [/vinegar|\w*essig|vinaigre|vinagre|(?:red |white |rice )?(?:wine|vinegar)|(?:rot|weiss|port|reis)?wein|vin|vino|beer|bier|biere|cerveza|sake|mirin|rum|ron|rhum|brandy|cognac|whiske?y|bourbon|vodka|wodka|\w*likor|liqueur|licor/, ML],
        [/(?:\w+ )?juice|\w*saft|jus|zumo|jugo/, ML], [/soy sauce|sojasauce|sojasosse|sauce|salsa/, ML],
        [/espresso powder|espressopulver|instant (?:coffee|espresso)|instantkaffee|cafe (?:soluble|instantane\w*)/, 'Espresso Powder'], [/coffee|espresso|kaffee|cafe/, ML],
        // Flour and starch
        [/almond (?:flour|meal)|ground almonds|mandelmehl|gemahlene (?:\w+ )?mandeln|mandeln,? gemahlen|(?:poudre|farine) d ?amandes?|amandes? en poudre|harina de almendras?|almendras? molidas?/, 'Almond Flour'],
        [/hazelnut (?:flour|meal)|ground hazelnuts|gemahlene (?:\w+ )?haselnusse|haselnusse,? gemahlen|poudre de noisettes?|avellanas? molidas?/, 'Hazelnut flour'],
        [/coconut flour|kokosmehl|farine de (?:noix de )?coco|harina de coco/, 'Coconut Flour'], [/glutinous rice flour|mochiko|klebreismehl|farine de riz gluant|harina de arroz glutinoso/, 'Glutinous rice flour'],
        [/rice flour|reismehl|farine de riz|harina de arroz/, 'Rice flour (white)'], [/oat flour|hafermehl|farine d ?avoine|harina de avena/, 'Oat Flour'],
        [/masa harina|maseca|nixtamal/, 'Masa Harina'], [/cornmeal|polenta|maismehl|maisgriess|(?:semoule|farine) de mais|harina de maiz/, 'Cornmeal (whole)'],
        [/semolina(?: flour)?|(?:hart|weich)?weizengriess|griess|semoule|semola/, 'Semolina Flour'], [/rye flour|roggen(?:vollkorn)?mehl|farine de seigle|harina de centeno/, 'Medium Rye Flour'],
        [/spelt flour|dinkel\w*mehl|farine d ?(?:grand )?epeautre|harina de espelta/, 'Spelt Flour'], [/buckwheat flour|buchweizenmehl|farine de (?:sarrasin|ble noir)|harina de (?:trigo sarraceno|alforfon)/, 'Buckwheat Flour'],
        [/(?:white )?whole[ -]?wheat flour|(?:weizen)?vollkornmehl|farine (?:de ble )?(?:complete|integrale)|harina (?:de trigo )?integral/, 'Whole Wheat Flour (Premium 100%)'],
        [/chickpea flour|kichererbsenmehl|farine de pois chiches?|harina de garbanzos?/, 'Chickpea flour'],
        [/bread flour|brotmehl|farine de (?:force|gruau)|harina (?:de fuerza|panadera)/, 'Bread Flour'], [/cake flour/, 'Unbleached Cake Flour'], [/pastry flour/, 'Pastry Flour'], [/self[ -]?rising flour/, 'Self-Rising Flour'],
        [/gluten[ -]free (?:[\w-]+ )*flour/, 'Gluten-Free All-Purpose Flour'], [/quinoa flour|quinoamehl/, 'Quinoa flour'], [/soy flour|sojamehl/, 'Soy flour'],
        [/paniermehl|semmelbrosel|bread ?crumbs|chapelure|pan rallado/, 'Breadcrumbs (dried)'], [/panko/, 'Breadcrumbs (Japanese Panko)'],
        [/flour|\w*mehl|farine|harina/, 'All-Purpose Flour'],
        [/potato starch|kartoffelstarke|fecule de pommes? de terre|fecula de patata/, 'Potato starch'], [/tapioca (?:starch|flour)|tapiokastarke|fecule de tapioca|almidon de (?:tapioca|yuca)/, 'Tapioca starch or flour'],
        [/corn ?starch|corn ?flour|(?:speise|mais|weizen)?starke|maizena|fecule|amidon|almidon|fecula/, 'Cornstarch'],
        // Sugar
        [/(?:powdered|confectioners?'?s?|icing) sugar|puderzucker|staubzucker|sucre glace|azucar (?:glass?|glace|impalpable|en polvo|flor)/, "Confectioners' sugar (unsifted)"],
        [/(?:brown|muscovado) sugar|braune[rn]? (?:rohr)?zucker|roh(?:rohr)?zucker|muscovado\w*|cassonade|vergeoise|sucre (?:roux|brun|de canne|complet)|azucar (?:moren[oa]|mascabad[oa]|rubi[oa]|integral)/, 'Brown sugar (dark or light, packed)'],
        [/coconut sugar|kokosblutenzucker|sucre de coco|azucar de coco/, 'Coconut sugar'], [/(?:turbinado|demerara|raw) sugar/, 'Turbinado sugar (raw)'], [/maple sugar/, 'Maple sugar'], [/pearl sugar|hagelzucker|sucre (?:perle|en grains)|azucar perlado/, 'Swedish Pearl Sugar'],
        [/sugar|\w*zucker|sucre|azucar/, 'Sugar (granulated white)'],
        [/honey|\w*honig|miel/, 'Honey'], [/maple syrup|ahornsirup|sirop d ?erable|(?:sirope|jarabe) de arce/, 'Maple syrup'], [/corn syrup|glucose|glukosesirup|maissirup|sirop de (?:glucose|mais)|(?:jarabe|sirope) de (?:maiz|glucosa)/, 'Corn syrup'],
        [/(?:(?:burnt|simple|sugar|golden) )*syrup|\w*sirup|sirop|sirope|jarabe|almibar/, ML],
        [/molasses|treacle|melasse|melaza/, 'Molasses'], [/agave|agavendicksaft/, 'Agave syrup'],
        // Fat
        [/peanut butter|erdnuss(?:butter|mus)|beurre de cacahuetes?|(?:mantequilla|crema) de (?:cacahuetes?|mani)/, 'Peanut butter'], [/almond butter|mandelmus|puree d ?amandes?|crema de almendras/, 'Almond butter'],
        [/shortening|pflanzenfett|graisse vegetale|manteca vegetal/, 'Vegetable shortening'], [/lard|(?:schweine)?schmalz|saindoux|manteca de cerdo/, 'Lard'],
        [/butter|ghee|butterschmalz|beurre|mantequilla|manteca|margarin[ea]?/, 'Butter'],
        // Chocolate
        [/(?:cocoa|cacao) nibs|kakaonibs|grue de cacao|nibs de cacao/, 'Cacao nibs'], [/cocoa|kakao(?:pulver)?|backkakao|cacao/, 'Cocoa (unsweetened)'],
        [/chocolate (?:chips|chunks)|schoko(?:laden)?(?:tropfen|tropfchen|stuckchen)|pepites de chocolat|(?:chispas|pepitas|gotas|chips) de chocolate/, 'Chocolate Chips'],
        [/chocolate|\w*schokolade|\w*kuverture|chocolat|couverture/, 'Chocolate (chopped)', HEAVY], [/nutella|pate a tartiner/, 'Nutella'],
        // Grains
        [/steel[ -]cut oats/, 'Steel cut oats'], [/oats|haferflocken|flocons d ?avoine|(?:copos de )?avena/, 'Oats (old-fashioned or quick-cooking)'],
        [/cooked (?:\w+ )?rice|gekochter reis|riz cuit|arroz cocido/, 'Brown rice (cooked)'], [/rice|(?:basmati|jasmin|langkorn|rundkorn|milch|risotto)?reis|riz|arroz/, 'Rice (long grain, dry)'],
        [/quinoa/, 'Quinoa (whole)'], [/bulgh?ur/, 'Bulgur'], [/granola|musli|muesli/, 'Granola'], [/graham crackers?(?: crumbs)?/, 'Graham cracker crumbs'],
        // Nuts and seeds
        [/(?:sliced|flaked) almonds|almonds,? sliced|gehobelte mandeln|mandelblattchen|amandes effilees|almendras (?:laminadas|fileteadas)/, 'Almonds (sliced)'], [/slivered almonds|mandelstifte|gehackte mandeln/, 'Almonds (slivered)'],
        [/almonds?|mandeln|amandes?|almendras?/, 'Almonds, whole (unblanched)'], [/cashews?|cashewkerne|cashewnusse|noix de cajou|anacardos/, 'Cashews (whole)'],
        [/coconut|kokos(?:raspeln?|flocken)|noix de coco|coco rallado/, 'Coconut (unsweetened, shredded)'],
        [/pecans?|pekannusse|pekannusskerne|noix de pecan|nueces pecanas|nueces de pecan|pecanas/, 'Pecans (diced)'], [/hazelnuts?|haselnuss\w*|noisettes?|avellanas?/, 'Hazelnuts (whole)'], [/pine nuts|pinienkerne|pignons(?: de pin)?|pinones/, 'Pine nuts'],
        [/pistachios?|pistazien\w*|pistaches?|pistachos?/, 'Pistachio nuts (shelled)'], [/peanuts?|erdnusse|erdnusskerne|cacahuetes?|mani/, 'Peanuts (whole, shelled)'], [/macadamias?/, 'Macadamia nuts (whole)'],
        [/walnuts?|walnuss\w*|noix(?! de)|cerneaux de noix|nueces/, 'Walnuts (chopped)'],
        [/chia\w*|(?:graines|semillas) de chia/, 'Chia seeds'], [/sesame(?: seeds)?|sesam\w*|graines de sesame|(?:semillas de )?(?:sesamo|ajonjoli)/, 'Sesame seeds'], [/sunflower seeds|sonnenblumenkerne|graines de tournesol|(?:semillas|pipas) de girasol/, 'Sunflower seeds'],
        [/pumpkin seeds|pepitas|kurbiskerne|graines de courge|(?:semillas|pipas) de calabaza/, 'Pumpkin seeds'], [/poppy seeds?|mohn|graines de pavot|(?:semillas de )?amapola/, 'Poppy seeds'], [/flax ?seeds?|leinsamen|graines de lin|(?:semillas de )?(?:linaza|lino)/, 'Flaxseed'],
        // Fruit and vegetables
        [/raisins?(?: secs)?|rosinen|sultaninen|sultanas|(?:uvas )?pasas/, 'Raisins (loose)'], [/(?:dried |getrocknete )?cranberries|canneberges|arandanos rojos/, 'Cranberries (dried)'], [/dates|datteln|dattes|datiles/, 'Dates (chopped)'],
        [/blueberries|heidelbeeren|blaubeeren|myrtilles|arandanos/, 'Blueberries (fresh or frozen)', HEAVY], [/raspberries|himbeeren|framboises|frambuesas/, 'Raspberries (fresh)', HEAVY], [/strawberries|erdbeeren|fraises|fresas/, 'Strawberries (fresh sliced)', HEAVY],
        [/pumpkin puree|kurbispuree|puree de (?:potiron|citrouille|courge|calabaza)/, 'Pumpkin purée', HEAVY], [/applesauce|apfelmus|compote de pommes?|(?:pure|compota) de manzana/, 'Applesauce'],
        [/scallions?|green onions?|spring onions?|fruhlingszwiebeln?|cebolletas?|cebollines?|oignons? verts?/, 'Scallions (sliced)', HEAVY], [/shallots?|schalotten?|echalotes?|chalotas?/, 'Shallots (peeled and sliced)', HEAVY],
        [/onions?|zwiebel\w*|oignons?|cebollas?/, 'Onions (fresh, diced)', HEAVY], [/grated carrots?|geraspelte (?:mohren|karotten)|carottes rapees|zanahorias? ralladas?/, 'Carrots (grated)', HEAVY], [/carrots?|mohren|karotten|carottes?|zanahorias?/, 'Carrots (diced)', HEAVY],
        [/celery|staudensellerie|celeri|apio/, 'Celery (diced)', HEAVY], [/mushrooms?|\w*pilze|champignons?|champinones|setas/, 'Mushrooms (sliced)', HEAVY], [/zucchinis?|courgettes?|calabacin(?:es)?/, 'Zucchini (shredded)', HEAVY], [/leeks?|lauch|porree|poireaux?|puerros?/, 'Leeks (diced)', HEAVY],
        // In small amounts
        [/mayo|mayonnaise|majonase|mayonesa/, 'Mayonnaise'], [/tomato paste|tomatenmark|concentre de tomates?|(?:concentrado|pasta) de tomate/, 'Tomato paste'], [/jam|preserves|marmalade|konfiture|\w*marmelade|confiture|mermelada/, 'Jam or preserves'], [/tahini?|tahine/, 'Tahini paste'],
        [/sourdough starter|sauerteig|anstellgut|levain|masa madre/, 'Sourdough starter', HEAVY],
        [/baking powder|(?:weinstein)?backpulver|levure chimique|polvos? (?:de|para) hornear|levadura (?:quimica|en polvo)|impulsor/, 'Baking powder'], [/baking soda|bicarb\w*|(?:kaiser)?natron/, 'Baking soda'],
        [/yeast|(?:trocken)?hefe|levure|levadura/, 'Yeast (instant)'], [/vanilla extract|vanilleextrakt|extrait de vanille|extracto de vainilla/, 'Vanilla Extract'],
        [/salt|\w*salz|sel|sal/, 'Salt (table)']
    ].map(([words, name, heavy]) => ({ words: new RegExp(`(?<![a-z])(?:${words.source})(?![a-z])`), name, heavy: !!heavy }));

    const plain = (text) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/œ/g, 'oe').replace(/’/g, "'").replace(/\b([dl])'/g, '$1 ');

    /** { name, heavy, cup } of an ingredient. cup is the weight of one in grams, null when it is not known. */
    function thingIn(text, table) {
        const t = plain(text);
        let best = null, at = Infinity;
        for (const thing of THINGS) {
            const found = t.search(thing.words);
            if (found >= 0 && found < at) { best = thing; at = found; }
        }
        if (!best) return null;
        if (!best.name || best.name === ML) return { ...best, cup: best.name ? 240 : null };
        const entry = table.filter(k => k.name === best.name).pop();
        const size = entry?.volume.match(/^([\d/ ]+?) ?(cup|tablespoon|teaspoon)/);
        return { ...best, cup: size ? parseFloat(entry.grams) / (toNumber(size[1]) * { cup: 1, tablespoon: 1 / 16, teaspoon: 1 / 48 }[size[2]]) : null };
    }

    // ---- Measures --------------------------------------------------------------------

    const WORDS = {
        'half a': 0.5, 'half an': 0.5, half: 0.5, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4,
        'eine halbe': 0.5, 'ein halber': 0.5, 'einen halben': 0.5, 'ein halbes': 0.5, halbe: 0.5, halber: 0.5, halbes: 0.5, anderthalb: 1.5, eineinhalb: 1.5, eine: 1, einen: 1, ein: 1, zwei: 2, drei: 3, vier: 4,
        'une demi': 0.5, 'un demi': 0.5, demi: 0.5, 'un quart de': 0.25, une: 1, un: 1, deux: 2, trois: 3, quatre: 4,
        media: 0.5, medio: 0.5, 'un cuarto de': 0.25, una: 1, dos: 2, tres: 3, cuatro: 4
    };
    const WORD = `(?:${Object.keys(WORDS).sort((a, b) => b.length - a.length).join('|')})`;
    const PART = '(?:\\d[/⁄]\\d+|[¼-¾⅐-⅞])';
    const ONE = `(?:\\d+ (?:and|&|und|et|y) ${PART}|${NUMBER})`;
    const TO = '(?:\\s?[-–—]\\s?|\\s(?:to|or|bis|oder|à|ou|a|o)\\s)';
    const BEFORE = '(?<![\\p{L}\\d.,]|\\d[/⁄])';
    const SIZED = '(?:(?:heaping|heaped|scant|generous|level|packed|rounded|big|large|small|gehäufte|gestrichene|knappe|gute|große|kleine|grandes?|petites?|bonnes?|buenas?|US)[ -])?';

    // [words, system, kind, size in grams or milliliters]
    const UNITS = [
        ['fl\\.?\\s?oz\\.?|fluid[ -]ounces?', 'us', 'poured', 29.57], ['cups?|tassen?|tasses?|tazas?', 'us', 'volume', 240],
        ['quarts?|qts?\\.?', 'us', 'volume', 946], ['pints?|pts?\\.?|pintas?', 'us', 'volume', 473], ['gallons?|galones|galón', 'us', 'volume', 3785],
        ['ounces?|oz\\.?|unzen?|onces?|onzas?', 'us', 'weight', 28.35], ['pounds?|lbs?\\.?|libras?', 'us', 'weight', 453.6], ['sticks?', 'us', 'stick', 113.4],
        ['kg|kilos?|kilogram(?:m|me|o)?s?', 'metric', 'weight', 1000], ['g|grs?\\.?|gram(?:m|me|o)?s?', 'metric', 'weight', 1], ['pfund|pfd\\.?|livres?', 'metric', 'weight', 500],
        ['ml|millilit(?:er|re)s?|mililitros?', 'metric', 'volume', 1], ['cl|[cz]entilit(?:er|re|ro)s?', 'metric', 'volume', 10], ['dl|d[eé][cz]ilit(?:er|re|ro)s?', 'metric', 'volume', 100], ['l|lit(?:er|re|ro)s?|ltr\\.?', 'metric', 'volume', 1000],
        ['tablespoons?|tbsps?\\.?|tbs\\.?|teaspoons?|tsps?\\.?|el|tl|esslöffel|teelöffel|kaffeelöffel|cuill[èe]r[ée]e?s?|c\\.?\\s?à\\.?\\s?[sct]\\.?|cà?[sc]|cucharad(?:it)?as?|cdas?\\.?|cdtas?\\.?', '', 'spoon', 0]
    ].map(([words, system, kind, size]) => ({ is: new RegExp(`^(?:${words})$`, 'iu'), words, system, kind, size }));
    // The last part is for "1 tasse 1/2 de sucre" and "1 taza y 1/2 de leche".
    const MEASURE = new RegExp(`${BEFORE}(?:(${ONE})(?:\\s?\\+\\s?(${ONE})(?=[ -]?\\p{L})|${TO}(${ONE}))?|(${WORD}))[ \u00a0-]?${SIZED}(${UNITS.map(u => u.words).join('|')})(?![\\p{L}\\d])(?: (?:et |y |und )?(${PART})(?= (?:de |d['’])))?`, 'giu');

    const INCH = 'inch(?:es)?|zoll|pouces?|pulgadas?';
    const CM = 'cm|centimet(?:er|re)s?|zentimetern?|centimètres?|centímetros?';
    const MARK = '["”″]';
    const LONG = '(?:-(?:thick|wide|long|deep|high|tall|round|square|diameter))?';
    const ACROSS = '(?:\\s?[x×]\\s?|[ -](?:by|sur|por|mal|auf)[ -])';
    const BESIDE = `(?:\\s?${MARK}|[ -]?(?:inch|cm))?`;
    const LENGTH = new RegExp(`${BEFORE}(${ONE})(?:${BESIDE}(${ACROSS})(${ONE})(?:${BESIDE}${ACROSS}(${ONE}))?|-?${TO}(${ONE}))?(?:[ \u00a0-]?(${INCH}|${CM})(?![\\p{L}\\d])${LONG}|\\s?(${MARK})(?=[\\s),.;/-]|$)${LONG})`, 'giu');

    const DEGREE = '°|º|˚|degrees?|deg\\.?|grad|degrés?|grados?';
    const LETTER = 'fahrenheit|celsius|centígrados?|[FC]';
    const HEAT = new RegExp(`(?<![\\p{L}\\d.,]|\\d[/⁄])([-−]?)(\\d{1,3})(?:\\s?(?:${DEGREE})?\\s?[FC]?${TO}(\\d{2,3}))?(?:\\s?(?:${DEGREE})\\s?(${LETTER})?|\\s?(${LETTER}))(?![\\p{L}\\d])`, 'giu');

    /** "1.000 g" in German and Spanish, and "2 and 1/2" in all of them. */
    function numberOf(text, lang) {
        if (lang !== 'en' && /^\d{1,3}\.\d{3}$/.test(text)) return Number(text.replace('.', ''));
        const parts = text.match(/^(\d+) (?:and|&|und|et|y) (.+)$/i);
        return parts ? Number(parts[1]) + toNumber(parts[2]) : toNumber(text);
    }

    /** All amounts in a line that have a unit, spoons too. */
    function measuresIn(text, lang) {
        const list = [];
        for (const m of text.matchAll(MEASURE)) {
            const unit = UNITS.find(u => u.is.test(m[5]));
            if (unit.kind === 'stick' && !/butter|margarine|shortening/i.test(text)) continue; // "2 cinnamon sticks"
            const more = m[6] ? toNumber(m[6]) : 0;
            const low = (m[4] ? WORDS[m[4].toLowerCase()] : numberOf(m[1], lang) + (m[2] ? numberOf(m[2], lang) : 0)) + more;
            const high = m[3] ? numberOf(m[3], lang) + more : low;
            if (!(low > 0) || !(high > 0)) continue;
            list.push({ start: m.index, end: m.index + m[0].length, system: unit.system, kind: unit.kind, size: unit.size, low: low * unit.size, high: high * unit.size });
        }
        // "1 lb, 8 ounces" is one amount.
        for (let i = list.length - 1; i > 0; i--) {
            const a = list[i - 1], b = list[i];
            if (a.kind !== 'weight' || b.kind !== 'weight' || a.system !== b.system || a.size <= b.size || b.high >= a.size || !/^,? (?:and |und |et |y )?$/.test(text.slice(a.end, b.start))) continue;
            list.splice(i - 1, 2, { ...a, end: b.end, low: a.low + b.low, high: a.high + b.high });
        }
        return list;
    }

    // ---- Showing them ----------------------------------------------------------------

    const near = (value, step) => Math.round(value / step) * step;
    const local = (text, lang) => lang === 'en' ? text : text.replace(/(\d)\.(\d)/g, '$1,$2');
    const range = (low, high, show) => { const [a, b] = [show(low), show(high)]; return a === b ? a : `${a}-${b}`; };

    const roundMetric = (n) => n >= 250 ? near(n, 10) : n >= 20 ? near(n, 5) : n >= 1 ? Math.round(n) : Math.round(n * 10) / 10;
    function metricText(low, high, small, large) {
        const [a, b] = [roundMetric(low), roundMetric(high)];
        return b >= 1000 ? range(a, b, n => String(Math.round(n / 10) / 100)) + large : range(a, b, String) + small;
    }

    const CUP_PARTS = [0, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4, 1];

    /** Cups, and what is left over in tablespoons: "3/4 cup + 1 tbsp". Less than a quarter cup is given in spoons. */
    function cupsText(low, high) {
        const spoons = high * 16;
        if (spoons < 0.9) return range(low, high, n => showNumber(Math.max(1 / 8, near(n * 48, n * 48 >= 0.7 ? 1 / 4 : 1 / 8)))) + ' tsp';
        if (spoons < 3.8) return range(low, high, n => showNumber(near(n * 16, 1 / 2) || 1 / 2)) + ' tbsp';
        const closest = (n) => { const whole = Math.floor(n); return whole + CUP_PARTS.reduce((best, p) => Math.abs(p - (n - whole)) < Math.abs(best - (n - whole)) ? p : best); };
        const word = (n) => n > 1.001 ? ' cups' : ' cup';
        const simple = closest(high);
        if (low !== high || high >= 4 || Math.abs(simple - high) <= high * 0.045) return range(low, high, n => showNumber(closest(n))) + word(simple);
        const whole = Math.floor(high);
        const part = whole + CUP_PARTS.filter(p => whole + p <= high && whole + p > 0).pop();
        const left = Math.round((high - part) * 16);
        return showNumber(part) + word(part) + (left ? ` + ${left} tbsp` : '');
    }

    function ouncesText(low, high) {
        if (high >= 440) return range(low / 453.6, high / 453.6, n => String(Math.round(n * 10) / 10)) + ' lb';
        return range(low / 28.35, high / 28.35, n => n >= 0.9 ? showNumber(near(n, n < 4 ? 1 / 4 : 1 / 2)) : String(Math.round(n * 10) / 10 || 0.1)) + ' oz';
    }

    /** The same amount in the other system. */
    function otherAmount(m, thing, to) {
        const isLiquid = !thing?.cup || thing.name === ML || m.kind === 'poured';
        if (to === 'metric') {
            if (m.kind === 'weight' || m.kind === 'stick') return metricText(m.low, m.high, 'g', 'kg');
            return isLiquid ? metricText(m.low, m.high, 'ml', 'l') : metricText(m.low / 240 * thing.cup, m.high / 240 * thing.cup, 'g', 'kg');
        }
        if (m.kind === 'volume') return cupsText(m.low / 240, m.high / 240);
        return thing?.cup && !thing.heavy ? cupsText(m.low / thing.cup, m.high / thing.cup) : ouncesText(m.low, m.high);
    }

    const toCm = (n) => String(n >= 4 ? Math.round(n * 2.54) : n >= 1 ? near(n * 2.54, 0.5) : Math.round(n * 25.4) / 10);
    const toInch = (n) => { const i = n / 2.54; return showNumber(i < 1 ? near(i, 1 / 8) || 1 / 8 : i < 6 ? near(i, 1 / 4) : Math.abs(i - Math.round(i)) < 0.3 ? Math.round(i) : near(i, 1 / 2)); };

    // What ovens and cookbooks say. Other temperatures, for meat or sugar, are exact.
    const OVEN_C = { 250: 120, 275: 135, 300: 150, 325: 165, 350: 175, 375: 190, 400: 200, 425: 220, 450: 230, 475: 245, 500: 260 };
    const OVEN_F = { 120: 250, 130: 265, 140: 285, 150: 300, 160: 325, 165: 325, 170: 340, 175: 350, 180: 350, 190: 375, 200: 400, 210: 410, 220: 425, 230: 450, 240: 465, 245: 475, 250: 480, 260: 500 };
    const toC = (f) => OVEN_C[f] ?? Math.round((f - 32) * 5 / 9);
    const toF = (c) => OVEN_F[c] ?? Math.round(c * 9 / 5 + 32);

    // ---- Putting them in ----------------------------------------------------------------

    /** Inside brackets "(9 inch / 23cm)", otherwise "9 inch (23cm)". */
    function put(text, end, other) {
        const isInside = text.lastIndexOf('(', end - 1) > text.lastIndexOf(')', end - 1);
        return { at: end, text: isInside ? ` / ${other}` : ` (${other})` };
    }

    const SAME = '(?:or |about |approx\\.? |ca\\.? |etwa |environ |soit |ou |unos |unas )?';
    const LINK = new RegExp(`^(?:\\s*[([/=≈;,])+\\s*${SAME}$|^\\s*(?:or|ou|oder|o)\\s+$`, 'i');
    const NAMED_LINK = new RegExp(`^[^\\d;:()+]*\\(\\s*${SAME}$`, 'i'); // "1 cup butter, softened (227 g"
    const isLinked = (between) => LINK.test(between) || NAMED_LINK.test(between);

    function amountsFor(text, { to, table, lang }) {
        const groups = [];
        for (const m of measuresIn(text, lang)) {
            const last = groups[groups.length - 1];
            if (last && isLinked(text.slice(last[last.length - 1].end, m.start))) last.push(m);
            else groups.push([m]);
        }
        return groups.flatMap((group, i) => {
            if (group.some(m => m.system === to || (to === 'us' && m.kind === 'spoon'))) return []; // the recipe gives both
            const source = group.find(m => m.kind === 'weight') || group.find(m => m.system);
            if (!source) return [];
            // The name is behind the amount, or in front of it: "Mehl: 500 g"
            const behind = text.slice(group[0].end, groups[i + 1]?.[0].start).replace(/\([^)]*(?:\)|$)/g, ' ').replace(/^[^(]*\)/, ' ').split(/[,;]/)[0];
            const ahead = text.slice(i ? groups[i - 1][groups[i - 1].length - 1].end : 0, group[0].start);
            const thing = thingIn(behind, table) || (/\p{L}{3}/u.test(behind) ? null : thingIn(ahead, table));
            return [put(text, group[group.length - 1].end, local(otherAmount(source, thing, to), lang))];
        });
    }

    function lengthsFor(text, { to, lang }) {
        const list = [...text.matchAll(LENGTH)].map(m => ({
            m, system: m[7] || !/^(?:cm|[cz]entim|cent[ií]m)/i.test(m[6]) ? 'us' : 'metric', start: m.index, end: m.index + m[0].length,
            isQuote: !!m[7] && (text.slice(0, m.index).match(/(?<!\d)["“”]/g) || []).length % 2 === 1 // a quoted text that ends with a number
        }));
        return list.flatMap(({ m, system, start, end, isQuote }, i) => {
            if (system === to || isQuote) return [];
            const [before, after] = [list[i - 1], list[i + 1]];
            if (before?.system === to && isLinked(text.slice(before.end, start)) || after?.system === to && isLinked(text.slice(end, after.start))) return [];
            const show = (t) => (to === 'metric' ? toCm : toInch)(numberOf(t, lang));
            const sizes = [m[1], m[3], m[4]].filter(Boolean).map(show);
            const other = m[2] ? sizes.join(' x ') : m[5] ? range(m[1], m[5], show) : sizes[0];
            return [put(text, end, local(other + (to === 'metric' ? 'cm' : /^(?:1|\d\/\d)$/.test(other) ? ' inch' : ' inches'), lang))];
        });
    }

    const unitOfHeat = (m) => (m[4] || m[5] || '').charAt(0).toUpperCase();

    function heatsFor(text, { to, native, lang }) {
        const list = [];
        for (const m of text.matchAll(HEAT)) {
            const isMinus = m[1] && /(?:^|[\s(])$/.test(text.slice(0, m.index));
            const low = Number(m[2]) * (isMinus ? -1 : 1), high = m[3] ? Number(m[3]) : low;
            const end = m.index + m[0].length;
            let unit = unitOfHeat(m);
            if (!unit) {
                // "180 degrees" is also a turn or a corner.
                if (high < 100 || /(?:rotat|turn|dreh|wend|tourn|pivot|gir)\p{L}*[^.]{0,40}$/iu.test(text.slice(0, m.index)) || /^[ -]?(?:angle|turn|winkel)/i.test(text.slice(end))) continue;
                unit = lang !== 'en' ? 'C' : high > 260 || native === 'us' ? 'F' : 'C';
            } else if (m[5] && high < 30) continue; // "4 C" may be cups
            list.push({ end, system: unit === 'F' ? 'us' : 'metric', low, high });
        }
        const celsius = (h) => h.system === 'us' ? (h.high - 32) * 5 / 9 : h.high;
        const show = (h) => to === 'metric' ? `${range(h.low, h.high, n => String(toC(n)))}°C` : `${range(h.low, h.high, n => String(toF(n)))}°F`;
        return list.filter(h => h.system !== to && !list.some(o => o.system === to && Math.abs(celsius(o) - celsius(h)) <= 8)).map(h => put(text, h.end, show(h)));
    }

    /**
     * What is put in, from left to right: [{ at, text }]. Ingredients get everything, steps only temperatures and sizes.
     * options: { to: 'us' or 'metric', native, lang, table: KA_INGREDIENTS }
     */
    function additions(text, options, isStep = false) {
        if (!options.to) return [];
        const list = [...(isStep ? [] : amountsFor(text, options)), ...lengthsFor(text, options), ...heatsFor(text, options)].sort((a, b) => a.at - b.at);
        return list.filter((a, i) => !i || a.at !== list[i - 1].at);
    }

    const convert = (text, options, isStep) => additions(text, options, isStep).reverse().reduce((t, a) => t.slice(0, a.at) + a.text + t.slice(a.at), text);

    // ---- The whole recipe ----------------------------------------------------------------

    const SPEAK = {
        en: /\b(?:the|and|with|of|cups?|into|until|flour|sugar|salt|butter|eggs?|water|milk|add|ounces?|teaspoons?|tablespoons?)\b/g,
        de: /\b(?:und|mit|der|die|das|den|ein|eine|zu|im|\w*mehl|\w*zucker|salz|eier|wasser|milch|sahne|butter|prise|backen|geben|el|tl|tassen?|grad|\w*hefe)\b/g,
        fr: /\b(?:et|de|du|des|le|la|les|avec|une?|dans|farine|sucre|sel|beurre|oeufs?|eau|lait|cuilleres?|four|ajouter|melanger|pincee)\b/g,
        es: /\b(?:y|de|del|el|la|los|las|con|una?|en|harina|azucar|sal|mantequilla|huevos?|agua|leche|cucharad(?:it)?as?|tazas?|horno|anadir|mezclar|pizca)\b/g
    };
    function languageOf(text) {
        const t = plain(text);
        const count = Object.entries(SPEAK).map(([lang, words]) => [lang, (t.match(words) || []).length]);
        return count.reduce((best, c) => c[1] > best[1] ? c : best)[0];
    }

    /** { lang, native }: 'us' or 'metric', whichever comes first in most ingredients of the recipe. */
    function systemOf({ ingredients, steps }) {
        const [items, told] = [String(ingredients || ''), String(steps || '')];
        const lang = languageOf(`${items}\n${told}`);
        const count = { us: 0, metric: 0 };
        for (const line of items.split('\n')) {
            const first = measuresIn(line, lang).find(m => m.system);
            if (first) count[first.system]++;
        }
        if (count.us === count.metric) for (const m of told.matchAll(HEAT)) if (unitOfHeat(m)) count[unitOfHeat(m) === 'F' ? 'us' : 'metric']++;
        return { lang, native: count.us === count.metric ? (lang === 'en' ? 'us' : 'metric') : count.us > count.metric ? 'us' : 'metric' };
    }

    /** A copy of a recipe with US or metric measures added, for a finished cookbook. The same recipe when it has these already. */
    function withMeasures(recipe, to, table) {
        const system = systemOf(recipe);
        if (!to || to === system.native) return recipe;
        const change = (text, isStep) => String(text || '').split('\n').map(line => /:\s*$/.test(line) ? line : convert(line, { ...system, to, table }, isStep)).join('\n');
        return { ...recipe, yield: change(recipe.yield, true), ingredients: change(recipe.ingredients), steps: change(recipe.steps, true), note: change(recipe.note, true) };
    }

    const api = { convert, additions, systemOf, languageOf, withMeasures };
    if (node) module.exports = api;
    else root.KitchenUnits = api;
})(typeof window !== 'undefined' ? window : globalThis);
