const { contextBridge, ipcRenderer } = require('electron');

// Expose named calls only, never ipcRenderer itself.
contextBridge.exposeInMainWorld('api', {
  dbStatus: () => ipcRenderer.invoke('db:status'),
});
