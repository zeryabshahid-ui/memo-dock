import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import Sidebar from './components/Sidebar';
import Titlebar from './components/Titlebar';
import NoteCard from './components/NoteCard';
import Dropdown from './components/Dropdown';
import { themes, priorities, applyTheme } from './utils/themes';
import { loadData, saveData } from './utils/storage';
import { uid } from './utils/id';
import { todosToHtml, migrateChecklistHtml } from './utils/checklist';
import { confirmDialog } from './utils/dialog';
import { purgeExpired, TRASH_DAYS } from './utils/trash';
import { IconInbox, IconTrash, IconRestore } from './components/Icons';

function migrateNotes(notes = []) {
  return notes.map((n) => {
    const legacy = Array.isArray(n.todos) ? n.todos : [];
    const converted =
      legacy.length && !/class="checklist"/.test(n.html || '')
        ? todosToHtml(legacy)
        : '';
    return {
      ...n,
      id: n.id || uid(),
      title: n.title || '',
      html: migrateChecklistHtml((n.html || '') + converted),
      color: n.color || 'butter',
      todos: [],
      projectId: n.projectId || null,
      priority: n.priority || 'none',
      reminder: n.reminder || null,
      reminderFired: !!n.reminderFired,
      pinned: !!n.pinned,
      archivedAt: n.archivedAt || null,
      deletedAt: n.deletedAt || null,
      desk: n.desk || null,
      createdAt: n.createdAt || Date.now(),
      updatedAt: n.updatedAt || Date.now(),
    };
  });
}

// A sticky-note edit or a reminder firing is written by the main process and
// announced with `data-changed`. Replacing the whole board with that copy used
// to throw away keystrokes the 400 ms autosave had not written yet. Keep the
// newer side of each note instead; notes the renderer no longer has (just
// deleted) stay deleted.
function mergeRemoteNotes(local, remote) {
  const byId = new Map(remote.map((n) => [n.id, n]));
  return local.map((mine) => {
    const theirs = byId.get(mine.id);
    if (!theirs) return mine;
    // Ties go to main: it owns reminder state, which it changes without an edit.
    return (theirs.updatedAt || 0) >= (mine.updatedAt || 0) ? theirs : mine;
  });
}

function sampleData() {
  const personal = uid();
  const work = uid();
  return {
    theme: 'cream',
    sortBy: 'updated',
    projects: [
      { id: personal, name: 'Personal', color: '#57d9a3' },
      { id: work, name: 'Work', color: '#6ea8fe' },
    ],
    notes: migrateNotes([
      {
        title: 'Welcome to Memo Dock 👋',
        color: 'butter',
        priority: 'high',
        projectId: personal,
        html:
          '<p>Click this card to <b>expand</b> it and start typing. Everything saves automatically.</p>' +
          '<p>Right-click any line to turn it into a bullet, number or a clickable to-do.</p>',
        todos: [
          { id: uid(), text: 'Try the formatting toolbar', done: true },
          { id: uid(), text: 'Set a reminder', done: false },
        ],
      },
      {
        title: 'Project kickoff',
        color: 'sky',
        priority: 'urgent',
        projectId: work,
        html: '<p>Prepare the agenda and share it with the team.</p>',
        todos: [{ id: uid(), text: 'Draft agenda', done: false }],
      },
    ]),
  };
}

