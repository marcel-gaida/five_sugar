// Runs before every build. electron-builder has no setting for its own start window in a portable app,
// so its script is replaced with portable.nsi from this folder.
const fs = require('fs'), path = require('path');

module.exports = async () => {
  const target = path.join(path.dirname(require.resolve('app-builder-lib/package.json')), 'templates', 'nsis', 'portable.nsi');
  if (!fs.existsSync(target)) throw new Error(`The splash screen can't be added, because ${target} is missing`);
  const script = fs.readFileSync(path.join(__dirname, 'portable.nsi'), 'utf8').replaceAll('@SPLASH_DIR@', __dirname);
  fs.writeFileSync(target, script);
};