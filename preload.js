const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('catApp', {
  dragStart: () => ipcRenderer.send('drag-start'),
  dragMove: (off) => ipcRenderer.send('drag-move', off),
  dragEnd: () => ipcRenderer.send('drag-end'),
  openMenu: () => ipcRenderer.send('open-menu'),
  secret: () => ipcRenderer.send('secret'),
  setClickThrough: (on) => ipcRenderer.send('click-through', on),
  onAction: (fn) => ipcRenderer.on('action', (_e, name, data) => fn(name, data)),
  onSettings: (fn) => ipcRenderer.on('settings', (_e, s) => fn(s)),
});
