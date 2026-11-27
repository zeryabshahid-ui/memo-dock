#!/usr/bin/env node
'use strict';

/**
 * tools/capture.cjs — dependency-free screenshot harness for Memo Dock.
 *
 * Loads the already-built app (dist/index.html) into an Electron BrowserWindow,
 * serves representative seed data through the same IPC channels the real main
 * process exposes, performs a small UI interaction and writes one PNG per
 * theme/shot pair. Nothing outside tools/ is touched.
 *
 * Usage (from the repo root):
 *
 *   npx electron tools/capture.cjs
 *   npx electron tools/capture.cjs --out=".\tools\shots" \
 *       --themes=cream,iosglass --shots=board,note,dropdown
 *
 * Options (all optional):
 *   --out=DIR          output directory (default: <repo>/tools/shots)
 *   --themes=a,b,c     any of cream, midnight, black, liquidglass, iosglass,
 *                      nord, sunset, aurora, lavender   (default: all nine)
 *   --shots=a,b        any of board, note, dropdown, menu (default: board,note,dropdown)
 *   --help             show usage and exit
 *
 * Exit code is 0 only when every requested screenshot was written.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

// Some environments (including this repo's dev setup) export
// ELECTRON_RUN_AS_NODE=1. Electron then starts as plain Node, `require('electron')`
// returns the path to the binary and `app` is undefined. Detect that and
// re-launch the real Electron runtime with the flag removed, so the documented
// `npx electron tools/capture.cjs ...` command works without any shell setup.
const electronModule = require('electron');

if (typeof electronModule === 'string') {
  const { spawnSync } = require('child_process');
  const childEnv = Object.assign({}, process.env);
  delete childEnv.ELECTRON_RUN_AS_NODE;

  console.log(
    'note: ELECTRON_RUN_AS_NODE is set for this shell — re-launching the real Electron runtime.'
  );
  const child = spawnSync(
    electronModule,
    [__filename].concat(process.argv.slice(2)),
    { stdio: 'inherit', env: childEnv, windowsHide: false }
  );
  if (child.error) {
    console.error('failed to relaunch Electron: ' + child.error.message);
    process.exit(1);
  }
  process.exit(typeof child.status === 'number' ? child.status : 1);
}

const { app, BrowserWindow, ipcMain } = electronModule;

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

// Render at a stable 1:1 device-pixel ratio so images are 1340x870 every time,
// regardless of the host display's DPI scaling.
app.commandLine.appendSwitch('force-device-scale-factor', '1');

const ROOT = path.resolve(__dirname, '..');
const DIST_INDEX = path.join(ROOT, 'dist', 'index.html');
const PRELOAD = path.join(ROOT, 'electron', 'preload.cjs');
const DEFAULT_OUT = path.join(__dirname, 'shots');

const ALL_THEMES = [
  'cream',
  'midnight',
  'black',
  'liquidglass',
  'iosglass',
  'nord',
  'sunset',
  'aurora',
  'lavender',
];

// Themes whose surfaces are dark; glass surfaces need a dark backdrop behind
// them so the translucency reads the same way it does on the desktop.
const DARK_THEMES = new Set(['midnight', 'black', 'liquidglass', 'iosglass', 'nord', 'aurora']);
const DARK_BACKDROP = '#0e1320';
const LIGHT_BACKDROP = '#ded7c8';

const SHOT_NAMES = ['board', 'note', 'dropdown', 'menu'];
const DEFAULT_SHOTS = ['board', 'note', 'dropdown'];

const WINDOW_WIDTH = 1340;
const WINDOW_HEIGHT = 870;
const READY_TIMEOUT_MS = 10000;

// ---------------------------------------------------------------------------
// CLI parsing
// ---------------------------------------------------------------------------

function usage() {
  return [
    'Memo Dock screenshot harness',
    '',
    'Usage: npx electron tools/capture.cjs [options]',
    '',
    'Options:',
    '  --out=DIR        where to write PNGs (default: ' + DEFAULT_OUT + ')',
    '  --themes=LIST    comma-separated themes (default: all nine)',
    '                   ' + ALL_THEMES.join(', '),
    '  --shots=LIST     comma-separated shots (default: ' + DEFAULT_SHOTS.join(',') + ')',
    '                   ' + SHOT_NAMES.join(', '),
    '  --help           show this help',
    '',
    'Examples:',
    '  npx electron tools/capture.cjs --themes=cream,iosglass --shots=board,note,dropdown',
    '  npx electron tools/capture.cjs --out="' + DEFAULT_OUT + '" --shots=menu',
  ].join('\n');
}

function parseList(value, valid, label) {
  const items = String(value)
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  if (!items.length) throw new Error('--' + label + ' was empty');

  const unknown = items.filter((item) => !valid.includes(item));
  if (unknown.length) {
    throw new Error(
      'Unknown ' + label + ': ' + unknown.join(', ') + '. Valid values: ' + valid.join(', ')
    );
  }
  // De-duplicate while preserving order.
  return [...new Set(items)];
}

function parseArgs(argv) {
  const options = {
    out: DEFAULT_OUT,
    themes: [...ALL_THEMES],
    shots: [...DEFAULT_SHOTS],
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (typeof arg !== 'string' || !arg.startsWith('--')) continue;

    const eq = arg.indexOf('=');
    const name = (eq === -1 ? arg.slice(2) : arg.slice(2, eq)).toLowerCase();
    let value = eq === -1 ? null : arg.slice(eq + 1);

    if (name === 'help' || name === 'h') {
      options.help = true;
      continue;
    }

    if (!['out', 'themes', 'shots'].includes(name)) {
      throw new Error('Unknown option: ' + arg + '\n\n' + usage());
    }

    // Also accept the "--out DIR" form.
    if (value === null) {
      const next = argv[i + 1];
      if (typeof next === 'string' && !next.startsWith('--')) {
        value = next;
        i += 1;
      } else {
        throw new Error('Missing value for --' + name + '\n\n' + usage());
      }
    }

    if (name === 'out') {
      if (!value.trim()) throw new Error('--out needs a directory');
      options.out = path.resolve(value.trim().replace(/^"|"$/g, ''));
    } else if (name === 'themes') {
      options.themes = parseList(value, ALL_THEMES, 'theme');
    } else if (name === 'shots') {
      options.shots = parseList(value, SHOT_NAMES, 'shot');
    }
  }

  return options;
}

// ---------------------------------------------------------------------------
// Seed data — deliberately representative for visual review
// ---------------------------------------------------------------------------

const PERSONAL_ID = 'proj-personal';
const WORK_ID = 'proj-work';

const CHECKLIST_HTML =
  '<ul class="checklist">' +
  '<li class="checklist-item" data-done="true"><input type="checkbox" contenteditable="false" checked> ' +
  '<span class="checklist-text">Lock the launch copy with Priya</span></li>' +
  '<li class="checklist-item" data-done="false"><input type="checkbox" contenteditable="false"> ' +
  '<span class="checklist-text">Export onboarding screenshots for the docs site</span></li>' +
  '<li class="checklist-item" data-done="false"><input type="checkbox" contenteditable="false"> ' +
  '<span class="checklist-text">Send the release-notes draft to the team</span></li>' +
  '</ul>';

/**
 * Builds the payload returned by the `load-data` IPC handler.
 * `themeKey` is injected so each captured window loads in the wanted theme.
 */
