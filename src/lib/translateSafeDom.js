/**
 * Keep the app alive when the browser translates the page (29 Nov 2026).
 *
 * A customer reading the site in Spanish got "Algo salió mal" — our crash
 * screen, translated. Browser translation (Chrome's built-in translator,
 * Google Translate) replaces each text node with its own <font> elements,
 * behind React's back. When React later removes or inserts next to one of
 * those text nodes — a loading state ending, a number appearing, a
 * conditional line toggling — the node is no longer where React left it, the
 * DOM throws NotFoundError ("Failed to execute 'removeChild' on 'Node'"), and
 * the whole app falls to the error boundary. React issue #11538; this is the
 * workaround its maintainers suggest.
 *
 * The two DOM calls involved skip the impossible case instead of throwing:
 * removing a child that has already been moved elsewhere, and inserting
 * before a reference node that is no longer a child. The translated text may
 * be briefly stale for that one spot; the page keeps working. Every other
 * call goes through untouched.
 *
 * We point non-English visitors at browser translation (no translated pages
 * yet), so this is not an edge case for us.
 */
export function installTranslateSafeDom(proto = typeof Node === 'function' ? Node.prototype : null) {
  if (!proto || proto.__tgxTranslateSafe) return false;
  const removeChild = proto.removeChild;
  proto.removeChild = function safeRemoveChild(child) {
    if (child && child.parentNode !== this) {
      warn('removeChild', child);
      return child;
    }
    return removeChild.call(this, child);
  };
  const insertBefore = proto.insertBefore;
  proto.insertBefore = function safeInsertBefore(newNode, referenceNode) {
    if (referenceNode && referenceNode.parentNode !== this) {
      warn('insertBefore', referenceNode);
      return newNode;
    }
    return insertBefore.call(this, newNode, referenceNode);
  };
  Object.defineProperty(proto, '__tgxTranslateSafe', { value: true });
  return true;
}

let warned = false;
function warn(op, node) {
  if (warned || typeof console === 'undefined') return;
  warned = true;
  // Once per page: enough to see it in a support session, not a log flood.
  console.warn(`[tgx] ${op} on a node the page no longer holds (browser translation?) — skipped`, node);
}
