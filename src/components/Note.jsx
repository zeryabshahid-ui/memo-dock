import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  noteColors,
  noteColorKeys,
  priorityKeys,
  priorities,
} from '../utils/themes';
import {
  isChecklistList,
  decorateChecklistList,
  stripChecklistList,
} from '../utils/checklist';
import { writeClipboard, readClipboard } from '../utils/clipboard';
import { getCaretOffset, setCaretOffset } from '../utils/caret';
import { takeExpandOrigin, prefersReducedMotion } from '../utils/motion';
import { pasteHtmlFromText, fileChipHtml } from '../utils/richPaste';
import Dropdown from './Dropdown';
import { confirmDialog } from '../utils/dialog';
import {
  IconBold, IconItalic, IconUnderline, IconStrike, IconBullet, IconNumber,
  IconQuote, IconEraser, IconTodo, IconCopy, IconPaste, IconX, IconPin,
  IconBell, IconPalette, IconDuplicate, IconMore, IconTrash, IconArchive,
} from './Icons';

function FmtBtn({ children, title, onRun }) {
  return (
    <button
      type="button"
      className="fmt-btn"
      title={title}
      aria-label={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onRun}
    >
      {children}
    </button>
  );
}

const toLocalInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};

const BULLET_OPTIONS = [
  { id: 'bullet', label: 'Bullet list', icon: IconBullet },
  { id: 'number', label: 'Numbered list', icon: IconNumber },
  { id: 'todo', label: 'To-do (clickable)', icon: IconTodo },
  { id: 'quote', label: 'Quote', icon: IconQuote },
  { id: 'normal', label: 'Plain text', icon: IconItalic },
];

