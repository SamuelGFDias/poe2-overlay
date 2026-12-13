'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const on = (channel) => (cb) => {
  const fn = (_e, payload) => cb(payload);
  ipcRenderer.on(channel, fn);
  return () => ipcRenderer.removeListener(channel, fn);
};

contextBridge.exposeInMainWorld('overlay', {
  send: (text) => ipcRenderer.invoke('chat:send', text),
  reset: () => ipcRenderer.invoke('chat:reset'),
  loadBuild: (text) => ipcRenderer.invoke('build:load', text),
  loadFromClipboard: () => ipcRenderer.invoke('build:fromClipboard'),
  screenshot: () => ipcRenderer.invoke('screenshot'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (s) => ipcRenderer.invoke('settings:set', s),
  hide: () => ipcRenderer.send('overlay:hide'),
  quit: () => ipcRenderer.send('app:quit'),
  onDelta: on('chat:delta'),
  onTool: on('chat:tool'),
  onDone: on('chat:done'),
  onError: on('chat:error'),
  onBuild: on('build:loaded'),
  onStatus: on('status'),
  onShown: on('overlay:shown'),
  onHotkeys: on('hotkeys'),
});
