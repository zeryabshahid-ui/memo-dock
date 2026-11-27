// Clipboard helper — uses Electron's clipboard module when available.
export async function writeClipboard(text, html) {
  if (window.electronAPI?.clipboardWrite) {
    return window.electronAPI.clipboardWrite(text, html);
  }
  try {
    await navigator.clipboard.writeText(text);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function readClipboard() {
  if (window.electronAPI?.clipboardRead) {
    return window.electronAPI.clipboardRead();
  }
  try {
    return { text: await navigator.clipboard.readText(), html: '' };
  } catch {
    return { text: '', html: '' };
  }
}
