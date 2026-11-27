import React from 'react';

/*
 * Shared 24x24 icon wrapper.
 *
 * Every glyph is authored on the same 24x24 grid so that its coordinate union is
 * symmetric about x = 12 / y = 12 (stroke is centred on the path, so a centred
 * path reads as a centred glyph).  Stroke, caps and joins are set once here;
 * per-icon markup is only the artwork.
 *
 * Props:
 *   size        px width/height (default 16)
 *   strokeWidth stroke width in viewBox units (default 1.8)
 *   ...rest     anything else (className, style, onClick, aria-*, ...)
 */
const I = ({ children, size = 16, strokeWidth = 1.8, ...rest }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...rest}
  >
    {children}
  </svg>
);

/* ── Inline formatting ────────────────────────────────────────────────────── */

export const IconBold = (p) => (
  <I {...p}><path d="M7 5h6q4 0 4 3.5t-4 3.5H7z" /><path d="M7 12h6.5q3.5 0 3.5 3.5t-3.5 3.5H7z" /></I>
);

export const IconItalic = (p) => (
  <I {...p}><path d="M10 5h8M6 19h8M14 5l-4 14" /></I>
);

export const IconUnderline = (p) => (
  <I {...p}><path d="M7 4v6c0 3.9 2.2 6 5 6s5-2.1 5-6V4" /><path d="M5 20h14" /></I>
);

export const IconStrike = (p) => (
  <I {...p}>
    <path d="M4 12h16" />
    <path d="M16 7C16 4.5 14.2 4 12 4C9.8 4 8 4.5 8 7C8 9.4 10.6 10.2 12 11C13.4 11.8 16 12.6 16 15C16 17.5 14.2 20 12 20C9.8 20 8 17.5 8 15" />
  </I>
);

/* ── Lists & blocks ───────────────────────────────────────────────────────── */

export const IconBullet = (p) => (
  <I {...p}>
    <circle cx="6" cy="6" r="1.5" fill="currentColor" stroke="none" />
    <circle cx="6" cy="12" r="1.5" fill="currentColor" stroke="none" />
    <circle cx="6" cy="18" r="1.5" fill="currentColor" stroke="none" />
    <path d="M10.5 6h9M10.5 12h9M10.5 18h9" />
  </I>
);

export const IconNumber = (p) => (
  <I {...p}>
    <path d="M10.5 6h9.5M10.5 12h9.5M10.5 18h9.5" />
    <path d="M4 5.5l2-1.5v5" />
    <path d="M4 15c0-1.5 1.1-2.5 2.6-2.5S9.2 13.5 9.2 15c0 1.9-4.8 2.3-4.8 5h4.9" />
  </I>
);

export const IconQuote = (p) => (
  <I {...p}>
    <path d="M9.5 8C6.7 8 5 9.8 5 12.5V16H9.5v-4.5H6.5" />
    <path d="M19 8c-2.8 0-4.5 1.8-4.5 4.5V16H19v-4.5h-3" />
  </I>
);

export const IconTodo = (p) => (
  <I {...p}><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M8 12.5l2.8 2.8L16 9.5" /></I>
);

/* ── Clipboard / editing ──────────────────────────────────────────────────── */

export const IconCopy = (p) => (
  <I {...p}><rect x="10" y="10" width="10" height="10" rx="2" /><path d="M14 10V6q0-2-2-2H6q-2 0-2 2v6q0 2 2 2h2" /></I>
);

export const IconPaste = (p) => (
  <I {...p}>
    <rect x="5" y="5" width="14" height="15" rx="2" />
    <rect x="9" y="4" width="6" height="4" rx="1.5" />
    <path d="M9 11h6M9 15h6" />
  </I>
);

export const IconDuplicate = (p) => (
  <I {...p}>
    <rect x="10" y="10" width="10" height="10" rx="2" />
    <path d="M14 10V6q0-2-2-2H6q-2 0-2 2v6q0 2 2 2h2" />
    <path d="M15 13.5v3M13.5 15h3" />
  </I>
);

export const IconEraser = (p) => (
  <I {...p}><path d="M19.6 11.8L17.1 6.3 4.4 12.2 6.9 17.7z" /><path d="M7.3 10.9L9.8 16.3" /></I>
);

export const IconPencil = (p) => (
  <I {...p}><path d="M5 19h4l10-10-4-4L5 15z" /><path d="M6.5 16.5h4" /></I>
);

export const IconCollapse = (p) => (
  <I {...p}><path d="M7 8l4 4-4 4M17 8l-4 4 4 4" /></I>
);

