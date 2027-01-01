/**
 * KitchenKeeper: lays out a Word document in the hidden window of convert.js, ready to be printed to PDF.
 * docx-preview makes the page. This gives every section its own paper size and margins.
 */
window.showWord = async () => {
  const data = await (await fetch('/book/document')).arrayBuffer();
  await docx.renderAsync(data, document.getElementById('pages'), document.getElementById('styles'), {
    inWrapper: false, breakPages: true, ignoreLastRenderedPageBreak: true, useBase64URL: true, experimental: true,
    renderHeaders: true, renderFooters: true, renderAltChunks: false, renderComments: false, renderChanges: false
  });

  const rules = [];
  document.querySelectorAll('section.docx').forEach((section, i) => {
    const s = section.style;
    const margin = [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map((m) => m || '1in').join(' ');
    rules.push(`@page sheet${i} { size: ${s.width || '8.5in'} ${s.minHeight || s.height || '11in'}; margin: ${margin}; }`);
    s.page = `sheet${i}`;
    // Printed page numbers would be wrong, because pages can break in other places than in Word.
    section.querySelectorAll('header, footer').forEach((part) => {
      part.style.margin = '0';
      part.style.minHeight = '0';
      const onlyNumber = /^\s*(page|seite|p\.)?[\s\d/|-]*((of|von)\s*\d+)?\s*$/i.test(part.textContent);
      if (onlyNumber && !part.querySelector('img, svg')) part.remove();
    });
  });
  const style = document.createElement('style');
  style.textContent = rules.join('\n');
  document.head.appendChild(style);
};