function makeSeed(themeKey) {
  const now = Date.now();
  const minutes = (n) => n * 60 * 1000;
  const reminder = new Date(now + 36 * 60 * 60 * 1000).toISOString(); // future ISO

  const notes = [
    {
      id: 'note-launch-checklist',
      title: 'Launch checklist',
      color: 'butter',
      priority: 'high',
      projectId: PERSONAL_ID,
      pinned: false,
      reminder: null,
      reminderFired: false,
      html:
        '<p><strong>Ship date:</strong> Thursday, 24 November. Every item below has to be signed ' +
        'off by Wednesday evening, so anything that is still open on Tuesday needs an owner.</p>' +
        CHECKLIST_HTML +
        '<p>The checklist above is live — click a box to mark an item done. Finished items fade ' +
        'out and get a strike-through, and the card on the board counts them for you.</p>' +
        '<p>Open questions for the sync: who owns the press list, and do we need a second round ' +
        'of QA on the import flow?</p>',
      todos: [],
      createdAt: now - minutes(60 * 40),
      updatedAt: now - minutes(3),
    },
    {
      id: 'note-roadmap',
      title: 'Q3 product roadmap',
      color: 'sky',
      priority: 'urgent',
      projectId: WORK_ID,
      pinned: false,
      reminder: null,
      reminderFired: false,
      html:
        '<p>Three themes are carrying most of the work this quarter: <strong>speed of ' +
        'capture</strong>, <strong>trust in the data model</strong>, and <strong>themes that feel ' +
        'native on every desktop</strong>.</p>' +
        '<p>Speed of capture is the one we keep underestimating. The first note has to be ' +
        'writable within a second of opening the app, which means no blocking reads, no layout ' +
        'thrash and no modal boot experience.</p>' +
        '<p>Trust in the data model is really about autosave. People will only trust the board if ' +
        'it never loses a sentence, so every write path — editor, dropdowns, drag-and-drop, ' +
        'keyboard shortcuts — has to funnel through the same save queue.</p>' +
        '<ul><li>Unify the save queue behind a single debounce window.</li>' +
        '<li>Show a quiet “Saved” pulse in the title bar.</li>' +
        '<li>Recover gracefully when the data file is corrupt.</li></ul>' +
        '<p>Themes are the long tail: cream and midnight are the defaults, but the glass themes ' +
        'are what people screenshot. Acrylic blur has to stay subtle enough that note text is ' +
        'readable at 100% zoom.</p>' +
        '<p>Next step: cut the roadmap review to five slides and send it out Friday morning so ' +
        'the team has the weekend to react before planning.</p>',
      todos: [],
      createdAt: now - minutes(60 * 52),
      updatedAt: now - minutes(48),
    },
    {
      id: 'note-brand',
      title: 'Brand refresh resources',
      color: 'rose',
      priority: 'medium',
      projectId: PERSONAL_ID,
      pinned: true,
      reminder,
      reminderFired: false,
      html:
        '<p>Brand refresh kickoff is booked. The deck lives in the shared drive; the asset pack ' +
        'is still being cleaned up.</p>' +
        '<p>Outstanding: new logo lockups, the 1200×630 social template, and the one-pager PDF ' +
        'for the sales team.</p>',
      todos: [],
      createdAt: now - minutes(60 * 30),
      updatedAt: now - minutes(60 * 2),
    },
    {
      id: 'note-offsite',
      title: 'Team offsite agenda',
      color: 'mint',
      priority: 'low',
      projectId: WORK_ID,
      pinned: false,
      reminder: null,
      reminderFired: false,
      html:
        '<p>Half day, Thursday, in the small room on the third floor:</p>' +
        '<ul><li>09:30 — Retro and wins</li><li>10:30 — Roadmap teardown</li>' +
        '<li>11:30 — Small-group design critiques</li><li>13:00 — Lunch</li></ul>',
      todos: [],
      createdAt: now - minutes(60 * 70),
      updatedAt: now - minutes(60 * 5),
    },
    {
      id: 'note-reading',
      title: 'Reading list',
      color: 'lilac',
      priority: 'none',
      projectId: null,
      pinned: false,
      reminder: null,
      reminderFired: false,
      html:
        '<p>Books to read before the end of the year:</p>' +
        '<ul><li>The Design of Everyday Things</li><li>Thinking in Systems</li>' +
        '<li>A Philosophy of Software Design</li></ul>' +
        '<p>Notes go onto the board as soon as a chapter starts.</p>',
      todos: [],
      createdAt: now - minutes(60 * 90),
      updatedAt: now - minutes(60 * 26),
    },
    {
      id: 'note-groceries',
      title: 'Grocery run',
      color: 'peach',
      priority: 'none',
      projectId: PERSONAL_ID,
      pinned: false,
      reminder: null,
      reminderFired: false,
      html:
        '<p>Coffee beans, oat milk, oranges, frozen blueberries, two bags of rice, dish soap.</p>' +
        '<p>Also: the good bread from the bakery on the corner, if it is not sold out.</p>',
      todos: [],
      createdAt: now - minutes(60 * 100),
      updatedAt: now - minutes(60 * 30),
    },
  ];

  return {
    theme: themeKey,
    glassAlpha: 0.12,
    sortBy: 'updated',
    projects: [
      { id: PERSONAL_ID, name: 'Personal', color: '#57d9a3' },
      { id: WORK_ID, name: 'Work', color: '#6ea8fe' },
    ],
    notes,
  };
}

