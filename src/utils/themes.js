// ============================================================================
// Memo Dock design tokens
// ----------------------------------------------------------------------------
// Every theme publishes the SAME token names. Components never branch on which
// theme is active — they only read tokens — so every control is automatically
// consistent within a theme and identical in geometry across themes.
//
// Structural metrics (radii, control heights, type scale) live in styles.css.
// A theme only supplies colour + material values:
//
//   solid themes  -> opaque surfaces, --blur: none
//   glass themes  -> translucent materials. The [data-glass='1'] block in
//                    styles.css derives every control token from --glass-alpha,
//                    so the two glass themes cannot drift apart.
// ============================================================================

/* ------------------------------------------------------------------ solid -- */
function solid({
  name,
  scheme,
  bg,
  sidebar,
  surface,
  surface2,
  surface3,
  text,
  muted,
  border,
  borderStrong,
  accent,
  accent2,
  accentContrast,
  shadow,
  shadowStrong,
}) {
  const dark = scheme === 'dark';
  return {
    name,
    scheme,
    vars: {
      '--bg': bg,
      '--bg-image': 'none',
      '--sidebar': sidebar,
      '--surface': surface,
      '--surface-2': surface2,
      '--surface-3': surface3,
      '--text': text,
      '--muted': muted,
      '--border': border,
      '--border-strong': borderStrong,
      '--hairline': border,

      '--accent': accent,
      '--accent-2': accent2,
      '--accent-contrast': accentContrast,
      '--accent-soft': `color-mix(in srgb, ${accent} 16%, transparent)`,

      // every control (button, pill, dropdown, field) shares these
      '--ctl-bg': surface,
      '--ctl-bg-hover': surface2,
      '--ctl-bg-active': surface3,
      '--ctl-border': border,
      '--ctl-fg': text,
      '--ctl-border-hover': borderStrong,

      '--field-bg': surface2,
      '--field-border': border,

      '--card-bg': surface,
      '--card-border': border,
      '--card-highlight': dark
        ? 'inset 0 1px 0 rgba(255, 255, 255, .045)'
        : 'inset 0 1px 0 rgba(255, 255, 255, .8)',
      '--card-shadow': `0 1px 2px ${shadow}, 0 10px 24px ${shadowStrong}`,

      '--popover-bg': surface,
      '--popover-border': border,
      '--popover-shadow': `0 18px 44px ${shadowStrong}, ${dark
        ? 'inset 0 1px 0 rgba(255,255,255,.06)'
        : 'inset 0 1px 0 rgba(255,255,255,.7)'}`,

      '--toolbar-bg': surface2,
      '--toolbar-border': border,

      '--selection-bg': `color-mix(in srgb, ${accent} 15%, transparent)`,
      '--selection-fg': accent,

      '--shadow': shadow,
      '--shadow-strong': shadowStrong,
      '--rim': 'transparent',
      '--blur': 'none',
    },
  };
}

/* ------------------------------------------------------------------ glass -- */
// Values are deliberately few: the [data-glass] block owns the material math.
function glass({
  name,
  bg,
  glassRgb,
  sidebarRgb,
  popoverRgb,
  text,
  muted,
  accent,
  accent2,
  accentContrast,
  shadow,
  shadowStrong,
  image,
}) {
  return {
    name,
    scheme: 'dark',
    glass: true,
    vars: {
      '--bg': bg,
      '--bg-image': image,
      '--glass-rgb': glassRgb,
      '--sidebar-rgb': sidebarRgb,
      '--popover-rgb': popoverRgb,
      '--text': text,
      '--muted': muted,
      '--accent': accent,
      '--accent-2': accent2,
      '--accent-contrast': accentContrast,
      '--shadow': shadow,
      '--shadow-strong': shadowStrong,
    },
  };
}

