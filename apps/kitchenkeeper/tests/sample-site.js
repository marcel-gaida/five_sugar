/**
 * A made-up recipe website with the usual trouble: ads, pop-ups, sticky bars, a login,
 * pictures and fonts on another address, late pictures and a "Jump to Recipe" button that needs a script.
 */
const http = require('http');
const zlib = require('zlib');

/** A picture in one color, as a PNG file. */
function png(width, height, [r, g, b]) {
  const crc = buf => { let c = ~0; for (const x of buf) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
  const part = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, Buffer.from([r, g, b]))]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(Buffer.concat(Array(height).fill(row)))), part('IEND', Buffer.alloc(0))]);
}

const page = cdn => `<!DOCTYPE html><html class="modal-open" onclick="window.ran=1"><head><title>Apple Pie v1.2: Grandma's Best</title>
<meta http-equiv="refresh" content="900"><base href="/recipes/">
<meta property="og:image" content="${cdn}/hero.png?w=1200">
<link rel="stylesheet" href="${cdn}/site.css"><link rel="stylesheet" href="/print.css" media="print">
<style id="by-script"></style>
<script type="application/ld+json">{"@type":"Recipe","name":"Apple Pie","recipeIngredient":["3 apples"]}</script>
<script type="application/ld+json">{"@type":"Organization","name":"Ad Corp"}</script></head>
<body class="has-ads single">
<div class="top-bar"><b>Pie Site</b> menu</div>
<header><a href="/">Home</a><h1>Apple Pie</h1>
<button class="jump-btn" onclick="document.querySelector('.recipe-card').scrollIntoView()">Jump to Recipe</button>
<a id="own-jump" href="#recipe">Jump to Recipe</a>
<button class="video-btn">Jump to Video</button></header>
<main><p class="story">${'A long story about grandma and her apples. '.repeat(60)}</p>
<img class="hero" src="${cdn}/hero.png" width="600" height="300">
<div class="ad-slot"><iframe src="about:blank"></iframe><span>Advertisement</span></div>
<div class="reserved"><ins class="adsbygoogle"></ins></div>
<p class="download">Read more <a href="/other.html">about apples</a>. <span class="gradient">Loads of shadow</span></p>
<div class="newsletter-box"><h4>Join us</h4><input type="email"><button>Sign up</button></div>
<iframe src="https://www.youtube.com/embed/abcdefg1234"></iframe>
<div id="recipe"></div>
<div class="recipe-card"><h2>Apple Pie</h2><div class="sticky-ingredients"><h3>Ingredients</h3><ul><li>3 apples</li><li>1 crust</li></ul></div>
<h3>Instructions</h3><p>Mix and bake.</p>
<img class="late" loading="lazy" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" data-src="${cdn}/step.png">
<img class="set" src="/small.png" srcset="/small.png 300w, ${cdn}/medium.png 900w, ${cdn}/huge.png 4000w" sizes="600px">
<img class="member" src="/member/photo.png"><img class="gone" src="${cdn}/gone.png"></div>
<img class="pixel" src="${cdn}/pixel.png"></main>
<div class="sticky-ad">Buy now</div>
<div class="offer"><h2>Wait! 10% off</h2><p>Give us your address</p></div>
<div class="shade"></div>
<dialog open class="gift">A gift</dialog>
<div id="cookie-consent">We use cookies</div>
<script>document.getElementById('by-script').sheet.insertRule('.story { color: rgb(1, 2, 3); }');</script>
</body></html>`;

const css = `@charset "utf-8"; @import url("more.css");
@font-face { font-family: Pie; src: url(pie.eot); src: url(pie.woff2) format("woff2"), url(pie.ttf); }
@font-face { font-family: Unused; src: url(unused.woff2); }
/* url(comment.png) */
.top-bar { position: fixed; top: 0; left: 0; right: 0; height: 60px; background: #eee; z-index: 50; }
.recipe-card { border: 3px solid rgb(10, 120, 90); background: #fff url(paper.png); padding: 20px; }
.never { background: url(never.png); }
.sticky-ingredients { position: sticky; top: 0; }
.sticky-ad { position: sticky; bottom: 0; background: yellow; }
.offer { position: fixed; inset: 20% 30%; background: pink; z-index: 9000; }
.shade { position: fixed; inset: 0; background: rgba(0,0,0,.5); z-index: 8000; }
.reserved { min-height: 250px; } .modal-open body { overflow: hidden; height: 100vh; }
.jump-btn { background: rgb(200, 30, 60); color: #fff; padding: 10px; border-radius: 6px; }`;

/** Starts the site on one port and its picture server on another. Resolves with addresses and requests. */
async function startSite() {
  const asked = [];
  const listen = handler => new Promise(ok => { const s = http.createServer(handler); s.listen(0, '127.0.0.1', () => ok(s)); });
  const send = (res, type, body, status = 200) => { res.writeHead(status, { 'content-type': type }); res.end(body); };
  // No "access-control" headers, like most picture servers.
  const files = {
    '/hero.png': ['image/png', png(1000, 500, [190, 70, 40])], '/step.png': ['image/png', png(700, 350, [90, 140, 60])],
    '/medium.png': ['image/png', png(900, 450, [60, 90, 180])], '/huge.png': ['image/png', png(4000, 100, [0, 0, 0])],
    '/paper.png': ['image/png', png(8, 8, [250, 245, 225])], '/pixel.png': ['image/png', png(1, 1, [0, 0, 0])],
    '/site.css': ['text/css', css], '/more.css': ['text/css', 'h1 { color: rgb(120, 40, 10); }'], '/pie.woff2': ['font/woff2', 'x']
  };
  const cdn = await listen((req, res) => {
    asked.push(req.url);
    const f = files[req.url.split('?')[0]];
    f ? send(res, ...f) : send(res, 'text/html', 'not here', 404);
  });
  const cdnUrl = `http://localhost:${cdn.address().port}`;
  const site = await listen((req, res) => {
    asked.push(req.url);
    if (req.url === '/login') { res.setHeader('set-cookie', 'member=yes; Path=/; HttpOnly; SameSite=Lax'); return send(res, 'text/html', '<title>Welcome</title>'); }
    if (req.url === '/small.png') return send(res, 'image/png', png(300, 150, [60, 90, 180]));
    if (req.url === '/member/photo.png') return /member=yes/.test(req.headers.cookie || '') ? send(res, 'image/png', png(500, 250, [150, 60, 150])) : send(res, 'text/html', 'log in', 200);
    send(res, 'text/html; charset=utf-8', page(cdnUrl));
  });
  const url = `http://127.0.0.1:${site.address().port}`;
  return { url, cdnUrl, asked, stop: () => { for (const s of [cdn, site]) { s.closeAllConnections(); s.close(); } } };
}

module.exports = { startSite, png };
if (require.main === module) startSite().then(s => console.log(s.url));