// ---------------------------------------------------------------------------
// IPC surface — everything electron/preload.cjs can invoke must be handled,
// otherwise the renderer's invoke() rejects and the app never finishes loading.
// ---------------------------------------------------------------------------

let seedData = null;
const clipboardState = { text: '', html: '' };

function registerIpcHandlers() {
  ipcMain.handle('load-data', () => seedData);
  ipcMain.handle('save-data', (_event, data) => {
    // The app autosaves shortly after load; accept it without touching the seed
    // so the next theme starts from the same representative data.
    if (data && Array.isArray(data.notes) && data.theme) {
      // no-op: the harness owns the fixture
    }
    return { ok: true };
  });
  ipcMain.handle('show-confirm', () => false);
  ipcMain.handle('get-data-path', () => path.join(__dirname, 'shots', 'memo-dock-data.json'));
  ipcMain.handle('get-username', () => {
    try {
      return os.userInfo().username;
    } catch {
      return process.env.USERNAME || 'You';
    }
  });
  ipcMain.handle('set-backdrop', () => ({ ok: true, reason: 'capture-harness' }));
  ipcMain.handle('clipboard-write', (_event, text, html) => {
    clipboardState.text = text || '';
    clipboardState.html = html || '';
    return { ok: true };
  });
  ipcMain.handle('clipboard-read', () => ({ text: clipboardState.text, html: clipboardState.html }));
  ipcMain.handle('win-get-state', () => false);
  ipcMain.handle('get-login-setting', () => false);
  ipcMain.handle('set-login-setting', (_event, enabled) => ({ enabled: !!enabled }));
  ipcMain.handle('toggle-desktop-note', () => ({ ok: true }));
  ipcMain.handle('set-desktop-note-visible', () => ({ ok: true }));

  // fire-and-forget channels from preload (ipcRenderer.send)
  for (const channel of [
    'win-minimize',
    'win-maximize',
    'win-close',
    'win-hide',
    'set-child-theme',
  ]) {
    ipcMain.on(channel, () => {});
  }
}

