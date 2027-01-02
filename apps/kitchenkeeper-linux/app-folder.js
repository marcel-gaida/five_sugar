/**
 * KitchenKeeper: the folder that holds "data" and "companion" (main process).
 * It is next to the program, so everything can be moved together. On Linux the program can also be in a place
 * where nothing may be saved. Then the usual folder for program data in the home folder is used.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

function canWrite(dir) {
  try {
    fs.accessSync(dir, fs.constants.W_OK);
    return true;
  } catch (e) {
    return false;
  }
}

function appFolder({ platform = process.platform, env = process.env, isPackaged, exe, source, home = os.homedir() }) {
  if (env.PORTABLE_EXECUTABLE_DIR) return env.PORTABLE_EXECUTABLE_DIR; // the portable .exe
  if (!isPackaged) return source;
  if (platform !== 'linux') return path.dirname(exe);
  const beside = path.dirname(env.APPIMAGE || exe); // the .AppImage runs from a temporary, read-only place
  if (canWrite(beside)) return beside;
  return path.join(path.isAbsolute(env.XDG_DATA_HOME || '') ? env.XDG_DATA_HOME : path.join(home, '.local', 'share'), 'KitchenKeeper');
}

module.exports = { appFolder };