export default function App() {
  const [notes, setNotes] = useState([]);
  const [projects, setProjects] = useState([]);
  const [theme, setTheme] = useState('cream');
  const [glassAlpha, setGlassAlpha] = useState(0.12);
  const [sortBy, setSortBy] = useState('updated');
  const [activeProject, setActiveProject] = useState('all');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [username, setUsername] = useState('You');
  const [startWithWindows, setStartWithWindows] = useState(false);
  const [projectDialog, setProjectDialog] = useState(null);
  const [projectDraft, setProjectDraft] = useState('');
  const [dropGroup, setDropGroup] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [dataLocation, setDataLocation] = useState(null);
  const saveTimer = useRef(null);
  const pendingSave = useRef(null);
  const notesRef = useRef(notes);

  useEffect(() => { notesRef.current = notes; }, [notes]);

  // ---------------------------------------------------------------- load
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const data = await loadData();
      if (cancelled) return;
      if (data && Array.isArray(data.notes)) {
        setNotes(purgeExpired(migrateNotes(data.notes)));
        setProjects(Array.isArray(data.projects) ? data.projects : []);
        if (data.theme && themes[data.theme]) setTheme(data.theme);
        if (typeof data.glassAlpha === 'number') setGlassAlpha(data.glassAlpha);
        if (data.sortBy) setSortBy(data.sortBy);
      } else {
        const seed = sampleData();
        setNotes(seed.notes);
        setProjects(seed.projects);
        setTheme(seed.theme);
        setSortBy(seed.sortBy);
      }
      setLoaded(true);
    })();
    return () => { cancelled = true; };
  }, []);

  // ---------------------------------------------------------------- theme + glass
  useEffect(() => {
    // One call sets every token for the main window; the [data-glass] block in
    // styles.css derives all glass materials from --glass-alpha.
    const t = applyTheme(document.documentElement, theme, glassAlpha);
    // Native Windows 11 backdrop: blurs the actual desktop behind the window.
    window.electronAPI?.setBackdrop?.(t.glass ? 'acrylic' : 'none');
    window.electronAPI?.setChildTheme?.(theme, glassAlpha);
  }, [theme, glassAlpha]);

  // ---------------------------------------------------------------- autosave
  useEffect(() => {
    if (!loaded) return undefined;
    clearTimeout(saveTimer.current);
    pendingSave.current = { notes, theme, glassAlpha, projects, sortBy };
    saveTimer.current = setTimeout(() => {
      pendingSave.current = null;
      saveData({ notes, theme, glassAlpha, projects, sortBy });
    }, 400);
    return () => clearTimeout(saveTimer.current);
  }, [notes, theme, glassAlpha, projects, sortBy, loaded]);

  // Write whatever the debounce is still holding, right now.
  const flushSave = async () => {
    clearTimeout(saveTimer.current);
    const data = pendingSave.current;
    pendingSave.current = null;
    if (data) await saveData(data);
  };

  // ---------------------------------------------------------------- notes folder
  const refreshDataLocation = () =>
    window.electronAPI?.getDataLocation?.().then(setDataLocation).catch(() => {});

  const openDataFolder = () => window.electronAPI?.openDataFolder?.();

  const changeDataFolder = async () => {
    if (!window.electronAPI?.chooseDataFolder) return;
    await flushSave();
    const result = await window.electronAPI.chooseDataFolder();
    if (result?.dir) setDataLocation({ dir: result.dir, file: result.file, isDefault: result.isDefault });
  };

  // ---------------------------------------------------------------- electron events
  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return undefined;
    const unsubs = [];
    if (api.getUsername) {
      api.getUsername().then((name) => name && setUsername(name)).catch(() => {});
    }
    if (api.getLoginSetting) {
      api.getLoginSetting().then(setStartWithWindows).catch(() => {});
    }
    refreshDataLocation();
    if (api.onDataChanged) {
      unsubs.push(api.onDataChanged(async () => {
        clearTimeout(saveTimer.current);
        const data = await loadData();
        if (data?.notes) {
          const remote = migrateNotes(data.notes);
          setNotes((local) => mergeRemoteNotes(local, remote));
          if (Array.isArray(data.projects)) setProjects(data.projects);
        }
      }));
    }
    if (api.onCollapseExpanded) {
      unsubs.push(api.onCollapseExpanded(() => setExpandedId(null)));
    }

    if (api.onFocusNote) {
      unsubs.push(api.onFocusNote((id) => {
        if (!id) return;
        setQuery('');
        setActiveProject('all');
        setSelectMode(false);
        setExpandedId(id);
        setTimeout(() => {
          document.getElementById(`note-${id}`)?.scrollIntoView({
            behavior: 'smooth', block: 'center',
          });
        }, 160);
      }));
    }
    return () => unsubs.forEach((fn) => fn && fn());
  }, []);

  // ---------------------------------------------------------------- click outside / Esc
  useEffect(() => {
    if (!expandedId || selectMode) return undefined;
    const onDown = (e) => {
      if (
        e.target.closest(
          '.note, .mini-card, .context-menu, .note-context-menu, .dd, .dd-portal, .theme-menu, .menu-wrap'
        )
      ) {
        return;
      }
      setExpandedId(null);
    };
    const onKey = (e) => { if (e.key === 'Escape') setExpandedId(null); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [expandedId, selectMode]);

  // Hide the floating sticky while its full note is expanded (no duplicate).
  useEffect(() => {
    if (!expandedId) return undefined;
    const note = notesRef.current.find((n) => n.id === expandedId);
    if (!note?.pinned) return undefined;
    window.electronAPI?.setDesktopNoteVisible?.(expandedId, false);
    return () => window.electronAPI?.setDesktopNoteVisible?.(expandedId, true);
  }, [expandedId]);

  // ---------------------------------------------------------------- note actions
  const addNote = () => {
    const colors = ['butter', 'mint', 'sky', 'rose', 'lilac', 'peach'];
    const color = colors[Math.floor(Math.random() * colors.length)];
    const special = ['all', 'unassigned', 'archive', 'trash'];
    const projectId = special.includes(activeProject) ? null : activeProject;
    const note = {
      id: uid(), title: 'Untitled note', html: '', color,
      projectId, priority: 'none', reminder: null, reminderFired: false,
      pinned: false, archivedAt: null, deletedAt: null, desk: null, todos: [],
      createdAt: Date.now(), updatedAt: Date.now(),
    };
    setNotes((prev) => [note, ...prev]);
    // a new note is never archived or deleted, so leave those views to show it
    if (activeProject === 'archive' || activeProject === 'trash') setActiveProject('all');
    setExpandedId(note.id);
    setSelectMode(false);
  };

  const updateNote = (id, patch) =>
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n))
    );

  // Deleting moves a note to Recently Deleted; it can be restored for
  // TRASH_DAYS days. Only "Delete permanently" / "Empty" remove it for good.
  const trashNotes = (ids) => {
    const now = Date.now();
    ids.forEach((id) => window.electronAPI?.toggleDesktopNote?.(id, false));
    setNotes((prev) =>
      prev.map((n) =>
        ids.includes(n.id) ? { ...n, deletedAt: now, pinned: false, updatedAt: now } : n
      )
    );
    if (ids.includes(expandedId)) setExpandedId(null);
  };

  const deleteNote = (id) => trashNotes([id]);

  const recoverNotes = (ids) => {
    const now = Date.now();
    setNotes((prev) =>
      prev.map((n) => (ids.includes(n.id) ? { ...n, deletedAt: null, updatedAt: now } : n))
    );
  };

  const deleteForever = async (ids) => {
    if (!ids.length) return false;
    const ok = await confirmDialog(
      ids.length === 1
        ? 'Delete this note permanently? This cannot be undone.'
        : `Delete ${ids.length} notes permanently? This cannot be undone.`,
      'Delete permanently?',
      'Delete',
      'Cancel'
    );
    if (!ok) return false;
    setNotes((prev) => prev.filter((n) => !ids.includes(n.id)));
    return true;
  };

  const emptyTrash = () =>
    deleteForever(notesRef.current.filter((n) => n.deletedAt).map((n) => n.id));

  // Archive keeps a finished note on disk without cluttering the board.
  const archiveNote = (id) => {
    updateNote(id, { archivedAt: Date.now(), pinned: false });
    window.electronAPI?.toggleDesktopNote?.(id, false);
    if (expandedId === id) setExpandedId(null);
  };

  const restoreNote = (id) => updateNote(id, { archivedAt: null });

  const duplicateNote = (id) =>
    setNotes((prev) => {
      const index = prev.findIndex((n) => n.id === id);
      if (index === -1) return prev;
      const source = prev[index];
      const copy = {
        ...source,
        id: uid(),
        title: `${source.title || 'Untitled note'} (copy)`,
        pinned: false,
        reminderFired: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      const next = [...prev];
      next.splice(index + 1, 0, copy);
      return next;
    });

  const togglePin = (id, pinned) => {
    const note = notesRef.current.find((n) => n.id === id);
    updateNote(id, { pinned });
    // Send the note along: a note created seconds ago may not have been
    // autosaved yet, and the main process needs its content to open the sticky.
    window.electronAPI?.toggleDesktopNote?.(
      id,
      pinned,
      note ? { ...note, pinned } : null
    );
  };

  // ---------------------------------------------------------------- multi-select
  const toggleSelected = (id) =>
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );

  const endSelection = () => {
    setSelectedIds([]);
    setSelectMode(false);
    setExpandedId(null);
  };

  // On the board this moves notes to Recently Deleted; inside Recently Deleted
  // it removes them for good.
  const deleteSelected = async () => {
    if (activeProject === 'trash') {
      if (await deleteForever(selectedIds)) endSelection();
      return;
    }
    trashNotes(selectedIds);
    endSelection();
  };

  const recoverSelected = () => {
    recoverNotes(selectedIds);
    endSelection();
  };

  // ---------------------------------------------------------------- projects
  const addProject = (nameArg) => {
    const raw = nameArg !== undefined ? nameArg : window.prompt('Project name:');
    const name = (raw || '').trim();
    if (!name) return;
    const colors = ['#57d9a3', '#6ea8fe', '#e9a13b', '#e2609a', '#b39dff', '#ff8f6b'];
    const project = {
      id: uid(),
      name,
      color: colors[projects.length % colors.length],
    };
    setProjects((prev) => [...prev, project]);
    setActiveProject(project.id);
    return project.id;
  };

  const toggleStartWithWindows = async (value) => {
    setStartWithWindows(value);
    const result = await window.electronAPI?.setLoginSetting?.(value);
    if (result && typeof result.enabled === 'boolean') {
      setStartWithWindows(result.enabled);
    }
  };

  const assignNoteToProject = (noteId, projectId) =>
    updateNote(noteId, { projectId });

  const setNotePriority = (noteId, priority) =>
    updateNote(noteId, { priority });

  const setNoteTitle = (noteId, title) =>
    updateNote(noteId, { title: title.trim() || 'Untitled note' });

  const openProjectDialog = (noteId = null) => {
    setProjectDraft('');
    setProjectDialog({ noteId });
  };

  const submitProjectDialog = () => {
    const name = projectDraft.trim();
    if (!name) return;
    const id = addProject(name);
    if (projectDialog?.noteId) assignNoteToProject(projectDialog.noteId, id);
    setProjectDialog(null);
    setProjectDraft('');
  };

  const reorderProjects = (fromId, toId) => {
    setProjects((prev) => {
      const from = prev.findIndex((p) => p.id === fromId);
      const to = prev.findIndex((p) => p.id === toId);
      if (from < 0 || to < 0 || from === to) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const deleteProject = async (id) => {
    const ok = await confirmDialog(
      'Delete this project? Notes will move to Unassigned.',
      'Delete project?',
      'Delete',
      'Cancel'
    );
    if (!ok) return;
    setProjects((prev) => prev.filter((p) => p.id !== id));
    setNotes((prev) =>
      prev.map((n) => (n.projectId === id ? { ...n, projectId: null } : n))
    );
    if (activeProject === id) setActiveProject('all');
  };

  // ---------------------------------------------------------------- filtering / sorting
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const inArchive = activeProject === 'archive';
    const inTrash = activeProject === 'trash';
    return notes.filter((n) => {
      // deleted notes only live in Recently Deleted, and vice versa
      if (inTrash ? !n.deletedAt : !!n.deletedAt) return false;
      // archived notes only live in the Archive view, and vice versa
      if (!inTrash && (inArchive ? !n.archivedAt : !!n.archivedAt)) return false;
      if (!inArchive && !inTrash) {
        const inProject =
          activeProject === 'all'
            ? true
            : activeProject === 'unassigned'
            ? !n.projectId
            : n.projectId === activeProject;
        if (!inProject) return false;
      }
      if (!q) return true;
      return n.title.toLowerCase().includes(q) || n.html.toLowerCase().includes(q);
    });
  }, [notes, activeProject, query]);

  const sorted = useMemo(() => {
    const list = [...visible];
    // Recently Deleted always lists the most recently deleted first.
    if (activeProject === 'trash') return list.sort((a, b) => b.deletedAt - a.deletedAt);
    switch (sortBy) {
      case 'priority':
        list.sort(
          (a, b) =>
            (priorities[b.priority]?.rank ?? -1) -
              (priorities[a.priority]?.rank ?? -1) ||
            b.updatedAt - a.updatedAt
        );
        break;
      case 'title':
        list.sort((a, b) =>
          (a.title || 'Untitled').localeCompare(b.title || 'Untitled')
        );
        break;
      case 'created':
        list.sort((a, b) => b.createdAt - a.createdAt);
        break;
      case 'projects':
        list.sort((a, b) => {
          const an = projects.find((p) => p.id === a.projectId)?.name || 'Unassigned';
          const bn = projects.find((p) => p.id === b.projectId)?.name || 'Unassigned';
          return an.localeCompare(bn) || b.updatedAt - a.updatedAt;
        });
        break;
      default:
        list.sort((a, b) => b.updatedAt - a.updatedAt);
    }
    return list;
  }, [visible, sortBy, projects, activeProject]);

  // Keep the expanded note in the first row, with everything else below it.
  const displayNotes = useMemo(() => {
    if (!expandedId) return sorted;
    const index = sorted.findIndex((n) => n.id === expandedId);
    if (index <= 0) return sorted;
    const next = [...sorted];
    const [open] = next.splice(index, 1);
    return [open, ...next];
  }, [sorted, expandedId]);

  const groups = useMemo(() => {
    // Projects in sidebar order, then Unassigned always last.
    const list = [...projects, { id: 'unassigned', name: 'Unassigned', color: '#8a8a8a' }];
    return list
      .map((g) => ({
        ...g,
        notes: displayNotes.filter((n) =>
          g.id === 'unassigned' ? !n.projectId : n.projectId === g.id
        ),
      }))
      .filter((g) => g.notes.length);
  }, [projects, displayNotes]);

  // ---- drag a note onto a group in the grouped board ---------------------
  const groupIdFor = (target) => {
    const groupEl = target?.closest?.('[data-group-id]');
    if (groupEl) return groupEl.dataset.groupId;
    const cardEl = target?.closest?.('[data-note-project]');
    if (cardEl) return cardEl.dataset.noteProject;
    return null;
  };

  const onBoardDragOver = (e) => {
    if (sortBy !== 'projects' || activeProject === 'trash') return;
    if (!e.dataTransfer.types.includes('application/x-memodock-note')) return;
    const groupId = groupIdFor(e.target);
    if (!groupId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDropGroup(groupId);
  };

  const onBoardDragLeave = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setDropGroup(null);
  };

  const onBoardDrop = (e) => {
    if (sortBy !== 'projects' || activeProject === 'trash') return;
    const noteId = e.dataTransfer.getData('application/x-memodock-note');
    const groupId = groupIdFor(e.target) || dropGroup;
    setDropGroup(null);
    if (!noteId || !groupId) return;
    e.preventDefault();
    e.stopPropagation();
    assignNoteToProject(noteId, groupId === 'unassigned' ? null : groupId);
  };

  const inTrash = activeProject === 'trash';
  const grouped = sortBy === 'projects' && !inTrash;

  const renderCard = (note) => (
    <NoteCard
      key={note.id}
      note={note}
      projects={projects}
      expanded={expandedId === note.id}
      selectMode={selectMode}
      selected={selectedIds.includes(note.id)}
      dropTarget={grouped && dropGroup === (note.projectId || 'unassigned')}
      archived={!!note.archivedAt}
      deleted={!!note.deletedAt}
      onRecover={() => recoverNotes([note.id])}
      onDeleteForever={() => deleteForever([note.id])}
      onToggleSelect={() => toggleSelected(note.id)}
      onExpand={() => setExpandedId(note.id)}
      onCollapse={() => setExpandedId(null)}
      onChange={(patch) => updateNote(note.id, patch)}
      onDelete={() => deleteNote(note.id)}
      onArchive={() => archiveNote(note.id)}
      onRestore={() => restoreNote(note.id)}
      onDuplicate={() => duplicateNote(note.id)}
      onPin={(pinned) => togglePin(note.id, pinned)}
      onAssignProject={assignNoteToProject}
      onCreateProject={openProjectDialog}
      onPriority={setNotePriority}
      onEditTitle={(title) => setNoteTitle(note.id, title)}
    />
  );

  const projectName =
    activeProject === 'all'
      ? 'All notes'
      : activeProject === 'unassigned'
      ? 'Unassigned'
      : activeProject === 'archive'
      ? 'Archive'
      : inTrash
      ? 'Recently Deleted'
      : projects.find((p) => p.id === activeProject)?.name || 'Project';

  const trashCount = notes.filter((n) => n.deletedAt).length;

  const sortOptions = [
    { value: 'updated', label: 'Last updated' },
    { value: 'created', label: 'Date created' },
    { value: 'priority', label: 'Priority' },
    { value: 'projects', label: 'By Project' },
    { value: 'title', label: 'Title A–Z' },
  ];

  if (!loaded) return <div className="loading">Opening Memo Dock…</div>;

  return (
    <div className="app-root">
      <Titlebar
        theme={theme}
        onTheme={setTheme}
        glassAlpha={glassAlpha}
        onGlassAlpha={setGlassAlpha}
        isGlass={!!themes[theme]?.glass}
        isIOS={theme === 'iosglass'}
        startWithWindows={startWithWindows}
        onToggleStart={toggleStartWithWindows}
        dataLocation={dataLocation}
        onOpenDataFolder={openDataFolder}
        onChangeDataFolder={changeDataFolder}
      />
      <div className="app-body">
        <Sidebar
          notes={notes}
          projects={projects}
          activeProject={activeProject}
          onProject={setActiveProject}
          onAddProject={addProject}
          onDeleteProject={deleteProject}
          onReorderProjects={reorderProjects}
          onAssignNoteToProject={assignNoteToProject}
          onCreateProjectFromDrop={openProjectDialog}
          username={username}
          query={query}
          onQuery={setQuery}
          onAdd={addNote}
          archiveCount={notes.filter((n) => n.archivedAt && !n.deletedAt).length}
          trashCount={trashCount}
          dataLocation={dataLocation}
          onOpenDataFolder={openDataFolder}
          onChangeDataFolder={changeDataFolder}
        />

        <main className="main">
          <header className="topbar">
            <div>
              <h1>{projectName}</h1>
              <p>
                {visible.length} {visible.length === 1 ? 'note' : 'notes'} ·{' '}
                {inTrash
                  ? `kept for ${TRASH_DAYS} days, then deleted permanently`
                  : activeProject === 'archive'
                  ? 'archived'
                  : 'autosaved locally'}
              </p>
            </div>
            <div className="topbar-actions">
              {!inTrash && (
                <label className="sort-control">
                  <span>Sort</span>
                  <Dropdown
                    value={sortBy}
                    options={sortOptions}
                    onChange={setSortBy}
                    className="dd-sort"
                    ariaLabel="Sort notes"
                  />
                </label>
              )}
              <button
                type="button"
                className={`select-btn${selectMode ? ' active' : ''}`}
                onClick={() => {
                  setSelectMode((v) => !v);
                  setSelectedIds([]);
                  setExpandedId(null);
                }}
              >
                {selectMode ? 'Done' : inTrash ? 'Select' : 'Delete'}
              </button>
              {inTrash ? (
                <button
                  className="primary-btn danger-btn"
                  type="button"
                  disabled={!trashCount}
                  onClick={emptyTrash}
                >
                  <IconTrash size={13} /> Empty
                </button>
              ) : (
                <button className="primary-btn" type="button" onClick={addNote}>
                  <span>＋</span> New note
                </button>
              )}
            </div>
          </header>

          {selectMode && (
            <div className="selection-bar">
              <strong>{selectedIds.length} selected</strong>
              <button type="button" onClick={() => setSelectedIds(sorted.map((n) => n.id))}>
                Select all
              </button>
              <button type="button" onClick={() => setSelectedIds([])}>Clear</button>
              <span className="selection-spacer" />
              {inTrash && (
                <button
                  type="button"
                  className="recover-selected"
                  disabled={!selectedIds.length}
                  onClick={recoverSelected}
                >
                  <IconRestore size={13} /> Recover
                </button>
              )}
              <button
                type="button"
                className="delete-selected"
                disabled={!selectedIds.length}
                onClick={deleteSelected}
              >
                <IconTrash size={13} /> {inTrash ? 'Delete permanently' : 'Delete selected'}
              </button>
              <button
                type="button"
                onClick={() => { setSelectMode(false); setSelectedIds([]); }}
              >
                Cancel
              </button>
            </div>
          )}

          {sorted.length === 0 ? (
            <div className="empty">
              <div className="empty-icon">
                {inTrash ? <IconTrash size={26} /> : <IconInbox size={26} />}
              </div>
              <h2>
                {query
                  ? 'No matching notes'
                  : activeProject === 'archive'
                  ? 'Nothing archived'
                  : inTrash
                  ? 'No recently deleted notes'
                  : 'Nothing here yet'}
              </h2>
              <p>
                {query
                  ? 'Try a different search term.'
                  : activeProject === 'archive'
                  ? 'Archived notes are kept here and can be restored any time.'
                  : inTrash
                  ? `Deleted notes stay here for ${TRASH_DAYS} days so you can recover them.`
                  : 'Create a note and start pinning ideas.'}
              </p>
              {!query && activeProject !== 'archive' && !inTrash && (
                <button className="primary-btn" type="button" onClick={addNote}>
                  Create a note
                </button>
              )}
            </div>
          ) : (
            <div
              className="board"
              onDragOver={onBoardDragOver}
              onDragLeave={onBoardDragLeave}
              onDrop={onBoardDrop}
            >
              {grouped
                ? groups.map((group) => (
                    <Fragment key={group.id}>
                      <div
                        className={`board-group${dropGroup === group.id ? ' drop-target' : ''}`}
                        data-group-id={group.id}
                      >
                        <span className="group-dot" style={{ background: group.color }} />
                        <strong>{group.name}</strong>
                        <span className="group-line" />
                        <span className="group-count">{group.notes.length}</span>
                      </div>
                      {group.notes.map(renderCard)}
                    </Fragment>
                  ))
                : displayNotes.map(renderCard)}
            </div>
          )}
        </main>
      </div>

      {projectDialog && (
        <div className="modal-backdrop" onMouseDown={() => setProjectDialog(null)}>
          <div className="project-modal" onMouseDown={(e) => e.stopPropagation()}>
            <h2>Create Project</h2>
            <p>Enter a name for the new project.</p>
            <input
              autoFocus
              value={projectDraft}
              placeholder="Project name"
              onChange={(e) => setProjectDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitProjectDialog();
                if (e.key === 'Escape') setProjectDialog(null);
              }}
            />
            <div className="modal-actions">
              <button type="button" onClick={() => setProjectDialog(null)}>Cancel</button>
              <button type="button" className="primary-btn" onClick={submitProjectDialog}>Create</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
