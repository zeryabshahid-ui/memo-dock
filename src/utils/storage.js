// Persistence helper: uses the Electron IPC API when available, and falls back to
// localStorage so the app can also be opened in a plain browser during development.
const KEY = 'memo-dock-data';

export async function loadData() {
  if (window.electronAPI?.loadData) {
    try {
      return await window.electronAPI.loadData();
    } catch (err) {
      console.error('Memo Dock: load via Electron failed', err);
    }
  }
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function saveData(data) {
  if (window.electronAPI?.saveData) {
    try {
      return await window.electronAPI.saveData(data);
    } catch (err) {
      console.error('Memo Dock: save via Electron failed', err);
    }
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
