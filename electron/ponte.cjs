const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('ggdesktop', {
  versione: process.versions.electron,
  cifra: (t) => ipcRenderer.invoke('cifra', t),
  decifra: (t) => ipcRenderer.invoke('decifra', t),
});