export const themes = {
  /* ------------------------------------------------------------- light -- */
  cream: solid({
    name: 'Cream',
    scheme: 'light',
    bg: '#f3ede2',
    sidebar: '#ece3d3',
    surface: '#fffdf7',
    surface2: '#faf5ea',
    surface3: '#f2e9da',
    text: '#302b23',
    muted: '#8a8172',
    border: '#e6dcc8',
    borderStrong: '#d8caae',
    accent: '#d9863a',
    accent2: '#b5651d',
    accentContrast: '#ffffff',
    shadow: 'rgba(74, 58, 30, 0.10)',
    shadowStrong: 'rgba(74, 58, 30, 0.20)',
  }),

  sunset: solid({
    name: 'Sunset',
    scheme: 'light',
    bg: '#fceee9',
    sidebar: '#fbe2da',
    surface: '#fff8f4',
    surface2: '#fceff0',
    surface3: '#f9e4e0',
    text: '#4a2f3a',
    muted: '#a67985',
    border: '#f2d4d7',
    borderStrong: '#e8bcc3',
    accent: '#e7606b',
    accent2: '#cf4757',
    accentContrast: '#ffffff',
    shadow: 'rgba(130, 55, 65, 0.10)',
    shadowStrong: 'rgba(130, 55, 65, 0.20)',
  }),

  lavender: solid({
    name: 'Lavender',
    scheme: 'light',
    bg: '#f1eefb',
    sidebar: '#e9e3f8',
    surface: '#fbfaff',
    surface2: '#f0ecfb',
    surface3: '#e8e2f7',
    text: '#332c4a',
    muted: '#887fa6',
    border: '#e0d9f2',
    borderStrong: '#cdc2ea',
    accent: '#8b6fe0',
    accent2: '#7254cd',
    accentContrast: '#ffffff',
    shadow: 'rgba(80, 60, 140, 0.10)',
    shadowStrong: 'rgba(80, 60, 140, 0.20)',
  }),

  /* -------------------------------------------------------------- dark -- */
  midnight: solid({
    name: 'Midnight',
    scheme: 'dark',
    bg: '#0f1420',
    sidebar: '#101726',
    surface: '#171e2e',
    surface2: '#1e2739',
    surface3: '#141a28',
    text: '#e7ecf6',
    muted: '#8c99b0',
    border: '#29334a',
    borderStrong: '#3a4661',
    accent: '#6ea8fe',
    accent2: '#4f8fe8',
    accentContrast: '#0b1020',
    shadow: 'rgba(0, 0, 0, 0.45)',
    shadowStrong: 'rgba(0, 0, 0, 0.60)',
  }),

  black: solid({
    name: 'Black',
    scheme: 'dark',
    bg: '#000000',
    sidebar: '#0a0a0a',
    surface: '#141414',
    surface2: '#1c1c1c',
    surface3: '#101010',
    text: '#f2f2f2',
    muted: '#8a8a8a',
    border: '#2b2b2b',
    borderStrong: '#3a3a3a',
    accent: '#f5f5f5',
    accent2: '#cfcfcf',
    accentContrast: '#0a0a0a',
    shadow: 'rgba(0, 0, 0, 0.70)',
    shadowStrong: 'rgba(0, 0, 0, 0.85)',
  }),

  nord: solid({
    name: 'Nord',
    scheme: 'dark',
    bg: '#2e3440',
    sidebar: '#292e39',
    surface: '#3b4252',
    surface2: '#434c5e',
    surface3: '#353c4a',
    text: '#eceff4',
    muted: '#a3adbd',
    border: '#4c566a',
    borderStrong: '#5a6880',
    accent: '#88c0d0',
    accent2: '#81a1c1',
    accentContrast: '#2e3440',
    shadow: 'rgba(0, 0, 0, 0.30)',
    shadowStrong: 'rgba(0, 0, 0, 0.45)',
  }),

  aurora: solid({
    name: 'Aurora',
    scheme: 'dark',
    bg: '#10231d',
    sidebar: '#0d1e19',
    surface: '#16332a',
    surface2: '#1c3f34',
    surface3: '#12291f',
    text: '#e3f2ea',
    muted: '#8fb8a5',
    border: '#245244',
    borderStrong: '#2f6a58',
    accent: '#57d9a3',
    accent2: '#35b985',
    accentContrast: '#08231a',
    shadow: 'rgba(0, 0, 0, 0.40)',
    shadowStrong: 'rgba(0, 0, 0, 0.55)',
  }),

  /* ------------------------------------------------------------- glass -- */
  liquidglass: glass({
    name: 'Liquid Glass',
    bg: '#0b1224',
    glassRgb: '18, 30, 58',
    sidebarRgb: '16, 26, 48',
    popoverRgb: '24, 30, 44',
    text: '#f4f8ff',
    muted: '#a9bbd6',
    accent: '#8ad7ff',
    accent2: '#b39dff',
    accentContrast: '#0b1224',
    shadow: 'rgba(8, 15, 35, 0.45)',
    shadowStrong: 'rgba(8, 15, 35, 0.60)',
    image:
      'radial-gradient(120% 90% at 8% 4%, rgba(138, 215, 255, 0.30), transparent 46%),' +
      'radial-gradient(100% 80% at 96% 8%, rgba(179, 157, 255, 0.30), transparent 48%),' +
      'radial-gradient(110% 90% at 62% 106%, rgba(87, 217, 163, 0.20), transparent 52%)',
  }),

  iosglass: glass({
    name: 'iOS Glass',
    bg: '#08090b',
    glassRgb: '14, 15, 19',
    sidebarRgb: '16, 17, 21',
    popoverRgb: '26, 27, 32',
    text: '#f5f5f7',
    muted: '#9a9aa2',
    accent: '#e8e8ed',
    accent2: '#bcbcc4',
    accentContrast: '#0b0b0d',
    shadow: 'rgba(0, 0, 0, 0.55)',
    shadowStrong: 'rgba(0, 0, 0, 0.75)',
    image:
      'radial-gradient(90% 70% at 16% 6%, rgba(150, 155, 170, 0.16), transparent 52%),' +
      'radial-gradient(90% 80% at 88% 94%, rgba(105, 110, 122, 0.18), transparent 55%)',
  }),
};

