/**
 * KitchenKeeper: plays the video of a recipe that was saved from Instagram or YouTube, in the place of its picture.
 * No script can run in a saved page, so the player is a closed-off <webview> above it (rules in web-links.js).
 * It is only loaded after a click. Offline, the page just shows the picture.
 */

const PLAYER_SITE = 'https://github.com/marcel-gaida/five_sugar'; // YouTube wants to know who shows the video
const POST_WIDTH = 400, POST_HEAD = 54, POST_SHAPE = 1.25; // how Instagram draws a post, in pixels
const PLAYER_STYLE = `
    .kk-player { position: relative; display: block; margin: 20px auto 0; border-radius: 8px; overflow: hidden; cursor: default; }
    .kk-player img { display: block; width: auto !important; max-width: 100% !important; margin: 0 !important; border-radius: 8px; }
    .kk-player.still { width: fit-content; margin-left: 0; }
    .kk-player.empty { width: 100%; max-width: 480px; aspect-ratio: 16 / 9; background: #2b2b2b; }
    .kk-player.playing { background: #000; }
    .kk-player.playing > * { display: none !important; }
    .kk-play { position: absolute; left: 50%; top: 50%; width: 68px; height: 68px; margin: -34px 0 0 -34px; padding: 0; display: grid; place-items: center; border: 2px solid #fff; border-radius: 50%; background: #0f766e; color: #fff; cursor: pointer; }
    .kk-play:hover { background: #0b5d57; }
    .kk-play:focus-visible { outline: 3px solid #0f766e; outline-offset: 3px; }
    .kk-player-note { min-height: 24px; margin: 6px 0 20px !important; font: 14px/1.5 'Segoe UI', sans-serif; color: #555; text-align: left; }
    .kk-player-note button { padding: 0; border: 0; background: none; font: inherit; color: #0f766e; text-decoration: underline; cursor: pointer; }
    .kk-player-off .kk-play { display: none; }
    @media print { .kk-play, .kk-player-note { display: none; } }
`;
let player = null; // { doc, url, box, note, view } of the open page. view is there while the video plays.

/** The address for the player alone, without the website around it. */
function playerAddress(url) {
    const id = videoId(url);
    if (id) return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
    return KitchenLinks.postOf(url)?.url.replace('/tv/', '/p/') + 'embed/';
}

/** Called when a saved page has loaded. */
function preparePlayer(iframe) {
    const doc = iframe.contentDocument;
    const meta = (name) => doc.querySelector(`meta[name="${name}"]`)?.content;
    // Posts saved with version 1.26 don't say whether they have a video.
    const url = meta('kk-video') ?? (meta('kk-post') ? meta('recipe-source-url') : '');
    if (!url || !KitchenLinks.postOf(url)) return;

    const style = doc.createElement('style');
    style.textContent = PLAYER_STYLE;
    doc.head.append(style);
    const box = doc.createElement('div');
    const picture = doc.querySelector('[data-kk-video] img') || (meta('kk-post') && doc.querySelector('img[data-kk-main]'));
    box.className = `kk-player ${picture ? 'still' : 'empty'}`;
    if (picture) { picture.before(box); box.append(picture); } else doc.querySelector('h1 + p, h1')?.after(box);
    if (!box.isConnected) return;
    const play = doc.createElement('button');
    play.className = 'kk-play';
    play.title = 'Play the video';
    play.setAttribute('aria-label', 'Play the video');
    play.innerHTML = '<svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
    box.append(play);
    const note = doc.createElement('div');
    note.className = 'kk-player-note';
    box.after(note);
    player = { doc, url, box, note, view: null };
    play.addEventListener('click', () => { if (!noteMode) playVideo(); });
    doc.addEventListener('scroll', placeVideo, { passive: true });
    doc.defaultView.addEventListener('resize', placeVideo);
    showPlayerState();
}

function showPlayerState(problem = '') {
    if (!player) return;
    const { doc, box, note, view } = player;
    doc.documentElement.classList.toggle('kk-player-off', !navigator.onLine);
    box.classList.toggle('playing', !!view);
    box.classList.toggle('still', !view && !!box.querySelector('img'));
    note.textContent = view ? '' : problem || (navigator.onLine ? '' : 'You are offline. The video needs the internet.');
    if (!view) { box.style.width = box.style.height = ''; return; }
    const close = doc.createElement('button');
    close.textContent = 'Close video';
    close.addEventListener('click', () => { closeVideo(); });
    note.append(close);
}

function playVideo() {
    if (!player || player.view) return;
    if (!navigator.onLine) { showPlayerState(); return; }
    const mine = player;
    const view = mine.view = document.createElement('webview');
    view.setAttribute('partition', 'persist:web');
    view.setAttribute('allowpopups', ''); // so "Watch on YouTube" can be sent to the browser
    view.setAttribute('httpreferrer', PLAYER_SITE);
    view.addEventListener('dom-ready', () => {
        if (player !== mine || mine.view !== view || videoId(mine.url)) return;
        // Instagram: no second scroll bar, and the click on the picture already meant "play".
        window.kvAPI.askPage(view.getWebContentsId(), `(() => { document.documentElement.style.setProperty('overflow', 'hidden', 'important'); document.body.style.setProperty('overflow', 'hidden', 'important'); let n = 0; const t = setInterval(() => { const v = document.querySelector('video'); if (v) v.play().catch(() => {}); if (v || ++n > 20) clearInterval(t); }, 250); })()`, true).catch(() => {});
    });
    view.addEventListener('did-fail-load', (e) => {
        if (!e.isMainFrame || e.errorCode === -3 || player !== mine || mine.view !== view) return;
        closeVideo(navigator.onLine ? 'The video can\u2019t be played right now. Check your internet connection.' : '');
    });
    view.setAttribute('src', playerAddress(mine.url));
    document.getElementById('video-view').append(view);
    document.getElementById('video-view').classList.remove('hidden');
    showPlayerState();
    placeVideo();
}

/** Keeps the video on its place in the page while that scrolls, or changes its size. */
function placeVideo() {
    if (!player?.view) return;
    const { box, note, view } = player;
    const zoom = savedPageZoom();
    const space = note.getBoundingClientRect().width; // the line below is as wide as the text
    const isVideo = !!videoId(player.url);
    const width = Math.round(Math.min(space, isVideo ? 720 * pageGrowth : POST_WIDTH));
    const height = Math.round(isVideo ? width * 9 / 16 : POST_HEAD + width * POST_SHAPE);
    box.style.width = width / zoom + 'px';
    box.style.height = height / zoom + 'px';
    const frame = document.getElementById('html-view');
    const layer = document.getElementById('video-view');
    // The layer covers the page, but not its scroll bar. What is outside of it is cut off.
    Object.assign(layer.style, { left: frame.offsetLeft + 'px', top: frame.offsetTop + 'px', width: player.doc.documentElement.clientWidth + 'px', height: frame.offsetHeight + 'px' });
    const r = box.getBoundingClientRect();
    Object.assign(view.style, { width: r.width + 'px', height: r.height + 'px', transform: `translate(${Math.round(r.left)}px, ${Math.round(r.top)}px)` });
}

/** Removing the player also stops the video. The picture comes back. */
function closeVideo(problem = '') {
    document.getElementById('video-view').classList.add('hidden');
    if (!player?.view) return;
    player.view.remove();
    player.view = null;
    showPlayerState(problem);
}

/** Another recipe is opened, or none. */
function endPlayer() {
    closeVideo();
    player = null;
}

for (const name of ['online', 'offline']) window.addEventListener(name, () => { if (!player?.view) showPlayerState(); });
