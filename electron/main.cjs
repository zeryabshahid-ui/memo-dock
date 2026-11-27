const { app, BrowserWindow, ipcMain, screen, clipboard, Tray, Menu, dialog, shell, nativeImage } = require('electron');
const { pathToFileURL } = require('url');
const path = require('path');
const fs = require('fs');
const os = require('os');

const isDev = !!process.env.MEMODOCK_DEV;
const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

// Name the app before anything asks for a path, so per-user data lands in
// %APPDATA%\Memo Dock. MEMODOCK_PROFILE points the whole profile somewhere else
// (used to test a fresh install without touching the real one).
app.setName('Memo Dock');
const PROFILE_OVERRIDE = process.env.MEMODOCK_PROFILE
  ? path.resolve(process.env.MEMODOCK_PROFILE)
  : null;
if (PROFILE_OVERRIDE) app.setPath('userData', PROFILE_OVERRIDE);
// Same id as the installer's appId: taskbar button, pins and notifications are
// grouped under Memo Dock with its icon instead of a generic Electron entry.
app.setAppUserModelId('app.memodock.desktop');

// One Memo Dock at a time. Two copies would each keep their own copy of the
// notes in memory and overwrite each other's saves; a second launch just
// brings the running window forward.
const isPrimaryInstance = app.requestSingleInstanceLock();
if (!isPrimaryInstance) {
  app.quit();
} else {
  app.on('second-instance', () => showMainWindow());
}

const DATA_NAME = 'memo-dock-data.json';
const LEGACY_DATA_NAME = 'noteboard-data.json';
let dataDir = null;
let DATA_FILE = null;
const PRELOAD = path.join(__dirname, 'preload.cjs');
const CHILD_PRELOAD = path.join(__dirname, 'childPreload.cjs');

let mainWindow = null;
let tray = null;
let isQuitting = false;
let latestData = null;
let childTheme = { theme: 'cream', glassAlpha: 0.12 };
let reminderTimer = null;

const desktopNotes = new Map(); // noteId -> BrowserWindow
const toastWindows = new Map(); // noteId -> BrowserWindow
const childMeta = new Map(); // key -> { type, noteId }
const firedReminders = new Set(); // noteIds already alerted this session

const makeKey = () => Math.random().toString(36).slice(2);
const assetPath = (...names) =>
  names.map((name) => path.join(ROOT, 'assets', name)).find((p) => fs.existsSync(p));
const APP_ICON = assetPath('icon.ico', 'icon.png');

// ---------------------------------------------------------------- sticky bounds
// Floating notes remember where they were put and snap to a grid, so a desk
// full of stickies survives a restart instead of reshuffling.
const GRID = 20;
const boundsTimers = new WeakMap();
// 1×1 transparent PNG, enough for startDrag's required icon argument.
const DRAG_ICON =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const snapValue = (value) => Math.round(value / GRID) * GRID;

function clampToDisplays(bounds) {
  const displays = screen.getAllDisplays();
  const width = Math.max(200, Math.round(bounds.width || 270));
  const height = Math.max(170, Math.round(bounds.height || 250));
  const fits = (area) => ({
    x: Math.min(Math.max(bounds.x, area.x - width + 60), area.x + area.width - 60),
    y: Math.min(Math.max(bounds.y, area.y - 20), area.y + area.height - 40),
  });
  // keep the note on whichever display it was last placed
  const target = displays.find((d) => {
    const a = d.workArea;
    return bounds.x + width / 2 >= a.x && bounds.x + width / 2 <= a.x + a.width &&
      bounds.y + height / 2 >= a.y && bounds.y + height / 2 <= a.y + a.height;
  }) || screen.getPrimaryDisplay();
  const pos = fits(target.workArea);
  return { x: pos.x, y: pos.y, width, height };
}

function persistNoteBounds(win, noteId) {
  const note = getNote(noteId);
  if (!note || !latestData || !win || win.isDestroyed()) return;
  const b = win.getBounds();
  note.desk = { x: b.x, y: b.y, width: b.width, height: b.height };
  writeData(latestData);
}

