import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { priorityKeys, priorities } from '../utils/themes';
import {
  IconDuplicate, IconX, IconPencil, IconFolder, IconPlus, IconFlag, IconArchive,
  IconRestore, IconTrash,
} from './Icons';

export default function NoteContextMenu({
  note,
  projects,
  x,
  y,
  onClose,
  onAssignProject,
  onCreateProject,
  onDuplicate,
  onEditName,
  onPriority,
  onDelete,
  archived,
  onArchive,
  onRestore,
  deleted,
  onRecover,
  onDeleteForever,
}) {
  const [submenu, setSubmenu] = useState(null);

  useEffect(() => {
    const close = () => onClose();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
  const position = {
    left: Math.min(x, window.innerWidth - 220),
    top: Math.min(y, window.innerHeight - (deleted ? 110 : 300)),
  };

  if (deleted) {
    return createPortal(
      <div
        className="note-context-menu"
        style={position}
        onMouseDown={stop}
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="ncm-item" onClick={() => { onRecover(); onClose(); }}>
          <IconRestore size={14} /> Recover Note
        </button>
        <button
          type="button"
          className="ncm-item danger"
          onClick={() => { onClose(); onDeleteForever(); }}
        >
          <IconTrash size={14} /> Delete Permanently
        </button>
      </div>,
      document.body
    );
  }

  return createPortal(
    <div
      className="note-context-menu"
      style={position}
      onMouseDown={stop}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="ncm-item has-sub" onClick={() => setSubmenu(submenu === 'project' ? null : 'project')}>
        <IconFolder size={14} /> Assign Project <span className="ncm-arrow">›</span>
      </div>
      {submenu === 'project' && (
        <div className="ncm-sub">
          <button type="button" onClick={() => { onAssignProject(null); onClose(); }}>
            <span className="ncm-dot muted" /> Unassigned
          </button>
          {projects.map((p) => (
            <button
              key={p.id}
              type="button"
              className={note.projectId === p.id ? 'active' : ''}
              onClick={() => { onAssignProject(p.id); onClose(); }}
            >
              <span className="ncm-dot" style={{ background: p.color }} /> {p.name}
            </button>
          ))}
          <button type="button" className="ncm-create" onClick={() => { onCreateProject(); onClose(); }}>
            <IconPlus size={13} /> Create Project…
          </button>
        </div>
      )}

      <button type="button" className="ncm-item" onClick={() => { onDuplicate(); onClose(); }}>
        <IconDuplicate size={14} /> Duplicate Note
      </button>
      <button type="button" className="ncm-item" onClick={() => { onEditName(); onClose(); }}>
        <IconPencil size={14} /> Edit Name
      </button>

      <div className="ncm-item has-sub" onClick={() => setSubmenu(submenu === 'priority' ? null : 'priority')}>
        <IconFlag size={14} /> Change Priority <span className="ncm-arrow">›</span>
      </div>
      {submenu === 'priority' && (
        <div className="ncm-sub">
          <button type="button" onClick={() => { onPriority('none'); onClose(); }}>None</button>
          {priorityKeys.map((key) => (
            <button
              key={key}
              type="button"
              className={note.priority === key ? 'active' : ''}
              onClick={() => { onPriority(key); onClose(); }}
            >
              <span className="ncm-dot" style={{ background: priorities[key].color }} />
              {priorities[key].label}
            </button>
          ))}
        </div>
      )}

      {archived ? (
        <button
          type="button"
          className="ncm-item"
          onClick={() => { onRestore(); onClose(); }}
        >
          <IconArchive size={14} /> Restore to board
        </button>
      ) : (
        <button
          type="button"
          className="ncm-item"
          onClick={() => { onArchive(); onClose(); }}
        >
          <IconArchive size={14} /> Archive Note
        </button>
      )}

      <button type="button" className="ncm-item danger" onClick={() => { onDelete(); onClose(); }}>
        <IconX size={14} /> Delete Note
      </button>
    </div>,
    document.body
  );
}
