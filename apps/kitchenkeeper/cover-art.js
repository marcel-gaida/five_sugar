/**
 * KitchenKeeper: a cover for a recipe without a picture. The words of its name choose the drawings, for example a cake and a lemon.
 * Everything is drawn here, so it works offline. "look" is a number that stands for the colors and the arrangement.
 */
(function (root) {
    // Each drawing is in a square of 100. A line is [color, path] to fill it, or [color, path, width] to draw along it.
    // Colors: p paper, i ink, a and b two accents, g the background.
    const ring = (x, y, r, rx = r) => `M${x - rx} ${y}a${rx} ${r} 0 1 0 ${rx * 2} 0a${rx} ${r} 0 1 0 ${-rx * 2} 0z`;
    const dots = (r, ...places) => places.map(([x, y]) => ring(x, y, r)).join('');
    const STEAM = 'M38 27c-5-6 5-9 0-16M50 27c-5-6 5-9 0-16M62 27c-5-6 5-9 0-16';
    const BOWL = 'M12 52h76c0 20-13 34-28 36H40C25 86 12 72 12 52z';
    const BOWL_LINE = 'M21 63c2 5 5 9 9 12';
    const ART = {
        cake: [['p', 'M20 46h60v32H20z'], ['a', 'M16 46a7 7 0 0 1 7-7h54a7 7 0 0 1 7 7v4c0 9-11 9-11 1 0 12-12 12-12 0 0 8-11 8-11 0 0 13-12 13-12 0 0 8-11 8-11 0 0 9-11 7-11-1z'], ['b', 'M20 65h60v5H20z'], ['i', 'M10 78h80v5H10zM44 83h12v7H44zM32 90h36v4H32z'], ['p', 'M47 22h6v17h-6z'], ['a', 'M50 8c5 6 5 11 0 11s-5-5 0-11z']],
        cupcake: [['a', 'M26 52c-9-3-8-16 3-17 0-10 11-14 17-9 3-9 15-8 16 1 9-2 15 7 10 13 9 2 8 11 1 12z'], ['p', 'M24 52h52l-8 36H32z'], ['i', 'M37 57l4 26M50 57v26M63 57l-4 26', 2.5], ['b', ring(54, 17, 6)]],
        cookie: [['p', ring(50, 50, 36)], ['i', dots(5, [37, 36], [60, 32], [68, 54], [48, 56], [32, 60], [55, 74])], ['a', dots(2.5, [48, 42], [25, 46], [61, 65], [41, 72], [74, 42])]],
        pie: [['p', 'M10 56c4-22 20-30 40-30s36 8 40 30z'], ['a', 'M44 52l6-14 6 14zM27 52l3-10 7 10zM73 52l-3-10-7 10z'], ['i', 'M8 56h84l-10 26H18z'], ['p', 'M6 52h88a4 4 0 0 1 0 9H6a4 4 0 0 1 0-9z'], ['a', 'M17 56.500h2M28 56.500h2M39 56.500h2M50 56.500h2M61 56.500h2M72 56.500h2M83 56.500h2', 3]],
        bread: [['a', 'M14 46c-8-12 4-24 20-24h32c16 0 28 12 20 24-2 3-4 4-4 8v24a5 5 0 0 1-5 5H23a5 5 0 0 1-5-5V54c0-4-2-5-4-8z'], ['p', 'M22 44c-5-8 3-15 13-15h30c10 0 18 7 13 15-2 3-3 5-3 9v23H25V53c0-4-1-6-3-9z'], ['a', 'M40 42c4 4 4 9 0 13M52 42c4 4 4 9 0 13M64 42c4 4 4 9 0 13', 3]],
        pancakes: [['i', 'M8 80h84v3c0 4-4 6-8 6H16c-4 0-8-2-8-6z'], ['p', 'M18 68h64a6 6 0 0 1 0 12H18a6 6 0 0 1 0-12z'], ['a', 'M20 56h60a6 6 0 0 1 0 12H20a6 6 0 0 1 0-12z'], ['p', 'M18 44h64a6 6 0 0 1 0 12H18a6 6 0 0 1 0-12z'], ['b', 'M20 44c0-9 14-12 30-12s30 3 30 12c0 3-6 3-6 7 0 8-9 8-9 1 0-5-7-4-7 0 0 14-11 14-11 1 0-4-9-4-9 0 0 7-10 6-10-1 0-4-8-4-8-8z'], ['p', 'M42 26l10-4 9 5-10 6z']],
        pot: [['p', STEAM, 3.5], ['a', 'M18 44h64v32a10 10 0 0 1-10 10H28a10 10 0 0 1-10-10z'], ['i', 'M14 38h72v8H14zM45 32h10v6H45z'], ['i', 'M18 54H9v9h9M82 54h9v9h-9', 4], ['p', 'M27 54v18', 4]],
        bowl: [['a', 'M18 52c0-13 14-20 32-20s32 7 32 20z'], ['b', dots(5, [36, 44], [62, 42], [50, 37])], ['p', BOWL], ['a', BOWL_LINE, 3], ['i', 'M36 88h28v5H36z']],
        noodles: [['i', 'M60 50L86 8M68 50L94 14', 3.5], ['a', 'M18 52c0-9 6-15 12-15 2-6 12-8 17-3 6-5 15-3 17 3 9-1 16 6 18 15z'], ['g', 'M26 52c0-7 8-9 11-3M40 52c0-10 11-12 14-2M58 52c0-8 10-9 13-1', 2.5], ['p', BOWL], ['b', 'M14 60h72', 4], ['i', 'M36 88h28v5H36z']],
        rice: [['p', 'M22 52c0-16 12-27 28-27s28 11 28 27z'], ['g', 'M38 40l4-3M50 34l4 2M60 43l4-3M46 46l4 2M32 48l3-2', 2.5], ['a', BOWL], ['p', BOWL_LINE, 3], ['i', 'M36 88h28v5H36z']],
        salad: [['b', 'M16 52c-4-12 6-20 14-16 2-12 16-14 21-5 7-8 20-4 20 6 10-2 16 7 12 15z'], ['a', dots(7, [40, 45], [66, 44])], ['p', dots(4, [54, 38], [28, 47])], ['p', BOWL], ['b', BOWL_LINE, 3], ['i', 'M36 88h28v5H36z']],
        pasta: [['p', ring(50, 62, 26, 42)], ['i', ring(50, 62, 19, 31)], ['a', 'M26 62c0-12 10-22 24-22s24 10 24 22c0 7-10 11-24 11s-24-4-24-11z'], ['i', 'M33 62c0-9 7-15 17-15s17 6 17 15M41 64c0-6 3-10 9-10s9 4 9 10', 2.5], ['b', dots(5.5, [42, 43], [57, 40], [51, 49])]],
        pizza: [['a', 'M12 28c20-16 56-16 76 0l-5 9C65 24 35 24 17 37z'], ['p', 'M18 37c18-12 46-12 64 0L50 92z'], ['a', dots(6.5, [38, 44], [61, 46], [50, 64])], ['b', 'M48 38c4-4 8-4 10 0-4 2-7 2-10 0zM34 57c3-4 7-4 9-1-3 3-6 3-9 1zM57 58c3-4 7-3 8 0-3 2-6 2-8 0z']],
        burger: [['a', 'M14 44c0-18 16-26 36-26s36 8 36 26z'], ['p', 'M34 30l4-2M48 26h4M62 29l4 2M42 36l4-1M57 36l4 1', 3], ['b', 'M10 48c5-5 9 5 15 0s9 5 15 0 9 5 15 0 9 5 15 0 9 5 15 0l5 0v7H10z'], ['i', 'M14 55h72v12H14z'], ['p', 'M14 55h72l-14 9-9-9z'], ['a', 'M14 70h72v4c0 7-6 10-12 10H26c-6 0-12-3-12-10z']],
        sandwich: [['b', 'M12 58c6-6 10 4 16-2s10 5 16-1 10 5 16 0 10 5 16 0 8 3 12 1v8H12z'], ['a', 'M10 54L50 20l40 34z'], ['p', 'M22 51l28-24 28 24z'], ['i', 'M12 64h76v5H12z'], ['a', 'M12 69h76v9a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4z']],
        taco: [['b', 'M18 52c-2-10 6-15 12-11 2-10 13-12 18-5 6-7 17-4 18 5 8-3 15 3 14 12z'], ['a', dots(6, [37, 37], [62, 36], [50, 32])], ['p', 'M8 72c2-24 20-36 42-36s40 12 42 36c0 4-3 6-6 6H14c-3 0-6-2-6-6z'], ['a', dots(2.5, [32, 60], [48, 50], [64, 62], [44, 69], [74, 69], [24, 70], [58, 54])]],
        fish: [['p', 'M10 50c12-20 42-26 62-6l18-14c-4 12-4 28 0 40L72 56c-20 20-50 14-62-6z'], ['a', 'M36 34c6 9 6 23 0 32', 3.5], ['a', 'M48 43c4 4 4 10 0 14M58 43c4 4 4 10 0 14', 3], ['i', ring(24, 46, 3)], ['b', 'M42 30c4-9 12-11 18-9l2 14zM46 71c3 6 8 8 13 7l1-11z']],
        chicken: [['p', 'M66 62l16 16c5-2 10 2 8 7 0 3-3 4-5 4 0 3-2 5-5 5-5 1-8-4-6-8L59 70z'], ['a', 'M16 22c12-14 36-12 48 2 11 13 13 29 4 39-9 9-26 7-39-4C14 47 6 34 16 22z'], ['p', 'M23 29c6-7 15-8 23-5', 4]],
        meat: [['a', 'M14 46c0-20 20-30 42-28 20 2 34 14 32 30-2 14-16 14-24 22-8 7-16 14-28 12C22 80 14 66 14 46z'], ['p', 'M22 47c0-14 16-22 34-21 15 1 25 9 24 20-1 9-13 10-21 17-7 7-13 12-22 11-10-2-15-13-15-27z'], ['a', 'M28 48c0-10 13-17 28-16 11 1 18 6 17 13-1 6-11 7-18 13-6 6-10 10-17 9-7-2-10-10-10-19z'], ['p', ring(42, 46, 6)]],
        egg: [['p', 'M14 54c-4-14 8-20 16-26 9-7 22-10 32-2 8 6 22 6 24 20s-8 18-14 26c-7 9-20 12-30 7-9-5-24-9-28-25z'], ['a', ring(51, 50, 15)], ['p', 'M42 47c2-4 5-6 9-6', 3.5]],
        cheese: [['a', 'M8 50L62 20c16 2 28 14 30 30z'], ['p', 'M8 50h84v30H8z'], ['a', dots(7, [30, 66], [72, 62])], ['a', dots(4, [50, 58], [52, 73])], ['g', ring(46, 41, 4, 6)]],
        carrot: [['b', 'M58 38c-4-14 2-24 8-28 2 6 2 12 0 18 6-8 14-10 22-8-2 8-8 14-16 16 6-2 12-1 18 4-8 5-18 5-26 2z'], ['a', 'M52 34c8-4 20 8 16 16L22 88c-6 4-12 0-10-8z'], ['p', 'M46 47l8 7M37 59l8 7M28 71l6 5', 3]],
        tomato: [['a', 'M12 54c0-18 14-28 28-25 6-3 14-3 20 0 14-3 28 7 28 25 0 20-16 34-38 34S12 74 12 54z'], ['b', 'M50 32c-10 8-18 6-22 0 8 0 12-4 18-5l-2-13h9l-1 13c6 1 12 5 20 5-4 6-14 8-22 0z'], ['p', 'M22 55c0-8 4-13 9-15', 4]],
        potato: [['p', 'M14 58c-4-18 10-34 30-36 24-3 44 10 44 30S68 84 46 84c-16 0-28-8-32-26z'], ['a', 'M34 42l5-2M60 38l5 2M46 58l5-1M70 56l4 2M32 64l4 2M56 72l5-1', 3.5]],
        mushroom: [['p', 'M38 52h24c-2 12 2 20 4 28 1 7-7 10-16 10s-17-3-16-10c2-8 6-16 4-28z'], ['a', 'M10 50C10 26 28 12 50 12s40 14 40 38c0 6-6 8-12 8H22c-6 0-12-2-12-8z'], ['p', dots(6, [34, 32], [68, 36])], ['p', dots(4.5, [52, 24], [50, 43], [24, 46])]],
        chili: [['b', 'M66 30c0-8 2-14 10-20l5 5c-5 4-6 8-6 14z'], ['a', 'M58 36c2-8 20-8 24 0 4 22-22 48-62 52-6 1-8-3-3-6 24-12 38-26 41-46z'], ['p', 'M70 42c-1 12-8 20-17 27', 4]],
        onion: [['b', 'M44 26c-3-7-8-11-12-14 8 0 13 2 17 7 2-5 6-9 12-11-3 5-4 11-5 18z'], ['p', 'M50 22c6 10 36 16 36 40 0 16-16 24-36 24S14 78 14 62c0-24 30-30 36-40z'], ['a', 'M50 32c-10 14-14 32-6 50M50 32c10 14 14 32 6 50M44 34c-14 10-22 22-18 38M56 34c14 10 22 22 18 38', 2.5], ['i', 'M42 87l-3 6M50 87v7M58 87l3 6', 2.5]],
        apple: [['a', 'M50 34c8-8 34-8 36 16 1 20-14 40-26 40-4 0-7-2-10-2s-6 2-10 2C28 90 13 70 14 50c2-24 28-24 36-16z'], ['i', 'M50 34c0-10 2-16 6-22', 4], ['b', 'M56 24c4-10 14-14 24-12-2 10-12 16-24 12z'], ['p', 'M24 51c0-7 4-11 9-13', 4]],
        citrus: [['a', ring(50, 50, 38)], ['p', ring(50, 50, 31)], ['a', 'M50 46L41 25c6-3 12-3 18 0zM54 48l9-21c6 3 10 7 12 13zM55 52l22-9c2 6 2 11 0 17zM54 55l21 9c-3 6-7 10-12 12zM50 57l9 21c-6 2-12 2-18 0zM46 55l-9 21c-6-3-10-7-12-12zM45 52l-22 8c-2-6-2-11 0-17zM46 48l-21-8c3-6 7-10 12-13z']],
        berry: [['a', 'M50 30c10-6 32-4 34 14 2 20-18 46-34 46S14 64 16 44c2-18 24-20 34-14z'], ['b', 'M50 36c-8 6-18 4-24-4 8 0 10-4 16-8l-2-12 10 8 10-8-2 12c6 4 8 8 16 8-6 8-16 10-24 4z'], ['p', 'M32 48v4M46 50v4M60 48v4M39 62v4M54 62v4M68 58v4M47 75v4', 3.5]],
        cherries: [['i', 'M32 62C34 40 46 24 62 14M68 66c2-20 0-38-6-52', 3.5], ['b', 'M62 15c8-8 20-6 28 0-8 9-20 9-28 0z'], ['a', ring(30, 72, 17)], ['a', ring(68, 74, 17)], ['p', 'M20 71c0-5 3-8 7-9M58 73c0-5 3-8 7-9', 3.5]],
        banana: [['a', 'M24 14l9-3c2 24 14 42 52 46 4 1 5 5 2 8C66 88 20 76 22 24z'], ['p', 'M30 32c4 24 20 38 46 36', 3.5], ['i', 'M23 14l9-4 2 8-10 3z']],
        pumpkin: [['i', 'M48 32c-1-9 2-14 10-18l5 6c-5 3-6 6-6 12z'], ['a', 'M50 32c8-5 18-4 22 2 12 0 18 12 18 24 0 16-10 28-22 28-4 2-9 2-18 2s-14 0-18-2C20 86 10 74 10 58c0-12 6-24 18-24 4-6 14-7 22-2z'], ['p', 'M36 38c-9 12-9 32 0 44M64 38c9 12 9 32 0 44M50 36v49', 3]],
        avocado: [['b', 'M50 8c13 0 16 14 20 26 5 12 14 20 14 34 0 15-15 24-34 24S16 83 16 68c0-14 9-22 14-34 4-12 7-26 20-26z'], ['p', 'M50 17c7 0 9 11 13 21 4 11 12 18 12 29 0 11-11 17-25 17s-25-6-25-17c0-11 8-18 12-29 4-10 6-21 13-21z'], ['i', ring(50, 64, 13)], ['p', 'M42 62c1-4 4-6 7-6', 3]],
        icecream: [['p', 'M28 52h44L50 94z'], ['i', 'M36 56l20 24M64 56L44 80', 2.5], ['a', 'M26 52a8 8 0 0 1-2-15C22 20 34 8 50 8s28 12 26 29a8 8 0 0 1-2 15c-3 5-9 5-12 0-3 7-10 7-12 0-3 7-10 7-12 0-3 5-9 5-12 0z'], ['b', 'M38 24l4 3M54 18l4 4M62 34l4-3M46 38h5', 4]],
        chocolate: [['a', 'M22 48l56-8v44a6 6 0 0 1-6 6H28a6 6 0 0 1-6-6z'], ['i', 'M24 10h52v38l-9-4-8 6-9-5-9 6-8-5-9 5z'], ['p', 'M50 12v32M26 28h48', 3]],
        drink: [['i', 'M58 30L70 6l10 3', 3.5], ['p', 'M22 26h56l-8 62a5 5 0 0 1-5 4H35a5 5 0 0 1-5-4z'], ['a', 'M26 42h48l-6 44H32z'], ['b', ring(76, 28, 12)], ['p', ring(76, 28, 8)], ['b', 'M76 21v14M69 28h14', 2], ['p', 'M38 54h10v10H38zM52 66h10v10H52z']],
        cup: [['p', STEAM, 3.5], ['p', 'M72 48h6a11 11 0 0 1 0 24h-8', 5], ['a', 'M20 40h54v24a18 18 0 0 1-18 18H38a18 18 0 0 1-18-18z'], ['i', 'M12 86h70v5H12z'], ['p', 'M29 50v13', 4]],
        jar: [['p', 'M26 30h48c6 4 8 8 8 14v38a8 8 0 0 1-8 8H26a8 8 0 0 1-8-8V44c0-6 2-10 8-14z'], ['a', 'M25 46h50v36H25z'], ['i', 'M24 14h52v14H24z'], ['p', 'M33 54h34v19H33z'], ['b', 'M50 70c-10-6-9-12-4-12 2 0 4 2 4 3 0-1 2-3 4-3 5 0 6 6-4 12z']],
        herb: [['b', 'M50 92C48 66 50 40 56 12', 4], ['b', 'M53 32c-14 2-22-4-24-16 14-2 22 4 24 16zM55 28c2-12 10-18 22-18 0 13-8 20-22 18zM50 54c-16 2-26-4-28-18 16-2 26 4 28 18zM51 50c4-14 14-20 28-18-2 14-12 20-28 18zM49 76c-16 2-24-4-26-16 14-2 24 4 26 16zM50 72c4-12 12-18 26-16-2 12-12 18-26 16z']],
        pan: [['i', 'M62 60l28 28', 9], ['i', ring(42, 42, 34)], ['a', ring(42, 42, 27)], ['p', 'M28 42c0-9 7-14 15-13 8 0 14 6 13 14s-6 13-14 12-14-5-14-13z'], ['b', ring(42, 42, 6)]],
        skewer: [['i', 'M10 90L90 10', 3.5], ['a', 'M22 62l16 16-9 9a5 5 0 0 1-7 0l-9-9a5 5 0 0 1 0-7z'], ['b', 'M37 47l16 16-10 10-16-16z'], ['p', 'M51 33l16 16-9 9-16-16z'], ['a', 'M66 18l16 16-10 10-16-16z']],
        dumplings: [['p', 'M10 60c2-22 16-34 32-34s28 12 30 34c0 5-4 7-8 7H18c-4 0-8-2-8-7z'], ['a', 'M26 36c4 4 5 8 4 13M42 30v17M57 36c-4 4-5 8-4 13', 3], ['b', 'M38 80c2-16 12-25 25-25s24 9 26 25c0 4-3 6-7 6H45c-4 0-7-2-7-6z'], ['p', 'M51 63c3 3 4 6 3 10M63 59v13M76 63c-3 3-4 6-3 10', 3]],
        beans: [['a', 'M18 30c8-14 28-14 34 0 5 11-2 15-2 22s-8 16-20 12C16 60 12 42 18 30z'], ['b', 'M52 50c6-14 26-16 33-3 6 11 0 16 0 23s-7 17-19 14c-14-3-20-21-14-34z'], ['p', 'M27 32c3-5 9-6 13-3M61 52c3-5 9-6 13-3', 3.5]],
        nuts: [['a', 'M20 40c0-16 14-24 30-24s30 8 30 24z'], ['i', 'M50 16V7', 4], ['p', 'M22 44h56c0 24-14 38-28 48-14-10-28-24-28-48z'], ['a', 'M33 52c1 10 5 18 11 25', 3.5]],
        table: [['p', ring(50, 50, 31)], ['a', ring(50, 50, 21)], ['i', 'M8 14v16a5 5 0 0 0 10 0V14M13 14v74M92 88V14c-7 4-8 16-8 32h8', 3.5]]
    };

    // A dish is the main drawing, an ingredient stands beside it. Words in front win, so "pancake" is not a "cake".
    const DISHES = [
        ['pan', /(?<=(fish|crab|potato|salmon|rice) )cakes?/],
        ['pancakes', /pan ?cakes?|pfannkuchen|flapjacks?|crepes?|waffles?|waffeln?|blinis?/],
        ['cupcake', /cup ?cakes?|muffins?/],
        ['icecream', /ice ?cream|gelato|sorbet|sundae|popsicles?|eiscreme|\beis\b|(vanille|erdbeer|schoko\w*)eis\b/],
        ['cookie', /cookies?|biscotti|biscuits?|snickerdoodles?|macaroons?|macarons?|shortbread|platzchen|kekse?|gingersnaps?/],
        ['cheese', /cheese ?board|cheese ball|fondue/],
        ['cake', /\w*cakes?\b|\w*torten?\b|\w*kuchen\b|brownies?|blondies?|tiramisu|trifle|gateau|stollen|strudel/],
        ['pizza', /pizzas?|flatbread|flammkuchen|calzone/],
        ['pie', /\bpies?\b|\btarts?\b|\btartes?\b|quiche|cobbler|crumble|crisp\b|galette|pasteten?/],
        ['burger', /\w*burgers?\b|sliders?|frikadellen?/],
        ['sandwich', /sandwich(es)?|\bsubs?\b|panini|\btoast\b|grilled cheese|\bblt\b/],
        ['taco', /tacos?|tostadas?|burritos?|quesadillas?|enchiladas?|fajitas?|nachos?|wraps?\b|gyros?/],
        ['dumplings', /dumplings?|gyoza|pierogi|ravioli|maultaschen?|knodel|klosse|momos?|wontons?|empanadas?/],
        ['noodles', /ramen|udon|soba|\bpho\b|lo mein|chow mein|pad thai|yakisoba/],
        ['pot', /soups?|stews?|chowder|chili con carne|bisque|goulash|gulasch|broth|\w*suppe\b|\w*eintopf|\w*ragout|casserole|cassoulet|curry|currys?|curries|pot roast|gumbo|jambalaya|tagine/],
        ['pasta', /pasta|spaghetti|lasagn[ae]|linguine|fettuccine|penne|macaroni|mac (and|n|&) cheese|carbonara|bolognese|gnocchi|\w*nudeln?|spatzle|noodles?|rigatoni|orzo/],
        ['salad', /salads?|slaw|coleslaw|\w*salat\b/],
        ['rice', /\brice\b|risotto|paella|pilaf|biryani|sushi|onigiri|donburi|\w*reis\b/],
        ['skewer', /skewers?|kebabs?|kabobs?|satay|yakitori|spiesse?|souvlaki/],
        ['chocolate', /fudge|truffles?|pralinen?|hot chocolate/],
        ['drink', /smoothies?|lemonades?|cocktails?|juice|punch|shakes?|mojitos?|margaritas?|iced tea|spritz|sangria|limonade/],
        ['cup', /coffee|\btea\b|latte|cappuccino|cocoa|matcha|chai|kaffee|kakao|gluhwein/],
        ['jar', /jams?\b|jell(y|ies)|marmalade|chutney|pickles?|pickled|relish|sauces?|salsa|pesto|dressings?|vinaigrette|\w*marmelade|syrup|granola|hummus|\bdips?\b|kimchi/],
        ['bread', /\w*breads?\b|\w*brot\b|brotchen|\bloaf\b|focaccia|baguettes?|\bbuns?\b|rolls?\b|bagels?|brioche|sourdough|scones?|pretzels?|brezeln?|challah|naan|croissants?/],
        ['bowl', /bowls?|porridge|oatmeal|oats|cereal|pudding|yogurt|parfait|mousse/],
        ['pan', /omelett?es?|omelettes?|frittata|skillet|stir ?fry|scrambled|shakshuka|hash\b/],
        ['meat', /meat ?balls?|meat ?loaf|\w*braten\b|schnitzel/]
    ];
    const INGREDIENTS = [
        ['mushroom', /mushrooms?|champignons?|\w*pilze?\b|portobello|shiitake/],
        ['tomato', /tomato(es)?|tomaten?|marinara|caprese/],
        ['pumpkin', /pumpkins?|squash|\w*kurbis/],
        ['potato', /potato(es)?|kartoffeln?|\w*kartoffel|fries\b|pommes/],
        ['carrot', /carrots?|karotten?|mohren?|vegetables?|veggies?|gemuse/],
        ['onion', /onions?|shallots?|zwiebeln?|\w*zwiebel|garlic|knoblauch|leeks?/],
        ['chili', /chil(i|e|li)(s|es)?\b|jalapenos?|peppers?|paprika|spicy|sriracha|harissa|scharfe?/],
        ['avocado', /avocados?|guacamole/],
        ['citrus', /lemons?|limes?|oranges?|citrus|zitronen?|limetten?|grapefruit|orangen?|mandarins?|key lime/],
        ['cherries', /cherr(y|ies)|kirsch\w*|cranberr(y|ies)/],
        ['berry', /\w*berr(y|ies)|\w*beeren?\b/],
        ['banana', /bananas?|bananen?|plantains?/],
        ['apple', /apples?|apfel|\bpears?|birnen?|cider|peach(es)?|pfirsich\w*|plums?|pflaumen\w*|apricots?/],
        ['chocolate', /choc(olate)?|schoko\w*|nutella|mocha|cacao/],
        ['nuts', /\w*nuts?\b|pecans?|almonds?|mandeln?|\w*nuss\w*|hazelnuts?|pistachios?|acorn/],
        ['chicken', /chicken|hahnchen|huhn|huhner\w*|turkey|\bduck\b|wings?\b|drumsticks?|\bente\b|pute/],
        ['fish', /fish|salmon|tuna|cod\b|trout|halibut|tilapia|lachs|forelle|thunfisch|shrimps?|prawns?|garnelen|seafood|sardines?|anchov(y|ies)/],
        ['meat', /beef|steaks?|pork|lamb|\bham\b|bacon|ribs?\b|brisket|sausages?|veal|rind\w*|schwein\w*|lamm\w*|speck|wurst|chops?\b|meat/],
        ['egg', /\beggs?\b|\beier\w*|\bei\b|benedict/],
        ['cheese', /\w*cheese|cheddar|parmesan|feta|ricotta|mozzarella|gouda|brie\b|\w*kase\b/],
        ['beans', /\w*beans?\b|lentils?|chickpeas?|bohnen?|linsen|edamame|falafel/],
        ['herb', /herbs?|herbed|basil|rosemary|thyme|mint|parsley|sage\b|dill|cilantro|krauter\w*|basilikum|spinach|spinat|kale/],
        ['noodles', /noodles?/]
    ];
    const SIDE = /\b(?:with|in|on|over|from|for|mit|auf|aus|nach|a la)\b|[(]/;

    const plainName = (title) => String(title || '').toLowerCase().replace(/\u00df/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['\u2019]/g, '').replace(/-/g, ' ');

    /** The drawings for a name: the dish first, then up to two ingredients. */
    function drawingsFor(title) {
        let text = plainName(title);
        const split = text.search(SIDE);
        const cut = split > 0 ? split : Infinity;
        const find = (list) => {
            const found = [];
            for (const [name, words] of list) {
                // A found word is taken out, so it is not read again as something else.
                text = text.replace(new RegExp(words.source.replace(/^(?![\\(])/, '\\b'), 'g'), (word, ...rest) => {
                    const at = rest.find(r => typeof r === 'number');
                    found.push({ name, at });
                    return '#'.repeat(word.length);
                });
            }
            return found;
        };
        // "chicken noodle soup" is a soup: the last word counts. What comes after "with" stands beside it.
        const dishes = find(DISHES).sort((a, b) => b.at - a.at);
        const ingredients = find(INGREDIENTS).sort((a, b) => b.at - a.at);
        const before = (f) => f.at < cut, after = (f) => f.at >= cut;
        const order = [...dishes.filter(before), ...ingredients.filter(before), ...ingredients.filter(after).reverse(), ...dishes.filter(after)];
        const names = [...new Set(order.map(f => f.name))];
        return names.length ? names.slice(0, 3) : ['table'];
    }

    const COLORS = [
        { g: '#c4523a', p: '#fbf1e3', i: '#3b1810', a: '#f2b34c', b: '#9db27c', text: 'p', second: '#a8412c' },
        { g: '#f4e9d5', p: '#fffdf8', i: '#332b26', a: '#c8553d', b: '#5e7f5b', text: 'i', second: '#e6d5b6' },
        { g: '#0f766e', p: '#f8f3e6', i: '#0a3330', a: '#f0ae45', b: '#8fc1a9', text: 'p', second: '#0b5f59' },
        { g: '#e5ab39', p: '#fff8e8', i: '#3a2710', a: '#b8452f', b: '#55744f', text: 'i', second: '#d4962a' },
        { g: '#6d2f4b', p: '#fbefe9', i: '#2e0f1f', a: '#e79a8f', b: '#dcb254', text: 'p', second: '#57233a' },
        { g: '#ebc3b0', p: '#fffaf4', i: '#4a2219', a: '#b8473a', b: '#66865c', text: 'i', second: '#dfaa92' },
        { g: '#5b6a3b', p: '#f8f3e1', i: '#232a14', a: '#e6b24a', b: '#b6c48b', text: 'p', second: '#49562e' },
        { g: '#27415e', p: '#f6f0e2', i: '#101d2b', a: '#eaa23c', b: '#8fb0b5', text: 'p', second: '#1d334b' }
    ];
    const WIDTH = 1500, HEIGHT = 1000, LOOKS = COLORS.length * 3, SMALLEST = 34;

    function drawArt(ctx, name, x, y, size, colors, turn = 0) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(turn);
        ctx.scale(size / 100, size / 100);
        ctx.translate(-50, -50);
        ctx.lineCap = ctx.lineJoin = 'round';
        for (const [color, path, width] of ART[name]) {
            const shape = new Path2D(path);
            if (width) { ctx.strokeStyle = colors[color]; ctx.lineWidth = width; ctx.stroke(shape); }
            else { ctx.fillStyle = colors[color]; ctx.fill(shape); }
        }
        ctx.restore();
    }

    /** Break the name into the lines that fill the space best. Returns { size, lines }. */
    function fitTitle(ctx, title, width, height, most, font) {
        const words = title.split(/\s+/).filter(Boolean);
        for (let size = most; ; size = Math.max(SMALLEST, size - 4)) {
            ctx.font = `600 ${size}px ${font}`;
            ctx.letterSpacing = `${Math.round(size * 0.04)}px`;
            if (words.some(w => ctx.measureText(w).width > width) && size > SMALLEST) continue;
            const wrap = (limit) => {
                const lines = [];
                for (const word of words) {
                    const last = lines.length - 1;
                    if (last >= 0 && ctx.measureText(`${lines[last]} ${word}`).width <= limit) lines[last] += ` ${word}`;
                    else lines.push(word);
                }
                return lines;
            };
            let lines = wrap(width);
            if (lines.length * size * 1.18 > height && size > SMALLEST) continue;
            // As many lines, but of about the same length.
            for (let limit = width; limit > width * 0.4; limit -= 20) {
                const even = wrap(limit);
                if (even.length > lines.length || even.some(l => ctx.measureText(l).width > width)) break;
                lines = even;
            }
            return { size, lines: lines.slice(0, Math.max(1, Math.floor(height / (size * 1.18)))) };
        }
    }

    function drawTitle(ctx, title, { x, y, width, height, most, align, color, font }) {
        const { size, lines } = fitTitle(ctx, title.toUpperCase(), width, height, most, font);
        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        const step = size * 1.18;
        const shift = align === 'center' ? Math.round(size * 0.02) : 0; // the space after the last letter
        lines.forEach((line, i) => ctx.fillText(line, x + shift, y + (i - (lines.length - 1) / 2) * step));
        return lines.length * step;
    }

    /** Draw the cover. look: any whole number. font: the family, which has to be loaded already. */
    function drawCover(canvas, title, look, font) {
        canvas.width = WIDTH;
        canvas.height = HEIGHT;
        const ctx = canvas.getContext('2d');
        const colors = COLORS[look % COLORS.length];
        const names = drawingsFor(title);
        const [main, left = null, right = left] = names;
        const name = String(title || '').trim() || 'Recipe';
        const color = colors[colors.text];
        ctx.fillStyle = colors.g;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
        ctx.font = `600 90px ${font}`;
        // A very long word needs the whole width.
        const isLong = name.toUpperCase().split(/\s+/).some(w => ctx.measureText(w).width > 560);
        const kind = look % 3 === 1 && isLong ? 0 : look % 3;
        if (kind === 0) {
            // The drawings in a row, a line and the name below them
            drawArt(ctx, main, WIDTH / 2, 330, 420, colors);
            if (left) { drawArt(ctx, left, 365, 390, 250, colors, -0.12); drawArt(ctx, right, WIDTH - 365, 390, 250, colors, 0.12); }
            ctx.fillStyle = color;
            ctx.fillRect(WIDTH / 2 - 60, 598, 120, 4);
            drawTitle(ctx, name, { x: WIDTH / 2, y: 770, width: 1240, height: 270, most: 120, align: 'center', color, font });
        } else if (kind === 1) {
            // The name on the left, one large drawing on the right
            ctx.fillStyle = colors.second;
            ctx.fillRect(790, 0, WIDTH - 790, HEIGHT);
            const side = { ...colors, g: colors.second };
            drawArt(ctx, main, 1145, left ? 420 : 500, left ? 500 : 580, side);
            if (left) { drawArt(ctx, left, right === left ? 1145 : 1000, 810, 210, side); if (right !== left) drawArt(ctx, right, 1290, 810, 210, side); }
            const used = drawTitle(ctx, name, { x: 100, y: 480, width: 600, height: 640, most: 124, align: 'left', color, font });
            ctx.fillStyle = color;
            ctx.fillRect(102, 480 + used / 2 + 34, 120, 4);
        } else {
            // A pattern with the name on a label
            const step = 250;
            for (let row = 0; row < 5; row++) {
                for (let col = 0; col < 8; col++) {
                    const turn = ((row * 3 + col * 5) % 5 - 2) * 0.12;
                    drawArt(ctx, names[(row + col) % names.length], col * step - (row % 2 ? 125 : 0), row * step, 165, colors, turn);
                }
            }
            ctx.fillStyle = colors.p;
            ctx.fillRect(250, 265, 1000, 470);
            ctx.strokeStyle = colors.i;
            ctx.lineWidth = 3;
            ctx.strokeRect(274, 289, 952, 422);
            drawTitle(ctx, name, { x: WIDTH / 2, y: 500, width: 840, height: 350, most: 116, align: 'center', color: colors.i, font });
        }
        return canvas;
    }

    /** Cards are almost square. The plain colors go on above and below, so the name is not cut off. A pattern has its name in the middle. */
    function drawForCard(canvas, img, look) {
        canvas.width = 400;
        canvas.height = 364;
        const ctx = canvas.getContext('2d');
        const isPattern = look % 3 === 2;
        const scale = isPattern ? canvas.height / img.height : canvas.width / img.width;
        const [width, height] = [img.width * scale, img.height * scale];
        const [x, y] = [(canvas.width - width) / 2, (canvas.height - height) / 2];
        if (!isPattern) {
            ctx.drawImage(img, 0, 0, img.width, 1, 0, 0, width, y + 1);
            ctx.drawImage(img, 0, img.height - 1, img.width, 1, 0, y + height - 1, width, y + 1);
        }
        ctx.drawImage(img, x, y, width, height);
    }

    const api = { drawingsFor, drawCover, drawForCard, LOOKS, ART };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.KitchenCovers = api;
})(typeof window !== 'undefined' ? window : globalThis);