// ---------------------------------------------------------------------------
// Renderer diagnostics
// ---------------------------------------------------------------------------

const ERROR_HOOK = `(() => {
  if (window.__memodockCaptureErrorHook) return;
  window.__memodockCaptureErrorHook = true;
  window.addEventListener('error', (event) => {
    console.error('[pageerror] ' + (event.message || 'unknown error') +
      ' @ ' + (event.filename || '') + ':' + (event.lineno || 0));
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    console.error('[pageerror] unhandled rejection: ' +
      ((reason && (reason.stack || reason.message)) || String(reason)));
  });
})();`;

// A hidden BrowserWindow only produces a compositor frame every so often, so
// CSS entrance animations (mini-card fade-in, note expand) get captured
// mid-flight. Collapsing animation/transition durations to 0 keeps every
// capture on the settled visual state without hiding any real layout.
const FREEZE_CSS = `
  *, *::before, *::after {
    animation-duration: 0s !important;
    animation-delay: 0s !important;
    transition-duration: 0s !important;
    transition-delay: 0s !important;
    scroll-behavior: auto !important;
  }
`;

const LEVEL_NAMES = ['verbose', 'info', 'warning', 'error'];

function attachDiagnostics(win, label) {
  const lines = [];
  const log = (message) => {
    const line = '[' + label + '] ' + message;
    lines.push(line);
    console.error(line);
  };
  const wc = win.webContents;

  wc.on('console-message', (event, level, message, line, sourceId) => {
    let lvl = level;
    let msg = message;
    let src = sourceId;
    let ln = line;
    // Electron >= 35 passes a single details object; Electron 33 passes
    // (event, level, message, line, sourceId). Support both.
    if (message === undefined && level && typeof level === 'object') {
      const details = level;
      lvl = details.level;
      msg = details.message;
      src = details.sourceId;
      ln = details.lineNumber;
    }
    const levelName =
      typeof lvl === 'number' ? LEVEL_NAMES[lvl] || 'log' : String(lvl || 'log');
    log('console.' + levelName + ': ' + msg + (src ? ' (' + src + ':' + ln + ')' : ''));
  });

  wc.on('did-fail-load', (event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    log('did-fail-load ' + errorCode + ' ' + errorDescription + ' ' + validatedURL +
      ' mainFrame=' + isMainFrame);
  });

  wc.on('preload-error', (event, preloadPath, error) => {
    log('preload-error ' + preloadPath + ': ' + ((error && error.stack) || error));
  });

  wc.on('render-process-gone', (event, details) => {
    log('render-process-gone: ' + JSON.stringify(details));
  });

  wc.on('unresponsive', () => log('unresponsive'));

  wc.on('dom-ready', () => {
    wc.insertCSS(FREEZE_CSS, { cssOrigin: 'user' }).catch(() => {});
    wc.executeJavaScript(ERROR_HOOK, true).catch(() => {});
  });

  return lines;
}

