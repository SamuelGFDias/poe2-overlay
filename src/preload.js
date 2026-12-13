'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const on = (channel) => (cb) => {
  const fn = (_e, payload) => cb(payload);
  ipcRenderer.on(channel, fn);
  return () => ipcRenderer.removeListener(channel, fn);
};

contextBridge.exposeInMainWorld('overlay', {
  send: (text) => ipcRenderer.invoke('chat:send', text),
  copyText: (text) => ipcRenderer.send('clipboard:write', String(text)),
  applyProposal: (id) => ipcRenderer.invoke('files:apply', id),
  discardProposal: (id) => ipcRenderer.invoke('files:discard', id),
  openGameFolder: (kind) => ipcRenderer.invoke('files:openFolder', kind),
  reset: () => ipcRenderer.invoke('chat:reset'),
  prepareVoice: () => ipcRenderer.invoke('voice:prepare'),
  transcribe: (samples) => ipcRenderer.invoke('voice:transcribe', samples),
  onVoiceProgress: on('voice:progress'),
  loadBuild: (text) => ipcRenderer.invoke('build:load', text),
  loadFromClipboard: () => ipcRenderer.invoke('build:fromClipboard'),
  loadFromPob: () => ipcRenderer.invoke('build:fromPob'),
  pobCharacters: (refresh) => ipcRenderer.invoke('pob:characters', { refresh }),
  pobImport: (name) => ipcRenderer.invoke('pob:import', name),
  onPobStep: on('pob:step'),
  onPobTiming: on('pob:timing'),
  screenshot: () => ipcRenderer.invoke('screenshot'),
  pasteImage: (bytes) => ipcRenderer.invoke('screenshot:paste', bytes),
  pendingImages: () => ipcRenderer.invoke('screenshot:full'),
  removeScreenshot: (index) => ipcRenderer.invoke('screenshot:remove', index),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (s) => ipcRenderer.invoke('settings:set', s),
  listConversations: () => ipcRenderer.invoke('history:list'),
  openConversation: (id) => ipcRenderer.invoke('history:open', id),
  removeConversation: (id) => ipcRenderer.invoke('history:remove', id),
  getKnowledge: () => ipcRenderer.invoke('knowledge:get'),
  removeMemory: (id) => ipcRenderer.invoke('knowledge:removeMemory', id),
  removeSkill: (id) => ipcRenderer.invoke('knowledge:removeSkill', id),
  setActiveSkill: (id) => ipcRenderer.invoke('knowledge:setActive', id),
  hide: () => ipcRenderer.send('overlay:hide'),
  quit: () => ipcRenderer.send('app:quit'),
  onDelta: on('chat:delta'),
  onTool: on('chat:tool'),
  onProposal: on('files:proposal'),
  onDone: on('chat:done'),
  onChatStatus: on('chat:status'),
  onError: on('chat:error'),
  onBuild: on('build:loaded'),
  onStatus: on('status'),
  onShown: on('overlay:shown'),
  onHotkeys: on('hotkeys'),
});
