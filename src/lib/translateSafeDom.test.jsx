import { describe, expect, it } from 'vitest';
import { useState } from 'react';
import { act, render } from '@testing-library/react';
import { installTranslateSafeDom } from './translateSafeDom';

/*
 * The customer crash of 29 Nov 2026 ("Algo salió mal"): the browser
 * translated the page, then React updated a line of text it had replaced.
 * Reproduced here exactly as Chrome does it (each text node swapped for
 * <font><font>…</font></font>), first without the guard to prove the crash,
 * then with it.
 */

function translatePage(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) if (walker.currentNode.nodeValue.trim()) nodes.push(walker.currentNode);
  for (const n of nodes) {
    const outer = document.createElement('font');
    const inner = document.createElement('font');
    inner.textContent = `[es] ${n.nodeValue}`;
    outer.appendChild(inner);
    n.parentNode.replaceChild(outer, n);
  }
}

let flip;
function Ticker() {
  const [loading, setLoading] = useState(true);
  flip = () => setLoading((v) => !v);
  // Two text siblings, one conditional: the shape that breaks under translation.
  return (
    <p>
      {loading && 'Loading your guard… '}
      Protected
    </p>
  );
}

function run() {
  const { container, unmount } = render(<Ticker />);
  translatePage(container);
  let error = null;
  try {
    act(() => flip()); // the loading text goes away: React removes a node the translator replaced
  } catch (e) {
    error = e;
  }
  unmount();
  return error;
}

describe('browser translation does not crash the app', () => {
  it('without the guard, React throws NotFoundError (the crash customers saw)', () => {
    const proto = Object.create(Node.prototype); // a pristine view, without the guard installed
    expect(proto.__tgxTranslateSafe).toBeUndefined();
    const err = run();
    expect(err?.name).toBe('NotFoundError');
  });

  it('with the guard, the same update goes through', () => {
    expect(installTranslateSafeDom()).toBe(true);
    expect(run()).toBeNull();
    expect(installTranslateSafeDom()).toBe(false); // idempotent
  });

  it('normal DOM operations are untouched', () => {
    installTranslateSafeDom();
    const ul = document.createElement('ul');
    const a = ul.appendChild(document.createElement('li'));
    const b = document.createElement('li');
    ul.insertBefore(b, a);
    expect(ul.firstChild).toBe(b);
    ul.removeChild(a);
    expect(ul.childNodes).toHaveLength(1);
  });
});
