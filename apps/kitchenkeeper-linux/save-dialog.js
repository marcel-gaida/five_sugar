/**
 * KitchenKeeper: the window that asks where a file is saved.
 * Linux does not add the ending to a name, and its window does not always ask before a file is replaced
 * (https://github.com/electron/electron/issues/56118), so KitchenKeeper does both.
 */
const fs = require('fs');

/** Adds the ending that belongs to this kind of file, such as ".pdf", when it was not typed. */
const withEnding = (file, ending) => (file.toLowerCase().endsWith(`.${ending}`) ? file : `${file}.${ending}`);

/** The chosen place, or null when nothing should be saved. */
async function askWhere(dialog, window, options, platform = process.platform) {
  let defaultPath = options.defaultPath;
  for (;;) {
    const { canceled, filePath } = await dialog.showSaveDialog(window, { ...options, defaultPath });
    if (canceled || !filePath) return null;
    if (platform !== 'linux') return filePath;
    const file = withEnding(filePath, options.filters[0].extensions[0]);
    if (!fs.existsSync(file)) return file;
    const { response } = await dialog.showMessageBox(window, {
      type: 'question', title: 'KitchenKeeper', message: 'Replace the file that is already there?', detail: file,
      buttons: ['Replace', 'Choose another name'], defaultId: 1, cancelId: 1
    });
    if (response === 0) return file;
    defaultPath = file;
  }
}

module.exports = { askWhere, withEnding };