// ---------------------------------------------------------------------------
// Window helpers
// ---------------------------------------------------------------------------

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function backgroundColorFor(themeKey) {
  return DARK_THEMES.has(themeKey) ? DARK_BACKDROP : LIGHT_BACKDROP;
}

function createWindow(themeKey) {
  const win = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    frame: false,
    show: false,
    transparent: false,
    backgroundColor: backgroundColorFor(themeKey),
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Smooth scrolling / paint even though the window is never shown.
  win.webContents.setBackgroundThrottling(false);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  return win;
}

function consoleDump(lines) {
  return lines.length ? lines.join('\n') : '(no renderer console output)';
}

async function evaluate(win, expression) {
  return win.webContents.executeJavaScript(expression, true);
}

async function waitForAppReady(win, themeKey, lines, timeoutMs = READY_TIMEOUT_MS) {
  const started = Date.now();
  let lastState = 'no probe yet';

  const readState = () =>
    evaluate(
      win,
      `(() => ({
        theme: document.documentElement.dataset.theme || null,
        shell: !!document.querySelector('.board, .empty, .loading'),
        board: !!document.querySelector('.board'),
        empty: !!document.querySelector('.empty'),
        loading: !!document.querySelector('.loading'),
        title: document.title
      }))()`
    );

  const waitedTooLong = () =>
    'Timed out after ' + timeoutMs + 'ms waiting for theme "' + themeKey +
    '". Renderer console:\n' + consoleDump(lines);

  // Phase 1 — the contract: theme applied and the app shell exists. Note that
  // cream's dataset.theme is set on mount (before load-data resolves), so the
  // .loading screen alone can satisfy this.
  let themeApplied = false;
  while (Date.now() - started < timeoutMs) {
    try {
      const state = await readState();
      if (state && state.theme === themeKey && state.shell) {
        themeApplied = true;
        break;
      }
      lastState =
        'theme=' + JSON.stringify(state && state.theme) +
        ' shell=' + !!(state && state.shell) +
        ' loading=' + !!(state && state.loading);
    } catch (err) {
      lastState = 'executeJavaScript failed: ' + (err && err.message);
    }
    await pause(120);
  }
  if (!themeApplied) {
    throw new Error(
      'Timed out after ' + timeoutMs + 'ms waiting for theme "' + themeKey +
        '" with .board/.empty/.loading in the DOM (last probe: ' + lastState + ').\n' +
        'Renderer console:\n' + consoleDump(lines)
    );
  }

  // Phase 2 — wait for the loading screen to give way to real content so the
  // first captured frame is the board, not the spinner.
  while (Date.now() - started < timeoutMs) {
    try {
      const state = await readState();
      if (state && !state.loading && (state.board || state.empty)) return state;
      lastState =
        'theme=' + JSON.stringify(state && state.theme) +
        ' board=' + !!(state && state.board) +
        ' empty=' + !!(state && state.empty) +
        ' loading=' + !!(state && state.loading);
    } catch (err) {
      lastState = 'executeJavaScript failed: ' + (err && err.message);
    }
    await pause(120);
  }
  throw new Error(waitedTooLong() + '\nLast probe: ' + lastState);
}

