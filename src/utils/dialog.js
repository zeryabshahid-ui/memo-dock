// Uses the native Windows message box when running in Electron, with a
// browser fallback for development previews.
export async function confirmDialog(
  message,
  title = 'Memo Dock',
  okLabel = 'OK',
  cancelLabel = 'Cancel'
) {
  if (window.electronAPI?.confirm) {
    return window.electronAPI.confirm({ message, title, okLabel, cancelLabel });
  }
  return window.confirm(message);
}
