const { contextBridge, ipcRenderer } = require('electron');

// Expose named calls only, never ipcRenderer itself.
contextBridge.exposeInMainWorld('api', {
  dbStatus: () => ipcRenderer.invoke('db:status'),
  parties: {
    list: () => ipcRenderer.invoke('parties:list'),
    save: (id, party) => ipcRenderer.invoke('parties:save', id, party),
    remove: (id) => ipcRenderer.invoke('parties:remove', id),
  },
});
