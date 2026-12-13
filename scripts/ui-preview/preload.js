// Preload de mentira para a prévia da interface: expõe as mesmas funções do src/preload.js,
// lidas do próprio arquivo para não ficar desatualizado, mas sem jogo, PoB2 nem API.
'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'preload.js'), 'utf8');
const names = [...src.matchAll(/^\s{2}(\w+):/gm)].map((m) => m[1]);
// Eventos que a prévia dispara de verdade (via webContents.send) e ações que o script responde
const EVENTS = { onTool: 'chat:tool', onProposal: 'files:proposal', onPobTiming: 'pob:timing' };
const INVOKE = { pasteImage: 'screenshot:paste', pendingImages: 'screenshot:full' };
const providers = require(path.join(__dirname, '..', '..', 'src', 'providers'));
const OK = { ok: true, providers: providers.catalog(), provider: 'anthropic', authMode: 'api', hasKey: true, gameLanguage: 'pt', messages: 0, items: [], data: { memories: [], skills: [] }, model: 'claude-opus-5-5', effort: 'medium', resistPenalty: 0, opacity: 93, characters: [] };

const api = {};
for (const k of names) {
  if (EVENTS[k]) api[k] = (cb) => ipcRenderer.on(EVENTS[k], (_e, x) => cb(x));
  else if (INVOKE[k]) api[k] = (...a) => ipcRenderer.invoke(INVOKE[k], ...a);
  else if (k.startsWith('on')) api[k] = () => {};
  else if (k === 'copyText') api[k] = () => {};
  else api[k] = async () => ({ ...OK });
}
contextBridge.exposeInMainWorld('overlay', api);