function scheduleNoteBounds(win, noteId) {
  if (!win || win.isDestroyed()) return;
  clearTimeout(boundsTimers.get(win));
  boundsTimers.set(win, setTimeout(() => {
    if (!win.isDestroyed()) {
      // snap once the drag has settled, then remember the result
      const b = win.getBounds();
      const sx = snapValue(b.x);
      const sy = snapValue(b.y);
      if (sx !== b.x || sy !== b.y) win.setBounds({ ...b, x: sx, y: sy });
      persistNoteBounds(win, noteId);
    }
  }, 350));
}

// ---------------------------------------------------------------- window shape
// CSS border-radius cannot clip a native window, so the rounded corners were
// being painted over by the acrylic material / desktop in each corner. Windows
// lets us set the real window region, which clips everything — material
// included. Corners are approximated with 1px strips only where the arc is.
const MAIN_RADIUS = 12;
const CHILD_RADIUS = 18;
const TOAST_RADIUS = 16;
const shapeTimers = new WeakMap();

function roundedShape(width, height, radius) {
  const r = Math.max(0, Math.min(radius, Math.floor(Math.min(width, height) / 2)));
  if (!r) return [{ x: 0, y: 0, width, height }];
  const rects = [];
  const insetFor = (dy) => Math.round(r - Math.sqrt(Math.max(0, r * r - dy * dy)));
  for (let y = 0; y < r; y += 1) {
    const inset = insetFor(r - y - 0.5);
    rects.push({ x: inset, y, width: width - inset * 2, height: 1 });
  }
  rects.push({ x: 0, y: r, width, height: Math.max(0, height - r * 2) });
  for (let y = height - r; y < height; y += 1) {
    const inset = insetFor(y - (height - r) + 0.5);
    rects.push({ x: inset, y, width: width - inset * 2, height: 1 });
  }
  return rects;
}

function applyWindowShape(win, radius) {
  if (!win || win.isDestroyed() || typeof win.setShape !== 'function') return;
  try {
    if (typeof win.isMaximized === 'function' && win.isMaximized()) {
      win.setShape([]);
      return;
    }
    const [width, height] = win.getContentSize();
    win.setShape(roundedShape(width, height, radius));
  } catch (err) {
    console.error('Memo Dock: setShape failed', err);
  }
}

// Resizing fires continuously; re-shape once the drag settles.
function scheduleShape(win, radius) {
  if (!win || win.isDestroyed()) return;
  clearTimeout(shapeTimers.get(win));
  shapeTimers.set(win, setTimeout(() => applyWindowShape(win, radius), 60));
}

function watchShape(win, radius) {
  applyWindowShape(win, radius);
  win.on('resize', () => scheduleShape(win, radius));
  win.on('maximize', () => applyWindowShape(win, radius));
  win.on('unmaximize', () => scheduleShape(win, radius));
  win.on('restore', () => scheduleShape(win, radius));
  win.on('enter-full-screen', () => applyWindowShape(win, radius));
  win.on('leave-full-screen', () => scheduleShape(win, radius));
}

// ---------------------------------------------------------------- autostart
// "Start with Windows" used to be a one-way door: the app re-enabled itself on
// every launch, and it read the login item without the path/args it registered
// with, so the menu checkbox could not see its own entry (unchecked, yet the
// app still autostarted). Read and write now use identical arguments, and the
// user's choice is stored in the data file and honoured from then on.
function loginItemArgs() {
  return app.isPackaged ? {} : { path: process.execPath, args: [app.getAppPath()] };
}

function readLoginItem() {
  try {
    return !!app.getLoginItemSettings(loginItemArgs()).openAtLogin;
  } catch (err) {
    console.error('Memo Dock: reading autostart failed', err);
    return false;
  }
}

function writeLoginItem(enabled) {
  try {
    app.setLoginItemSettings({ ...loginItemArgs(), openAtLogin: !!enabled });
    return { ok: true, enabled: readLoginItem() };
  } catch (err) {
    console.error('Memo Dock: writing autostart failed', err);
    return { ok: false, enabled: readLoginItem(), error: err.message };
  }
}

let pendingStartChoice = null;