/** Runs the interaction required for a shot and returns a short description. */
async function performShot(win, shot) {
  if (shot === 'board') {
    await pause(300);
    return 'board as loaded';
  }

  if (shot === 'note') {
    const result = await evaluate(
      win,
      `(() => {
        const card = document.querySelector('.mini-card');
        if (!card) return { ok: false, reason: 'no .mini-card in the DOM' };
        card.click();
        return { ok: true, title: card.querySelector('.mini-title')?.textContent || '' };
      })()`
    );
    if (!result || !result.ok) throw new Error('note shot: ' + ((result && result.reason) || 'click failed'));
    await pause(700);
    const expanded = await evaluate(
      win,
      `(() => {
        const note = document.querySelector('.note');
        if (!note) return { ok: false };
        return { ok: true, title: note.querySelector('.note-title')?.value || '',
                 editorChars: (note.querySelector('.note-editor')?.innerText || '').length };
      })()`
    );
    if (!expanded || !expanded.ok) throw new Error('note shot: clicking .mini-card did not expand a .note');
    return 'clicked .mini-card (' + JSON.stringify(result.title) + ')';
  }

  if (shot === 'dropdown') {
    const result = await evaluate(
      win,
      `(() => {
        const noteTrigger = document.querySelector('.note-meta-row .dd-trigger');
        const topbarTrigger = document.querySelector('.topbar .dd-trigger');
        const trigger = noteTrigger || topbarTrigger;
        if (!trigger) return { ok: false, reason: 'no .dd-trigger found' };
        trigger.click();
        return { ok: true, where: noteTrigger ? 'note' : 'topbar' };
      })()`
    );
    if (!result || !result.ok) throw new Error('dropdown shot: ' + ((result && result.reason) || 'click failed'));

    // The menu is portalled to <body> as .dd-portal (fixed positioning), so it
    // is no longer a descendant of the trigger. Wait for it, then let the
    // short entrance animation settle.
    await pause(350);
    let opened = null;
    const deadline = Date.now() + 2000;
    while (Date.now() < deadline) {
      const state = await evaluate(
        win,
        `(() => {
          const menu = document.querySelector('.dd-portal');
          if (!menu) return null;
          const rect = menu.getBoundingClientRect();
          return {
            width: rect.width,
            height: rect.height,
            visibility: getComputedStyle(menu).visibility,
            options: menu.querySelectorAll('.dd-option').length
          };
        })()`
      );
      if (
        state &&
        state.options > 0 &&
        state.width > 0 &&
        state.height > 0 &&
        state.visibility !== 'hidden'
      ) {
        opened = state;
        break;
      }
      await pause(100);
    }
    if (!opened) {
      throw new Error(
        'dropdown shot: .dd-portal did not open after clicking .dd-trigger. Renderer console:\n' +
          consoleDump(lines)
      );
    }
    await pause(200);
    return 'opened ' + result.where + ' dropdown (' + opened.options + ' options)';
  }

  if (shot === 'menu') {
    const result = await evaluate(
      win,
      `(() => {
        const button = document.querySelector('.windows-btn') ||
          document.querySelector('.ios-pill.ios-more');
        if (!button) return { ok: false, reason: 'no .windows-btn (or iOS menu button) found' };
        button.click();
        return { ok: true, button: button.className };
      })()`
    );
    if (!result || !result.ok) throw new Error('menu shot: ' + ((result && result.reason) || 'click failed'));
    await pause(300);
    const open = await evaluate(win, `!!document.querySelector('.theme-menu')`);
    if (!open) throw new Error('menu shot: .theme-menu did not open');
    return 'opened theme menu via .' + String(result.button).split(' ').join('.');
  }

  throw new Error('Unsupported shot: ' + shot);
}

