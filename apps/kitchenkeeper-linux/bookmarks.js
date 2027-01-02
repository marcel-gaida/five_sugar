/**
 * KitchenKeeper: bookmarks in a recipe and in the sidebar.
 */

async function saveBookmark() {
    const label = document.getElementById('bookmark-label-input').value.trim();
    if (!label || !state.viewer.activeFile) return;

    const path = state.viewer.activeFile.path;
    const type = state.viewer.activeFile.type;

    let posData = {};
    let posDesc = "";

    if (type === 'pdf') {
        posData = { page: state.viewer.pageNum };
        posDesc = `Pg ${state.viewer.pageNum}`;
    } else if (type === 'link') {
        posData = await readLinkPlace() || linkProgress(state.metadata.progress[path]);
        posDesc = linkPlaceText(posData);
        if (state.viewer.activeFile?.path !== path) return;
    } else {
        const { y } = readScroll();
        posData = { y };
        posDesc = `${Math.round(y * 100)}%`;
    }

    if (!state.metadata.bookmarks[path]) state.metadata.bookmarks[path] = [];
    state.metadata.bookmarks[path].push({ label, posData, posDesc });

    saveMetadata();
    renderBookmarks();
    updateCardMeta(path);
    renderSidebarBookmarks();

    document.getElementById('bookmark-label-input').value = "";
    document.getElementById('add-bookmark-form').classList.add('hidden');
}

window.deleteBookmark = function(idx) {
    const path = state.viewer.activeFile.path;
    state.metadata.bookmarks[path].splice(idx, 1);
    saveMetadata();
    renderBookmarks();
    updateCardMeta(path);
    renderSidebarBookmarks();
}

window.jumpToBookmark = function(idx) {
    const path = state.viewer.activeFile.path;
    const b = state.metadata.bookmarks[path][idx];
    if(state.viewer.activeFile.type === 'pdf') {
        goToPage(b.posData.page);
    } else if (isLink(state.viewer.activeFile)) {
        goToLinkPlace(b.posData);
    } else {
        // Bookmarks from before version 1.8.0 hold pixels.
        if (b.posData.y !== undefined) setScroll({ y: b.posData.y });
        else viewerScroller()?.scrollTo({ top: b.posData.scroll });
    }
    showOriginal();
}

function renderBookmarks() {
    const list = document.getElementById('viewer-bookmarks-list');
    if (!list) return;

    list.innerHTML = '';
    const file = state.viewer.activeFile;
    if (!file) return;

    const bmarks = state.metadata.bookmarks[file.path] || [];
    bmarks.forEach((b, idx) => {
        const item = document.createElement('div');
        item.className = 'bookmark-item';
        const isAnn = !!b.isAnnotation;
        const typeClass = isAnn ? 'annotation' : 'normal';
        item.innerHTML = `
            <svg class="bookmark-icon ${typeClass}" viewBox="0 0 24 24" width="14" height="14" fill="currentColor" style="display:inline-block; vertical-align:middle; margin-right:4px;"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>
            <span class="bookmark-label" title="${escapeHtml(b.label)}">${escapeHtml(b.label)}</span>
            <span class="bookmark-page ${typeClass}">${escapeHtml(b.posDesc)}</span>
            <button class="btn-icon btn-del-bookmark" title="Delete Bookmark"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button>
        `;
        item.querySelector('.bookmark-label').onclick = () => jumpToBookmark(idx);
        item.querySelector('.btn-del-bookmark').onclick = () => deleteBookmark(idx);
        list.appendChild(item);
    });
}

function renderSidebarBookmarks() {
    const list = document.getElementById('sidebar-bookmarks-list');
    if (!list) return;

    list.innerHTML = '';
    const bookmarks = state.metadata.bookmarks;

    // Group by file path
    for (const [path, items] of Object.entries(bookmarks)) {
        if (!items || items.length === 0) continue;

        const fileObj = state.files.find(f => f.path === path);
        if (!fileObj) continue;

        const groupDiv = document.createElement('div');
        groupDiv.className = 'bookmark-file-group';

        const titleDiv = document.createElement('div');
        titleDiv.className = 'bookmark-file-title';
        titleDiv.title = fileObj.name.replace(/_/g, ' ');
        titleDiv.textContent = shownName(fileObj);
        titleDiv.onclick = () => openViewer(fileObj);
        groupDiv.appendChild(titleDiv);

        items.forEach((b, idx) => {
            const itemDiv = document.createElement('div');
            itemDiv.className = 'sidebar-bookmark-item';
            const isAnn = !!b.isAnnotation;
            const typeClass = isAnn ? 'annotation' : 'normal';
            const iconClass = isAnn ? 'bookmark-icon--annotated' : 'bookmark-icon--plain';
            itemDiv.innerHTML = `
                <span class="sidebar-bookmark-icon ${iconClass}">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
                  </svg>
                </span>
                <span class="sidebar-bookmark-label" title="${escapeHtml(b.label)}">${escapeHtml(b.label)}</span>
                <span class="sidebar-bookmark-page ${typeClass}">${escapeHtml(b.posDesc)}</span>
            `;
            itemDiv.onclick = async () => {
                await openViewer(fileObj, b.posData.page || 1);
                setTimeout(() => jumpToBookmark(idx), 300);
            };
            groupDiv.appendChild(itemDiv);
        });

        list.appendChild(groupDiv);
    }

    if (list.innerHTML === '') {
        list.innerHTML = '<div style="padding: 16px; text-align: center; color: var(--color-text-muted); font-size: 12px;">No bookmarks yet</div>';
    }
}