function storeAutostartChoice(enabled) {
  // Before the renderer has saved once there is no data object to write to;
  // hold the choice and fold it into the first save instead of inventing one
  // (which would suppress the sample notes on a fresh install).
  if (!latestData) {
    pendingStartChoice = !!enabled;
    return;
  }
  latestData.startWithWindows = !!enabled;
  writeData(latestData);
}

// ---------------------------------------------------------------- storage location
// Notes live in one JSON file. Where that file sits is the user's choice and is
// remembered in settings.json inside the app's own profile folder:
//   1. a folder the user picked (e.g. a OneDrive / Google Drive folder),
//   2. otherwise the app folder, if a data file already lives there (the
//      original "portable" setup keeps working where it was),
//   3. otherwise %APPDATA%\Memo Dock — the right place for an installed app.
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

function readSettings() {
  try {
    return JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) || {};
  } catch {
    return {};
  }
}

function writeSettings(patch) {
  const next = { ...readSettings(), ...patch };
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
  fs.writeFileSync(settingsFile(), JSON.stringify(next, null, 2), 'utf8');
}

const isDir = (dir) => {
  try { return fs.statSync(dir).isDirectory(); } catch { return false; }
};

function defaultDataDir() {
  const portable = !app.isPackaged && !PROFILE_OVERRIDE &&
    (fs.existsSync(path.join(ROOT, DATA_NAME)) || fs.existsSync(path.join(ROOT, LEGACY_DATA_NAME)));
  return portable ? ROOT : app.getPath('userData');
}

// The app used to be called Noteboard. Copy (never move) an old data file so the
// original stays behind as a backup.
function adoptLegacyFile(dir) {
  const current = path.join(dir, DATA_NAME);
  const legacy = path.join(dir, LEGACY_DATA_NAME);
  if (fs.existsSync(current) || !fs.existsSync(legacy)) return;
  try {
    fs.copyFileSync(legacy, current);
  } catch (err) {
    console.error('Memo Dock: copying the Noteboard data file failed', err);
  }
}

function useDataDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  adoptLegacyFile(dir);
  dataDir = dir;
  DATA_FILE = path.join(dir, DATA_NAME);
}

function initDataDir() {
  const chosen = readSettings().dataDir;
  try {
    useDataDir(chosen && isDir(chosen) ? chosen : defaultDataDir());
  } catch (err) {
    console.error('Memo Dock: data folder unavailable, using the profile folder', err);
    useDataDir(app.getPath('userData'));
  }
}

function dataLocation() {
  return {
    dir: dataDir,
    file: DATA_FILE,
    isDefault: path.resolve(dataDir) === path.resolve(defaultDataDir()),
  };
}

// ---------------------------------------------------------------- file storage
function readData() {
  try {
    if (!fs.existsSync(DATA_FILE)) return null;
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    return raw.trim() ? JSON.parse(raw) : null;
  } catch (err) {
    console.error('Memo Dock: read failed', err);
    return null;
  }
}

function writeData(data) {
  try {
    // the folder can disappear (unplugged drive, renamed sync folder)
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
    return { ok: true };
  } catch (err) {
    console.error('Memo Dock: write failed', err);
    return { ok: false, error: err.message };
  }
}

function getNote(id) {
  return latestData?.notes?.find((n) => n.id === id) || null;
}

// ---------------------------------------------------------------- helpers
function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function broadcastNote(note) {
  const win = desktopNotes.get(note.id);
  if (win && !win.isDestroyed()) win.webContents.send('note-updated', note);
}

function broadcastAllNotes() {
  for (const note of latestData?.notes || []) broadcastNote(note);
}

function broadcastChildTheme() {
  for (const win of [...desktopNotes.values(), ...toastWindows.values()]) {
    if (win && !win.isDestroyed()) win.webContents.send('theme-updated', childTheme);
  }
}

function showMainWindow() {
  if (!mainWindow) { createWindow(); return; }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  sendToRenderer('collapse-expanded');
}

function childUrl(file, key) {
  const query = `?key=${encodeURIComponent(key)}`;
  return isDev
    ? `http://localhost:5173/${file}.html${query}`
    : `${pathToFileURL(path.join(DIST, `${file}.html`)).href}${query}`;
}

