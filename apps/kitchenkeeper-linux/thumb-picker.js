/**
 * KitchenKeeper: choosing the thumbnail of the open recipe, from a part of the page or from a picture.
 * It is kept in state.metadata.customThumbnails[path], and is used instead of the automatic one.
 */
(() => {
    const el = (id) => document.getElementById(id);
    const layer = el('thumb-layer');
    const box = el('thumb-box');
    const MAX_SIDE = 400; // pixels
    const MIN_DRAG = 20;
    let start = null;
    let area = null; // The chosen part, measured in the window

    /** The visible part of the page or picture. A frame can't leave it. */
    function pageArea() {
        const page = ['pdf-canvas', 'image-view', 'html-view', 'link-view'].map(el).find(x => !x.classList.contains('hidden'));
        if (!page) return null;
        const p = page.getBoundingClientRect();
        const view = el('viewer-canvas-container').getBoundingClientRect();
        // Without the scroll bar of a saved web page
        const width = page.contentDocument?.documentElement?.clientWidth || p.width;
        return {
            left: Math.max(p.left, view.left), top: Math.max(p.top, view.top),
            right: Math.min(p.left + width, view.right), bottom: Math.min(p.bottom, view.bottom)
        };
    }

    function clearFrame() {
        start = area = null;
        box.classList.add('hidden');
        el('btn-thumb-use').classList.add('hidden');
    }

    function show(on) {
        clearFrame();
        if (on) { setNoteMode(false); showOriginal(); closeVideo(); }
        el('thumb-bar').classList.toggle('hidden', !on);
        layer.classList.toggle('hidden', !on);
        el('btn-set-thumbnail').classList.toggle('active', on);
        el('btn-set-thumbnail').setAttribute('aria-pressed', on);
        const path = state.viewer.activeFile?.path;
        el('btn-thumb-reset').classList.toggle('hidden', !state.metadata.customThumbnails?.[path]);
    }
    window.stopThumbPicker = () => show(false);

    /** Make it small, and keep its shape. */
    function shrink(picture) {
        const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(picture.width * scale));
        canvas.height = Math.max(1, Math.round(picture.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(picture, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/jpeg', 0.85);
    }

    async function save(path, picture) {
        const thumb = shrink(picture);
        state.metadata.customThumbnails[path] = thumb;
        if (state.settings.showThumbnails) showThumb(path, thumb);
        if (state.viewer.activeFile?.path === path) show(false);
        await saveMetadata();
    }

    async function usePart() {
        const path = state.viewer.activeFile?.path;
        if (!path || !area) return;
        const { left, top, right, bottom } = area;
        clearFrame();
        // The frame must be gone from the screen before the picture is taken.
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 50))));
        if (state.viewer.activeFile?.path !== path) return;
        try {
            const picture = new Image();
            picture.src = await window.kvAPI.captureArea({ x: left, y: top, width: right - left, height: bottom - top });
            await picture.decode();
            await save(path, picture);
        } catch (e) {
            console.error('The thumbnail could not be made:', e);
            alert('The thumbnail could not be made. Please try again.');
        }
    }

    async function usePicture(file) {
        const path = state.viewer.activeFile?.path;
        if (!path || !file) return;
        try {
            await save(path, await createImageBitmap(file));
        } catch (e) {
            alert('This picture can\u2019t be used. Please try a JPG, PNG or WebP picture.');
        }
    }

    async function useOriginal() {
        const path = state.viewer.activeFile?.path;
        if (!path) return;
        delete state.metadata.customThumbnails[path];
        show(false);
        await saveMetadata();
        // Some recipes have no picture of their own. They get the symbol back.
        if (state.settings.showThumbnails && !await generateAndCacheThumb(path)) renderGrid();
    }

    layer.addEventListener('pointerdown', (e) => {
        const page = pageArea();
        clearFrame();
        if (e.button !== 0 || !page) return;
        if (e.clientX < page.left || e.clientX > page.right || e.clientY < page.top || e.clientY > page.bottom) return;
        start = { x: e.clientX, y: e.clientY, page };
        layer.setPointerCapture(e.pointerId);
    });
    layer.addEventListener('pointermove', (e) => {
        if (!start) return;
        const x = Math.min(Math.max(e.clientX, start.page.left), start.page.right);
        const y = Math.min(Math.max(e.clientY, start.page.top), start.page.bottom);
        area = { left: Math.min(x, start.x), top: Math.min(y, start.y), right: Math.max(x, start.x), bottom: Math.max(y, start.y) };
        const origin = layer.getBoundingClientRect();
        Object.assign(box.style, {
            left: area.left - origin.left + 'px', top: area.top - origin.top + 'px',
            width: area.right - area.left + 'px', height: area.bottom - area.top + 'px'
        });
        box.classList.remove('hidden');
    });
    layer.addEventListener('pointerup', () => {
        start = null;
        // A click is not a choice.
        if (!area || area.right - area.left < MIN_DRAG || area.bottom - area.top < MIN_DRAG) clearFrame();
        else el('btn-thumb-use').classList.remove('hidden');
    });
    layer.addEventListener('pointercancel', clearFrame);
    // The page can still be scrolled. The frame would then be over another part.
    layer.addEventListener('wheel', (e) => {
        clearFrame();
        const page = el('html-view');
        if (!page.classList.contains('hidden')) page.contentWindow?.scrollBy(0, e.deltaY);
        el('viewer-canvas-container').scrollBy(0, e.deltaY);
    }, { passive: true });
    window.addEventListener('resize', clearFrame);

    el('btn-set-thumbnail').addEventListener('click', () => show(layer.classList.contains('hidden')));
    el('btn-thumb-cancel').addEventListener('click', () => show(false));
    el('btn-thumb-use').addEventListener('click', usePart);
    el('btn-thumb-reset').addEventListener('click', useOriginal);
    el('btn-thumb-picture').addEventListener('click', () => el('thumb-file').click());
    el('thumb-file').addEventListener('change', (e) => {
        usePicture(e.target.files[0]);
        e.target.value = '';
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !layer.classList.contains('hidden')) show(false);
    });
})();
