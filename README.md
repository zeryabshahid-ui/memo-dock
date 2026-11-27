<p align="center">
  <img src="assets/icon.png" width="128" alt="Memo Dock logo">
</p>

<h1 align="center">Memo Dock</h1>

<p align="center">A modern sticky-note desktop app for Windows — rich text, to-dos, reminders,
projects, themes, and notes you can pin right onto your desktop.</p>

> **Windows only.** Memo Dock runs on Windows 10 and 11. Its look is inspired by macOS —
> traffic-light window buttons, glass materials, rounded windows — but it is not a Mac app,
> and macOS and Linux builds are not available at the moment.

---

## Install

1. Open the [**Releases**](../../releases) page.
2. Download **`Memo-Dock-Setup-<version>.exe`** and run it.
3. Memo Dock starts from the Start menu or the desktop shortcut.

Prefer not to install? Download **`Memo-Dock-<version>-portable.exe`** instead and run it
directly.

> Windows SmartScreen may warn about an unrecognised app because the installer is not
> code-signed. Choose **More info → Run anyway**.

## Your notes

- Everything is saved automatically to a single file, **`memo-dock-data.json`**.
- By default it lives in **`%APPDATA%\Memo Dock`**. The folder is always shown at the bottom
  of the sidebar (and in the title-bar menu).
- **Open folder** shows the file in Explorer, so you can copy or back it up.
- **Change…** moves your notes to any folder you like. Pick a **OneDrive, Google Drive or
  Dropbox** folder and your notes are backed up and synced automatically. If the folder
  already has Memo Dock notes, you can open those instead.
- No account, no cloud service, no telemetry — your notes never leave your computer unless
  you put them in a synced folder.

## Features

- **Compact board of sticky notes** that expand into a full editor when clicked.
- **Rich text** — bold, italic, underline, strikethrough, quotes, bullet and numbered lists,
  font size and colour.
- **Inline to-dos** — right-click any line to turn it into a checkable to-do, bullet, number
  or quote.
- **Paste anything** — screenshots land inline (downscaled to keep the file small), URLs become
  links, code becomes a monospace block, and rich HTML keeps its formatting.
- **File chips** — drop a file or folder into a note to add a clickable reference to it.
- **Projects** — create, reorder and colour projects; drag notes onto them; sort the board by
  project, priority, date or title.
- **Reminders** — pick a date/time or +5m / +1h / +1d. A toast appears when it's due, with
  snooze options.
- **Desktop notes** — pin a note to the desktop as an always-on-top, editable sticky that
  remembers its position.
- **Archive** finished notes to keep them without cluttering the board.
- **Recently Deleted** — deleted notes are kept for 30 days. Recover them, delete them
  permanently, or empty the list in one click.
- **Undo / redo** per note (`Ctrl+Z`, `Ctrl+Shift+Z`, `Ctrl+Y`).
- **9 themes** — Cream, Midnight, Black, Liquid Glass, iOS Glass, Nord, Sunset, Aurora and
  Lavender, with Windows 11 acrylic blur in the glass themes.
- **macOS-inspired design on Windows** — traffic-light window buttons, glass materials and
  rounded window corners.
- **System tray** — closing the window keeps Memo Dock running in the tray so reminders still
  fire. **Start with Windows** can be switched on or off from the title-bar menu.

## Build from source

Requires **Windows 10 or 11** and [Node.js](https://nodejs.org/) **20 or 22 LTS**. Several
features use Windows-only APIs (the acrylic backdrop, window shaping, the tray and Start with
Windows), so building or running on macOS/Linux is not supported. (On Node 23+ Electron's own
installer can stop part-way while unzipping; if `node_modules\electron\dist` has no
`electron.exe`, switch to an LTS release and run `npm ci` again.)

```powershell
git clone <this repository>
cd memo-dock
npm install
npm run dev       # Vite + Electron with live reload
npm start         # production build, then launch
npm run dist      # Windows installer  -> release\Memo-Dock-Setup-<version>.exe
npm run dist:portable   # single portable exe -> release\
```

When run from a source checkout, notes are stored in `%APPDATA%\Memo Dock` too — unless a
`memo-dock-data.json` already sits next to `package.json`, in which case that file is used.

### npm 11 install scripts

npm 11 can block package install scripts. `package.json` includes an `allowScripts` list for
`electron` and `esbuild`; if Electron fails to start after a fresh install, run:

```powershell
npm install-scripts approve electron esbuild
npm rebuild electron esbuild
```

### Icons

All icons are generated from `assets/logo.png`:

```powershell
npx electron tools/make-icons.cjs
```

This writes `assets/icon.ico` (installer/exe), `assets/icon.png`, `assets/tray.png` and the
sidebar mark in `src/assets/`.

## Project structure

```
electron/main.cjs           Window, tray, IPC, storage location, reminders, desktop notes
electron/preload.cjs        API exposed to the main window
electron/childPreload.cjs   API for desktop-note and reminder windows
src/App.jsx                 State, projects, sorting, autosave, Recently Deleted
src/components/             Sidebar, title bar, note card, editor, menus, dropdown, icons
src/desktopNote.jsx         Floating desktop sticky
src/toast.jsx               Reminder toast
src/tokens.css              Design tokens shared by every window
src/styles.css              Component styles (tokens only)
src/utils/themes.js         Theme values, note colours, priorities
tools/make-icons.cjs        Builds every icon from assets/logo.png
tools/capture.cjs           Screenshot harness for checking each theme
```

### Design system rules

1. **Tokens, not themes, in components.** Components read `--ctl-*`, `--card-*`,
   `--popover-*`, `--field-*`, `--paper-*` and the metric tokens; no component has
   per-theme overrides.
2. **Geometry is shared.** Control heights, icon-button size and radii live in one metric
   block, so every theme has identical dimensions.
3. **Glass is derived.** `html[data-glass='1']` computes every translucent token from
   `--glass-alpha`.
4. **Note paper is pastel in every theme**, so controls inside a note use `--paper-*` tokens.

## License

[MIT](LICENSE)
