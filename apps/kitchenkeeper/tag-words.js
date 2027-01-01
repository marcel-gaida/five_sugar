/**
 * KitchenKeeper: suggests tags from the name of a recipe and from what its page says about itself.
 * Nothing here changes a recipe. Used by the app and by the tests.
 * tag: the suggested name. also: other names for the same tag, so a tag you already have is used instead.
 * words: looked for in the name. page: looked for on the page, kept short because "chicken" would find every chicken stock.
 */
(function (root) {
    const TOPICS = [
        // Kind of dish
        { tag: 'Dessert', also: ['sweets', 'nachtisch'], words: 'dessert|pudding|ice cream|gelato|sorbet|granita|mousse|tiramisu|panna cotta|creme brulee|custard|cheesecake|brownie|blondie|cookie|biscotti|macaron|fudge|cobbler|crumble|pavlova|meringue|semifreddo|parfait|sundae|cupcake|cake|torte|kuchen|gateau|eclair|baklava|flan|churro|nachtisch' },
        { tag: 'Baking', also: ['baked goods', 'backen'], words: 'baking|bread|brot|loaf|focaccia|baguette|ciabatta|brioche|sourdough|bagel|bun|muffin|scone|biscuit|croissant|pastry|strudel|cake|torte|kuchen|gateau|cookie|brownie|blondie|biscotti|macaron|cupcake|tart|quiche|galette|pie|cinnamon roll|challah|pretzel|shortbread|gingerbread' },
        { tag: 'Appetizers', also: ['starters', 'snacks'], words: 'appetizer|starter|snack|dip|hummus|crostini|bruschetta|canape|deviled egg|spring roll|egg roll|fritter|tapas|mezze|nachos' },
        { tag: 'Soup', also: ['soups and stews', 'stews', 'suppen', 'suppe'], words: 'soup|suppe|stew|eintopf|chowder|bisque|gazpacho|ramen|pho|minestrone|goulash|gulasch|chili|broth|borscht' },
        { tag: 'Salad', also: ['salat', 'salate'], words: 'salad|salat|slaw|coleslaw|tabbouleh' },
        { tag: 'Breakfast', also: ['breakfast and brunch', 'brunch', 'fruhstuck'], words: 'breakfast|brunch|pancake|waffle|granola|oatmeal|porridge|omelet|omelette|frittata|french toast|shakshuka|crepe|muesli|overnight oat', page: 'breakfast|brunch' },
        { tag: 'Drinks', also: ['beverages', 'cocktails'], words: 'drink|cocktail|smoothie|lemonade|margarita|sangria|punch|milkshake|latte|hot chocolate|iced tea|spritz|mojito|eggnog|gluhwein' },
        { tag: 'Sauces', also: ['dressings', 'condiments'], words: 'sauce|dressing|vinaigrette|pesto|salsa|chutney|marinade|aioli|mayonnaise|gravy|ketchup|jam|marmalade|relish' },
        { tag: 'Sides', also: ['side dishes', 'beilagen'], words: 'side dish|mashed potato|roasted potato|french fries|stuffing|coleslaw|pilaf' },
        { tag: 'Pizza', words: 'pizza|calzone|flatbread|flammkuchen' },
        { tag: 'Sandwiches', also: ['burgers'], words: 'sandwich|burger|panini|grilled cheese|sloppy joe' },

        // Main ingredient
        { tag: 'Pasta', also: ['noodles', 'nudeln'], words: 'pasta|spaghetti|penne|rigatoni|fettuccine|linguine|tagliatelle|lasagna|lasagne|macaroni|mac and cheese|ravioli|gnocchi|orzo|tortellini|carbonara|bolognese|alfredo|noodle|lo mein|pad thai|spatzle|spaetzle' },
        { tag: 'Chicken', also: ['poultry', 'huhn', 'hahnchen'], words: 'chicken|hahnchen|huhn|coq au vin' },
        { tag: 'Turkey', words: 'turkey' },
        { tag: 'Beef', also: ['meat', 'rind'], words: 'beef|steak|brisket|meatball|meatloaf|short rib|sauerbraten|bulgogi|stroganoff|rindfleisch' },
        { tag: 'Pork', also: ['meat', 'schwein'], words: 'pork|bacon|ham|sausage|carnitas|prosciutto|pancetta|chorizo|bratwurst|schweinebraten' },
        { tag: 'Lamb', also: ['meat'], words: 'lamb|gyro' },
        { tag: 'Seafood', also: ['fish', 'fish and seafood', 'fisch'], words: 'seafood|fish|salmon|tuna|cod|halibut|tilapia|trout|shrimp|prawn|scallop|crab|lobster|clam|mussel|oyster|calamari|squid|octopus|ceviche|sushi|lachs|fisch|garnelen' },
        { tag: 'Rice', also: ['rice dishes', 'reis'], words: 'rice|risotto|paella|pilaf|biryani|jambalaya|onigiri|congee' },
        { tag: 'Beans', also: ['legumes', 'beans and lentils'], words: 'bean|lentil|chickpea|falafel|hummus|dal|dhal|linsen' },
        { tag: 'Eggs', words: 'egg|omelet|omelette|frittata|quiche|shakshuka' },
        { tag: 'Tofu', words: 'tofu|tempeh' },
        { tag: 'Potatoes', also: ['kartoffeln'], words: 'potato|kartoffel|gnocchi|latke|hash brown|french fries' },
        { tag: 'Chocolate', also: ['schokolade'], words: 'chocolate|brownie|schokolade|schoko|nutella' },

        // Kitchen
        { tag: 'Italian', words: 'italian|risotto|pesto|parmigiana|carbonara|bolognese|marinara|tiramisu|panna cotta|focaccia|bruschetta|minestrone|lasagna|lasagne|gnocchi|caprese|puttanesca|cacio e pepe|osso buco|biscotti|gelato', page: 'italian' },
        { tag: 'Mexican', words: 'mexican|taco|burrito|enchilada|quesadilla|fajita|guacamole|tamale|pozole|carnitas|elote|churro|salsa verde', page: 'mexican' },
        { tag: 'Indian', words: 'indian|curry|tikka masala|masala|biryani|naan|samosa|dal|dhal|paneer|vindaloo|korma|tandoori', page: 'indian' },
        { tag: 'Chinese', words: 'chinese|lo mein|chow mein|kung pao|mapo|dim sum|wonton|szechuan|sichuan|char siu|egg roll', page: 'chinese|szechuan|sichuan' },
        { tag: 'Japanese', words: 'japanese|ramen|sushi|teriyaki|udon|soba|tempura|onigiri|miso|okonomiyaki|katsu|donburi|yakitori|gyoza|mochi|matcha', page: 'japanese' },
        { tag: 'Korean', words: 'korean|kimchi|bulgogi|bibimbap|gochujang|japchae|tteokbokki', page: 'korean' },
        { tag: 'Thai', words: 'thai|pad thai|tom yum|tom kha|satay|massaman', page: 'thai' },
        { tag: 'Vietnamese', words: 'vietnamese|pho|banh mi|bun cha', page: 'vietnamese' },
        { tag: 'French', words: 'french|coq au vin|bourguignon|ratatouille|croissant|quiche|souffle|crepe|bouillabaisse|cassoulet|croque|nicoise|gateau|creme brulee|madeleine' },
        { tag: 'German', also: ['deutsch'], words: 'german|schnitzel|spatzle|spaetzle|sauerbraten|bratwurst|sauerkraut|rouladen|stollen|kuchen|flammkuchen|knodel|kartoffel', page: 'german' },
        { tag: 'Greek', words: 'greek|tzatziki|moussaka|souvlaki|spanakopita|gyro' },
        { tag: 'Middle Eastern', words: 'middle eastern|hummus|falafel|shawarma|tabbouleh|baba ganoush|shakshuka|zaatar|kebab|labneh', page: 'middle eastern|lebanese|persian' },
        { tag: 'Jewish', words: 'jewish|challah|matzo|matzah|latke|kugel|rugelach|babka|hamantaschen|cholent|gefilte|sufganiyot', page: 'jewish|passover|hanukkah|rosh hashanah|shabbat' },
        { tag: 'Spanish', words: 'spanish|paella|tapas|gazpacho|patatas bravas|sangria', page: 'spanish' },

        // Diet. Only what the recipe says about itself, never a guess from its ingredients.
        { tag: 'Vegetarian', also: ['veggie', 'vegetarisch'], words: 'vegetarian|veggie|vegetarisch|meatless', page: 'vegetarian|vegetarisch|meatless' },
        { tag: 'Vegan', also: ['plant based'], words: 'vegan|plant based', page: 'vegan|plant based' },
        { tag: 'Gluten-Free', also: ['gf', 'glutenfrei'], words: 'gluten free|glutenfree|glutenfrei', page: 'gluten free|glutenfree|glutenfrei' },
        { tag: 'Dairy-Free', also: ['laktosefrei'], words: 'dairy free|dairyfree|non dairy|laktosefrei', page: 'dairy free|dairyfree' },

        // How and when
        { tag: 'Quick & Easy', also: ['quick', 'easy', 'weeknight'], words: 'quick|easy|minute|weeknight|one pot|one pan|sheet pan|no bake|schnell|einfach', page: '15 minute|20 minute|30 minute|weeknight' },
        { tag: 'Slow Cooker', also: ['crock pot'], words: 'slow cooker|crock pot|crockpot', page: 'slow cooker|crock pot|crockpot' },
        { tag: 'Instant Pot', also: ['pressure cooker'], words: 'instant pot|pressure cooker', page: 'instant pot|pressure cooker' },
        { tag: 'Air Fryer', words: 'air fryer|airfryer', page: 'air fryer' },
        { tag: 'Grilling', also: ['grill', 'bbq', 'barbecue', 'grillen'], words: 'grilled|grill|bbq|barbecue|kebab' },
        { tag: 'Holiday', also: ['christmas', 'thanksgiving', 'weihnachten'], words: 'holiday|christmas|thanksgiving|easter|halloween|hanukkah|passover|valentine|weihnachten|stollen|gingerbread|eggnog', page: 'christmas|thanksgiving|hanukkah|passover' }
    ];
    // Read first, with the tags they really mean: "chicken stock" is not Chicken.
    const EXCEPTIONS = {
        'chicken stock': [], 'chicken broth': [], 'beef stock': [], 'beef broth': [], 'fish sauce': ['Sauces'], 'rice vinegar': [], 'rice wine': [],
        'rice paper': [], 'rice cooker': [], 'egg wash': [], 'egg free': [], 'eggless': [], 'green bean': [], 'coffee bean': [], 'vanilla bean': [],
        'without eggs': [], 'no egg': [], 'cake flour': [], 'cake pan': [], 'bread flour': [], 'bread crumb': [], 'bread machine': ['Baking'],
        'ice cream maker': ['Dessert'], 'french onion': ['French'], 'rice pudding': ['Dessert', 'Rice'], 'crab apple': [], 'shepherds pie': [],
        'cottage pie': [], 'pot pie': [], 'crab cake': ['Seafood'], 'fish cake': ['Seafood'], 'rice cake': ['Rice'], 'potato pancake': ['Potatoes'],
        'potato cake': ['Potatoes'], 'pancake': ['Breakfast'], 'veggie burger': ['Vegetarian', 'Sandwiches'], 'chocolate mousse': ['Chocolate', 'Dessert']
    };

    const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
        .replace(/['\u2019]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
    const sameTag = (s) => plain(s).replace(/ /g, '').replace(/(?:es|s)$/, '');

    /** All phrases, longest first. A phrase that was found is taken out of the text, so its parts don't count again. */
    function phrases(kind) {
        const map = new Map(kind === 'words' ? Object.entries(EXCEPTIONS) : []);
        for (const topic of TOPICS) {
            for (const word of topic[kind] ? topic[kind].split('|') : []) {
                if (kind === 'words' && EXCEPTIONS[word]) continue;
                map.set(word, [...(map.get(word) || []), topic.tag]);
            }
        }
        return [...map].sort((a, b) => b[0].length - a[0].length).map(([word, tags]) => ({ word, tags, find: new RegExp(` ${word}(?:s|es)?(?= )`, 'g') }));
    }
    const PHRASES = { words: phrases('words'), page: phrases('page') };

    function look(text, kind) {
        let rest = ` ${plain(text)} `;
        const found = new Map();
        for (const { word, tags, find } of PHRASES[kind]) {
            const left = rest.replace(find, ' |');
            if (left === rest) continue;
            rest = left;
            for (const tag of tags) if (!found.has(tag)) found.set(tag, word);
        }
        return found;
    }

    /**
     * recipe: { name, text }. options: library and have are tag names, dismissed those that are not wanted here.
     * Returns [{ tag, reason, from: 'name' or 'page' }], those from the name first.
     */
    function suggest({ name = '', text = '' }, { library = [], have = [], dismissed = [] } = {}) {
        const mine = new Map(library.map(label => [sameTag(label), label]));
        const nameOf = (tag) => [tag, ...(TOPICS.find(t => t.tag === tag).also || [])].map(n => mine.get(sameTag(n))).find(Boolean) || tag;
        const used = new Set([...(have || []), ...(dismissed || [])].map(sameTag));
        const result = [];
        const add = (found, from) => {
            for (const [tag, word] of found) {
                const label = nameOf(tag);
                if (used.has(sameTag(label))) continue;
                used.add(sameTag(label));
                result.push({ tag: label, from, reason: `"${word}" is ${from === 'name' ? 'in the name' : 'on the page'}` });
            }
        };
        add(look(name.replace(/\.[a-z]{2,5}$/i, ''), 'words'), 'name');
        add(look(text, 'page'), 'page');
        return result;
    }

    const api = { suggest };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.KitchenTags = api;
})(typeof window !== 'undefined' ? window : globalThis);