/* ── Generic controls ─────────────────────────────────────────────────────── */

export const IconX = (p) => (
  <I {...p}><path d="M6 6l12 12M18 6L6 18" /></I>
);

export const IconPlus = (p) => (
  <I {...p}><path d="M12 5v14M5 12h14" /></I>
);

export const IconMinus = (p) => (
  <I {...p}><path d="M5 12h14" /></I>
);

export const IconCheck = (p) => (
  <I {...p}><path d="M5 12.5l4.5 4.5L19 7" /></I>
);

export const IconChevron = (p) => (
  <I {...p}><path d="M6 9l6 6 6-6" /></I>
);

export const IconMore = (p) => (
  <I {...p}>
    <circle cx="5" cy="12" r="1.25" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.25" fill="currentColor" stroke="none" />
    <circle cx="19" cy="12" r="1.25" fill="currentColor" stroke="none" />
  </I>
);

export const IconDots = (p) => (
  <I {...p}>
    <circle cx="6" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="18" cy="12" r="1.4" fill="currentColor" stroke="none" />
  </I>
);

export const IconSearch = (p) => (
  <I {...p}><circle cx="10.5" cy="10.5" r="6" /><path d="M14.75 14.75L19.5 19.5" /></I>
);

export const IconTrash = (p) => (
  <I {...p}>
    <path d="M4 7h16" />
    <path d="M9.5 7V5.5A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.5 1.5V7" />
    <path d="M6.5 7l.8 11a2 2 0 0 0 2 2h5.4a2 2 0 0 0 2-2l.8-11" />
    <path d="M10.5 11v5M13.5 11v5" />
  </I>
);

export const IconRestore = (p) => (
  <I {...p}>
    <path d="M4.5 9.5A8 8 0 1 1 4 14" />
    <path d="M4 4.5v5h5" />
  </I>
);

/* ── Navigation & layout ──────────────────────────────────────────────────── */

export const IconGrid = (p) => (
  <I {...p}>
    <rect x="4" y="4" width="7" height="7" rx="1.8" />
    <rect x="13" y="4" width="7" height="7" rx="1.8" />
    <rect x="4" y="13" width="7" height="7" rx="1.8" />
    <rect x="13" y="13" width="7" height="7" rx="1.8" />
  </I>
);

export const IconExternal = (p) => (
  <I {...p}>
    <path d="M13 4h7v7" />
    <path d="M20 4l-9 9" />
    <path d="M11 8H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
  </I>
);

export const IconPlay = (p) => (
  <I {...p}><path d="M7 5l10 7-10 7z" /></I>
);

/* ── Objects & status ─────────────────────────────────────────────────────── */

export const IconFolder = (p) => (
  <I {...p}><path d="M4 6a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" /></I>
);

export const IconArchive = (p) => (
  <I {...p}>
    <rect x="4" y="4" width="16" height="4" rx="1" />
    <path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8" />
    <path d="M10 12h4" />
  </I>
);

export const IconInbox = (p) => (
  <I {...p}>
    <path d="M4 12l2.5-8h11L20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
    <path d="M4 12h4l1.5 3h5l1.5-3h4" />
  </I>
);

export const IconCloud = (p) => (
  <I {...p}><path d="M8 18H16C18.2 18 20 16.4 20 14.2C20 12 18.4 10.6 16.2 10.6C15.4 7.9 13.4 6 11 6C8.6 6 5.6 8 4 12.2C4 15.4 5.6 18 8 18Z" /></I>
);

export const IconPin = (p) => (
  <I {...p}>
    <path d="M8 11C8 7 9.6 4 12 4s4 3 4 7" />
    <path d="M5.5 11h13" />
    <path d="M12 11v9" />
  </I>
);

export const IconBell = (p) => (
  <I {...p}>
    <path d="M6 17H4.8l1.7-3V10c0-3.3 2.5-6 5.5-6s5.5 2.7 5.5 6v4l1.7 3H6z" />
    <path d="M10 20h4" />
  </I>
);

export const IconFlag = (p) => (
  <I {...p}><path d="M6 20V4" /><path d="M6 5h12l-3 4 3 4H6" /></I>
);

export const IconPalette = (p) => (
  <I {...p}>
    <circle cx="12" cy="12" r="8" />
    <circle cx="8.6" cy="9.2" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="15.4" cy="9.2" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="8.6" cy="15.4" r="1.3" fill="currentColor" stroke="none" />
  </I>
);
