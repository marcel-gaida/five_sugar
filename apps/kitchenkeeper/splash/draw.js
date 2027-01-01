// Draws the splash screen background for the common Windows display scales.
// Only needed after a change to splash.html: node_modules\electron\dist\electron.exe splash\draw.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');

const WIDTH = 520, HEIGHT = 300;

/** A 24-bit BMP file from BGRA pixels, the format the start window can read. */
function toBmp(pixels, w, h) {
  const row = Math.ceil(w * 3 / 4) * 4;
  const out = Buffer.alloc(54 + row * h);
  out.write('BM'); out.writeUInt32LE(out.length, 2); out.writeUInt32LE(54, 10); out.writeUInt32LE(40, 14);
  out.writeInt32LE(w, 18); out.writeInt32LE(h, 22); out.writeUInt16LE(1, 26); out.writeUInt16LE(24, 28);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    pixels.copy(out, 54 + (h - 1 - y) * row + x * 3, (y * w + x) * 4, (y * w + x) * 4 + 3);
  }
  return out;
}

app.whenReady().then(async () => {
  for (const scale of [100, 125, 150, 200]) {
    const w = WIDTH * scale / 100, h = HEIGHT * scale / 100;
    const win = new BrowserWindow({ width: w, height: h, useContentSize: true, show: false, frame: false, webPreferences: { offscreen: { deviceScaleFactor: 1 } } });
    win.webContents.setFrameRate(10);
    await win.loadFile(path.join(__dirname, 'splash.html'));
    await win.webContents.executeJavaScript(`document.documentElement.style.zoom=${scale / 100}; document.fonts.ready.then(() => new Promise(r => setTimeout(r, 500)))`);
    const image = await win.webContents.capturePage();
    const size = image.getSize();
    if (size.width !== w || size.height !== h) throw new Error(`Wrong size ${size.width}x${size.height} at ${scale}%`);
    fs.writeFileSync(path.join(__dirname, `splash-${scale}.bmp`), toBmp(image.toBitmap(), w, h));
    win.destroy();
  }
  app.exit(0);
}).catch((e) => { console.error(e); app.exit(1); });
app.on('window-all-closed', () => {});