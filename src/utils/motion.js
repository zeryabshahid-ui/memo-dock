// Shared expand animation state.
//
// When a compact card is clicked we remember its on-screen rectangle, and the
// expanded note animates out of that rectangle (a FLIP transition), which is
// how macOS/iOS grow a sheet out of the item you tapped. A module-level value
// is enough: only one note expands at a time and the read happens synchronously
// in the expanded note's first layout pass.

let expandOrigin = null;

export function setExpandOrigin(rect) {
  expandOrigin = rect
    ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
    : null;
}

export function takeExpandOrigin() {
  const rect = expandOrigin;
  expandOrigin = null;
  return rect;
}

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
