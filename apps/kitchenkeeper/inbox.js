/**
 * KitchenKeeper: brings in the recipes that the Firefox extension saved.
 * Firefox can write only into the download folder, so they wait there until the app moves them.
 */

const fs = require('fs').promises;
const path = require('path');
const { COPYFILE_EXCL } = require('fs').constants;

/** Only complete pages of the extension are moved. Anything else in the folder is left alone. */
async function isSavedRecipe(file) {
  const page = await fs.readFile(file, 'utf8');
  return page.slice(0, 20000).includes('<meta name="kk-clean"') && page.trimEnd().endsWith('</html>');
}

/** Copy under a free name. A recipe that is already there is never replaced. */
async function copyInto(folder, file) {
  const { name, ext } = path.parse(file);
  for (let i = 1; ; i++) {
    const target = path.join(folder, i === 1 ? name + ext : `${name} (${i})${ext}`);
    try {
      await fs.copyFile(file, target, COPYFILE_EXCL);
      return target;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
  }
}

/** "Online" or "Online Recipes" in the recipe folder. It is made when there is none. The other browsers do the same, see extension/db.js. */
async function onlineFolder(folder) {
  const found = (await fs.readdir(folder, { withFileTypes: true }))
    .filter(f => f.isDirectory() && /^online( recipes)?$/i.test(f.name)).map(f => f.name).sort((a, b) => a.length - b.length)[0];
  const target = path.join(folder, found || 'Online Recipes');
  if (!found) await fs.mkdir(target);
  return target;
}

/** Returns the new paths. What can't be moved waits for the next time. */
async function moveAll(inbox, folder) {
  let names;
  try { names = await fs.readdir(inbox); } catch (e) { return []; } // nothing was saved with Firefox
  const moved = [];
  for (const name of names) {
    if (!/\.html$/i.test(name) || names.includes(`${name}.part`)) continue;
    const file = path.join(inbox, name);
    try {
      if (!await isSavedRecipe(file)) continue;
      const target = await copyInto(await onlineFolder(folder), file);
      try {
        await fs.unlink(file);
      } catch (e) {
        await fs.unlink(target); // or it would be copied again every time
        throw e;
      }
      moved.push(target);
    } catch (e) {
      console.error('Could not bring in a recipe from Firefox:', name, e.message);
    }
  }
  return moved;
}

/** One at a time, so no recipe is copied twice. */
let running = Promise.resolve();
function collect(inbox, folder) {
  running = running.then(() => moveAll(inbox, folder));
  return running;
}

module.exports = { collect };