function measurePng(buffer) {
  if (!buffer || buffer.length < 24) return { width: 0, height: 0 };
  const signature = buffer.subarray(0, 8).toString('hex');
  if (signature !== '89504e470d0a1a0a') return { width: 0, height: 0 };
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

const kb = (bytes) => (bytes / 1024).toFixed(1) + ' KB';

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function captureAll(options) {
  if (!fs.existsSync(DIST_INDEX)) {
    throw new Error(
      'Built app not found at ' + DIST_INDEX + '. Run "npm run build" first (dist/ is not modified by this harness).'
    );
  }
  if (!fs.existsSync(PRELOAD)) {
    throw new Error('Preload not found at ' + PRELOAD);
  }

  fs.mkdirSync(options.out, { recursive: true });
  registerIpcHandlers();

  const results = [];
  const total = options.themes.length * options.shots.length;

  console.log(
    'Capturing ' + total + ' screenshot' + (total === 1 ? '' : 's') +
      ' (' + options.themes.length + ' theme(s) x ' + options.shots.length + ' shot(s))'
  );
  console.log('  output: ' + options.out);
  console.log('  themes: ' + options.themes.join(', '));
  console.log('  shots:  ' + options.shots.join(', '));
  console.log('');

  for (const theme of options.themes) {
    // Mutable seed: the next window's `load-data` returns this theme, so the
    // reloaded/new renderer applies document.documentElement.dataset.theme.
    seedData = makeSeed(theme);

    for (const shot of options.shots) {
      const label = theme + '/' + shot;
      const file = path.join(options.out, theme + '-' + shot + '.png');
      const win = createWindow(theme);
      const lines = attachDiagnostics(win, label);

      try {
        await win.loadFile(DIST_INDEX);
        await waitForAppReady(win, theme, lines);
        const action = await performShot(win, shot);

        // A hidden window can serve a frame from before the interaction. Wait
        // for two animation frames, then capture twice: the first capture forces
        // a compositor commit, the second is the settled frame that gets written.
        await evaluate(
          win,
          'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))'
        ).catch(() => {});
        await pause(120);
        await win.webContents.capturePage().catch(() => {});
        await pause(150);

        const image = await win.webContents.capturePage();
        const png = image.toPNG();
        if (!png || !png.length) {
          throw new Error('capturePage() returned an empty image. Renderer console:\n' + consoleDump(lines));
        }

        fs.writeFileSync(file, png);
        const { width, height } = measurePng(png);
        if (!width || !height) throw new Error('Wrote a file that is not a valid PNG: ' + file);

        results.push({ theme, shot, file, bytes: png.length, width, height });
        console.log(
          'saved ' + theme + '-' + shot + '.png  ' + width + 'x' + height + '  ' + kb(png.length) +
            '  [' + action + ']'
        );
      } catch (err) {
        const message = (err && err.stack) || String(err);
        console.error('\nFAILED ' + label + ': ' + message);
        if (lines.length) console.error('Renderer console for ' + label + ':\n' + consoleDump(lines));
        throw err;
      } finally {
        if (!win.isDestroyed()) win.destroy();
      }
    }
  }

  return results;
}

function printSummary(results) {
  const outDir = results.length ? path.dirname(results[0].file) : null;
  console.log('\nSaved ' + results.length + ' screenshot' + (results.length === 1 ? '' : 's') + ':');
  for (const item of results) {
    console.log(
      '  ' + item.file + '  ' + item.width + 'x' + item.height + '  ' +
        item.bytes.toLocaleString('en-US') + ' bytes (' + kb(item.bytes) + ')'
    );
  }
  if (outDir) console.log('\nOutput directory: ' + path.resolve(outDir));
  const failures = results.filter((item) => item.bytes <= 10 * 1024);
  if (failures.length) {
    console.error(
      '\nWARNING: ' + failures.length + ' capture(s) are <= 10 KB and may be blank: ' +
        failures.map((item) => path.basename(item.file)).join(', ')
    );
  }
}

async function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(1));
  } catch (err) {
    console.error(String((err && err.message) || err));
    app.exit(2);
    return;
  }

  if (options.help) {
    console.log(usage());
    app.exit(0);
    return;
  }

  // Creating and destroying one window per capture must not quit the app.
  app.on('window-all-closed', () => {});

  try {
    const results = await captureAll(options);
    printSummary(results);
    // app.quit() would run teardown handlers that may hang; exit explicitly.
    app.exit(0);
  } catch (err) {
    console.error('\nScreenshot harness failed: ' + ((err && err.stack) || err));
    app.exit(1);
  }
}

app.whenReady().then(main).catch((err) => {
  console.error('Electron failed to become ready: ' + ((err && err.stack) || err));
  app.exit(1);
});
