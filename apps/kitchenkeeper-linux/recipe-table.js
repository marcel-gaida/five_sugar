/**
 * KitchenKeeper: a recipe as one table. The ingredients are the rows, and every step is a box next to what goes into it.
 * The layout is the Tabular Recipe Notation that Michael Chu made for Cooking For Engineers.
 *
 * table: { prep: [text], rows: [{ id, text, into }], steps: [{ id, text, into, title }] }
 * into is the id of the step an ingredient or a step goes into, '' for the last step of a table. title names a part of the recipe.
 */
(function (root) {
    const wordSet = (text) => new Set(text.split(' '));
    const plain = (text) => text.replace(/\u0153/g, 'oe').replace(/\u0152/g, 'Oe').normalize('NFD').replace(/\p{M}/gu, '').replace(/[\u2018\u2019]/g, '\'').toLowerCase();
    const single = (w) => (w.length < 4 ? w : /ies$/.test(w) ? w.slice(0, -3) + 'y' : /(?:oes|ches|shes|xes)$/.test(w) ? w.slice(0, -2) : /[^sui]s$/.test(w) ? w.slice(0, -1) : w);
    const linesOf = (text) => String(text || '').split(/\r?\n/).map(t => t.replace(/\s+/g, ' ').trim()).filter(Boolean);

    const UNITS = wordSet('cup c tablespoon tbsp tbs teaspoon tsp gram gr g kg ml milliliter cl dl l liter litre oz ounce fl fluid lb pound quart qt pint gallon stick clove pinch dash drop can tin jar package packet pkg envelope sheet slice sprig bunch head stalk handful piece inch cm x tasse tl el prise cuillere soupe cafe pincee sachet zehe');
    const SMALL = wordSet('a an the of and de d du des la le les l au aux en un une der die das den dem ein eine einen und et more about');
    const PLAIN = wordSet('large medium small big fresh freshly unsalted salted softened chilled cubed cold warm hot boiling ice room temperature all-purpose all purpose unbleached whole heavy pure kosher sea fine finely coarse coarsely chopped minced diced sliced thinly peeled grated ground dry dried active instant packed melted toasted raw ripe extra virgin good quality neutral plain lightly beaten organic unsweetened sweetened semisweet bittersweet light double dutch-process dutch process baking quick optional divided to taste needed garnish mou brute entier entiere fin noir blanc liquide');
    // These words alone do not name an ingredient. "Vanilla" is enough for "vanilla extract".
    const WEAK = wordSet('powder extract sauce seed paste soda essence poudre extrait fleur fillet breast thigh leaf zest juice flake starch kernel');
    const DRY = /\b(?:flour|cocoa|cacao|powder|soda|salt|starch|cornstarch|cinnamon|nutmeg|spice|oats?|cardamom|ginger|farine|sel|poudre|mehl|salz|backpulver)\b/;
    const WET = /\b(?:milk|buttermilk|eggs?|oil|water|yogurt|cream|vanilla|honey|syrup|lait|oeufs?|huile|milch|eier?)\b/;

    const NOUNS_TOO = wordSet('cream butter oil salt flour season top cut slice cover freeze set form place pepper juice sauce heat boil rest cook cool pinch core crumble glaze zest process dice layer steam shape score char batter dust brown coat peel smoke toast press top rise');
    const VERBS = wordSet('add alternate arrange bake beat blend boil bring broil brown brush caramelize char chill chop churn coat combine cook cool core cover cream crimp crumble crush cut dice dip dissolve divide drain dredge drizzle dust fill flatten flip fold form freeze frost fry garnish glaze grate grill halve heat incorporate knead layer let allow marinate mash melt microwave mince mix pat peel pinch place pipe pleat poach pour press proof puree put reduce refrigerate remove reserve rest rinse rise roast roll rub saute scoop score sear season serve shape shred sift simmer skim slice soak sprinkle spread steam steep stir strain stuff swirl temper thicken toast top toss transfer turn twist warm wash whip whisk wilt wrap wring blanch pulse process grind smash spoon tear thread tie trim zest stew braise deglaze baste smoke ferment pickle set'
        + ' petrir petrissez cremer cremez ajouter ajoutez melanger melangez incorporer incorporez verser versez fouetter fouettez battre battez cuire cuisez chauffer chauffez fondre porter portez laisser laissez couvrir couvrez mettre mettez etaler etalez hacher hachez enfourner enfournez former formez fraser frasez tamiser tamisez'
        + ' geben mischen verruhren ruhren schlagen backen kochen kneten schmelzen erhitzen giessen unterheben braten wurzen');
    const START = /^(?:whisk|combine|sift|mix|cream|melt|beat|boil|toss|blend|stir|saute|heat|brown|mash|puree|grind|melanger|melangez|fouetter|fouettez|porter|portez|battre|battez|cook|simmer|dissolve|bring|soak|marinate|rub)$/;
    const KEEP = /^(?:bake|beat|blend|boil|bring|broil|caramelize|chill|churn|cook|cool|cut|divide|drain|fill|flip|fold|form|former|freeze|frost|fry|garnish|glaze|grill|knead|marinate|mash|melt|mix|petrir|pleat|pipe|poach|proof|puree|refrigerate|rest|roast|roll|saute|sear|season|shape|sift|simmer|skim|soak|steam|steep|stir|strain|stuff|toast|toss|twist|whip|whisk|wrap|cuire|enfourner|etaler|fraser|melanger|backen|kneten|kochen|ruhren|process|pulse|dust|brush|slice|layer|reduce)$/;
    const PREP = /^(?:pre-?heat|heat (?:the |your |an )?oven|grease|butter (?:a|the|your|an|two|three|\d)\b|line (?:a|the|your|an|two|three|\d)|flour (?:a|the|two) |position (?:a|the|oven)|prechauff|(?:den )?(?:back)?ofen )/;
    const ASIDE = /\b(?:can be (?:made|stored|frozen|kept)|in advance|to reheat|to store|leftovers?|up to \d+ (?:days?|weeks?|months?) in|best eaten|for best results|watching videos?|see (?:the )?(?:notes?|video)|watch how)\b/;

    const WIDE = 7; // columns that fit well on a page

    const NUMBER = '(?:\\d+(?:[.,/]\\d+)?\\s*[\\u00bc-\\u00be\\u2150-\\u215e]?|[\\u00bc-\\u00be\\u2150-\\u215e]|one|two|three|four|five|six|eight|ten|deux|trois|quatre)';
    const TIME = new RegExp(`\\b${NUMBER}(?:\\s*(?:-|\\u2013|to|or|\\u00e0|ou|bis)\\s*${NUMBER})?\\s*(?:(?:more|additional)\\s+)?(?:seconds?|secs?|minutes?|mins?|hours?|hrs?|h|days?|heures?|jours?|minuten|stunden?|tage?)\\b`, 'i');
    const DEGREES = /\b(?:\d{2,3}\s*(?:\u00b0|\u00ba|degrees)\s*[CF]\b|(?:1[2-9]|2\d)\d\s*\u00b0)(?:\s*[/(]\s*\d{2,3}\s*\u00b0\s*[CF]?\)?)?/i;
    const LEVEL = /\b(?:medium-low|medium-high|low|medium|high)(?=\s+heat\b)/i;

    /** "2 cups flour, sifted" is the amount "2 cups" and the rest. */
    function splitAmount(text) {
        const after = text.match(/^([^:]{2,60}):\s*((?=.*\d).+)$/); // "Sugar: 80g"
        if (after) return { amount: after[2], name: after[1] };
        const words = text.split(' ');
        let open = 0, last = 0;
        for (let n = 0; n < words.length; n++) {
            const w = words[n];
            const bare = single(plain(w).replace(/[^a-z]/g, ''));
            const inside = open > 0 || w.startsWith('(');
            open += (w.match(/\(/g) || []).length - (w.match(/\)/g) || []).length;
            if (inside) { if (open <= 0) last = n + 1; continue; }
            if (/^[~\d\u00bc-\u00be\u2150-\u215e]/.test(w) || UNITS.has(bare)) { last = n + 1; continue; }
            if (n && /^(?:to|or|and|-|\u2013|\/|\+|x|\u00e0|heaping|level|scant)$/i.test(w)) continue;
            break;
        }
        if (last && /^(?:de|of|du)$/i.test(words[last] || '')) last++;
        return last && last < words.length ? { amount: words.slice(0, last).join(' '), name: words.slice(last).join(' ') } : { amount: '', name: text };
    }

    const keysOf = (text) => (plain(text).match(/[a-z]+(?:-[a-z]+)*/g) || []).filter(w => !SMALL.has(w)).map(single);

    /** The names in a line, each with its words in order. "salt + vanilla" has two. In French the noun comes first. */
    function namesIn(line) {
        const bare = line.replace(/\([^)]*\)?/g, ' ').replace(/\s+/g, ' ').trim();
        const colon = bare.match(/^([^:]{2,60}):\s*(?=.*\d)/);
        return (colon ? colon[1] : bare).split(/\s\+\s|\s&\s/).map(part => {
            const { amount, name } = splitAmount(part.trim());
            const whole = (name || part).split(/,|\s(?:for|plus)\s/)[0];
            const either = whole.split(/\s(?:or|oder|ou)\s/)[0];
            const text = keysOf(either).every(w => PLAIN.has(w)) ? whole : either; // "kosher or sea salt"
            const first = /\b(?:de|du|des)$/i.test(amount) || /^d['\u2019]/i.test(text) || /\s(?:de|du|au|en)\s|\sd['\u2019]/i.test(text);
            const words = keysOf(text).filter(w => !UNITS.has(w));
            while (words.length > 1 && PLAIN.has(words[0])) words.shift();
            while (words.length > 1 && PLAIN.has(words[words.length - 1])) words.pop();
            return { words, first };
        }).filter(n => n.words.length);
    }

    /** How many words of a text, from place i, name this ingredient. */
    function fits(names, tokens, i) {
        let best = 0;
        for (const { words, first } of names) {
            for (let n = words.length; n > best; n--) {
                const part = first ? words.slice(0, n) : words.slice(-n);
                if (n === 1 && WEAK.has(part[0]) && words.length > 1) continue;
                if (part.every((w, k) => tokens[i + k] === w)) best = n;
            }
            const noun = first ? words[0] : words[words.length - 1];
            if (!best && words.length > 1 && WEAK.has(noun) && words.some(w => w !== noun && !PLAIN.has(w) && w === tokens[i])) best = 0.5;
        }
        return best;
    }

    /** Without lines that are there twice, or are only the start of another one, as it happens when a page is read. */
    function cleanSteps(lines) {
        return lines.filter((line, i) => {
            if (/:$/.test(line)) return true;
            if (line.split(' ').length < 3 && !VERBS.has(plain(line.split(' ')[0]).replace(/[^a-z]/g, ''))) return false;
            // A whole sentence can come again much later: "Heat a pan."
            const near = (k) => !/[.!]$/.test(line) || Math.abs(k - i) < 5;
            return !lines.some((other, k) => k !== i && near(k) && (other.length > line.length || (other === line && k < i)) && other.includes(line.replace(/\u2026$/, '')));
        });
    }

    /** Some recipes list everything to buy first ("Flour: 360g"), and then the same again with the amounts for each part. */
    function cleanIngredients(lines) {
        const listed = lines.filter(l => /^[^:\d]{2,60}:\s*\S/.test(l));
        const others = lines.filter(l => !listed.includes(l) && !/:$/.test(l));
        if (listed.length < 4 || others.length < listed.length / 2) return lines;
        const first = lines.indexOf(others.find(l => /^\d/.test(l)));
        return first > listed.length / 2 ? lines.slice(first) : lines;
    }

    const cut = (text, max) => {
        if (text.length <= max) return text;
        const start = text.slice(0, max);
        return start.slice(0, Math.max(start.lastIndexOf(' '), 12)).replace(/[\s,;(]+$/, '') + '\u2026';
    };

    const splitAt = new RegExp(`;\\s*|,?\\s+(?:and\\s+)?then\\s+|(?:,\\s+(?:and\\s+|et\\s+)?|\\s+(?:and|et|puis)\\s+)(?=(?:immediately\\s+|gently\\s+|slowly\\s+|gradually\\s+)?(?:${[...VERBS].filter(v => !NOUNS_TOO.has(v)).join('|')}|set aside|cover with|cover the|cook|cool|cut the|cut in|cut into|freeze for|freeze until|heat the|heat until|boil for|rest for|form into|shape into|steam for|place)\\b)`, 'i');
    const sentencesOf = (line) => line.replace(/\b(?:VARIATIONS?|PERFECT PAIRINGS?|NOTES?|TIPS?):.*$/, '').split(/(?<=[.!?][)"\u201d]?)\s+(?=[\p{Lu}\d(\u201c"])/u).map(s => s.trim()).filter(Boolean);

    /** The short text of a box: "bake, 350\u00b0F, 25 min". */
    function actionOf(clause) {
        // "Once it is thick, continue cooking" is about the cooking.
        clause = clause.replace(/^(?:once|when|after|as soon as)\b[^,]*,\s*/i, '').replace(/\b(?:continue|keep)\s+(?:to\s+)?(cook|stir|knead|whisk|beat|mix)(?:ing)?\b/i, '$1');
        const words = clause.split(' ');
        const keys = words.map(w => plain(w).replace(/^[^a-z]+|[^a-z]+$/g, ''));
        // "Process" and "cream" are only something to do at the start, not in "the process".
        const at = keys.findIndex((k, i) => VERBS.has(k) && (!i || !NOUNS_TOO.has(k) || /^(?:and|then|to|or|can|et|puis)$|ly$/.test(keys[i - 1]) || /[,:]$/.test(words[i - 1])));
        const bare = plain(clause);
        const found = (re) => clause.match(re)?.[0].trim();
        const level = found(LEVEL);
        const details = [found(DEGREES), level && `${level.toLowerCase()} heat`, found(TIME)?.replace(/\bminutes?\b/i, 'min').replace(/\bseconds?\b/i, 'sec')].filter(Boolean);
        const end = clause.match(/\b(?:until|bis|jusqu'\S+)\s+[^,.;(]+/i);
        const state = end?.[0].trim().replace(/^until (?:it[\u2019']s|it is|they are|they[\u2019']re|the \w+ (?:is|are)) /i, 'until ');
        if (/\buntil\b.*\bboil\b/.test(bare)) details.push('until it boils');
        else if (state && state.split(' ').length <= 6) details.push(state);
        const verb = at < 0 ? '' : keys[at];
        let text = at < 0 ? '' : words[at].toLowerCase().replace(/[^\p{L}-]/gu, '');
        const next = keys[at + 1] || '';
        if (/^(?:let|allow|laisser|laissez)$/.test(verb)) {
            const what = keys.slice(at + 1).find(k => /^(?:rise|cool|rest|sit|stand|dry|steep|soak|simmer|cook|melt|thicken|chill|reposer|refroidir|cuire|drain|set|soften)$/.test(k));
            if (what) text = /^(?:reposer|refroidir|cuire)$/.test(what) ? `laisser ${what}` : `let ${what}`;
            else text = details.length ? 'wait' : '';
        } else if (verb === 'bring' && /\bboil\b/.test(bare)) text = 'bring to a boil';
        else if (/^port(?:er|ez)$/.test(verb) && /ebullition/.test(bare)) text = 'porter \u00e0 \u00e9bullition';
        else if (verb === 'set' && /\bset aside\b/.test(bare)) text = 'set aside';
        else if (verb === 'remove' && /\bheat\b/.test(bare)) text = 'take off the heat';
        else if (/^(?:divide|cut|form|shape|roll|slice)$/.test(verb)) {
            const into = clause.match(/\b(?:into|in)\s+((?:an?\s+)?(?:(?:very|thin|small|large|even|equal)\s+)*(?:\d\S*|half|two|three|four|six|eight|balls?|dis[ck]s?|circles?|quarters|squares|bars|wedges|strips|pieces)[^,.;]{0,24})/i);
            if (into) text += ` ${cut(into[0].split(/\s(?:and|about|which|using|with|or|to)\s/)[0].trim(), 30)}`;
            else if (verb === 'cut' && /\bin\b/.test(bare)) text = 'cut in';
            else if (next === 'out') text += ' out';
        } else if (verb === 'reduce' && /\bheat\b/.test(bare)) text = '';
        else if (/^(?:in|together|over|out|up|off|down)$/.test(next) && !/^(?:place|put|bake|cook|set)$/.test(verb)) text += ` ${next}`;
        return { verb, text: [text, ...details].filter(Boolean).join(', '), rich: details.length > 0 };
    }

    /** Make the table from the texts of a recipe: { title, ingredients, steps }, one per line. A line that ends with ":" names a part. */
    function fromRecipe({ title, ingredients, steps }) {
        const table = { prep: [], rows: [], steps: [] };
        const info = new Map(); // row -> { names, part, text }
        let part = '';
        for (const line of cleanIngredients(linesOf(ingredients))) {
            if (/:$/.test(line)) { part = line.replace(/\s*:$/, ''); continue; }
            const row = { id: `i${table.rows.length + 1}`, text: line.replace(/\s*\([^)\d]*\)/g, '').replace(/,?\s+plus (?:more|extra).*$/i, ''), into: '' };
            table.rows.push(row);
            info.set(row, { names: namesIn(line), part, text: plain(line) });
        }
        const parts = [...new Set([...info.values()].map(i => i.part))];
        const rootOf = (node) => { let n = node; while (n.into) n = table.steps.find(s => s.id === n.into); return n; };
        const where = new Map(); // step -> { part, line }
        part = '';
        let current = null, fresh = false; // fresh: another pan or bowl was named
        const openRoots = (name) => table.steps.filter(s => !s.into && where.get(s).part === name);
        const hasFlour = (step) => table.rows.some(r => r.into && rootOf(r) === step && /flour|farine|mehl/.test(info.get(r).text));
        const told = linesOf(steps).map(line => keysOf(line));
        const isTold = (row) => info.get(row).names.some(({ words }) => words.length > 1 && told.some(tokens => tokens.some((_, i) => words.every((w, k) => tokens[i + k] === w))));
        const nounOf = (name) => keysOf(name.replace(/\([^)]*\)/g, '')).at(-1);

        /** The ingredients and the mixtures that a clause speaks of. */
        function mentioned(clause) {
            const text = clause.replace(/\b(?:until|so that|because|bis|jusqu'\S+)\b.*$/i, '')
                .replace(/\b(?:lightly\s+)?flour(?:ed)?\s+(?:the|your|a|work|surface|hands)\b.*$|\b(?:lightly )?floured\b|\bgreased\b|\bbuttered\b/gi, ' ');
            const tokens = keysOf(text), bare = plain(text);
            const spoken = bare.match(/[a-z]+(?:-[a-z]+)*/g) || [];
            const rows = new Set(), mixtures = new Set();
            // A part of the recipe that is finished: "frost the cake with the frosting".
            const byNoun = new Map();
            if (!parts.includes(part)) {
                const score = (name) => keysOf(name).filter(k => tokens.includes(k)).length;
                for (const name of new Set([...where.values()].map(w => w.part))) {
                    const noun = name && name !== part && nounOf(name);
                    if (noun && tokens.includes(noun) && (!byNoun.has(noun) || score(name) > score(byNoun.get(noun)))) byNoun.set(noun, name);
                }
            }
            const finished = [...byNoun.values()].flatMap(name => openRoots(name).slice(-1));
            const pool = parts.includes(part) ? table.rows.filter(r => info.get(r).part === part) : table.rows;
            for (let i = 0; i < tokens.length;) {
                let best = 0, who = [];
                for (const row of pool) {
                    const n = fits(info.get(row).names, tokens, i);
                    if (n > best) { best = n; who = [row]; } else if (n && n === best) who.push(row);
                }
                if (!best) { i++; continue; }
                const size = Math.max(1, Math.floor(best));
                // "Oil" is not the sesame oil when that has its full name in another step.
                if (best === 1 && who.length > 1 && who.some(r => !isTold(r))) who = who.filter(r => !isTold(r));
                const unused = who.filter(r => !r.into), used = who.filter(r => r.into);
                if (tokens[i + size] === 'mixture' && used.length) used.forEach(r => mixtures.add(rootOf(r)));
                else if (unused.length) {
                    const many = who.length > 1 && size === 1 && spoken.includes(`${tokens[i]}s`);
                    (many ? unused : [unused.find(r => !rows.has(r)) || unused[0]]).forEach(r => rows.add(r));
                } else if (used.length && !finished.length) mixtures.add(rootOf(used[0]));
                i += size;
            }
            const group = (test) => {
                const all = pool.filter(r => !r.into && test.test(info.get(r).text));
                if (all.length) all.forEach(r => rows.add(r));
                else pool.filter(r => r.into && test.test(info.get(r).text)).slice(-1).forEach(r => mixtures.add(rootOf(r)));
            };
            if (/\bdry (?:ingredients|mixture|mix)\b/.test(bare)) group(DRY);
            if (/\b(?:wet|liquid) (?:ingredients|mixture)\b/.test(bare)) group(WET);
            if (/\b(?:all|remaining|other|rest of)\b(?: of)?(?: the)?(?: remaining| other)? ingredients\b/.test(bare)) pool.filter(r => !r.into).forEach(r => rows.add(r));
            // "Dough" is what has the flour in it, "filling" is the other one.
            const roots = openRoots(part);
            if (roots.length > 1) {
                const dough = roots.findLast(hasFlour), other = roots.findLast(s => s !== dough);
                if (dough && /\b(?:dough|pate|teig|crust|batter|balls?|circles?)\b/.test(bare)) mixtures.add(dough);
                if (other && (/\b(?:filling|topping)\b/.test(bare) || (!rows.size && /\b(?:sauce|glaze)\b/.test(bare)))) mixtures.add(other);
            }
            finished.forEach(s => mixtures.add(s));
            return { rows: [...rows], mixtures: [...mixtures] };
        }

        function addStep(text, inputs, line) {
            const step = { id: `s${table.steps.length + 1}`, text: cut(text, 60), into: '' };
            table.steps.push(step);
            where.set(step, { part, line });
            for (const node of inputs) node.into = step.id;
            current = step;
        }

        function readClause(clause, line) {
            const bare = plain(clause);
            const { rows, mixtures } = mentioned(clause);
            const action = actionOf(clause);
            const vessel = /\b(?:in|into|heat|dans)\s+(?:a|an|another|un|une)\s+(?:[\w-]+\s+){0,4}(?:bowl|pan|saucepan|skillet|pot|saladier|casserole|poele)\b/.test(bare) || /^(?:meanwhile|for the)\b/.test(bare);
            const other = openRoots(part).filter(s => s !== current).at(-1);
            const joins = /\b(?:into|with)\b/.test(bare) && mixtures.includes(current) && other;
            if (!rows.length && !mixtures.some(m => m !== current)) {
                if (vessel && !/\b(?:mixture|dough|batter|it)\b/.test(bare)) fresh = true;
                if (joins && /^(?:fold|mix|stir|combine|fill|beat|whisk|pour|add)$/.test(action.verb)) { addStep(action.text, [other, current], line); return; }
                if (!current || !action.text || !(KEEP.test(action.verb) || action.rich) || (fresh && action.verb === 'heat')) return;
                // A step without new ingredients: what happens in one line of the recipe stays in one box.
                if (where.get(current).line === line) {
                    if (current.text.length + action.text.length < 56 && !current.text.includes(action.text)) current.text += `, ${action.text}`;
                } else addStep(action.text, [current], line);
                return;
            }
            const inputs = [...mixtures];
            const starts = START.test(action.verb) && rows.length > 1 && !/\b(?:into|to|it|mixture|batter|dough|in the)\b|^\w+ in\b/.test(bare);
            const apart = (fresh || vessel || starts) && !/\b(?:to the (?:mixture|dough|batter)|mixture)\b/.test(bare);
            if (current && !inputs.includes(current) && !apart) inputs.unshift(current);
            if (joins && inputs.length === 1) inputs.unshift(other);
            addStep(action.text || 'add', [...inputs, ...rows], line);
            fresh = false;
        }

        cleanSteps(linesOf(steps)).forEach((line, number) => {
            if (/:$/.test(line)) { part = line.replace(/\s*:$/, ''); current = null; fresh = false; return; }
            for (const sentence of sentencesOf(line)) {
                const bare = plain(sentence);
                if (ASIDE.test(bare) || /^(?:do not|don't|be careful|if |stop |avoid |between |make sure|ne pas)/.test(bare)) continue;
                if (PREP.test(bare)) { table.prep.push(cut(sentence.replace(/[.\s]+$/, ''), 90)); continue; }
                let before = '';
                for (const piece of sentence.split(splitAt).filter(Boolean)) {
                    const clause = `${before} ${piece}`.trim();
                    before = '';
                    // "In a large bowl," belongs to what comes next.
                    if (!keysOf(clause).some(k => VERBS.has(k)) && /^(?:once|when|after|while|before|as|in|using|with|dans|quand|for|meanwhile)\b/i.test(clause)) { before = clause; continue; }
                    readClause(clause, number);
                }
            }
        });

        // What was made aside and never named again goes into the next step of the main mixture.
        for (const name of new Set([...where.values()].map(w => w.part))) {
            const roots = openRoots(name), main = roots.at(-1);
            for (const step of roots.slice(0, -1)) {
                const next = table.steps.slice(table.steps.indexOf(step) + 1).find(s => rootOf(s) === main);
                if (next) step.into = next.id;
            }
            if (main && name) main.title = name;
        }
        // Parts that came together are named after the dish, "Cake", and not after the last thing to do, "Assemble".
        for (const step of table.steps.filter(s => !s.into && s.title)) {
            const inside = [...new Set(table.rows.filter(r => r.into && rootOf(r) === step).map(r => info.get(r).part))].filter(Boolean);
            const dish = keysOf(title || '');
            const named = inside.find(name => dish.includes(nounOf(name)));
            if (inside.length && (named || !inside.includes(step.title))) step.title = named || inside[0];
        }
        // A long recipe: steps that only go on with the same thing share a box.
        for (const step of [...table.steps]) {
            const inputs = inputsOf(table, step.id), before = inputs[0];
            if (layout(table).blocks.every(b => b.columns <= WIDE)) break;
            if (inputs.length !== 1 || before.id[0] !== 's' || `${before.text}, ${step.text}`.length > 60) continue;
            step.text = `${before.text}, ${step.text}`;
            inputsOf(table, before.id).forEach(n => { n.into = step.id; });
            table.steps.splice(table.steps.indexOf(before), 1);
        }
        return table;
    }

    /** Everything that goes straight into a step. */
    const inputsOf = (table, id) => [...table.rows, ...table.steps].filter(n => n.into === id);

    /** The ids of a step and of everything in it. None of them can come after it. */
    function within(table, id) {
        const all = new Set([id]);
        for (const n of inputsOf(table, id)) for (const k of within(table, n.id)) all.add(k);
        return all;
    }

    const find = (table, id) => [...table.rows, ...table.steps].find(n => n.id === id);
    const newId = (list, kind) => `${kind}${1 + Math.max(0, ...list.map(n => Number(n.id.slice(1)) || 0))}`;

    /** The steps something can go into. */
    function targets(table, id) {
        const own = within(table, id);
        return table.steps.filter(s => !own.has(s.id));
    }

    /** A step with what is in it, to tell several with the same text apart: "add (garlic, ginger)". */
    function describe(table, step) {
        const inputs = inputsOf(table, step.id);
        const names = inputs.map(n => (n.id[0] === 's' ? n.text : splitAmount(n.text).name.split(',')[0]));
        return cut(step.text, 40) + (names.length ? ` (${cut(names.slice(0, 3).join(', '), 48)})` : '');
    }

    /** A new step right after a box, or at the very end without an id. */
    function addStep(table, id) {
        const node = id && find(table, id);
        const last = node ? null : table.steps.findLast(s => !s.into);
        const from = node || last;
        const step = { id: newId(table.steps, 's'), text: 'new step', into: node ? node.into : '' };
        if (from) {
            from.into = step.id;
            if (from.title) { step.title = from.title; delete from.title; }
        }
        const at = from ? table.steps.indexOf(from) : -1;
        table.steps.splice(at < 0 ? table.steps.length : at + 1, 0, step);
        return step;
    }

    /** A new ingredient in a step, or below another ingredient. */
    function addRow(table, id) {
        const node = find(table, id);
        const isStep = id[0] === 's';
        const row = { id: newId(table.rows, 'i'), text: 'new ingredient', into: isStep ? id : node.into };
        table.rows.splice(isStep ? table.rows.length : table.rows.indexOf(node) + 1, 0, row);
        return row;
    }

    /** Take a box out. What was in a step goes on to the next one. */
    function remove(table, id) {
        const node = find(table, id);
        if (!node) return;
        const inputs = inputsOf(table, id);
        inputs.forEach(n => { n.into = node.into; });
        if (node.title && !node.into) { const next = inputs.findLast(n => n.id[0] === 's'); if (next) next.title = node.title; }
        for (const list of [table.rows, table.steps]) if (list.includes(node)) list.splice(list.indexOf(node), 1);
    }

    /**
     * Where everything is drawn: one block for each last step, { id, title, columns, lines: [[{ node, rows, columns }]] }.
     * loose: ingredients that are in no step.
     */
    function layout(table) {
        const order = new Map(table.steps.map((s, i) => [s.id, i]));
        const tree = (step) => {
            const at = order.get(step.id) * 1000;
            const kids = [
                ...table.rows.filter(r => r.into === step.id).map(r => ({ node: r, kids: [], leaves: 1, column: 0, key: at + table.rows.indexOf(r) })),
                ...table.steps.filter(s => s.into === step.id).map(tree),
            ].sort((a, b) => a.key - b.key);
            return { node: step, kids, leaves: kids.reduce((n, k) => n + k.leaves, 0) || 1, column: 1 + Math.max(0, ...kids.map(k => k.column)), key: Math.min(at, ...kids.map(k => k.key)) };
        };
        const blocks = table.steps.filter(s => !order.has(s.into)).map(tree).map(top => {
            const lines = Array.from({ length: top.leaves }, () => []);
            const place = (item, from, end) => {
                let at = from;
                for (const kid of item.kids) { place(kid, at, item.column); at += kid.leaves; }
                if (item.column && !item.kids.length) lines[from].push({ node: null, rows: 1, columns: item.column, at: 0 });
                lines[from].push({ node: item.node, rows: item.leaves, columns: end - item.column, at: item.column });
            };
            place(top, 0, top.column + 1);
            lines.forEach(line => line.sort((a, b) => a.at - b.at));
            return { id: top.node.id, title: top.node.title || '', columns: top.column + 1, lines };
        });
        return { blocks, loose: table.rows.filter(r => !order.has(r.into)) };
    }

    /**
     * The table for a page of a cookbook: { prep: [text], blocks: [{ title, lines: [[{ text, kind, rows, columns }]] }], loose: [text] }.
     * kind is 'step', 'row' or '' for an empty place. change(text, isStep) puts other amounts or measures into a box.
     */
    function forBook(recipe, change = (text) => text) {
        const table = recipe.table || fromRecipe(recipe);
        const { blocks, loose } = layout(table);
        const cell = ({ node, rows, columns }) => {
            const kind = !node ? '' : node.id[0] === 's' ? 'step' : 'row';
            return { text: node ? change(node.text, kind === 'step') : '', kind, rows, columns };
        };
        return {
            prep: table.prep.map(text => change(text, true)),
            blocks: blocks.map(({ title, lines }) => ({ title, lines: lines.map(line => line.map(cell)) })),
            loose: loose.map(node => change(node.text, false))
        };
    }

    const api = { fromRecipe, forBook, layout, find, targets, describe, addStep, addRow, remove };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.KitchenTable = api;
})(typeof window !== 'undefined' ? window : globalThis);
