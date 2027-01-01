// Runs inside Electron, started by web-saver.test.js: saves pages from the sample site by their address.
const { app } = require('electron');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { startSite } = require('./sample-site.js');
const { WebSaver, noteFor } = require('../web-saver.js');

app.disableHardwareAcceleration();
app.setPath('userData', process.argv[2]);
app.on('window-all-closed', () => {});

app.whenReady().then(async () => {
    const site = await startSite();
    const pages = {
        '/moved': [200, 'text/html', `<script>location.href = ${JSON.stringify(site.url + '/recipes/pie')}</script>`],
        '/gone': [404, 'text/html', '<title>Oops</title>'],
        '/wall': [403, 'text/html', '<title>Just a moment...</title>'],
        '/login': [200, 'text/html', '<title>Log in</title><h1>Members</h1><input type="password">'],
        '/spy': [200, 'text/html', '<title>x</title><h2>Ingredients</h2><script>document.title = [typeof require, typeof kvAPI, typeof KitchenKeeperFile, typeof ipcRenderer].join()</script>'],
        '/name': [200, 'text/html', '<title>Best Soup - Site</title><script type="application/ld+json">{"@graph":[{"@type":["Recipe"],"name":"Grandma&#39;s  Soup"}]}</script>'],
        '/list': [200, 'text/html', '<title>x</title><meta property="og:site_name" content="My Site"><meta property="og:title" content="10 Soups - Easy | My Site"><script type="application/ld+json">[{"@type":"Recipe","name":"A"},{"@type":"Recipe","name":"B"}]</script>'],
        '/my-plain-cake': [200, 'text/html', '<p>Ingredients</p>'],
        '/book.pdf': [200, 'application/octet-stream', 'x']
    };
    const other = await new Promise(ok => {
        const s = http.createServer((req, res) => {
            const [status, type, body] = pages[req.url] || [404, 'text/plain', ''];
            res.writeHead(status, { 'content-type': type });
            res.end(body);
        });
        s.listen(0, '127.0.0.1', () => ok(s));
    });
    const at = p => `http://localhost:${other.address().port}${p}`;

    const saver = new WebSaver();
    const tryIt = work => work().then(r => r, e => ({ error: e.message }));
    const result = {
        pie: await tryIt(() => saver.copy(site.url + '/recipes/pie')),
        name: await tryIt(() => saver.copy(at('/name'))),
        list: await tryIt(() => saver.copy(at('/list'))),
        plain: await tryIt(() => saver.copy(at('/my-plain-cake'))),
        moved: await tryIt(() => saver.copy(at('/moved'))),
        spy: await tryIt(() => saver.copy(at('/spy')))
    };
    for (const name of ['gone', 'wall', 'login', 'book.pdf']) result[name] = await tryIt(() => saver.copy(at('/' + name)));
    result.nowhere = await tryIt(() => saver.copy('http://localhost:1/'));
    result.loginNote = noteFor(result.login);
    result.open = saver.windows.size;
    fs.writeFileSync(path.join(process.argv[2], 'result.json'), JSON.stringify(result));
    app.exit(0);
}).catch(e => { console.error(e); app.exit(1); });
