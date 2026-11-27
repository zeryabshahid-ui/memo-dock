// Rich paste: turn plain clipboard text into note HTML.
//
// The three things that matter when pasting into a note (and that a plain
// textarea loses): a URL becomes a link, a block of code becomes a monospace
// block, and everything else keeps its line breaks. Rich HTML from the
// clipboard is left to the browser so bold/lists/headings survive.

import { escapeHtml } from './checklist';

const URL_RE = /https?:\/\/[^\s<>"']+/gi;

const CODE_HINTS = [
  /^\s*(const|let|var|function|class|import|export|def|return|if|for|while|async|await|public|private|package|using|#include|SELECT|INSERT|UPDATE)\b/m,
  /=>|::|\{\s*$|;\s*$/m,
  /^\s*[\w.[\]]+\s*=\s*.+$/m,
  /^\s*<\/?[a-z][\w-]*[^>]*>\s*$/im,
];

export const escapeAttr = (value = '') =>
  escapeHtml(value).replace(/"/g, '&quot;');

export function looksLikeCode(text) {
  const value = String(text || '').trim();
  if (value.length < 12) return false;
  const hits = CODE_HINTS.filter((re) => re.test(value)).length;
  const lines = value.split('\n');
  const indented = lines.filter((line) => /^\s{2,}|\t/.test(line)).length;
  const semicolons = (value.match(/;/g) || []).length;
  const brackets = (value.match(/[{}()[\]]/g) || []).length;
  const ratio = brackets / Math.max(1, value.length);
  return hits >= 2 || (hits >= 1 && (indented >= 1 || semicolons >= 2)) || ratio > 0.06;
}

export const isSingleUrl = (text = '') => /^https?:\/\/\S+$/i.test(String(text).trim());

export const codeBlockHtml = (text = '') =>
  `<pre class="code-block"><code>${escapeHtml(text)}</code></pre>`;

const linkify = (escaped = '') =>
  escaped.replace(URL_RE, (url) => `<a href="${url}" target="_blank" rel="noreferrer">${url}</a>`);

// Returns note HTML for a plain-text paste, or '' when there is nothing to do.
export function pasteHtmlFromText(rawText) {
  const text = String(rawText || '').replace(/\r\n?/g, '\n');
  const trimmed = text.trim();
  if (!trimmed) return '';

  const fenced = trimmed.match(/^```[^\n]*\n([\s\S]*?)\n?```$/);
  if (fenced) return codeBlockHtml(fenced[1]);

  if (isSingleUrl(trimmed)) {
    const url = escapeAttr(trimmed);
    return `<a href="${url}" target="_blank" rel="noreferrer">${escapeHtml(trimmed)}</a>`;
  }

  if (looksLikeCode(text)) return codeBlockHtml(text);

  const body = text
    .split('\n')
    .map((line) => linkify(escapeHtml(line)))
    .join('<br>');
  return `<p>${body}</p>`;
}

export function fileChipHtml({ path = '', name = '', kind = 'file' }) {
  if (!path) return '';
  const label = name || path.split(/[\\/]/).pop() || path;
  return (
    `<span class="file-chip" contenteditable="false" draggable="true"` +
    ` data-path="${escapeAttr(path)}" data-kind="${escapeAttr(kind)}"` +
    ` title="${escapeAttr(path)}">${escapeHtml(label)}</span>`
  );
}
