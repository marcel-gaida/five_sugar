/**
 * KitchenKeeper: read the text in a picture (main process).
 * Uses the text recognition built into Windows, so it is free and works offline.
 */
const { execFile } = require('child_process');
const crypto = require('crypto');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');

const SCRIPT = `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime]
$asTask = ([WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
function Wait($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(); $t.Result }
$file = Wait ([Windows.Storage.StorageFile]::GetFileFromPathAsync($env:KITCHENKEEPER_OCR_FILE)) ([Windows.Storage.StorageFile])
$stream = Wait ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
$decoder = Wait ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
$bitmap = Wait ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
$engine = $null
foreach ($tag in 'en-US', 'en-GB') { if (-not $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage((New-Object Windows.Globalization.Language $tag)) } }
if (-not $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
if (-not $engine) { throw 'No text recognition language is installed in Windows.' }
$result = Wait ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
$lines = @(foreach ($line in $result.Lines) { ,@(foreach ($w in $line.Words) { $r = $w.BoundingRect; ,@($w.Text, [int]$r.X, [int]$r.Y, [int]$r.Width, [int]$r.Height) }) })
$stream.Dispose()
ConvertTo-Json -InputObject $lines -Depth 5 -Compress
`;

const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

/** Turn tight word boxes into a text size and baseline, like the text in a PDF has. */
function toItems(lines) {
  return lines.flatMap((words) => {
    const measured = words.map(([text, x, y, w, h]) => {
      const drop = /[gjpqy,;()[\]]/.test(text);
      const tall = /[A-Z0-9bdfhklt()[\]]/.test(text);
      const size = h / ((tall ? 0.72 : 0.52) + (drop ? 0.21 : 0));
      return { text, x, w, size, base: y + h - (drop ? size * 0.21 : 0) };
    });
    if (!measured.length) return [];
    const h = median(measured.map((m) => m.size));
    const y = median(measured.map((m) => m.base));
    return measured.map(({ text, x, w }) => ({ text, x, y, w, h }));
  });
}

async function readPicture(bytes) {
  if (process.platform !== 'win32') throw new Error('Text in pictures can only be read on Windows.');
  const file = path.join(os.tmpdir(), `kitchenkeeper-read-${crypto.randomUUID()}.jpg`);
  await fs.writeFile(file, Buffer.from(bytes));
  try {
    const out = await new Promise((resolve, reject) => {
      execFile(
        path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
        ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(SCRIPT, 'utf16le').toString('base64')],
        { windowsHide: true, timeout: 45000, maxBuffer: 32 * 1024 * 1024, env: { ...process.env, KITCHENKEEPER_OCR_FILE: file } },
        (err, stdout, stderr) => (err ? reject(new Error(stderr || err.message)) : resolve(stdout))
      );
    });
    return toItems(JSON.parse(out || '[]'));
  } finally {
    await fs.unlink(file).catch(() => {});
  }
}

module.exports = { readPicture, toItems };
