/**
 * Yarny: notices patterns that were renamed or moved outside Yarny, and offers to reconnect their details.
 * state.metadata.fileInfo[path] = [size, modified] is remembered while a file is there, so a renamed file can be recognized.
 * The matching has no other needs, so it can be tested alone.
 */
(function (root) {
    const parts = (p) => p.toLowerCase().split(/[\\/]+/).filter(Boolean);
    const nameOf = (p) => p.split(/[\\/]/).pop();

    /** How many folders at the end of two paths are the same, without the file names. */
    function sharedFolders(a, b) {
        const x = parts(a).slice(0, -1).reverse(), y = parts(b).slice(0, -1).reverse();
        let n = 0;
        while (n < x.length && n < y.length && x[n] === y[n]) n++;
        return n;
    }

    /**
     * missing: [{ path, info: [size, modified] }], files: [{ path, size, modified }] that have no details of their own.
     * Returns { matches: [{ from, to, why }], unsure: [path], lost: [path] }. A file is never given to two patterns.
     */
    function matchMoved(missing, files) {
        const index = (key) => files.reduce((map, f) => {
            const k = key(f);
            if (k) map.set(k, [...(map.get(k) || []), f]);
            return map;
        }, new Map());
        const stamp = (size, modified) => (size && modified ? `${size}|${Math.round(modified / 2000)}` : '');
        const byName = index(f => nameOf(f.path).toLowerCase());
        const byStamp = index(f => stamp(f.size, f.modified));

        const found = missing.map(({ path, info }) => {
            const named = byName.get(nameOf(path).toLowerCase()) || [];
            const same = info ? byStamp.get(stamp(...info)) || [] : [];
            const both = named.filter(f => same.includes(f));
            const [list, strength] = both.length ? [both, 3] : same.length ? [same, 2] : [named, 1];
            const ranked = list.map(f => ({ f, folders: sharedFolders(path, f.path) })).sort((a, b) => b.folders - a.folders);
            // An identical copy next to the old place: it was renamed, or this is the copy. That can't be known.
            const twin = both.length && same.some(f => !both.includes(f) && sharedFolders(path, f.path) > ranked[0].folders);
            const clear = !twin && ranked.length === 1 || (!twin && ranked.length > 1 && ranked[0].folders > ranked[1].folders);
            return { path, to: clear ? ranked[0].f.path : null, strength, folders: ranked[0]?.folders || 0, any: ranked.length > 0 };
        });

        const matches = [], unsure = [], lost = [];
        for (const item of found) {
            const rivals = found.filter(o => o !== item && o.to && o.to === item.to);
            const best = item.to && rivals.every(o => item.strength > o.strength || (item.strength === o.strength && item.folders > o.folders));
            if (best) {
                const renamed = nameOf(item.path).toLowerCase() !== nameOf(item.to).toLowerCase();
                const moved = parts(item.path).slice(0, -1).join('/') !== parts(item.to).slice(0, -1).join('/');
                matches.push({ from: item.path, to: item.to, why: renamed && moved ? 'both' : renamed ? 'renamed' : 'moved' });
            } else (item.any ? unsure : lost).push(item.path);
        }
        return { matches, unsure, lost };
    }

    /** The folder change behind most of the moves, such as C:\Old to D:\New. Used for hidden folders. */
    function movedFolder(matches) {
        const count = new Map();
        for (const { from, to } of matches) {
            const a = from.split(/[\\/]/), b = to.split(/[\\/]/);
            while (a.length && b.length && a[a.length - 1].toLowerCase() === b[b.length - 1].toLowerCase()) { a.pop(); b.pop(); }
            const key = JSON.stringify([a.join('\\'), b.join('\\')]);
            count.set(key, (count.get(key) || 0) + 1);
        }
        const best = [...count].sort((x, y) => y[1] - x[1])[0];
        return best ? JSON.parse(best[0]) : null;
    }

    if (typeof module !== 'undefined' && module.exports) { module.exports = { matchMoved, movedFolder }; return; }

    // ---- In the app --------------------------------------------------------

    let offer = null;       // what can be reconnected right now
    let postponed = false;  // "Not now" lasts until Yarny starts again
    let checkNumber = 0;

    /** Details you made yourself. The last page you looked at alone is not worth asking about. */
    function hasDetails(path) {
        const m = state.metadata;
        return !!(m.tags[path]?.length || m.ratings[path] || m.bookmarks[path]?.length || m.rowCounts[path] ||
            m.customThumbnails[path] || m.projects[path] || m.pageNotes[path]?.length || m.contents[path]?.own?.length ||
            m.counters[path]?.items?.some(c => c.count || c.reminders?.length || c.repeat) || Object.keys(m.progress[path]?.marker?.pages || {}).length || m.progress[path]?.lines);
    }
    const pathsWithDetails = () => [...new Set(PATH_MAPS.filter(k => k !== 'fileInfo').flatMap(k => Object.keys(state.metadata[k])))].filter(hasDetails);

    /** Remember size and date of patterns with details. Without `save`, the next save includes it. */
    function rememberFiles(save) {
        const info = state.metadata.fileInfo;
        let changed = false;
        for (const f of state.files) {
            if (!f.size || !f.modified || !hasDetails(f.path)) continue;
            const known = info[f.path];
            if (known && known[0] === f.size && known[1] === f.modified) continue;
            info[f.path] = [f.size, f.modified];
            changed = true;
        }
        if (changed && save) saveMetadata();
        return changed;
    }

    /** After a scan: look for details whose file is gone. */
    async function checkMoved() {
        const number = ++checkNumber;
        offer = null;
        showOffer();
        const files = state.files;
        const here = new Set(files.map(f => f.path));
        const away = pathsWithDetails().filter(p => !here.has(p));
        const gone = files.length && away.length ? await window.yarnyAPI.missingFiles(away) : [];
        if (number !== checkNumber || files !== state.files) return; // a newer scan is on its way
        // Only capital letters changed: Windows says it is the same file, so there is nothing to ask.
        const lower = new Map(files.map(f => [f.path.toLowerCase(), f.path]));
        const recased = away.filter(p => lower.has(p.toLowerCase()) && !hasDetails(lower.get(p.toLowerCase())));
        for (const p of recased) await movePatternData(p, lower.get(p.toLowerCase()));
        if (recased.length) { await saveMetadata(); renderApp(); }
        rememberFiles(true);
        if (!gone.length) return;
        offer = matchMoved(gone.map(path => ({ path, info: state.metadata.fileInfo[path] })), files.filter(f => !hasDetails(f.path)));
        showOffer();
    }

    const el = (id) => document.getElementById(id);
    const them = (n) => (n === 1 ? '1 pattern was' : `${n} patterns were`);

    function showOffer() {
        const n = offer?.matches.length || 0;
        el('reconnect-note').classList.toggle('hidden', !n || postponed);
        el('reconnect-text').textContent = n ? `${them(n)} renamed or moved outside Yarny. Reconnect to keep the tags, notes and progress.` : '';
    }

    const folderText = (p) => {
        const dir = p.split(/[\\/]/).slice(0, -1).join('\\');
        const library = state.directoryHandle.name;
        return dir === library ? 'main folder' : dir.startsWith(library + '\\') ? dir.slice(library.length + 1) : dir;
    };

    function openReview() {
        const list = el('reconnect-list');
        list.innerHTML = '';
        offer.matches.forEach((m, i) => {
            const row = document.createElement('label');
            row.className = 'reconnect-row';
            const change = [
                m.why !== 'moved' ? `Was "${nameOf(m.from)}"` : '',
                m.why !== 'renamed' ? `Moved from ${folderText(m.from)} to ${folderText(m.to)}` : ''
            ].filter(Boolean).join('. ');
            row.innerHTML = `<input type="checkbox" checked data-i="${i}"><span><strong>${escapeHtml(nameOf(m.to))}</strong><small>${escapeHtml(change)}</small></span>`;
            list.appendChild(row);
        });
        const rest = offer.unsure.length + offer.lost.length;
        el('reconnect-info').textContent = 'Uncheck a pattern if the match is wrong. Yarny saves a backup first.' +
            (rest ? ` For ${rest} more, no clear match was found. Their details stay saved.` : '');
        updateReview();
        el('modal-reconnect').classList.remove('hidden');
        el('btn-reconnect-apply').focus();
    }
    const chosen = () => [...document.querySelectorAll('#reconnect-list input:checked')].map(c => offer.matches[c.dataset.i]);
    function updateReview() {
        const n = chosen().length;
        el('btn-reconnect-apply').disabled = !n;
        el('btn-reconnect-apply').textContent = n ? `Reconnect ${n}` : 'Reconnect';
    }
    const closeReview = () => el('modal-reconnect').classList.add('hidden');

    async function reconnect() {
        const matches = chosen();
        const button = el('btn-reconnect-apply');
        if (button.disabled || !matches.length) return;
        button.disabled = true;
        const backup = await window.yarnyAPI.safetyBackup('reconnect');
        if (!backup.success) {
            el('reconnect-info').textContent = `Nothing was changed, because the backup could not be saved: ${backup.error}`;
            button.disabled = false;
            return;
        }
        if (state.viewer.activeFile) closeViewer();
        for (const m of matches) {
            if (!hasDetails(m.to)) await movePatternData(m.from, m.to); // never replaces details added meanwhile
        }
        const move = movedFolder(matches);
        const folders = new Set(state.folders.map(f => f.path));
        if (move) state.metadata.hiddenFolders = (state.metadata.hiddenFolders || []).map(dir => {
            if (folders.has(dir) || (dir !== move[0] && !dir.startsWith(move[0] + '\\'))) return dir;
            const now = move[1] + dir.slice(move[0].length);
            return folders.has(now) ? now : dir;
        });
        await saveMetadata();
        closeReview();
        renderApp();
        await checkMoved();
    }

    // ---- Files Yarny can't open --------------------------------------------

    function showSkipped() {
        const n = state.skipped.length;
        el('btn-skipped').classList.toggle('hidden', !n);
        el('btn-skipped').textContent = n === 1 ? '1 file is not shown' : `${n} files are not shown`;
    }

    function openSkipped() {
        const list = el('skipped-list');
        list.innerHTML = '';
        [...state.skipped].sort((a, b) => a.name.localeCompare(b.name)).forEach(f => {
            const row = document.createElement('button');
            row.className = 'skipped-row';
            row.title = 'Show in File Explorer';
            row.innerHTML = `<strong>${escapeHtml(f.name)}</strong><small>${escapeHtml(folderText(f.path))}</small>`;
            row.onclick = () => window.yarnyAPI.showInFolder(f.path);
            list.appendChild(row);
        });
        el('modal-skipped').classList.remove('hidden');
        el('btn-skipped-close').focus();
    }

    document.addEventListener('DOMContentLoaded', () => {
        const on = (id, type, fn) => el(id).addEventListener(type, fn);
        const closeSkipped = () => el('modal-skipped').classList.add('hidden');
        on('btn-reconnect-review', 'click', openReview);
        on('btn-reconnect-later', 'click', () => { postponed = true; showOffer(); });
        on('btn-reconnect-cancel', 'click', closeReview);
        on('btn-reconnect-apply', 'click', reconnect);
        on('reconnect-list', 'change', updateReview);
        on('modal-reconnect', 'keydown', (e) => { if (e.key === 'Escape') closeReview(); });
        on('btn-skipped', 'click', openSkipped);
        on('btn-skipped-close', 'click', closeSkipped);
        on('modal-skipped', 'keydown', (e) => { if (e.key === 'Escape') closeSkipped(); });
        window.addEventListener('beforeunload', () => rememberFiles(true)); // also patterns that got their first tag today
    });

    root.checkMoved = checkMoved;
    root.showSkipped = showSkipped;
})(typeof self !== 'undefined' ? self : this);
