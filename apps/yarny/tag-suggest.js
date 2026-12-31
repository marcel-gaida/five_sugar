/**
 * Yarny: suggest tags for a pattern from its file name and its text.
 * Works offline with the word lists below. Used by the app and by the tests.
 */
(function (root) {
    // Each topic: tag name, other names people may already use for it, and its words.
    // Longer phrases are matched first and then removed, so "hot dog" is never a pet.
    // "a|b" are single words or phrases. Simple plurals are matched too.
    const TOPICS = [
        { tag: 'Pets', also: ['Pet'], words: 'cat|kitten|kitty|dog|puppy|pup|labrador|corgi|pug|poodle|bulldog|shiba|beagle|dachshund|dalmatian|husky|terrier|chihuahua|golden retriever|st bernard|hamster|guinea pig|gerbil|goldfish|catnip|cat bed|dog bowl|food bowl|purr mutations|collar' },
        { tag: 'Sea Creatures', also: ['Sea Creature', 'Sea Animals', 'Ocean', 'Sea Life'], words: 'octopus|squid|jellyfish|shark|whale|dolphin|narwhal|orca|stingray|manta ray|manta|crab|lobster|shrimp|seahorse|starfish|fish|angler fish|anglerfish|betta fish|clownfish|pufferfish|sea turtle|sea otter|seal|sea lion|walrus|manatee|eel|electric eel|axolotl|kraken|mermaid|coral|clam|oyster|nudibranch|sea slug|whale shark' },
        { tag: 'Birds', also: ['Bird'], words: 'bird|owl|penguin|duck|mallard|goose|swan|flamingo|parrot|toucan|puffin|peacock|pigeon|dove|crow|raven|hawk|eagle|falcon|heron|stork|robin|cardinal|bluejay|blue jay|magpie|chickadee|hummingbird|partridge|lovebird|chick|chicken|hen|rooster|turkey|ostrich|pelican|seagull|sparrow|kiwi bird|woodpecker' },
        { tag: 'Insects', also: ['Insect', 'Bugs', 'Bug', 'Insects & Bugs'], words: 'bee|bumblebee|bumble bee|butterfly|caterpillar|ladybug|ladybird|beetle|dragonfly|firefly|moth|ant|spider|snail|worm|roach|cockroach|cricket|grasshopper|mantis|scorpion' },
        { tag: 'Dinosaurs', also: ['Dinosaur', 'Dino'], words: 'dinosaur|dino|t rex|trex|wee rex|triceratops|stegosaurus|brachiosaurus|brachiosarus|pterodactyl|velociraptor|ankylosaurus|spinosaurus|diplodocus' },
        { tag: 'Animals', also: ['Animal', 'Wildlife'], words: 'bear|polar bear|panda|red panda|koala|fox|wolf|raccoon|squirrel|skunk|hedgehog|badger|beaver|opossum|possum|deer|fawn|moose|reindeer|caribou|elk|stag|bunny|rabbit|hare|mouse|rat|bat|mole|ferret|otter|platypus|kangaroo|wallaby|bilby|sloth|monkey|ape|gorilla|orangutan|chimpanzee|lemur|lion|tiger|leopard|cheetah|jaguar|panther|jungle cat|elephant|giraffe|zebra|rhino|rhinoceros|hippo|hippopotamus|camel|llama|alpaca|cow|highland cow|bull|musk ox|ox|pig|piglet|sheep|lamb|goat|horse|pony|donkey|capybara|anteater|armadillo|meerkat|frog|toad|poison dart frog|turtle|tortoise|lizard|gecko|chameleon|snake|crocodile|alligator' },
        { tag: 'Plants', also: ['Plant', 'Flowers', 'Flower', 'Botanical'], words: 'plant|snake plant|succulent|jade succulent|cactus|prickly pear cactus|barrel cactus|monstera|string of pearls|fern|flower|rose|tulip|daisy|sunflower|lily|lily pad|lavender|orchid|poppy|daffodil|hyacinth|lotus|peony|bouquet|petal|leaf|leaves|lettuce leaf|maple leaf|maple|mushroom|toadstool|tree|bonsai|fir|sprout|acorn|chestnut|mandrake|chinese lantern|flower pot|potted|watering can|ivy|clover|terrarium|carrot|corn|pea|peas in a pod|potato|tomato|broccoli|eggplant|pumpkin' },
        { tag: 'Fruit', also: ['Fruits'], words: 'fruit|apple|pear|banana|strawberry|cherry|cherries|blueberry|raspberry|grape|lemon|lime|orange fruit|yuzu|peach|pineapple|watermelon|melon|mango|kiwi|avocado|coconut|dragon fruit|pomegranate' },
        { tag: 'Food', also: ['Foods', 'Food & Drink'], words: 'food|apple|pear|banana|strawberry|cherry|cherries|blueberry|raspberry|grape|lemon|lime|yuzu|peach|pineapple|watermelon|melon|mango|kiwi|avocado|coconut|donut|doughnut|cruller|cookie|cake|cupcake|pie|bread|bun|burger|hamburger|hot dog|pizza|taco|burrito|sushi|dumpling|noodle|ramen|rice|egg|fried egg|bacon|cheese|milk|milk bottle|creamer|coffee|tea|tea bag|tea set|boba|hot cocoa|hotcocoa|soda|drink|juice|ice cream|ice cream cone|whip cream|whipped cream|marshmallow|chocolate|candy|candy corn|candy cane|cotton candy|lollipop|macaron|pretzel|popcorn|fries|french fries|peanut|peanut butter|jelly|jam|toast|waffle|pancake|soy sauce|carrot|corn|pea|peas in a pod|potato|tomato|broccoli|pumpkin|eggplant|gingerbread|dalgona|sweetie edition|snack|chattersnax' },
        { tag: 'Halloween', also: [], words: 'halloween|ghost|vampire|mummy|skeleton|skull|sugar skull|zombie|frankenstein|witch|witch hat|witch cloak|werewolf|grim reaper|scythe|coffin|cauldron|pumpkin|jack o lantern|trick or treat|candy corn|monster edition|shrunken head|spirit board|bat|spider|beetlejuice|spooky' },
        { tag: 'Holiday', also: ['Holidays', 'Christmas', 'Seasonal'], words: 'christmas|santa|santa claus|santa hat|elf|elf hat|reindeer|snowman|snow wooble|ornament|stocking|wreath|gingerbread|candy cane|nutcracker|nutcracket|tree topper|present|christmas bell|coal|easter|easter egg|peeps|valentine|cupid|st pattys|st patricks|red envelope|chinese knot|thanksgiving|hanukkah|menorah|grinch|cindy lou who|new year' },
        { tag: 'Harry Potter', also: [], words: 'harry potter|dumbledore|albus dumbledore|hermione|ron weasley|dobby|hedwig|fawkes|buckbeak|crookshanks|scabbers|nagini|nagin|voldemort|golden snitch|sorting hat|gryffindor|hufflepuff|ravenclaw|slytherin|stag patronus|patronus|mandrake|chocolate frog|hogwarts', whole: 'ron|howler' },
        { tag: 'Games', also: ['Game', 'Video Games', 'Gaming'], words: 'pokemon|pikachu|minecraft|creeper|ender dragon|iron sword|warden|chicken jockey|music disc|pac man|pacman|blinky inky pinky clyde|sonic|sonic the hedgehog|tails from sonic|knuckles from sonic|super mario|zelda|kirby|animal crossing|among us|dungeons and dragons|lenovo legion' },
        { tag: 'Movie/TV', also: ['Movies/TV', 'Movie & TV', 'Movies', 'TV', 'Movies & TV'], words: 'batman|batarang|joker|harley quinn|spongebob|squidward|jellyfish net|jellyfishing net|bluey|keepy uppy|chattermax|scooby|scooby doo|shaggy|mystery machine|barbie|elphaba|glinda|chistery|wicked|gandalf|frodo|gollum|samwise|balrog|hobbit|lord of the rings|spock|kirk|uhura|tribble|star trek|star wars|yoda|grogu|cheer bear|funshine bear|grumpy bear|care bear|rainbow dash|twilight sparkle|applejack|mojo jojo|powerpuff|beetlejuice|sandworm|grinch|cindy lou who|squid game|young hee|front man|red guard|ddakji|dalgona|kpop demon hunters|derpy tiger|sussie|jiji|totoro|ghibli|star treasure chest|disney|moana|stitch and lilo|shrek|minion', whole: 'blossom|bubbles|buttercup|gary|patrick|ken|lydia|merry|pippin|bingo' },
        { tag: 'Characters', also: ['Character', 'Sanrio', 'Cartoon'], words: 'hello kitty|kuromi|my melody|melody|cinnamoroll|pochacco|pompompurin|keroppi|badtz maru|chococat|gudetama|twin star|sanrio|pusheen|miffy|snoopy|woodstock|beagle scout|flying ace|bt21|chimmy|cooky|koya|mang|shooky|tata', whole: 'rj|van' },
        { tag: 'Fantasy', also: ['Mythical', 'Fantasy Creatures'], words: 'dragon|unicorn|phoenix|fairy|mermaid|gnome|troll|yeti|bigfoot|wizard|sorcerer|crystal ball|flower wand|griffin|kraken|angel|goblin|ogre|cthulhu|mothman|kitsune|alebrije|cyclops|pegasus|magical|werewolf|myth|jackalope|elves|broom' },
        { tag: 'Space', also: ['Outer Space', 'Sci-Fi'], words: 'alien|martian|venusian|neptunian|mercurian|ufo|planet|astronaut|rocket|satellite|galaxy|spaceship|moon' },
        { tag: 'Clothing', also: ['Clothes', 'Wearables'], words: 'sweater|cardigan|hoodie|vest|apron|dress|skirt|sock|slipper|shoes|boot|mitten|glove|outfit|costume|cape|cloak|gown|tutu|poncho|shawl|scarf|beanie|ear flap hat|swim cap|workout gear|hat|hula outfit' },
        { tag: 'Accessories', also: ['Accessory'], words: 'scarf|headband|bracelet|necklace|earrings|bowtie|bow tie|crown|beret|wig|sleep mask|sheet mask|glasses|keychain|belt|scrunchie|mirror|binoculars|spyglass|briefcase|graduation cap|baseball cap|helmet|antler|wings' },
        { tag: 'Bag', also: ['Bags', 'Bags & Purses'], words: 'bag|adventure bag|tote bag|tote|purse|handbag|backpack|pouch|pack' },
        { tag: 'Sports', also: ['Sport'], words: 'baseball|baseball and bat|basketball|football|football helmet|soccer|soccer ball|volleyball|tennis|tennis racket|golf|hockey|bowling|bowling set|ping pong|pickleball|frisbee|skates|swim cap|workout|yoga|trophy' },
        { tag: 'Home', also: ['Home Decor', 'Household'], words: 'blanket|pillow|cushion|zafu cushion|coaster|rug|carpet|basket|plant hanger|lamp|potholder|dishcloth|towel|garland|bunting|throw|afghan|housewarming' },
        { tag: 'Toys & Props', also: ['Toys', 'Props', 'Toy', 'Prop'], words: 'toy|toy car|toy boat|toy blocks|teddy bear|balloon|yoyo|spinning top|ball|beach ball|pool floatie|doll|treasure chest|campfire|camping lantern|flashlight|tent|wagon|bucket|shovel|hammer|wrench|mallet|cell phone|vintage tv|book|diploma|drum|saxophone|ukulele|guitar|hourglass|piggy bank|garbage can|cooking pot|water bottle|baby bottle|toilet paper|binoculars|spyglass|briefcase' }
    ];
    // Words that would otherwise be misread. They count for nothing.
    const IGNORE = 'pattern book|crochet book|bear in mind|cat eye|butterfly stitch|spider stitch|shell stitch|popcorn stitch|turtle neck|crab stitch|baseball and bat|animal eyes|tapestry needle|rose gold|orange yarn|string of lights|dog days|egg shape|leaf stitch|ears of corn|pin cushion|pineapple stitch';
    // Tags that say nothing about what a pattern shows.
    const NOT_TOPICS = new Set(['amigurumi', 'amigirumi', 'crochet', 'favorite', 'favourite', 'beginner', 'advanced', 'easy', 'pattern']);
    // How many of 655 real patterns mention each word in their text. Common words are filler and count
    // little or nothing, rare ones count a lot. Words that are not listed were found in 3 patterns or fewer.
    const MEASURED = 655;
    const MENTIONS = new Map(('hen:113|hat:88|egg:37|ball:29|wings:25|fir:17|collar:13|peanut:13|donut:12|toy:11|book:11|cat:10|flower:10|leaf:10|scarf:9|petal:8|bag:7|bun:7|pie:7|' +
        'belt:7|skirt:7|blanket:6|frog:6|bt21:6|octopus:5|bee:5|ant:5|purr mutations:5|ornament:5|lion:4|bat:4|otter:4|dress:4|skull:4|tea:4|witch:4')
        .split('|').map(w => w.split(':')).map(([word, n]) => [word, Number(n)]));
    const FILLER_SHARE = 0.03; // words in more patterns than this count for nothing
    const TEXT_MIN = 8; // about two mentions of a rare word
    // Rare enough to pass, but in a text they are about the book, the yarn, the safety notes or hair.
    const NOT_IN_TEXT = new Set(['book', 'ball', 'toy', 'bun']);

    const plain = (s) => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
        .replace(/['’`]/g, '').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

    const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const asPattern = (term) => {
        const t = escape(term);
        if (/(?:s|x|ch|sh)$/.test(term)) return `${t}(?:es)?`;
        if (/[^aeiou]y$/.test(term)) return `${t.slice(0, -1)}(?:y|ies)`;
        return `${t}s?`;
    };

    // One list of all terms, longest first, each with the topics it belongs to.
    const terms = new Map();
    const wholeNames = new Map();
    TOPICS.forEach((topic, i) => {
        topic.words.split('|').forEach(w => terms.set(w, [...(terms.get(w) || []), i]));
        (topic.whole || '').split('|').filter(Boolean).forEach(w => wholeNames.set(w, [...(wholeNames.get(w) || []), i]));
    });
    IGNORE.split('|').forEach(w => { if (!terms.has(w)) terms.set(w, []); });
    const TERMS = [...terms].sort((a, b) => b[0].length - a[0].length)
        .map(([term, topics]) => ({ term, topics, re: new RegExp(`(?<= )${asPattern(term)}(?= )`, 'g') }));

    /** What a word mentioned `count` times in a text is worth. */
    function weightInText(term, count) {
        const patterns = MENTIONS.get(term) || 3;
        if (NOT_IN_TEXT.has(term) || patterns > MEASURED * FILLER_SHARE) return 0;
        return (1 + Math.log(count)) * Math.log(MEASURED / patterns);
    }

    /** Topics mentioned in a text: index -> { score, words }. Longer phrases use up their words. */
    function findTopics(text, weigh = (term, count) => count) {
        const hits = new Map();
        let rest = ` ${plain(text)} `;
        for (const { term, topics, re } of TERMS) {
            let count = 0;
            rest = rest.replace(re, () => { count++; return '|'; });
            const weight = count && weigh(term, count);
            if (!weight) continue;
            topics.forEach(i => {
                const hit = hits.get(i) || { score: 0, words: [] };
                hit.score += weight;
                hit.words.push({ term, weight });
                hits.set(i, hit);
            });
        }
        return hits;
    }

    /** Up to three topics a text is about, most likely first. */
    function topicsOfText(text) {
        const ranked = [...findTopics(text, weightInText)].sort((a, b) => b[1].score - a[1].score);
        const best = ranked[0]?.[1].score || 0;
        return ranked.filter(([, hit]) => hit.score >= TEXT_MIN && hit.score >= best / 2).slice(0, 3).map(([i, hit], n, all) => {
            const words = hit.words.sort((a, b) => b.weight - a.weight).slice(0, 2).map(w => `"${w.term}"`);
            return { topic: TOPICS[i], reason: `${words.join(' and ')} in the text`, best: n === 0 && all.length > 1 };
        });
    }

    /** "Alice the Strawberry" is about the strawberry, not about Alice. */
    function subject(name) {
        const bare = String(name || '').replace(/\.(pdf|jpe?g|png|webp|gif)$/i, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]?\d+$/, '');
        const words = plain(bare);
        const m = /^(?!the )(?:\S+ ){0,2}?(?!(?:from|in|of|on|and|with|for) )\S+ the (.+)$/.exec(words);
        return { words, about: m ? m[1] : words };
    }

    /**
     * file: { name, text }. text is optional.
     * Returns [{ tag, reason }], most likely first, with best: true on the top one of several guesses from the text, in the user's own tag names where they exist.
     * options: { library: [labels], used: { label: count }, have: [labels], dismissed: [labels] }
     */
    function suggest(file, options = {}) {
        const { words, about } = subject(file.name);
        const found = new Map(); // topic index -> reason
        for (const [i, hit] of wholeNames.get(words)?.map(i => [i, { term: words }]) || []) found.set(i, `"${hit.term}" in the name`);
        for (const [i, hit] of findTopics(words, (t) => t.includes(' '))) found.set(i, `"${hit.words[0].term}" in the name`);
        for (const [i, hit] of findTopics(about)) if (!found.has(i)) found.set(i, `"${hit.words[0].term}" in the name`);

        const library = options.library || [];
        const out = [...found].map(([i, reason]) => ({ topic: TOPICS[i], reason }));
        const own = library.filter(label => {
            const key = plain(label);
            return key.length > 2 && !NOT_TOPICS.has(key) && !TOPICS.some(t => [t.tag, ...t.also].some(n => plain(n) === key)) &&
                new RegExp(`(?<= )${asPattern(key)}(?= )`).test(` ${words} `);
        }).map(label => ({ label, reason: `"${label}" in the name` }));

        // The name says nothing: rank the topics in the text.
        if (!out.length && !own.length && file.text) out.push(...topicsOfText(file.text));

        const used = options.used || {};
        const label = (topic) => {
            const names = [topic.tag, ...topic.also].map(plain);
            const mine = library.filter(l => names.includes(plain(l)));
            return mine.sort((a, b) => (used[b] || 0) - (used[a] || 0) || names.indexOf(plain(a)) - names.indexOf(plain(b)))[0] || topic.tag;
        };
        const skip = new Set([...(options.have || []), ...(options.dismissed || [])].map(plain));
        const seen = new Set();
        return [...own.map(o => ({ tag: o.label, reason: o.reason, names: [o.label] })),
            ...out.map(o => ({ tag: label(o.topic), reason: o.reason, best: o.best, names: [o.topic.tag, ...o.topic.also] }))]
            .filter(s => {
                if (s.names.some(n => skip.has(plain(n))) || skip.has(plain(s.tag)) || seen.has(plain(s.tag))) return false;
                seen.add(plain(s.tag));
                return true;
            })
            .slice(0, 4).map(({ tag, reason, best }) => (best ? { tag, reason, best } : { tag, reason }));
    }

    /** True if the name alone already gives an answer, so the file need not be read. */
    const nameIsEnough = (name) => suggest({ name }).length > 0;

    const api = { suggest, nameIsEnough };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.YarnyTags = api;
})(typeof window !== 'undefined' ? window : globalThis);
