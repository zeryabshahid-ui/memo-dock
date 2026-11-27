import { useState } from 'react';
import Note from './Note';
import NoteContextMenu from './NoteContextMenu';
import { getNoteColor, stripHtml, priorities } from '../utils/themes';
import { checklistStats } from '../utils/checklist';
import { setExpandOrigin } from '../utils/motion';
import { daysLeft } from '../utils/trash';
import { IconPin, IconBell } from './Icons';

export default function NoteCard({
  note,
  expanded,
  selectMode,
  selected,
  dropTarget,
  onToggleSelect,
  onExpand,
  onCollapse,
  onAssignProject,
  onCreateProject,
  onPriority,
  onEditTitle,
  deleted,
  onRecover,
  onDeleteForever,
  ...noteProps
}) {
  const [closing, setClosing] = useState(false);
  const [ctx, setCtx] = useState(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(note.title);
  const color = getNoteColor(note.color);
  const { done, total } = checklistStats(note.html);
  const snippet = stripHtml(note.html) || 'Empty note';
  const priority = priorities[note.priority];

  const collapse = () => {
    setClosing(true);
    setTimeout(() => {
      setClosing(false);
      onCollapse();
    }, 300);
  };

  const commitTitle = () => {
    onEditTitle(titleDraft);
    setEditingTitle(false);
  };

  if (expanded && !selectMode && !deleted) {
    return (
      <div className={`note-slot expanded${closing ? ' closing' : ''}`}>
        <Note {...noteProps} note={note} onCollapse={collapse} />
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        className={`mini-card${note.pinned ? ' pinned' : ''}${selected ? ' selected' : ''}${selectMode ? ' selectable' : ''}${dropTarget ? ' drop-target' : ''}${noteProps.archived ? ' archived' : ''}${deleted ? ' deleted' : ''}`}
        data-note-project={note.projectId || 'unassigned'}
        style={{
          '--note-bg': color.bg,
          '--note-border': color.border,
          '--note-text': color.text,
        }}
        draggable={!selectMode && !deleted}
        onDragStart={(e) => {
          e.dataTransfer.setData('application/x-memodock-note', note.id);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setCtx({ x: e.clientX, y: e.clientY });
        }}
        onClick={(e) => {
          if (selectMode) {
            onToggleSelect();
            return;
          }
          // A deleted note is read-only: clicking offers Recover / Delete.
          if (deleted) {
            setCtx({ x: e.clientX, y: e.clientY });
            return;
          }
          // Remember where the card is so the expanded note can grow out of it.
          setExpandOrigin(e.currentTarget.getBoundingClientRect());
          onExpand();
        }}
        title={
          deleted
            ? 'Click to recover or delete permanently'
            : 'Click to expand · Right-click for options · Drag to a project'
        }
      >
        <div className="mini-top">
          {selectMode ? (
            <span className={`mini-check${selected ? ' checked' : ''}`}>{selected ? '✓' : ''}</span>
          ) : (
            <span className="mini-dot" />
          )}
          {priority && (
            <span className="mini-priority" style={{ background: priority.color }}>
              {priority.label}
            </span>
          )}
          <span className="mini-spacer" />
          {note.pinned && <span className="mini-pin" title="Pinned to desktop"><IconPin size={12} /></span>}
          {note.reminder && <span className="mini-bell" title="Reminder set"><IconBell size={12} /></span>}
        </div>

        {editingTitle ? (
          <input
            className="mini-title-edit"
            value={titleDraft}
            autoFocus
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitTitle();
              if (e.key === 'Escape') { setTitleDraft(note.title); setEditingTitle(false); }
            }}
          />
        ) : (
          <strong className="mini-title">{note.title || 'Untitled note'}</strong>
        )}
        <p className="mini-snippet">{snippet}</p>
        <div className="mini-foot">
          <span>{total ? `${done}/${total} tasks` : 'Sticky note'}</span>
          {deleted ? (
            <span className="mini-expiry">
              {daysLeft(note.deletedAt) === 1 ? '1 day left' : `${daysLeft(note.deletedAt)} days left`}
            </span>
          ) : (
            <span>{new Date(note.updatedAt).toLocaleDateString()}</span>
          )}
        </div>
      </button>

      {ctx && deleted && (
        <NoteContextMenu
          note={note}
          x={ctx.x}
          y={ctx.y}
          deleted
          onClose={() => setCtx(null)}
          onRecover={onRecover}
          onDeleteForever={onDeleteForever}
        />
      )}

      {ctx && !deleted && (
        <NoteContextMenu
          note={note}
          projects={noteProps.projects}
          x={ctx.x}
          y={ctx.y}
          onClose={() => setCtx(null)}
          onAssignProject={(id) => onAssignProject(note.id, id)}
          onCreateProject={() => onCreateProject(note.id)}
          onDuplicate={noteProps.onDuplicate}
          onEditName={() => { setTitleDraft(note.title); setEditingTitle(true); }}
          onPriority={(value) => onPriority(note.id, value)}
          onDelete={noteProps.onDelete}
          archived={noteProps.archived}
          onArchive={noteProps.onArchive}
          onRestore={noteProps.onRestore}
        />
      )}
    </>
  );
}
