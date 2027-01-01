const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const L = require('../link-url.js');
const W = require('../web-links.js');

test('only web addresses are accepted', () => {
  assert.equal(L.cleanUrl(' https://a.com/x '), 'https://a.com/x');
  assert.equal(L.cleanUrl('example.com/recipes'), 'https://example.com/recipes');
  assert.equal(L.cleanUrl('Look: https://youtu.be/dQw4w9WgXcQ?si=1 nice'), 'https://youtu.be/dQw4w9WgXcQ?si=1');
  for (const bad of ['', 'hello', 'file:///C:/x', 'javascript:alert(1)', 'C:\\a.pdf', 'steam://run/1', 'my cat.pdf is here']) assert.equal(L.cleanUrl(bad), '', bad);
  assert.equal(L.cleanUrl('https://me:pw@a.com/'), 'https://a.com/');
});

test('every way to write a YouTube address is the same video', () => {
  const id = 'dQw4w9WgXcQ';
  for (const u of [`https://www.youtube.com/watch?v=${id}&t=9s`, `https://youtu.be/${id}?si=abc`, `https://m.youtube.com/watch?list=1&v=${id}`,
    `https://www.youtube.com/shorts/${id}`, `https://www.youtube.com/live/${id}?feature=share`]) assert.equal(L.linkKey(u), 'youtube:' + id, u);
  assert.equal(L.videoId('https://www.youtube.com/@someone'), '');
  assert.equal(L.videoId('https://notyoutube.com/watch?v=' + id), '');
});

test('the same blog page is recognized', () => {
  assert.equal(L.linkKey('http://www.a.com/bee/?utm_source=x#top'), L.linkKey('https://a.com/bee'));
  assert.notEqual(L.linkKey('https://a.com/?p=1'), L.linkKey('https://a.com/?p=2'));
});

test('times', () => {
  assert.equal(L.timeText(755.9), '12:35');
  assert.equal(L.timeText(3725), '1:02:05');
  assert.equal(L.timeText(86399), '23:59:59');
  assert.equal(L.timeText(11531188.4), '133:11:06:28');
  assert.equal(L.atTime('https://youtu.be/dQw4w9WgXcQ', 90.4), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90s');
  assert.equal(L.atTime('https://a.com/x', 90), 'https://a.com/x');
});

test('titles become file names', () => {
  assert.equal(L.fileTitle('Bee: "Tiny" 1/2 | Free?'), "Bee - 'Tiny' 1-2 - Free");
  assert.equal(L.fileTitle('con'), 'Link con');
  assert.equal(L.fileTitle('end... '), 'end');
  assert.equal([...L.fileTitle('🧶'.repeat(200))].length, 120);
  assert.equal(L.titleFromUrl('https://a.com/2024/free-bee-pattern.html'), 'Free bee pattern');
  assert.equal(L.titleFromUrl('https://www.a.com/123/'), 'a.com');
});

test('link files', async () => {
  assert.equal(W.readLinkText(Buffer.from('[{000214A0}]\r\nProp3=19,11\r\n[InternetShortcut]\r\nIDList=\r\nURL=https://a.com/x\r\nIconIndex=0\r\n')), 'https://a.com/x');
  assert.equal(W.readLinkText(Buffer.from('\ufeff[InternetShortcut]\nURL=https://a.com/\n', 'utf16le')), 'https://a.com/');
  assert.equal(W.readLinkText(Buffer.from('[InternetShortcut]\nURL=file:///C:/Windows/notepad.exe\n')), '');
  assert.equal(W.readLinkText(Buffer.from('nothing')), '');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-links-'));
  const a = await W.addLink(dir, 'Bee: free', 'https://a.com/ü');
  const b = await W.addLink(dir, 'Bee: free', 'https://a.com/2');
  assert.equal(path.basename(a.path), 'Bee - free.url');
  assert.equal(path.basename(b.path), 'Bee - free (2).url');
  assert.equal(await W.readLinkFile(a.path), 'https://a.com/%C3%BC');
  assert.equal((await W.addLink(dir, 'x', 'javascript:1')).success, false);
  assert.equal((await W.addLink(path.join(dir, 'Online Patterns'), 'x', 'https://a.com')).path, path.join(dir, 'Online Patterns', 'x.url')); // made with the first link
  assert.equal((await W.addLink(path.join(dir, 'gone', 'deeper'), 'x', 'https://a.com')).success, false);
});

test('page titles', async () => {
  assert.equal(W.titleInPage('<title>Shop</title><meta content="Bee &amp; Tom&#39;s" property="og:title">'), "Bee & Tom's");
  assert.equal(W.titleInPage('<head><title>\n Free  pattern </title>'), 'Free pattern');
  const page = (status, type, body) => async () => new Response(body, { status, headers: { 'content-type': type } });
  assert.deepEqual(await W.linkTitle('https://a.com/my-bee', page(200, 'text/html', '<title>Bee</title>')), { title: 'Bee', found: true });
  assert.deepEqual(await W.linkTitle('https://a.com/my-bee', page(403, 'text/html', '<title>Just a moment</title>')), { title: 'My bee', found: false });
  assert.deepEqual(await W.linkTitle('https://a.com/my-bee', async () => { throw new Error('offline'); }), { title: 'My bee', found: false });
  assert.deepEqual(await W.linkTitle('https://youtu.be/dQw4w9WgXcQ', async (u) => {
    assert.match(u, /^https:\/\/www\.youtube\.com\/oembed\?/);
    return new Response('{"title":"Magic ring: slow"}');
  }), { title: 'Magic ring - slow', found: true });
});

test('a download stops at its limit, also when the website does not say how large it is', async () => {
  let sent = 0;
  const endless = new ReadableStream({ pull(c) { sent += 1000; c.enqueue(new Uint8Array(1000)); } });
  assert.equal(await W.readUpTo(new Response(endless), 5000), null);
  assert.ok(sent < 20000);
  assert.equal(await W.readUpTo(new Response('x', { headers: { 'content-length': '9999' } }), 5000), null);
  assert.equal(String(await W.readUpTo(new Response('soup'), 4)), 'soup');
  assert.equal((await W.readUpTo(new Response(null), 4)).length, 0);
});
