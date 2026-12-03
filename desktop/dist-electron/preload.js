"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
electron_1.contextBridge.exposeInMainWorld('electronAPI', {
    printPdfUrl: (url) => electron_1.ipcRenderer.invoke('print-pdf-url', url),
    platform: process.platform,
});