function loadChild(win, file, key) {
  win.loadURL(childUrl(file, key));
}

// ---------------------------------------------------------------- main window
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1340,
    height: 870,
    minWidth: 780,
    minHeight: 560,
    title: 'Memo Dock',
    ...(APP_ICON ? { icon: APP_ICON } : {}),
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    // The rounded window corners are drawn in CSS, so a rectangular native
    // shadow would sit visibly outside them. Keep it off.
    hasShadow: false,
    roundedCorners: true,
    backgroundMaterial: 'acrylic',
    show: false,
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: true,
    },
  });

  if (isDev) mainWindow.loadURL('http://localhost:5173');
  else mainWindow.loadFile(path.join(DIST, 'index.html'));

  watchShape(mainWindow, MAIN_RADIUS);
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('maximize', () => sendToRenderer('win-state-changed', true));
  mainWindow.on('unmaximize', () => sendToRenderer('win-state-changed', false));
  // Close / Alt+F4 hides the app to the system tray instead of quitting.
  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
  mainWindow.on('closed', () => { mainWindow = null; });
}

// ---------------------------------------------------------------- system tray
function createTray() {
  try {
    tray = new Tray(path.join(ROOT, 'assets', 'tray.png'));
    tray.setToolTip('Memo Dock');
    const menu = Menu.buildFromTemplate([
      { label: 'Open Memo Dock', click: () => showMainWindow() },
      { type: 'separator' },
      { label: 'Quit Memo Dock', click: () => { isQuitting = true; app.quit(); } },
    ]);
    tray.setContextMenu(menu);
    tray.on('click', () => {
      if (mainWindow?.isVisible()) mainWindow.hide();
      else showMainWindow();
    });
  } catch (err) {
    console.error('Memo Dock: tray failed', err);
  }
}

// ---------------------------------------------------------------- desktop notes
function createDesktopNote(noteId) {
  if (desktopNotes.has(noteId)) return;
  const note = getNote(noteId);
  if (!note) return;

  const key = makeKey();
  childMeta.set(key, { type: 'desktop-note', noteId });

  const win = new BrowserWindow({
    width: 270,
    height: 250,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: false,
    ...(APP_ICON ? { icon: APP_ICON } : {}),
    resizable: true,
    hasShadow: true,
    backgroundColor: '#00000000',
    backgroundMaterial: 'acrylic',
    webPreferences: {
      preload: CHILD_PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: true,
    },
  });

  const saved = getNote(noteId)?.desk;
  if (saved && typeof saved.x === 'number') {
    win.setBounds(clampToDisplays(saved));
  } else {
    const area = screen.getPrimaryDisplay().workArea;
    const slot = desktopNotes.size;
    win.setBounds({
      x: snapValue(Math.max(area.x + 12, area.x + area.width - 292 - (slot % 3) * 36)),
      y: snapValue(Math.max(area.y + 12, area.y + 96 + (slot % 5) * 34)),
      width: 270,
      height: 250,
    });
  }
  try { win.setAlwaysOnTop(true, 'screen-saver'); } catch { win.setAlwaysOnTop(true); }
  try { win.setBackgroundMaterial?.('acrylic'); } catch { /* older Windows */ }
  watchShape(win, CHILD_RADIUS);

  // Remember the position/size after the user stops dragging or resizing.
  win.on('moved', () => scheduleNoteBounds(win, noteId));
  win.on('resized', () => scheduleNoteBounds(win, noteId));

  desktopNotes.set(noteId, win);
  win.on('closed', () => {
    desktopNotes.delete(noteId);
    childMeta.delete(key);
    // Closed by the app itself (switching data folders): the note stays pinned.
    if (win.memoDockKeepPinned) return;
    const n = getNote(noteId);
    if (n && latestData && n.pinned) {
      n.pinned = false;
      writeData(latestData);
      sendToRenderer('data-changed');
    }
  });

  loadChild(win, 'desktop-note', key);
}

function closeDesktopNote(noteId) {
  const win = desktopNotes.get(noteId);
  if (win && !win.isDestroyed()) win.close();
}

