import { useState } from 'react';
import { stripHtml } from '../utils/themes';
import {
  IconPlus, IconSearch, IconX, IconGrid, IconInbox, IconCheck, IconArchive, IconTrash,
  IconFolder, IconExternal,
} from './Icons';

// Generated from assets/logo.png by tools/make-icons.cjs; the letter mark is
// the fallback until it exists (a glob, so a missing file never breaks a build).
const brandMark = Object.values(
  import.meta.glob('../assets/brand-mark.png', { eager: true, query: '?url', import: 'default' })
)[0];

// "C:\Users\me\OneDrive\Notes" -> "C:\…\OneDrive\Notes" when it will not fit.
export function shortPath(dir = '', max = 30) {
  if (dir.length <= max) return dir;
  const sep = dir.includes('\\') ? '\\' : '/';
  const parts = dir.split(sep).filter(Boolean);
  if (parts.length <= 2) return `…${dir.slice(-max)}`;
  const tail = parts.slice(-2).join(sep);
  return `${parts[0]}${sep}…${sep}${tail}`.length <= max + 6
    ? `${parts[0]}${sep}…${sep}${tail}`
    : `…${sep}${parts[parts.length - 1]}`;
}

export default function Sidebar({
  notes,
  projects,
  activeProject,
  onProject,
  onAddProject,
  onDeleteProject,
  onReorderProjects,
  onAssignNoteToProject,
  onCreateProjectFromDrop,
  username,
  query,
  onQuery,
  onAdd,
  archiveCount = 0,
  trashCount = 0,
  dataLocation,
  onOpenDataFolder,
  onChangeDataFolder,
}) {
  const [addingProject, setAddingProject] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [dragId, setDragId] = useState(null);
  const [overId, setOverId] = useState(null);
  const [noteOver, setNoteOver] = useState(null);

  const noteDropProps = (id, projectId) => ({
    onDragOver: (e) => {
      if (e.dataTransfer.types.includes('application/x-memodock-note')) {
        e.preventDefault();
        setNoteOver(id);
      }
    },
    onDragLeave: () => setNoteOver((v) => (v === id ? null : v)),
    onDrop: (e) => {
      const noteId = e.dataTransfer.getData('application/x-memodock-note');
      if (noteId) {
        e.preventDefault();
        e.stopPropagation();
        onAssignNoteToProject(noteId, projectId);
        setNoteOver(null);
        return true;
      }
      return false;
    },
  });

  const focusNote = (id) => {
    document
      .getElementById(`note-${id}`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const liveNotes = notes.filter((n) => !n.archivedAt && !n.deletedAt);

  const countFor = (id) =>
    id === 'all'
      ? liveNotes.length
      : id === 'unassigned'
      ? liveNotes.filter((n) => !n.projectId).length
      : liveNotes.filter((n) => n.projectId === id).length;

  const submitProject = () => {
    const name = projectName.trim();
    if (!name) {
      setAddingProject(false);
      return;
    }
    onAddProject(name);
    setProjectName('');
    setAddingProject(false);
  };

  return (
    <aside className="sidebar">
      <div className="brand">
        {brandMark ? (
          <img className="brand-mark brand-logo" src={brandMark} alt="" />
        ) : (
          <div className="brand-mark">M</div>
        )}
        <div className="brand-text">
          <h2>Memo Dock</h2>
          <span>your ideas, pinned</span>
        </div>
      </div>

      <button className="new-note" type="button" onClick={onAdd}>
        <IconPlus size={15} /> New note
      </button>

      <div className="search">
        <span className="search-icon"><IconSearch size={14} /></span>
        <input
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Search notes…"
          aria-label="Search notes"
        />
        {query && (
          <button type="button" className="search-clear" onClick={() => onQuery('')} aria-label="Clear search">
            <IconX size={12} />
          </button>
        )}
      </div>

      <div className="side-label">PROJECTS</div>
      <div className="project-list">
        <button
          className={`side-row${activeProject === 'all' ? ' active' : ''}${noteOver === 'all' ? ' note-over' : ''}`}
          type="button"
          onClick={() => onProject('all')}
          {...noteDropProps('all', null)}
        >
          <span className="row-icon"><IconGrid size={14} /></span>
          <span className="row-name">All notes</span>
          <span className="row-count">{countFor('all')}</span>
        </button>

        {projects.map((project) => (
          <div
            className={`project-row${dragId === project.id ? ' dragging' : ''}${overId === project.id ? ' drop-target' : ''}${noteOver === project.id ? ' note-over' : ''}`}
            key={project.id}
            draggable
            title="Drag to reorder"
            onDragStart={(e) => {
              setDragId(project.id);
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', project.id);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              if (e.dataTransfer.types.includes('application/x-memodock-note')) setNoteOver(project.id);
              else setOverId(project.id);
            }}
            onDragLeave={() => { setOverId((v) => (v === project.id ? null : v)); setNoteOver(null); }}
            onDrop={(e) => {
              e.preventDefault();
              const noteId = e.dataTransfer.getData('application/x-memodock-note');
              if (noteId) {
                e.stopPropagation();
                onAssignNoteToProject(noteId, project.id);
              } else if (dragId && dragId !== project.id) {
                onReorderProjects(dragId, project.id);
              }
              setDragId(null);
              setOverId(null);
              setNoteOver(null);
            }}
            onDragEnd={() => { setDragId(null); setOverId(null); setNoteOver(null); }}
          >
            <button
              className={`side-row${activeProject === project.id ? ' active' : ''}`}
              type="button"
              onClick={() => onProject(project.id)}
            >
              <span className="row-dot" style={{ background: project.color }} />
              <span className="row-name">{project.name}</span>
              <span className="row-count">{countFor(project.id)}</span>
            </button>
            <button
              className="project-del"
              type="button"
              title="Delete project"
              onClick={() => onDeleteProject(project.id)}
            >
              <IconX size={11} />
            </button>
          </div>
        ))}

        {addingProject ? (
          <div className="project-add-row">
            <input
              autoFocus
              value={projectName}
              placeholder="Project name, Enter to save"
              onChange={(e) => setProjectName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitProject();
                if (e.key === 'Escape') {
                  setAddingProject(false);
                  setProjectName('');
                }
              }}
            />
            <button type="button" onClick={submitProject} aria-label="Save project">
              <IconCheck size={13} />
            </button>
          </div>
        ) : (
          <button
            className={`add-project${noteOver === 'new' ? ' note-over' : ''}`}
            type="button"
            onClick={() => setAddingProject(true)}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('application/x-memodock-note')) {
                e.preventDefault();
                setNoteOver('new');
              }
            }}
            onDragLeave={() => setNoteOver((v) => (v === 'new' ? null : v))}
            onDrop={(e) => {
              const noteId = e.dataTransfer.getData('application/x-memodock-note');
              if (noteId) {
                e.preventDefault();
                e.stopPropagation();
                onCreateProjectFromDrop(noteId);
                setNoteOver(null);
              }
            }}
          >
            <IconPlus size={13} /> New project
          </button>
        )}

        {/* Unassigned is always the last place, however many projects exist. */}
        <div className="side-divider" />
        <button
          className={`side-row${activeProject === 'unassigned' ? ' active' : ''}${noteOver === 'unassigned' ? ' note-over' : ''}`}
          type="button"
          onClick={() => onProject('unassigned')}
          {...noteDropProps('unassigned', null)}
        >
          <span className="row-icon"><IconInbox size={14} /></span>
          <span className="row-name">Unassigned</span>
          <span className="row-count">{countFor('unassigned')}</span>
        </button>
      </div>

      <div className="side-label notes-label">RECENT NOTES</div>
      <div className="note-list">
        {liveNotes.slice(0, 8).map((note) => {
          const snippet = stripHtml(note.html) || 'Empty note';
          return (
            <button
              key={note.id}
              type="button"
              className="side-note"
              onClick={() => focusNote(note.id)}
            >
              <span className="side-note-text">
                <strong>{note.title || 'Untitled note'}</strong>
                <small>{snippet}</small>
              </span>
            </button>
          );
        })}
      </div>

      <div className="side-divider" />
      <button
        className={`side-row archive-row${activeProject === 'archive' ? ' active' : ''}`}
        type="button"
        onClick={() => onProject('archive')}
      >
        <span className="row-icon"><IconArchive size={14} /></span>
        <span className="row-name">Archive</span>
        <span className="row-count">{archiveCount}</span>
      </button>
      <button
        className={`side-row trash-row${activeProject === 'trash' ? ' active' : ''}`}
        type="button"
        onClick={() => onProject('trash')}
      >
        <span className="row-icon"><IconTrash size={14} /></span>
        <span className="row-name">Recently Deleted</span>
        <span className="row-count">{trashCount}</span>
      </button>

      <div className="user-block">
        <div className="user-avatar">{username.charAt(0).toUpperCase()}</div>
        <div className="user-info">
          <strong>{username}</strong>
          {dataLocation?.dir ? (
            <button
              type="button"
              className="storage-path"
              onClick={onOpenDataFolder}
              title={`Notes are saved in:\n${dataLocation.file}\n\nClick to open this folder.`}
            >
              <IconFolder size={11} />
              <span>{shortPath(dataLocation.dir)}</span>
            </button>
          ) : (
            <span>Saved on this computer</span>
          )}
        </div>
      </div>
      {dataLocation?.dir && (
        <div className="storage-actions">
          <button type="button" onClick={onOpenDataFolder} title="Show the notes file in Explorer">
            <IconExternal size={11} /> Open folder
          </button>
          <button
            type="button"
            onClick={onChangeDataFolder}
            title="Save notes in another folder — e.g. OneDrive or Google Drive to back them up"
          >
            <IconFolder size={11} /> Change…
          </button>
        </div>
      )}
    </aside>
  );
}