export default function Note({
  note,
  projects = [],
  onChange,
  onDelete,
  onDuplicate,
  onCollapse,
  onPin,
  archived,
  onArchive,
  onRestore,
}) {
  const editorRef = useRef(null);
  const rootRef = useRef(null);
  const moreMenuRef = useRef(null);
  const savedRange = useRef(null);
  const lastHtml = useRef(note.html || '');
  const [showPalette, setShowPalette] = useState(false);
  const [showReminder, setShowReminder] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [fontSize, setFontSize] = useState('13.5px');
  const [ctxMenu, setCtxMenu] = useState(null);
  const [clipboardEmpty, setClipboardEmpty] = useState(true);
  const [flash, setFlash] = useState('');

  const flashMessage = (message) => {
    setFlash(message);
    setTimeout(() => setFlash(''), 1300);
  };

  // Seed the editor and sync external changes without clobbering the caret.
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (document.activeElement === el) return;
    if ((note.html || '') !== lastHtml.current) {
      el.innerHTML = note.html || '';
      lastHtml.current = note.html || '';
    }
  }, [note.id, note.html]);

  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.innerHTML = note.html || '';
      lastHtml.current = note.html || '';
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note.id]);

  // Dismiss the "more options" menu.
  //
  // The containment check matters: closing on any mousedown unmounted the menu
  // before the item's click fired, so every item in it (pin, delete, archive…)
  // silently did nothing.
  useEffect(() => {
    if (!showMore) return undefined;
    const close = (e) => {
      if (moreMenuRef.current?.contains(e.target)) return;
      setShowMore(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') setShowMore(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [showMore]);

  // Dismiss the custom right-click menu.
  useEffect(() => {
    if (!ctxMenu) return undefined;
    const close = () => setCtxMenu(null);
    const onKey = (e) => { if (e.key === 'Escape') setCtxMenu(null); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [ctxMenu]);

  const color = noteColors[note.color] || noteColors.butter;

  const syncHtml = () => {
    const el = editorRef.current;
    if (!el) return;
    // A brand new item created by Enter inside a checklist has no state yet.
    el.querySelectorAll('li').forEach((li) => {
      if (isChecklistList(li.parentElement) && !li.hasAttribute('data-done')) {
        li.setAttribute('data-done', 'false');
      }
    });
    const html = el.innerHTML;
    lastHtml.current = html;
    onChange({ html });
    scheduleCommit(html);
  };

  // -- Undo / redo -----------------------------------------------------------------
  // The browser has its own undo stack, but it is destroyed every time we write
  // innerHTML (note switch, external sync, font-size rewrites) and it cannot see
  // our manual checklist surgery. This keeps an explicit per-note history so
  // Ctrl+Z always steps back through what the user actually did.
  const history = useRef({ past: [], future: [], last: note.html || '', timer: null });

  const commitNow = (html) => {
    const h = history.current;
    if (html == null || html === h.last) return;
    h.past.push(h.last);
    if (h.past.length > 80) h.past.shift();
    h.future = [];
    h.last = html;
  };

  function scheduleCommit(html) {
    const h = history.current;
    clearTimeout(h.timer);
    h.timer = setTimeout(() => commitNow(html), 400);
  }

  const flushCommit = () => {
    const h = history.current;
    clearTimeout(h.timer);
    commitNow(editorRef.current?.innerHTML);
  };

  const applyHistory = (html) => {
    const el = editorRef.current;
    if (!el) return;
    const offset = getCaretOffset(el);
    el.innerHTML = html;
    lastHtml.current = html;
    onChange({ html });
    setCaretOffset(el, offset);
    el.focus();
  };

  const undo = () => {
    flushCommit();
    const h = history.current;
    const previous = h.past.pop();
    if (previous === undefined) {
      flashMessage('Nothing to undo');
      return;
    }
    h.future.push(h.last);
    h.last = previous;
    applyHistory(previous);
  };

  const redo = () => {
    flushCommit();
    const h = history.current;
    const next = h.future.pop();
    if (next === undefined) {
      flashMessage('Nothing to redo');
      return;
    }
    h.past.push(h.last);
    h.last = next;
    applyHistory(next);
  };

  // A different note starts a fresh history.
  useEffect(() => {
    history.current = { past: [], future: [], last: note.html || '', timer: null };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note.id]);

  // Grow the note out of the card that was clicked (FLIP), like a macOS sheet.
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el || prefersReducedMotion()) return;
    const from = takeExpandOrigin();
    const to = el.getBoundingClientRect();
    if (!to.width || !to.height) return;
    if (!from) {
      el.animate(
        [{ opacity: 0, transform: 'scale(0.985)' }, { opacity: 1, transform: 'none' }],
        { duration: 200, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }
      );
      return;
    }
    const dx = from.left - to.left;
    const dy = from.top - to.top;
    const sx = Math.max(0.05, from.width / to.width);
    const sy = Math.max(0.05, from.height / to.height);
    el.animate(
      [
        {
          transformOrigin: 'top left',
          transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`,
          opacity: 0.35,
        },
        { transformOrigin: 'top left', transform: 'none', opacity: 1 },
      ],
      { duration: 460, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note.id]);

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      savedRange.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    const sel = window.getSelection();
    if (savedRange.current && sel) {
      sel.removeAllRanges();
      sel.addRange(savedRange.current);
    }
  };

  const run = (command, value) => {
    const el = editorRef.current;
    if (!el) return;
    const live = window.getSelection();
    if (live && live.rangeCount && el.contains(live.anchorNode)) {
      savedRange.current = live.getRangeAt(0).cloneRange();
    }
    el.focus();
    restoreSelection();
    document.execCommand(command, false, value);
    saveSelection();
    syncHtml();
  };

  // -- Right-click bullet options ---------------------------------------------------
  const onEditorContextMenu = (e) => {
    e.preventDefault();
    saveSelection();
    const sel = window.getSelection();
    if (sel && sel.rangeCount) {
      savedRange.current = sel.getRangeAt(0).cloneRange();
    }
    const hasSelection = !!sel?.toString().trim();
    setCtxMenu({
      x: Math.min(e.clientX, window.innerWidth - 215),
      y: Math.min(e.clientY, window.innerHeight - 300),
      hasSelection,
    });
    readClipboard().then(({ text, html, image }) => setClipboardEmpty(!(text || html || image)));
  };

  // -- List commands ----------------------------------------------------------------
  // A to-do is a real list item, so each command is expressed with the same
  // native list command a bullet/number uses and the checklist class is added
  // or removed around the result. Enter, Backspace, selection across lines and
  // inline formatting therefore behave identically in all of them.
  const closestListOf = (node) => {
    const start = node?.nodeType === 3 ? node.parentElement : node;
    return start?.closest?.('ul, ol') || null;
  };

  const selectionList = () => {
    const sel = window.getSelection();
    return sel ? closestListOf(sel.anchorNode) : null;
  };

  const caretListItem = () => {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return null;
    const node = sel.anchorNode?.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode;
    const li = node?.closest?.('li');
    return li && editorRef.current?.contains(li) ? li : null;
  };

  const applyBullet = (id) => {
    const el = editorRef.current;
    if (!el) return;
    setCtxMenu(null);
    el.focus();
    restoreSelection();

    const currentList = selectionList();
    const inChecklist = isChecklistList(currentList);

    if (id === 'todo') {
      if (inChecklist) {
        // Toggling a to-do off behaves like toggling bullets off: the list goes
        // away and the line becomes plain text again.
        stripChecklistList(currentList);
        document.execCommand('insertUnorderedList');
        stripChecklistList(selectionList());
      } else if (currentList) {
        // An existing bullet / numbered list simply becomes a checklist.
        decorateChecklistList(currentList);
      } else {
        document.execCommand('insertUnorderedList');
        decorateChecklistList(selectionList());
      }
    } else {
      // Converting away from a checklist: change the list element itself rather
      // than toggling, so the text is never re-wrapped.
      const sameKind =
        (id === 'bullet' && currentList?.tagName === 'UL') ||
        (id === 'number' && currentList?.tagName === 'OL');
      if (inChecklist) stripChecklistList(currentList);
      if (id === 'bullet' && !sameKind) document.execCommand('insertUnorderedList');
      else if (id === 'number' && !sameKind) document.execCommand('insertOrderedList');
      else if (id === 'quote') document.execCommand('formatBlock', false, 'blockquote');
      else if (id === 'normal') document.execCommand('formatBlock', false, 'p');
    }

    saveSelection();
    syncHtml();
  };

  // -- Inline checklist interaction -------------------------------------------------
  // The checkbox is drawn by CSS, so the hit area is the item's left padding.
  const onEditorMouseDown = (e) => {
    const el = editorRef.current;
    if (!el) return;
    const li = e.target?.closest?.('li');
    if (!li || !el.contains(li)) return;
    if (!isChecklistList(li.parentElement)) return;
    const rect = li.getBoundingClientRect();
    if (e.clientX - rect.left > 26) return;
    e.preventDefault();
    const done = li.getAttribute('data-done') === 'true';
    li.setAttribute('data-done', done ? 'false' : 'true');
    syncHtml();
  };

  const insertChecklistItem = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    restoreSelection();
    const list = selectionList();
    if (isChecklistList(list)) {
      // Already a to-do: drop another item under the caret, like Enter.
      document.execCommand('insertParagraph');
    } else if (list) {
      decorateChecklistList(list);
    } else {
      document.execCommand('insertUnorderedList');
      decorateChecklistList(selectionList());
    }
    saveSelection();
    syncHtml();
  };

  // Only the app-level history lives here now: Enter / Backspace inside a
  // checklist are handled natively, exactly as they are in bullet lists. The
  // one exception is that the browser copies attributes when it splits a list
  // item, so a new item after a completed to-do would inherit "done".
  const onEditorKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const key = e.key.toLowerCase();
      if (key === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (key === 'y') {
        e.preventDefault();
        redo();
      }
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      const li = caretListItem();
      if (li && isChecklistList(li.parentElement)) {
        // after the browser has split the item
        setTimeout(() => {
          const next = caretListItem();
          if (next && isChecklistList(next.parentElement)) {
            next.setAttribute('data-done', 'false');
            syncHtml();
          }
        }, 0);
      }
    }
  };

  // -- Font size ---------------------------------------------------------------------
  const applyFontSize = (px) => {
    const el = editorRef.current;
    if (!el) return;
    const live = window.getSelection();
    if (live && live.rangeCount && el.contains(live.anchorNode)) {
      savedRange.current = live.getRangeAt(0).cloneRange();
    }
    el.focus();
    restoreSelection();
    document.execCommand('fontSize', false, '7');
    el.querySelectorAll('font[size="7"]').forEach((font) => {
      const span = document.createElement('span');
      span.style.fontSize = px;
      span.innerHTML = font.innerHTML;
      font.replaceWith(span);
    });
    setFontSize(px);
    saveSelection();
    syncHtml();
  };

  const syncFontSize = () => {
    const sel = window.getSelection();
    let node = sel?.anchorNode;
    if (node?.nodeType === 3) node = node.parentElement;
    if (!node || !editorRef.current?.contains(node)) return;
    const current = parseFloat(getComputedStyle(node).fontSize);
    if (!current) return;
    const sizes = ['12px', '13.5px', '17px'];
    const nearest = sizes.reduce((best, size) =>
      Math.abs(parseFloat(size) - current) < Math.abs(parseFloat(best) - current)
        ? size
        : best
    );
    setFontSize(nearest);
  };

  // -- Clipboard actions ------------------------------------------------------------
  // Insert HTML at the caret.
  //
  // execCommand('insertHTML') runs Chromium's paste sanitiser, which rewrites
  // multi-line blocks (a <pre> came back split into a paragraph with an
  // inherited-style span). Building a fragment and inserting it with a Range
  // keeps the markup exactly as built. The live selection wins over the saved
  // one, otherwise a paste can land where the caret used to be.
  const insertHtml = (html) => {
    const el = editorRef.current;
    if (!el || !html) return;
    el.focus();

    const sel = window.getSelection();
    if (!sel) return;

    let range = sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
    if (!range || !el.contains(range.commonAncestorContainer)) {
      restoreSelection();
      range = sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
    }
    if (!range) return;

    range.deleteContents();

    const template = document.createElement('template');
    template.innerHTML = html;
    const fragment = template.content;
    const last = fragment.lastChild;
    range.insertNode(fragment);

    if (last) {
      const after = document.createRange();
      after.setStartAfter(last);
      after.collapse(true);
      sel.removeAllRanges();
      sel.addRange(after);
      savedRange.current = after.cloneRange();
    }

    syncHtml();
  };

  const insertImage = (dataUrl) => {
    if (!dataUrl) return;
    insertHtml(`<img class="note-image" src="${dataUrl}" alt="">`);
  };

  // Downscale big pasted images so a screenshot does not bloat the note file.
  const readImageAsDataUrl = (file) =>
    new Promise((resolve) => {
      if (!file || !file.type.startsWith('image/')) {
        resolve('');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        if (!dataUrl) {
          resolve('');
          return;
        }
        const img = new Image();
        img.onload = () => {
          if (img.width <= 1600) {
            resolve(dataUrl);
            return;
          }
          const scale = 1600 / img.width;
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.86));
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });

  // File chips are references: the note stores the path, never a copy.
  const insertFileChips = (files) => {
    const api = window.electronAPI;
    if (!api?.getPathForFile || !files?.length) return false;
    const chips = [];
    files.forEach((file) => {
      const filePath = api.getPathForFile(file) || '';
      if (!filePath) return;
      const kind = file.type?.startsWith('image/') ? 'image' : file.type ? 'file' : 'folder';
      chips.push(fileChipHtml({ path: filePath, name: file.name, kind }));
    });
    if (!chips.length) return false;
    insertHtml(`${chips.join(' ')} `);
    return true;
  };

  const onEditorPaste = async (e) => {
    const data = e.clipboardData;
    if (!data) return;

    const files = Array.from(data.files || []);
    if (files.length) {
      const imageFile = files.find((f) => f.type.startsWith('image/'));
      if (imageFile && files.length === 1) {
        e.preventDefault();
        insertImage(await readImageAsDataUrl(imageFile));
        flashMessage('Image pasted');
        return;
      }
      if (insertFileChips(files)) {
        e.preventDefault();
        flashMessage('Files added');
        return;
      }
    }

    const imageItem = Array.from(data.items || []).find(
      (item) => item.kind === 'file' && item.type.startsWith('image/')
    );
    if (imageItem) {
      const file = imageItem.getAsFile();
      if (file) {
        e.preventDefault();
        insertImage(await readImageAsDataUrl(file));
        flashMessage('Image pasted');
        return;
      }
    }

    // Plain text: links and code blocks are detected; rich HTML keeps formatting.
    const text = data.getData('text/plain');
    const html = data.getData('text/html');
    if (text && !html) {
      const built = pasteHtmlFromText(text);
      if (built) {
        e.preventDefault();
        insertHtml(built);
      }
    }
  };

  const onEditorDragOver = (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const onEditorDrop = (e) => {
    const files = Array.from(e.dataTransfer?.files || []);
    if (!files.length) return;
    e.preventDefault();
    // put the caret where the file was dropped, then insert there
    const range = document.caretRangeFromPoint?.(e.clientX, e.clientY);
    if (range) {
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      savedRange.current = range.cloneRange();
    }
    if (insertFileChips(files)) flashMessage('Files added');
  };

  const onEditorClick = (e) => {
    const chip = e.target?.closest?.('.file-chip');
    if (!chip) return;
    e.preventDefault();
    const target = chip.getAttribute('data-path');
    if (target) window.electronAPI?.openPath?.(target);
  };

  const onEditorDragStart = (e) => {
    const chip = e.target?.closest?.('.file-chip');
    if (!chip) return;
    e.preventDefault();
    const target = chip.getAttribute('data-path');
    if (target) window.electronAPI?.startDrag?.(target);
  };

  const copyNote = async () => {
    const el = editorRef.current;
    if (!el) return;
    await writeClipboard(el.innerText, el.innerHTML);
    flashMessage('Copied');
  };

  const pasteNote = async () => {
    const el = editorRef.current;
    if (!el) return;
    const { text, html, image } = await readClipboard();
    if (image) {
      insertImage(image);
      flashMessage('Pasted image');
      return;
    }
    if (!text && !html) {
      flashMessage('Clipboard empty');
      return;
    }
    el.focus();
    restoreSelection();
    const safeHtml = html || pasteHtmlFromText(text) || '';
    if (!safeHtml) return;
    document.execCommand('insertHTML', false, safeHtml);
    saveSelection();
    syncHtml();
    flashMessage('Pasted');
  };

  const clearNote = async () => {
    const ok = await confirmDialog(
      'Clear all text in this note?',
      'Clear note?',
      'Clear',
      'Cancel'
    );
    if (!ok) return;
    if (editorRef.current) editorRef.current.innerHTML = '';
    syncHtml();
    flashMessage('Cleared');
  };

  const copySelection = () => {
    const el = editorRef.current;
    if (!el) return;
    setCtxMenu(null);
    el.focus();
    restoreSelection();
    document.execCommand('copy');
    flashMessage('Copied');
  };

  const clearFromMenu = () => {
    const el = editorRef.current;
    if (!el) return;
    setCtxMenu(null);
    if (ctxMenu?.hasSelection) {
      el.focus();
      restoreSelection();
      document.execCommand('delete');
      syncHtml();
      flashMessage('Cleared');
    } else {
      clearNote();
    }
  };

  const pasteFromMenu = async () => {
    setCtxMenu(null);
    await pasteNote();
  };

  // -- Reminder ---------------------------------------------------------------------
  const setReminder = (iso) => {
    onChange({ reminder: iso || null, reminderFired: false });
    setShowReminder(false);
  };

  const projectOptions = [
    { value: '', label: 'Unassigned' },
    ...projects.map((p) => ({ value: p.id, label: p.name, dot: p.color })),
  ];
  const priorityOptions = [
    { value: 'none', label: 'None' },
    ...priorityKeys.map((key) => ({
      value: key,
      label: priorities[key].label,
      dot: priorities[key].color,
    })),
  ];
  const sizeOptions = [
    { value: '12px', label: 'Small' },
    { value: '13.5px', label: 'Normal' },
    { value: '17px', label: 'Large' },
  ];

  return (
    <article
      className="note"
      id={`note-${note.id}`}
      ref={rootRef}
      style={{
        '--note-bg': color.bg,
        '--note-border': color.border,
        '--note-text': color.text,
      }}
    >
      {flash && <div className="action-flash">{flash}</div>}

      <div className="note-head">
        <input
          className="note-title"
          value={note.title}
          placeholder="Untitled note"
          onChange={(e) => onChange({ title: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
          aria-label="Note title"
        />
        <div className="note-actions">
          <button
            type="button"
            className="icon-btn more-btn"
            title="More options"
            aria-label="More options"
            onClick={(e) => { e.stopPropagation(); setShowMore((v) => !v); }}
          >
            <IconMore />
          </button>
          <button
            type="button"
            className="icon-btn close-btn"
            title="Close note"
            aria-label="Close note"
            onClick={onCollapse}
          >
            <IconX />
          </button>
          {showMore && (
            <div className="note-more-menu" ref={moreMenuRef} onClick={(e) => e.stopPropagation()}>
              <button type="button" onClick={() => { onPin(!note.pinned); setShowMore(false); }}>
                <IconPin size={14} /> {note.pinned ? 'Unpin from desktop' : 'Pin to desktop'}
              </button>
              <button type="button" onClick={() => { setShowReminder((v) => !v); setShowMore(false); }}>
                <IconBell size={14} /> {note.reminder ? 'Edit reminder' : 'Set reminder'}
              </button>
              <button type="button" onClick={() => { setShowPalette((v) => !v); setShowMore(false); }}>
                <IconPalette size={14} /> Note color
              </button>
              <button type="button" onClick={() => { onDuplicate(); setShowMore(false); }}>
                <IconDuplicate size={14} /> Duplicate note
              </button>
              {archived ? (
                <button type="button" onClick={() => { onRestore?.(); setShowMore(false); }}>
                  <IconArchive size={14} /> Restore to board
                </button>
              ) : (
                <button type="button" onClick={() => { onArchive?.(); setShowMore(false); }}>
                  <IconArchive size={14} /> Archive note
                </button>
              )}
              <div className="context-divider" />
              <button
                type="button"
                className="danger"
                title="Moves the note to Recently Deleted"
                onClick={() => {
                  setShowMore(false);
                  onDelete();
                }}
              >
                <IconTrash size={14} /> Delete note
              </button>
            </div>
          )}
        </div>
      </div>

      {showPalette && (
        <div className="palette">
          {noteColorKeys.map((key) => (
            <button
              key={key}
              type="button"
              className={`palette-dot${note.color === key ? ' selected' : ''}`}
              style={{ background: noteColors[key].bg }}
              title={key}
              aria-label={`${key} color`}
              onClick={() => { onChange({ color: key }); setShowPalette(false); }}
            />
          ))}
        </div>
      )}

      {showReminder && (
        <div className="reminder-panel">
          <div className="reminder-row">
            <input
              type="datetime-local"
              value={toLocalInput(note.reminder)}
              onChange={(e) =>
                setReminder(e.target.value ? new Date(e.target.value).toISOString() : null)
              }
            />
            <button type="button" onClick={() => setReminder(new Date(Date.now() + 5 * 60000).toISOString())}>+5m</button>
            <button type="button" onClick={() => setReminder(new Date(Date.now() + 3600000).toISOString())}>+1h</button>
            <button type="button" onClick={() => setReminder(new Date(Date.now() + 86400000).toISOString())}>+1d</button>
          </div>
          <div className="reminder-row reminder-meta">
            {note.reminder && <span>Due: {new Date(note.reminder).toLocaleString()}</span>}
            {note.reminder && (
              <button className="clear-reminder" type="button" onClick={() => setReminder(null)}>
                Clear reminder
              </button>
            )}
          </div>
          <button className="reminder-done" type="button" onClick={() => setShowReminder(false)}>
            Done
          </button>
        </div>
      )}

      <div className="note-meta-row">
        <div className="meta-field">
          <span className="meta-label">Project</span>
          <Dropdown
            value={note.projectId || ''}
            options={projectOptions}
            onChange={(v) => onChange({ projectId: v || null })}
            className="dd-project"
            ariaLabel="Project"
          />
        </div>
        <div className="meta-field">
          <span className="meta-label">Priority</span>
          <Dropdown
            value={note.priority}
            options={priorityOptions}
            onChange={(v) => onChange({ priority: v })}
            className="dd-priority"
            ariaLabel="Priority"
          />
        </div>
      </div>

      <div className="toolbar" role="toolbar" aria-label="Text formatting">
        <FmtBtn title="Bold (Ctrl+B)" onRun={() => run('bold')}><IconBold /></FmtBtn>
        <FmtBtn title="Italic (Ctrl+I)" onRun={() => run('italic')}><IconItalic /></FmtBtn>
        <FmtBtn title="Underline (Ctrl+U)" onRun={() => run('underline')}><IconUnderline /></FmtBtn>
        <FmtBtn title="Strikethrough" onRun={() => run('strikeThrough')}><IconStrike /></FmtBtn>
        <span className="toolbar-sep" />
        <FmtBtn title="Bullet list" onRun={() => run('insertUnorderedList')}><IconBullet /></FmtBtn>
        <FmtBtn title="Numbered list" onRun={() => run('insertOrderedList')}><IconNumber /></FmtBtn>
        <FmtBtn title="Quote" onRun={() => run('formatBlock', 'blockquote')}><IconQuote /></FmtBtn>
        <span className="toolbar-sep" />
        <Dropdown
          value={fontSize}
          options={sizeOptions}
          onChange={applyFontSize}
          className="dd-size"
          ariaLabel="Font size"
        />
        <input
          type="color"
          className="fmt-color"
          title="Text color"
          aria-label="Text color"
          defaultValue="#302b23"
          onChange={(e) => run('foreColor', e.target.value)}
        />
        <FmtBtn title="Clear formatting" onRun={() => run('removeFormat')}><IconEraser /></FmtBtn>
        <span className="toolbar-sep" />
        <FmtBtn title="Insert a clickable to-do" onRun={insertChecklistItem}><IconTodo /></FmtBtn>
        <FmtBtn title="Copy note text" onRun={copyNote}><IconCopy /></FmtBtn>
        <FmtBtn title="Paste into note" onRun={pasteNote}><IconPaste /></FmtBtn>
        <FmtBtn title="Clear note" onRun={clearNote}><IconX /></FmtBtn>
        <span className="toolbar-hint">Right-click a line for options</span>
      </div>

      <div
        ref={editorRef}
        className="note-editor"
        contentEditable
        suppressContentEditableWarning
        spellCheck
        data-placeholder="Write something… Right-click a line for bullet options."
        onInput={syncHtml}
        onKeyDown={onEditorKeyDown}
        onKeyUp={(e) => { saveSelection(); syncFontSize(); if (e.key === 'Enter') return; }}
        onMouseUp={() => { saveSelection(); syncFontSize(); }}
        onFocus={saveSelection}
        onMouseDown={onEditorMouseDown}
        onContextMenu={onEditorContextMenu}
        onPaste={onEditorPaste}
        onDragOver={onEditorDragOver}
        onDrop={onEditorDrop}
        onDragStart={onEditorDragStart}
        onClick={onEditorClick}
      />

      {ctxMenu &&
        createPortal(
          <div
            className="context-menu"
            style={{ left: ctxMenu.x, top: ctxMenu.y }}
            onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
            onClick={(e) => e.stopPropagation()}
          >
            {ctxMenu.hasSelection && (
              <button type="button" onClick={copySelection}>
                <IconCopy size={14} /> Copy selection
              </button>
            )}
            <button
              type="button"
              disabled={clipboardEmpty}
              title={clipboardEmpty ? 'Clipboard is empty' : 'Paste'}
              onClick={pasteFromMenu}
            >
              <IconPaste size={14} /> Paste
            </button>
            <button type="button" onClick={clearFromMenu}>
              <IconX size={14} /> Clear
            </button>
            <div className="context-divider" />
            <div className="context-title">BULLET OPTIONS</div>
            {BULLET_OPTIONS.map((option) => (
              <button key={option.id} type="button" onClick={() => applyBullet(option.id)}>
                <option.icon size={14} />
                {option.label}
              </button>
            ))}
          </div>,
          document.body
        )}

      <div className="note-foot">
        <span>{new Date(note.updatedAt).toLocaleDateString()}</span>
        <span>{note.reminder ? `⏰ ${new Date(note.reminder).toLocaleDateString()}` : 'Sticky note'}</span>
      </div>
    </article>
  );
}
