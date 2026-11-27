import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { applyTheme, getNoteColor } from './utils/themes';
import { IconPin, IconMinus, IconDots, IconX, IconPlus, IconExternal } from './components/Icons';
import './desktop.css';

const EDGES = ['top', 'bottom', 'left', 'right', 'top-left', 'top-right', 'bottom-left', 'bottom-right'];

function DesktopNote() {
  const [note, setNote] = useState(null);
  const [theme, setTheme] = useState('cream');
  const [glassAlpha, setGlassAlpha] = useState(0.12);
  const [titleEditable, setTitleEditable] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const editorRef = useRef(null);
  const titleRef = useRef(null);
  const moreRef = useRef(null);

  useEffect(() => {
    let off;
    let offTheme;
    window.childAPI.getPayload().then((payload) => {
      if (!payload) return;
      if (payload.theme) {
        setTheme(payload.theme.theme || 'cream');
        setGlassAlpha(payload.theme.glassAlpha ?? 0.12);
      }
      if (payload.note) {
        // The editor is not mounted yet (the first render is the loading state),
        // so the body is seeded by the effect below once `note` exists.
        setNote(payload.note);
      }
    });
    if (window.childAPI.onNoteUpdated) {
      off = window.childAPI.onNoteUpdated((updated) => {
        setNote(updated);
        if (editorRef.current && document.activeElement !== editorRef.current) {
          editorRef.current.innerHTML = updated.html || '';
        }
      });
    }
    if (window.childAPI.onThemeUpdated) {
      offTheme = window.childAPI.onThemeUpdated((t) => {
        setTheme(t.theme || 'cream');
        setGlassAlpha(t.glassAlpha ?? 0.12);
      });
    }
    return () => { off?.(); offTheme?.(); };
  }, []);

  // Same token pipeline as the main window, so the floating note can never
  // disagree with the board about accents, radii or glass material.
  useEffect(() => { applyTheme(document.documentElement, theme, glassAlpha); }, [theme, glassAlpha]);

  // Seed the editor as soon as it is mounted (it is absent on the loading
  // render) and whenever a different note is loaded, without stealing the caret.
  useEffect(() => {
    const el = editorRef.current;
    if (!el || !note) return;
    if (document.activeElement === el) return;
    el.innerHTML = note.html || '';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note?.id]);

  useEffect(() => {
    if (!showMore) return undefined;
    const close = (e) => {
      // Same trap as the board: closing on any mousedown kills the item's click.
      if (moreRef.current?.contains(e.target)) return;
      setShowMore(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [showMore]);

  if (!note) return <div className="child-loading">…</div>;

  const color = getNoteColor(note.color);
  const patch = (p) => {
    setNote((n) => ({ ...n, ...p }));
    window.childAPI.updateNote(p);
  };
  const syncHtml = (html) => patch({ html });

  const enableTitle = () => {
    setTitleEditable(true);
    setTimeout(() => {
      const el = titleRef.current;
      if (!el) return;
      el.focus();
      const len = el.value.length;
      el.setSelectionRange(len, len);
    }, 0);
  };

  // The checkbox is drawn by CSS, so the hit area is the item's left padding.
  const toggleCheck = (e) => {
    const el = editorRef.current;
    if (!el) return;
    const li = e.target?.closest?.('li');
    if (!li || !el.contains(li)) return;
    if (!li.parentElement?.classList?.contains('checklist')) return;
    const rect = li.getBoundingClientRect();
    if (e.clientX - rect.left > 24) return;
    e.preventDefault();
    const done = li.getAttribute('data-done') === 'true';
    li.setAttribute('data-done', done ? 'false' : 'true');
    syncHtml(el.innerHTML);
  };

  // Enter inside a to-do continues the list natively; the browser copies the
  // item's attributes when it splits, so clear "done" on the new item.
  const onEditorKeyDown = (e) => {
    if (e.key !== 'Enter' || e.shiftKey) return;
    const sel = window.getSelection();
    let node = sel?.anchorNode;
    node = node?.nodeType === 3 ? node.parentElement : node;
    const li = node?.closest?.('li');
    if (!li || !li.parentElement?.classList?.contains('checklist')) return;
    setTimeout(() => {
      const s = window.getSelection();
      let n = s?.anchorNode;
      n = n?.nodeType === 3 ? n.parentElement : n;
      const current = n?.closest?.('li');
      if (current && current.parentElement?.classList?.contains('checklist')) {
        current.setAttribute('data-done', 'false');
        syncHtml(editorRef.current.innerHTML);
      }
    }, 0);
  };

  const startResize = (e, edge) => {
    e.preventDefault();
    e.stopPropagation();
    let sx = e.clientX;
    let sy = e.clientY;
    const move = (ev) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      if (dx || dy) window.childAPI.resizeBy(dx, dy, edge);
      sx = ev.clientX;
      sy = ev.clientY;
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  return (
    <div
      className="desk-note"
      style={{
        '--note-bg': color.bg,
        '--note-border': color.border,
        '--note-text': color.text,
      }}
    >
      <div className="desk-head" onClick={() => window.childAPI.focusNote()}>
        <span className="desk-pin"><IconPin size={11} /></span>
        <input
          ref={titleRef}
          className="desk-title"
          value={note.title}
          placeholder="Untitled note"
          readOnly={!titleEditable}
          title="Right-click to edit the title"
          onChange={(e) => patch({ title: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
          onBlur={() => setTitleEditable(false)}
          onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); enableTitle(); }}
          onClick={(e) => e.stopPropagation()}
        />
        <div className="desk-actions">
          <button
            title="Minimize (hides app to tray)"
            aria-label="Minimize to tray"
            onClick={(e) => { e.stopPropagation(); window.childAPI.minimize(); }}
          >
            <IconMinus size={12} />
          </button>
          <button
            className="desk-more"
            title="More options"
            aria-label="More options"
            onClick={(e) => { e.stopPropagation(); setShowMore((v) => !v); }}
          >
            <IconDots size={13} />
          </button>
          <button
            className="desk-close"
            title="Remove pinned note"
            aria-label="Remove pinned note"
            onClick={(e) => { e.stopPropagation(); window.childAPI.close(); }}
          >
            <IconX size={12} />
          </button>
          {showMore && (
            <div className="desk-more-menu" ref={moreRef} onClick={(e) => e.stopPropagation()}>
              <button onClick={() => { window.childAPI.zoomBy(-0.1); setShowMore(false); }}>
                <IconMinus size={13} /> Zoom out
              </button>
              <button onClick={() => { window.childAPI.zoomBy(0.1); setShowMore(false); }}>
                <IconPlus size={13} /> Zoom in
              </button>
              <button onClick={() => { window.childAPI.focusNote(); setShowMore(false); }}>
                <IconExternal size={13} /> Open in Memo Dock
              </button>
              <button onClick={() => { window.childAPI.unpin(); setShowMore(false); }}>
                <IconPin size={13} /> Unpin from desktop
              </button>
            </div>
          )}
        </div>
      </div>

      <div
        ref={editorRef}
        className="desk-editor"
        contentEditable
        suppressContentEditableWarning
        spellCheck
        data-placeholder="Type here…"
        onInput={(e) => syncHtml(e.currentTarget.innerHTML)}
        onMouseDown={toggleCheck}
        onKeyDown={onEditorKeyDown}
      />

      <div className="desk-foot">
        <span>Right-click the title to rename</span>
        <span>Drag edges to resize</span>
      </div>

      {EDGES.map((edge) => (
        <div
          key={edge}
          className={`desk-resize ${edge}`}
          onMouseDown={(e) => startResize(e, edge)}
        />
      ))}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<DesktopNote />);
