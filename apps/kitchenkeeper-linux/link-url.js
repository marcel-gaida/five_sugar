/**
 * KitchenKeeper: what a web address means (is it a video, which site, are two links the same page).
 * Used by the app window and by the main process, so it needs nothing else and can be tested alone.
 */
(function (root) {
    /** A complete http or https address, or '' when the text is not one. "example.com/x" counts too. */
    function cleanUrl(text) {
        let t = String(text || '').trim();
        const inside = t.match(/https?:\/\/[^\s<>"]+/i); // text copied together with its link
        if (inside) t = inside[0];
        else if (/^[\w-]+(\.[\w-]+)+(:\d+)?([/?#]\S*)?$/.test(t)) t = 'https://' + t;
        try {
            const url = new URL(t);
            if (!/^https?:$/.test(url.protocol) || !url.hostname) return '';
            url.username = url.password = '';
            return url.href;
        } catch (e) { return ''; }
    }

    const parse = (url) => { try { return new URL(url); } catch (e) { return null; } };
    const hostOf = (url) => (parse(url)?.hostname || '').toLowerCase().replace(/^(www|m|music)\./, '');
    const isYouTube = (url) => ['youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(hostOf(url));

    /** The id of a YouTube video, or '' for every other page. */
    function videoId(url) {
        if (!isYouTube(url)) return '';
        const u = parse(url);
        const id = hostOf(url) === 'youtu.be' ? u.pathname.split('/')[1]
            : u.pathname === '/watch' ? u.searchParams.get('v')
            : (u.pathname.match(/^\/(?:shorts|live|embed|v)\/([^/]+)/) || [])[1];
        return /^[\w-]{6,20}$/.test(id || '') ? id : '';
    }

    /** The same for every way to write the address of one page. */
    function linkKey(url) {
        const id = videoId(url);
        if (id) return 'youtube:' + id;
        const u = parse(url);
        if (!u) return '';
        const query = new URLSearchParams(u.search);
        [...query.keys()].forEach(k => { if (/^(utm_.+|fbclid|gclid|igshid|mc_cid|mc_eid|si)$/i.test(k)) query.delete(k); });
        query.sort();
        return hostOf(url) + u.pathname.replace(/\/+$/, '') + (query.size ? '?' + query : '');
    }

    const siteName = (url) => (isYouTube(url) ? 'YouTube' : hostOf(url));

    /** { site, url } of a post that has its recipe in the description: an Instagram post or a YouTube video. null for every other page. */
    function postOf(url) {
        if (videoId(url)) return { site: 'YouTube', url: `https://www.youtube.com/watch?v=${videoId(url)}` };
        const post = hostOf(url) === 'instagram.com' && parse(url).pathname.match(/^\/(?:[\w.]+\/)?(p|reels?|tv)\/([\w-]{5,})/);
        return post ? { site: 'Instagram', url: `https://www.instagram.com/${post[1]}/${post[2]}/` } : null;
    }

    /** Start a YouTube video at this second. Other addresses stay as they are. */
    function atTime(url, seconds) {
        const id = videoId(url);
        if (!id || !(seconds >= 1)) return url;
        const u = new URL('https://www.youtube.com/watch');
        u.searchParams.set('v', id);
        const list = parse(url).searchParams.get('list');
        if (list) u.searchParams.set('list', list);
        u.searchParams.set('t', Math.floor(seconds) + 's');
        return u.href;
    }

    /** 755 is 12:35, and 3725 is 1:02:05. A live stream can run for days: 1:02:03:04, as YouTube shows it. */
    function timeText(seconds) {
        const s = Math.max(0, Math.floor(seconds || 0));
        const two = (n) => String(n).padStart(2, '0');
        const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
        if (h >= 24) return `${Math.floor(h / 24)}:${two(h % 24)}:${two(m)}:${two(s % 60)}`;
        return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
    }

    /** A page title as a file name Windows accepts. */
    function fileTitle(title, max = 120) {
        let name = String(title || '').replace(/[\x00-\x1f]+/g, ' ').replace(/\s*:\s+/g, ' - ').replace(/"/g, "'")
            .replace(/[/\\|]+/g, '-').replace(/[<>:?*]+/g, '').replace(/\s+/g, ' ').trim();
        name = [...name].slice(0, max).join('').replace(/[. ]+$/, '');
        if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name)) name = 'Link ' + name;
        return name;
    }

    /** A name for a page that does not tell its title: the last part of its address. */
    function titleFromUrl(url) {
        const u = parse(url);
        if (!u) return '';
        if (videoId(url)) return 'YouTube video';
        let part = u.pathname.split('/').filter(Boolean).pop() || '';
        try { part = decodeURIComponent(part); } catch (e) { /* keep it as it is */ }
        part = part.replace(/\.\w{2,5}$/, '').replace(/[-_+]+/g, ' ').trim();
        return /[a-z]{3}/i.test(part) ? part[0].toUpperCase() + part.slice(1) : siteName(url);
    }

    const api = { cleanUrl, isYouTube, videoId, postOf, linkKey, siteName, atTime, timeText, fileTitle, titleFromUrl };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.KitchenLinks = api;
})(typeof self !== 'undefined' ? self : this);
