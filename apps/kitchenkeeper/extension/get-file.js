/**
 * KitchenKeeper: reads one picture, style or font, and returns it as text that fits into the saved page.
 */
(() => {
    const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', svg: 'image/svg+xml', ico: 'image/x-icon', woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf' };
    const LIMIT = 30 * 1024 * 1024;

    function asData(blob) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
        });
    }

    /** Camera originals of 10 MB and more make a recipe slow to open. 1600 pixels is enough for any screen here. */
    async function smaller(blob) {
        if (blob.size < 500 * 1024 || !/^image\/(jpeg|png|webp|avif)$/.test(blob.type)) return blob;
        try {
            const picture = await createImageBitmap(blob);
            const scale = Math.min(1, 1600 / picture.width);
            const canvas = new OffscreenCanvas(Math.round(picture.width * scale), Math.round(picture.height * scale));
            const context = canvas.getContext('2d');
            context.imageSmoothingQuality = 'high';
            context.drawImage(picture, 0, 0, canvas.width, canvas.height);
            picture.close();
            const result = await canvas.convertToBlob({ type: 'image/webp', quality: 0.88 });
            return result.size < blob.size ? result : blob;
        } catch (e) { return blob; }
    }

    async function get(url, kind, credentials) {
        if (!/^(https?|blob):/i.test(url)) return null;
        const res = await fetch(url, { credentials, signal: AbortSignal.timeout(20000) });
        if (!res.ok) return null;
        const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        if (kind === 'style') return /html/.test(type) ? null : { text: await res.text() };

        const blob = await res.blob();
        if (!blob.size || blob.size > LIMIT) return null;
        let real = type;
        if (!/^(image|font)\//.test(type)) {
            // An error page instead of a picture is no picture.
            if (/^text\/|json|xml/.test(type)) return null;
            const ext = url.split(/[?#]/)[0].split('.').pop().toLowerCase();
            real = TYPES[ext] || (kind === 'font' ? 'font/woff2' : '');
            if (!real) return null;
        }
        return { data: await asData(await smaller(new Blob([blob], { type: real }))) };
    }

    globalThis.KitchenKeeperFile = { get };
})();
