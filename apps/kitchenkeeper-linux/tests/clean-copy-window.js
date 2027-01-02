// Runs inside Electron, started by clean-copy.test.js: saves the sample page and opens the copy as the app does.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const { startSite } = require('./sample-site.js');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
app.disableHardwareAcceleration();
app.setPath('userData', process.argv[2]);

app.whenReady().then(async () => {
    const site = await startSite();
    const win = new BrowserWindow({ show: false, width: 1200, height: 800, webPreferences: { webSecurity: false } });
    const run = code => win.webContents.executeJavaScript(`(async () => {${code}})()`);

    await win.loadURL(site.url + '/login');
    await win.loadURL(site.url + '/recipes/pie');
    await win.webContents.executeJavaScript(read('extension/get-file.js') + ';0');
    await win.webContents.executeJavaScript(read('extension/clean-page.js') + ';0');
    const saved = await run(`
        const before = document.documentElement.outerHTML;
        const copy = await KitchenKeeperClean.cleanPage({ getFile: (url, kind) => KitchenKeeperFile.get(url, kind, 'include').catch(() => null) });
        return { html: copy.html, missing: copy.missing, untouched: before === document.documentElement.outerHTML };`);

    await win.loadURL('about:blank');
    await run(`window.state = { viewer: { zoom: 0.75 } }; window.opened = []; window.renderNotes = () => {}; window.kvAPI = { openExternal: u => opened.push(u) };
        document.body.innerHTML = '<div id="source-banner" class="hidden"></div><iframe id="html-view" sandbox="allow-same-origin" style="width:900px;height:500px"></iframe>';`);
    await win.webContents.executeJavaScript(read('video-player.js') + ';0');
    await win.webContents.executeJavaScript(read('saved-page.js') + ';0');
    const open = html => run(`const frame = document.getElementById('html-view'); window.ran = 0;
        await new Promise(done => { frame.onload = done; frame.srcdoc = ${JSON.stringify(html)}; });
        prepareSavedPage(frame); await new Promise(r => setTimeout(r, 100));`);
    const click = id => run(`frameDoc().getElementById('${id}').click();`);
    await run(`window.frameDoc = () => document.getElementById('html-view').contentDocument;`);

    await open(saved.html);
    const jump = await run(`const doc = frameDoc(), view = doc.defaultView; view.scrollTo = o => { window.landed = o.top; };
        const card = doc.querySelector('.recipe-card').getBoundingClientRect().top + view.scrollY;
        doc.querySelector('.jump-btn').click(); return Math.abs(landed - card);`);
    const source = await run(`return readSource(${JSON.stringify(saved.html)});`);

    await open('<body onload="parent.ran=1"><script>parent.ran=1</script><img src="x" onerror="parent.ran=1">' +
        '<a id="js" href="javascript:parent.ran=1">a</a><a id="file" href="file:///C:/x.exe">b</a><a id="web" href="https://example.com/">c</a></body>');
    for (const id of ['js', 'file', 'web']) await click(id);
    const unsafe = await run('await new Promise(r => setTimeout(r, 200)); return { ran, opened };');

    // The same page in a narrow and a wide window, and one that can't get larger without being cut off.
    const fitted = (html, width) => run(`document.getElementById('html-view').style.width = '${width}px';`).then(() => open(html))
        .then(() => run('return { zoom: Number(frameDoc().body.style.zoom), over: frameDoc().documentElement.scrollWidth - frameDoc().documentElement.clientWidth };'));
    const fit = { narrow: await fitted('<p>Text</p>', 500), wide: await fitted('<p>Text</p>', 1600), fixed: await fitted('<body style="margin:0"><p style="width:1600px">Text</p>', 1600) };

    fs.writeFileSync(path.join(process.argv[2], 'result.json'), JSON.stringify({ ...saved, jump, source, unsafe, fit, site: site.url }));
    app.exit(0);
}).catch(e => { console.error(e); app.exit(1); });
