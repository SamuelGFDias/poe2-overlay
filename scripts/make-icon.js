// Gera assets/icon.png e assets/icon.ico a partir de um SVG, renderizando no próprio Electron.
// Uso: npx electron scripts/make-icon.js
'use strict';
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

// Losango dourado (estilo de joia do PoE) com um balão de chat por cima
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2b2116"/><stop offset="1" stop-color="#120d08"/>
    </linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f0d08a"/><stop offset="1" stop-color="#a87b34"/>
    </linearGradient>
  </defs>
  <rect x="8" y="8" width="240" height="240" rx="52" fill="url(#bg)" stroke="#6b5232" stroke-width="6"/>
  <path d="M128 34 L206 120 L128 206 L50 120 Z" fill="none" stroke="url(#gold)" stroke-width="14" stroke-linejoin="round"/>
  <path d="M128 72 L170 120 L128 168 L86 120 Z" fill="url(#gold)" opacity="0.9"/>
  <path d="M150 150 h66 a14 14 0 0 1 14 14 v34 a14 14 0 0 1 -14 14 h-30 l-18 16 v-16 h-18 a14 14 0 0 1 -14 -14 v-34 a14 14 0 0 1 14 -14 z" fill="#e8dcc6" stroke="#120d08" stroke-width="6"/>
  <circle cx="166" cy="181" r="6" fill="#2b2116"/><circle cx="183" cy="181" r="6" fill="#2b2116"/><circle cx="200" cy="181" r="6" fill="#2b2116"/>
</svg>`;

// ICO com imagens PNG embutidas (aceito pelo Windows Vista em diante)
function buildIco(pngs) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  const entries = [];
  let offset = 6 + 16 * pngs.length;
  for (const { size, buf } of pngs) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt16LE(1, 4); // planos
    e.writeUInt16LE(32, 6); // bits por pixel
    e.writeUInt32LE(buf.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += buf.length;
    entries.push(e);
  }
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.buf)]);
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 256, height: 256, show: false, transparent: true, frame: false, useContentSize: true, webPreferences: { offscreen: true } });
  const html = `<html><body style="margin:0;background:transparent;overflow:hidden">${SVG}</body></html>`;
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  await new Promise((r) => setTimeout(r, 400));
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: 256, height: 256 });
  const out = path.join(__dirname, '..', 'assets');
  fs.mkdirSync(out, { recursive: true });
  const base = img.resize({ width: 256, height: 256, quality: 'best' });
  fs.writeFileSync(path.join(out, 'icon.png'), base.toPNG());
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const pngs = sizes.map((size) => ({ size, buf: size === 256 ? base.toPNG() : base.resize({ width: size, height: size, quality: 'best' }).toPNG() }));
  fs.writeFileSync(path.join(out, 'icon.ico'), buildIco(pngs));
  fs.writeFileSync(path.join(out, 'icon.svg'), SVG);
  console.log('OK: assets/icon.png, icon.ico, icon.svg');
  app.quit();
});
