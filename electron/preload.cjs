const { contextBridge, ipcRenderer, webUtils } = require('electron');

const listen = (channel, callback) => {
  const handler = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
};

contextBridge.exposeInMainWorld('electronAPI', {
  // data
  loadData: () => ipcRenderer.invoke('load-data'),
  saveData: (data) => ipcRenderer.invoke('save-data', data),
  confirm: (options) => ipcRenderer.invoke('show-confirm', options),
  getDataPath: () => ipcRenderer.invoke('get-data-path'),
  getDataLocation: () => ipcRenderer.invoke('get-data-location'),
  openDataFolder: () => ipcRenderer.invoke('open-data-folder'),
  chooseDataFolder: () => ipcRenderer.invoke('choose-data-folder'),
  getUsername: () => ipcRenderer.invoke('get-username'),
  setBackdrop: (material) => ipcRenderer.invoke('set-backdrop', material),
  clipboardWrite: (text, html) => ipcRenderer.invoke('clipboard-write', text, html),
  clipboardRead: () => ipcRenderer.invoke('clipboard-read'),

  // file chips
  openPath: (target) => ipcRenderer.invoke('open-path', target),
  startDrag: (filePath) => ipcRenderer.send('start-drag', filePath),
  getPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },

  // window controls (macOS-style title bar)
  winMinimize: () => ipcRenderer.send('win-minimize'),
  winMaximize: () => ipcRenderer.send('win-maximize'),
  winClose: () => ipcRenderer.send('win-close'),
  winHide: () => ipcRenderer.send('win-hide'),
  winGetState: () => ipcRenderer.invoke('win-get-state'),
  setChildTheme: (theme, glassAlpha) => ipcRenderer.send('set-child-theme', theme, glassAlpha),
  getLoginSetting: () => ipcRenderer.invoke('get-login-setting'),
  setLoginSetting: (enabled) => ipcRenderer.invoke('set-login-setting', enabled),
  onWinState: (cb) => listen('win-state-changed', cb),

  // desktop sticky notes
  toggleDesktopNote: (noteId, pinned, note) =>
    ipcRenderer.invoke('toggle-desktop-note', noteId, pinned, note),
  setDesktopNoteVisible: (noteId, visible) =>
    ipcRenderer.invoke('set-desktop-note-visible', noteId, visible),

  // events from main process
  onDataChanged: (cb) => listen('data-changed', cb),
  onFocusNote: (cb) => listen('focus-note', cb),
  onCollapseExpanded: (cb) => listen('collapse-expanded', cb),
});
