// Inline checklist helpers.
//
// A to-do is a REAL list item: <ul class="checklist"><li data-done="false">…</li></ul>
// The checkbox is drawn with CSS (li::before / li::after) and the state lives in
// the data-done attribute. That matters: because the markup is exactly the same
// shape as a bulleted/numbered list, every native editing behaviour — Enter
// continues the list, Backspace at the start removes it, multi-line selections
// convert in one go, inline formatting survives — behaves identically to bullets.
// An earlier version wrapped each item in <input> + <span>, which broke all of
// that.

export const escapeHtml = (text = '') =>
  String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

export function checklistItemHtml(text = '', done = false) {
  return `<li class="checklist-item" data-done="${done ? 'true' : 'false'}">${escapeHtml(text)}</li>`;
}

export function todosToHtml(todos = []) {
  if (!todos.length) return '';
  return `<ul class="checklist">${todos
    .map((t) => checklistItemHtml(t.text, t.done))
    .join('')}</ul>`;
}

export function checklistStats(html = '') {
  const total = (html.match(/data-done="/g) || []).length;
  const done = (html.match(/data-done="true"/g) || []).length;
  return { done, total };
}

export const isChecklistList = (node) =>
  !!node && node.nodeType === 1 && node.classList?.contains('checklist');

/* ---------------------------------------------------------------- DOM helpers */

// Turn a ul/ol into a checklist: every item becomes a to-do, keeping its content.
export function decorateChecklistList(list) {
  if (!list) return null;
  list.classList.add('checklist');
  Array.from(list.children).forEach((item) => {
    if (item.tagName !== 'LI') return;
    item.classList.add('checklist-item');
    if (!item.hasAttribute('data-done')) item.setAttribute('data-done', 'false');
  });
  return list;
}

// Remove checklist markers from a list so it can become a plain bullet/number list.
export function stripChecklistList(list) {
  if (!list) return null;
  list.classList.remove('checklist');
  if (!list.className) list.removeAttribute('class');
  Array.from(list.children).forEach((item) => {
    if (item.tagName !== 'LI') return;
    item.classList.remove('checklist-item');
    if (!item.className) item.removeAttribute('class');
    item.removeAttribute('data-done');
  });
  return list;
}

/* ------------------------------------------------------------ legacy migration */

// Older notes stored <li><input type="checkbox"><span class="checklist-text">…</span></li>.
// Strip that wrapper so the item is plain list content again, and keep its state.
export function migrateChecklistHtml(html = '') {
  if (!html || !/class="checklist"/.test(html)) return html;
  if (typeof DOMParser === 'undefined') return html;

  const doc = new DOMParser().parseFromString(`<div id="migrate-root">${html}</div>`, 'text/html');
  const root = doc.getElementById('migrate-root');
  if (!root) return html;

  root.querySelectorAll('ul.checklist, ol.checklist').forEach((list) => {
    Array.from(list.children).forEach((li) => {
      if (li.tagName !== 'LI') return;
      li.classList.add('checklist-item');

      // state: prefer the attribute, fall back to a checked input
      if (!li.hasAttribute('data-done')) {
        const input = li.querySelector('input[type="checkbox"]');
        li.setAttribute('data-done', input && input.hasAttribute('checked') ? 'true' : 'false');
      }

      li.querySelectorAll('input[type="checkbox"]').forEach((input) => input.remove());
      li.querySelectorAll('span.checklist-text').forEach((span) => {
        span.replaceWith(...Array.from(span.childNodes));
      });

      // the removed input left a leading space behind
      while (li.firstChild && li.firstChild.nodeType === 3 && !li.firstChild.nodeValue.trim()) {
        li.firstChild.remove();
      }
    });
  });

  return root.innerHTML;
}
