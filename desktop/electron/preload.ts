import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  printPdfUrl: (url: string) => ipcRenderer.invoke('print-pdf-url', url),
  platform: process.platform,
});

