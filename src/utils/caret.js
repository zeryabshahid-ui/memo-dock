// Caret helpers for the note editor.
//
// Undo/redo replaces the editor's HTML wholesale, which drops the selection.
// These map the caret to a plain text offset and back, so an undo leaves the
// caret where it was instead of jumping to the start of the note.

export function getCaretOffset(root) {
  if (!root) return null;
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0);
  if (!root.contains(range.startContainer)) return null;
  const pre = range.cloneRange();
  pre.selectNodeContents(root);
  pre.setEnd(range.startContainer, range.startOffset);
  return pre.toString().length;
}

export function setCaretOffset(root, offset) {
  if (!root || offset == null) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  let remaining = offset;
  let node = walker.nextNode();
  while (node) {
    const length = node.nodeValue ? node.nodeValue.length : 0;
    if (remaining <= length) {
      const range = document.createRange();
      range.setStart(node, remaining);
      range.collapse(true);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      return;
    }
    remaining -= length;
    node = walker.nextNode();
  }
  // Offset past the end (e.g. content got shorter): put the caret at the end.
  const range = document.createRange();
  range.selectNodeContents(root);
  range.collapse(false);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}