// ---------------------------------------------------------------- reminder toasts
function showToast(note) {
  if (toastWindows.has(note.id)) return;

  const key = makeKey();
  childMeta.set(key, { type: 'toast', noteId: note.id });

  const win = new BrowserWindow({
    width: 384,
    height: 190,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: CHILD_PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const area = screen.getPrimaryDisplay().workAreaSize;
  win.setPosition(Math.max(12, area.width - 404), Math.max(12, area.height - 214));
  try { win.setAlwaysOnTop(true, 'screen-saver'); } catch { win.setAlwaysOnTop(true); }
  watchShape(win, TOAST_RADIUS);

  toastWindows.set(note.id, win);
  win.on('closed', () => {
    toastWindows.delete(note.id);
    childMeta.delete(key);
  });

  loadChild(win, 'toast', key);
}

function checkReminders() {
  if (!latestData?.notes) return;
  const now = Date.now();
  for (const note of latestData.notes) {
    if (!note.reminder || note.reminderFired || firedReminders.has(note.id)) continue;
    // archived and recently deleted notes are out of the way
    if (note.archivedAt || note.deletedAt) continue;
    const due = new Date(note.reminder).getTime();
    if (Number.isNaN(due) || due > now) continue;

    firedReminders.add(note.id);
    note.reminderFired = true;
    writeData(latestData);
    sendToRenderer('data-changed');
    showToast(note);
  }
}

// ---------------------------------------------------------------- IPC
function registerIpc() {
  ipcMain.handle('load-data', () => readData());

  ipcMain.handle('save-data', (_e, data) => {
    const previous = latestData?.notes || [];
    for (const note of data?.notes || []) {
      const old = previous.find((n) => n.id === note.id);
      if (!old || old.reminder !== note.reminder) firedReminders.delete(note.id);
    }
    // `desk` (where a floating note sits) is written only by the main process.
    // The renderer keeps the copy it loaded at startup, so writing its whole
    // note list back used to drag every pinned note to its old position.
    if (Array.isArray(data?.notes)) {
      data.notes = data.notes.map((note) => {
        const old = previous.find((n) => n.id === note.id);
        return { ...note, desk: old ? old.desk ?? null : null };
      });
    }
    // The renderer saves notes/theme/projects only — keep main-owned settings
    // (the autostart choice) instead of letting an autosave erase them.
    const startChoice = latestData?.startWithWindows;
    latestData = data;
    if (typeof data?.startWithWindows !== 'boolean') {
      const choice = pendingStartChoice !== null ? pendingStartChoice : startChoice;
      if (typeof choice === 'boolean') latestData.startWithWindows = choice;
    }
    pendingStartChoice = null;
    const result = writeData(latestData);
    broadcastAllNotes();
    return result;
  });

  ipcMain.handle('show-confirm', async (_e, opts) => {
    const result = await dialog.showMessageBox(mainWindow, {
      type: 'question',
      buttons: [opts.okLabel || 'OK', opts.cancelLabel || 'Cancel'],
      defaultId: 1,
      cancelId: 1,
      title: opts.title || 'Memo Dock',
      message: opts.message || '',
      noLink: true,
    });
    return result.response === 0;
  });

  ipcMain.handle('get-data-path', () => DATA_FILE);
  ipcMain.handle('get-data-location', () => dataLocation());

  ipcMain.handle('open-data-folder', async () => {
    if (fs.existsSync(DATA_FILE)) {
      shell.showItemInFolder(DATA_FILE);
      return { ok: true };
    }
    const error = await shell.openPath(dataDir);
    return { ok: !error, error };
  });

  // Let the user keep their notes anywhere — typically a OneDrive / Google
  // Drive / Dropbox folder, which then backs them up and syncs them. The
  // renderer flushes its pending autosave before calling this.
  ipcMain.handle('choose-data-folder', async () => {
    const picked = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose where Memo Dock saves your notes',
      buttonLabel: 'Save notes here',
      defaultPath: dataDir,
      properties: ['openDirectory', 'createDirectory'],
    });
    const dir = picked.filePaths?.[0];
    if (picked.canceled || !dir) return { ok: false, canceled: true, ...dataLocation() };
    if (path.resolve(dir) === path.resolve(dataDir)) return { ok: true, ...dataLocation() };

    const target = path.join(dir, DATA_NAME);
    let openExisting = false;
    if (fs.existsSync(target) || fs.existsSync(path.join(dir, LEGACY_DATA_NAME))) {
      const answer = await dialog.showMessageBox(mainWindow, {
        type: 'question',
        title: 'Memo Dock',
        message: 'This folder already has Memo Dock notes.',
        detail:
          'Open the notes saved there, or replace them with the notes you have open now?\n\n' +
          'Your current notes file stays in the old folder either way.',
        buttons: ['Open notes in that folder', 'Replace with my current notes', 'Cancel'],
        defaultId: 0,
        cancelId: 2,
        noLink: true,
      });
      if (answer.response === 2) return { ok: false, canceled: true, ...dataLocation() };
      openExisting = answer.response === 0;
    }

    const previous = { dir: dataDir, file: DATA_FILE };
    try {
      useDataDir(dir);
      if (openExisting) {
        const incoming = readData();
        if (!incoming || !Array.isArray(incoming.notes)) {
          throw new Error('The notes file in that folder could not be read.');
        }
      } else if (latestData) {
        const result = writeData(latestData);
        if (!result.ok) throw new Error(result.error || 'Could not write to that folder.');
      }
      writeSettings({ dataDir: dir });
    } catch (err) {
      dataDir = previous.dir;
      DATA_FILE = previous.file;
      dialog.showMessageBox(mainWindow, {
        type: 'error',
        title: 'Memo Dock',
        message: 'Memo Dock could not use that folder.',
        detail: err.message,
      });
      return { ok: false, error: err.message, ...dataLocation() };
    }

    if (openExisting) {
      // A different set of notes: reopen its stickies and reload the board.
      for (const win of desktopNotes.values()) {
        if (!win.isDestroyed()) {
          win.memoDockKeepPinned = true;
          win.close();
        }
      }
      firedReminders.clear();
      latestData = readData();
      childTheme = {
        theme: latestData?.theme || childTheme.theme,
        glassAlpha: latestData?.glassAlpha ?? childTheme.glassAlpha,
      };
      setTimeout(() => {
        for (const note of latestData?.notes || []) {
          if (note.pinned && !note.deletedAt) createDesktopNote(note.id);
        }
      }, 50);
      mainWindow?.webContents.reload();
    }
    return { ok: true, reloaded: openExisting, ...dataLocation() };
  });
  // Windows 11 system backdrop: acrylic = real blur of whatever is behind the window.
  ipcMain.handle('set-backdrop', (_e, material) => {
    if (!mainWindow || typeof mainWindow.setBackgroundMaterial !== 'function') {
      return { ok: false, reason: 'unsupported' };
    }
    try {
      mainWindow.setBackgroundMaterial(material === 'acrylic' ? 'acrylic' : 'none');
      return { ok: true, applied: material };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
  ipcMain.handle('clipboard-write', (_e, text, html) => {
    if (html) clipboard.write({ text: text || '', html });
    else clipboard.writeText(text || '');
    return { ok: true };
  });
  ipcMain.handle('clipboard-read', () => {
    const image = clipboard.readImage();
    let imageData = '';
    if (image && !image.isEmpty()) {
      // screenshots can be 4K; ship a downscaled copy so the note stays small
      const { width } = image.getSize();
      const scaled = width > 1600 ? image.resize({ width: 1600, quality: 'good' }) : image;
      imageData = scaled.toDataURL();
    }
    return {
      text: clipboard.readText(),
      html: clipboard.readHTML(),
      image: imageData,
      formats: clipboard.availableFormats(),
    };
  });

  // File chips: open on click, drag back out to Explorer.
  ipcMain.handle('open-path', async (_e, target) => {
    if (typeof target !== 'string' || !target) return { ok: false, error: 'no path' };
    const error = await shell.openPath(target);
    return { ok: !error, error };
  });

  ipcMain.on('start-drag', (event, filePath) => {
    if (typeof filePath !== 'string' || !filePath) return;
    try {
      const icon = nativeImage.createFromDataURL(DRAG_ICON);
      event.sender.startDrag({ file: filePath, icon });
    } catch (err) {
      console.error('Memo Dock: startDrag failed', err);
    }
  });
  ipcMain.handle('get-username', () => {
    try { return os.userInfo().username; } catch { return process.env.USERNAME || 'User'; }
  });

  // Native window controls for the macOS-style title bar
  ipcMain.on('win-minimize', () => mainWindow?.minimize());
  ipcMain.on('win-maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.on('win-close', () => mainWindow?.close());
  ipcMain.on('win-hide', () => mainWindow?.hide());
  ipcMain.handle('win-get-state', () => !!mainWindow?.isMaximized());

  // Start with Windows (works for the packaged build and this dev setup).
  // The menu shows the stored choice when there is one, otherwise the real
  // system state — never a value that disagrees with the registry.
  ipcMain.handle('get-login-setting', () => {
    if (typeof latestData?.startWithWindows === 'boolean') return latestData.startWithWindows;
    return readLoginItem();
  });
  ipcMain.handle('set-login-setting', (_e, enabled) => {
    if (PROFILE_OVERRIDE) return { ok: true, enabled: !!enabled };
    const result = writeLoginItem(enabled);
    if (result.ok) storeAutostartChoice(enabled);
    return result;
  });

  // Keep floating notes in sync with the selected theme.
  ipcMain.on('set-child-theme', (_e, theme, glassAlpha) => {
    childTheme = { theme, glassAlpha };
    broadcastChildTheme();
  });

  // Resize / zoom a floating desktop note.
  ipcMain.handle('child-resize', (_e, key, dx, dy, edge) => {
    const meta = childMeta.get(key);
    const win = meta && desktopNotes.get(meta.noteId);
    if (!win || win.isDestroyed()) return;
    const [w, h] = win.getSize();
    const [x, y] = win.getPosition();
    let nw = w;
    let nh = h;
    let nx = x;
    let ny = y;
    if (edge.includes('left')) { nw = w - dx; nx = x + dx; }
    if (edge.includes('right')) nw = w + dx;
    if (edge.includes('top')) { nh = h - dy; ny = y + dy; }
    if (edge.includes('bottom')) nh = h + dy;
    if (nw < 200) { nx -= 200 - nw; nw = 200; }
    if (nh < 170) { ny -= 170 - nh; nh = 170; }
    win.setBounds({ x: Math.round(nx), y: Math.round(ny), width: Math.round(nw), height: Math.round(nh) });
  });
  ipcMain.handle('child-minimize', (_e, key) => {
    const meta = childMeta.get(key);
    const win = meta && desktopNotes.get(meta.noteId);
    if (win && !win.isDestroyed()) win.minimize();
    if (mainWindow) mainWindow.hide();
    sendToRenderer('collapse-expanded');
  });
  ipcMain.handle('child-zoom', (_e, key, delta) => {
    const meta = childMeta.get(key);
    const win = meta && desktopNotes.get(meta.noteId);
    if (!win || win.isDestroyed()) return;
    const next = Math.min(1.7, Math.max(0.7, win.webContents.getZoomFactor() + delta));
    win.webContents.setZoomFactor(next);
    return next;
  });

  // Desktop sticky notes
  ipcMain.handle('toggle-desktop-note', (_e, noteId, pinned, notePayload) => {
    if (pinned) {
      // The renderer may be pinning a note it created moments ago, before the
      // debounced autosave reached us — take its copy so the sticky has content.
      if (notePayload && notePayload.id === noteId) {
        if (!latestData) latestData = { notes: [], projects: [], theme: 'cream' };
        if (!Array.isArray(latestData.notes)) latestData.notes = [];
        // Never take the renderer's stale `desk` — only the main process moves
        // a floating note.
        const payload = { ...notePayload };
        delete payload.desk;
        const index = latestData.notes.findIndex((n) => n.id === noteId);
        if (index === -1) latestData.notes.push({ ...payload, desk: null });
        else latestData.notes[index] = { ...latestData.notes[index], ...payload };
      }
      createDesktopNote(noteId);
    } else {
      closeDesktopNote(noteId);
    }
    return { ok: true };
  });

  // Hide the floating note while its full version is expanded in the app.
  ipcMain.handle('set-desktop-note-visible', (_e, noteId, visible) => {
    const win = desktopNotes.get(noteId);
    if (!win || win.isDestroyed()) return;
    if (visible) win.show();
    else win.hide();
  });

  // Child windows (desktop note + toast)
  ipcMain.handle('child-get-payload', (_e, key) => {
    const meta = childMeta.get(key);
    if (!meta) return null;
    return {
      type: meta.type,
      note: getNote(meta.noteId),
      noteId: meta.noteId,
      key,
      theme: childTheme,
    };
  });

  ipcMain.handle('child-update-note', (_e, key, patch) => {
    const meta = childMeta.get(key);
    const note = meta && getNote(meta.noteId);
    if (!note || !latestData) return { ok: false };
    Object.assign(note, patch, { updatedAt: Date.now() });
    writeData(latestData);
    sendToRenderer('data-changed');
    broadcastNote(note);
    return { ok: true };
  });

  ipcMain.handle('child-focus-main', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  ipcMain.handle('child-focus-note', (_e, key) => {
    const meta = childMeta.get(key);
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
    sendToRenderer('focus-note', meta?.noteId || null);
  });

  ipcMain.handle('child-unpin', (_e, key) => {
    const meta = childMeta.get(key);
    if (meta) closeDesktopNote(meta.noteId);
  });

  ipcMain.handle('child-resolve-toast', (_e, key, action, minutes) => {
    const meta = childMeta.get(key);
    const note = meta && getNote(meta.noteId);
    if (note && latestData) {
      if (action === 'snooze') {
        note.reminder = new Date(Date.now() + (minutes || 5) * 60000).toISOString();
        note.reminderFired = false;
        firedReminders.delete(note.id);
      } else {
        note.reminder = null;
        note.reminderFired = true;
        firedReminders.add(note.id);
      }
      writeData(latestData);
      sendToRenderer('data-changed');
    }
    const win = note && toastWindows.get(note.id);
    if (win && !win.isDestroyed()) win.close();
    return { ok: true };
  });

  ipcMain.handle('child-close', (_e, key) => {
    const meta = childMeta.get(key);
    if (!meta) return;
    const win =
      meta.type === 'toast'
        ? toastWindows.get(meta.noteId)
        : desktopNotes.get(meta.noteId);
    if (win && !win.isDestroyed()) win.close();
  });
}

// ---------------------------------------------------------------- lifecycle
app.whenReady().then(() => {
  if (!isPrimaryInstance) return;
  initDataDir();
  latestData = readData();
  childTheme = {
    theme: latestData?.theme || 'cream',
    glassAlpha: latestData?.glassAlpha ?? 0.12,
  };
  registerIpc();
  createWindow();
  createTray();

  // Start with Windows: opt in on the very first run only. Afterwards the stored
  // choice wins, so unchecking the menu item actually keeps it off.
  try {
    if (PROFILE_OVERRIDE) {
      // a throwaway test profile must never register itself with Windows
    } else if (!latestData) {
      writeLoginItem(true);
    } else if (typeof latestData.startWithWindows === 'boolean') {
      writeLoginItem(latestData.startWithWindows);
    }
  } catch (err) {
    console.error('Memo Dock: autostart setup failed', err);
  }

  // Re-open pinned desktop notes from the previous session.
  if (latestData?.notes) {
    for (const note of latestData.notes) {
      if (note.pinned && !note.deletedAt) createDesktopNote(note.id);
    }
  }

  reminderTimer = setInterval(checkReminders, 10000);
  setTimeout(checkReminders, 4000);

  app.on('activate', () => {
    if (mainWindow) showMainWindow();
    else createWindow();
  });
});

app.on('window-all-closed', () => {
  if (reminderTimer) clearInterval(reminderTimer);
  // With a tray icon the app stays alive in the background.
  if (!tray && process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => { isQuitting = true; });
