const { contextBridge, ipcRenderer } = require('electron');

// Expose named calls only, never ipcRenderer itself.
contextBridge.exposeInMainWorld('api', {
  dbStatus: () => ipcRenderer.invoke('db:status'),
  dashboard: {
    summary: () => ipcRenderer.invoke('dashboard:summary'),
  },
  parties: {
    list: () => ipcRenderer.invoke('parties:list'),
    save: (id, party) => ipcRenderer.invoke('parties:save', id, party),
    remove: (id) => ipcRenderer.invoke('parties:remove', id),
  },
  ledger: {
    list: (filters) => ipcRenderer.invoke('ledger:list', filters),
    add: (entry) => ipcRenderer.invoke('ledger:add', entry),
    viewVoucher: (entryId) => ipcRenderer.invoke('vouchers:open', entryId),
  },
  projects: {
    list: () => ipcRenderer.invoke('projects:list'),
    save: (id, project) => ipcRenderer.invoke('projects:save', id, project),
    parties: (projectId) => ipcRenderer.invoke('projects:parties', projectId),
    addParty: (projectId, link) => ipcRenderer.invoke('projects:addParty', projectId, link),
    removeParty: (linkId) => ipcRenderer.invoke('projects:removeParty', linkId),
  },
});