export const themeKeys = Object.keys(themes);

export const isGlassTheme = (key) => !!themes[key]?.glass;

/* ---------------------------------------------------------------------------
 * Applies a theme to a document root. Used by the main window, the floating
 * desktop note and any future window so they can never disagree.
 *
 *   root        document.documentElement (or any element)
 *   themeKey    'cream' | 'midnight' | ... | 'iosglass'
 *   glassAlpha  0.02 … 0.60, drives every translucent token for glass themes
 *
 * Tokens are written as inline custom properties, so a token that the *new*
 * theme does not define must be removed: otherwise the previous theme's value
 * stays inline and outranks the [data-glass] material block in tokens.css.
 * That bug made the glass themes render with stale solid-theme surfaces.
 * ------------------------------------------------------------------------- */
let appliedKeys = new Set();

export function applyTheme(root, themeKey, glassAlpha = 0.12) {
  if (!root) return;
  const theme = themes[themeKey] || themes.cream;
  const style = root.style;
  const next = new Set(Object.keys(theme.vars));

  appliedKeys.forEach((key) => {
    if (!next.has(key)) style.removeProperty(key);
  });

  Object.entries(theme.vars).forEach(([key, value]) => style.setProperty(key, value));
  appliedKeys = next;

  style.setProperty('--glass-alpha', String(glassAlpha));
  style.colorScheme = theme.scheme || 'light';

  root.dataset.theme = themeKey;
  root.dataset.glass = theme.glass ? '1' : '0';
  root.dataset.scheme = theme.scheme || 'light';

  return theme;
}

/* ----------------------------------------------------------------- colours --
 * Sticky-note paper colours. These stay pastel in every theme — a note is a
 * physical object on the board — but glass themes render them as a tinted
 * material instead of flat paper (see [data-glass] in styles.css).
 * ------------------------------------------------------------------------- */
export const noteColors = {
  butter: { bg: '#fff3b0', border: '#efdf7e', text: '#4a430b' },
  rose: { bg: '#ffd6e0', border: '#f9b3c5', text: '#5c2338' },
  mint: { bg: '#caf5d6', border: '#9fe5b1', text: '#174a2a' },
  sky: { bg: '#d0e9ff', border: '#a9d4fb', text: '#193b5e' },
  lilac: { bg: '#e8d9ff', border: '#cdb2f7', text: '#3d2660' },
  peach: { bg: '#ffdcc4', border: '#ffc39f', text: '#5e3318' },
};

export const noteColorKeys = Object.keys(noteColors);

export function getNoteColor(key) {
  return noteColors[key] || noteColors.butter;
}

// Priority levels used for sorting.
export const priorities = {
  low: { label: 'Low', color: '#5fa97f', rank: 0 },
  medium: { label: 'Medium', color: '#e0a33a', rank: 1 },
  high: { label: 'High', color: '#e2604a', rank: 2 },
  urgent: { label: 'Urgent', color: '#c53b5e', rank: 3 },
};
export const priorityKeys = Object.keys(priorities);

export function stripHtml(html = '') {
  return html
    // Block boundaries must become whitespace first, otherwise paragraph text
    // is glued together ("year:The Design…ThingsThinking…").
    .replace(/<\/(p|div|li|h[1-6]|blockquote|section|article|tr|td)>/gi, ' ')
    .replace(/<(br|hr)\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}
