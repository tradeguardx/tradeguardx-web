/**
 * Jump the page to the top, after the next paint.
 *
 * WHY NOT scrollTo({ behavior: 'smooth' }). `html` sets scroll-behavior:
 * smooth, so a plain scroll is an animation. In the setup flow the step swaps
 * its content in the same tick, the page height changes, and the animation is
 * cut off half way: on a phone the next step opened mid page (owner, 15 Dec
 * 2026). 'instant' after a double rAF lands after the new step has painted.
 *
 * Guarded: jsdom has no scrollTo, and a scroll must never break a test run.
 */
export function scrollPageTop() {
  if (typeof window === 'undefined') return;
  const jump = () => {
    try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch { /* not implemented */ }
  };
  if (typeof window.requestAnimationFrame !== 'function') { jump(); return; }
  window.requestAnimationFrame(() => window.requestAnimationFrame(jump));
}

/**
 * True on a touch phone or tablet. Used to skip autoFocus there: focusing a
 * field opens the keyboard, and the browser scrolls the page under a dialog to
 * make room, which is where the "Maybe later → mid page" came from.
 */
export function isTouchDevice() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(pointer: coarse)').matches;
}
