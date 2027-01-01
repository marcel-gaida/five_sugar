/**
 * KitchenKeeper: runs beside a page that is being saved. The page can't see or use anything in here.
 */
const { ipcRenderer } = require('electron');

const own = globalThis.fetch.bind(globalThis);

// The cleaning code reads files with fetch. The app reads them, because a page may not read other addresses.
globalThis.fetch = async (url, options) => {
  if (/^blob:/i.test(url)) return own(url, options);
  const file = await ipcRenderer.invoke('web-saver-file', String(url));
  if (!file) throw new Error('This file could not be read.');
  const empty = [204, 205, 304].includes(file.status);
  return new Response(empty ? null : file.bytes, { status: file.status, headers: { 'content-type': file.type } });
};
