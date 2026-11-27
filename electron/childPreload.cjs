const { contextBridge, ipcRenderer } = require('electron');

const key = new URLSearchParams(window.location.search).get('key');

const listen = (channel, callback) => {
  const handler = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
};

contextBridge.exposeInMainWorld('childAPI', {
  getPayload: () => ipcRenderer.invoke('child-get-payload', key),
  updateNote: (patch) => ipcRenderer.invoke('child-update-note', key, patch),
  focusMain: () => ipcRenderer.invoke('child-focus-main'),
  focusNote: () => ipcRenderer.invoke('child-focus-note', key),
  unpin: () => ipcRenderer.invoke('child-unpin', key),
  resolveToast: (action, minutes) =>
    ipcRenderer.invoke('child-resolve-toast', key, action, minutes),
  close: () => ipcRenderer.invoke('child-close', key),
  onNoteUpdated: (cb) => listen('note-updated', cb),
  onThemeUpdated: (cb) => listen('theme-updated', cb),
  resizeBy: (dx, dy, edge) => ipcRenderer.invoke('child-resize', key, dx, dy, edge),
  zoomBy: (delta) => ipcRenderer.invoke('child-zoom', key, delta),
  minimize: () => ipcRenderer.invoke('child-minimize', key),
});
