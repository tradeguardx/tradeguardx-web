/**
 * THE HERO'S "NOW LIVE ON" ARC (owner, 31 Dec 2026): the live venues and the
 * visitor's country's main MetaTrader brokers as square tiles on a curve.
 *
 * The markup keeps its reading order (tgx-body-a.html); this only gives each
 * tile its place, as CSS variables read by tgx.scoped.css:
 *   --d / --do   laptop: place in the row / distance from the middle
 *   --p / --po   phone: the same, over two rows (the venues first)
 *   --n          letters in the longest word, so a long name is set smaller
 * A name is on every tile, so nobody has to recognise a logo.
 */
const INDIA_CORE = ['coindcx', 'mt', 'delta', 'shark', 'exness']; // Delta in the middle (owner, 31 Dec 2026)
const GLOBAL_CORE = ['exness', 'mt'];

/** { tile: { d, do, p, po } } for the tiles this visitor sees. */
export function arcPlaces(brokers, region) {
  const core = region === 'in' ? INDIA_CORE : GLOBAL_CORE;
  const left = Math.floor(brokers.length / 2);
  const wide = [...brokers.slice(0, left), ...core, ...brokers.slice(left)];
  const phone = [...core, ...brokers];
  // Five or fewer fit one row (the US and Canada have four).
  const top = phone.length <= 5 ? phone.length : Math.min(5, Math.ceil(phone.length / 2));
  const out = {};
  wide.forEach((t, i) => { out[t] = { d: i + 1, do: i - (wide.length - 1) / 2 }; });
  phone.forEach((t, i) => {
    const second = i >= top;
    const n = second ? phone.length - top : top;
    // The row break (.xbanner-lockup::after) sits at 50, between the two rows.
    out[t].p = second ? 51 + i : i + 1;
    out[t].po = (second ? i - top : i) - (n - 1) / 2;
  });
  return out;
}

/** Writes the places onto every data-tile="…" in the hero markup. */
export function placeArcTiles(html, brokers, region) {
  const places = arcPlaces(brokers, region);
  return html.replace(/data-tile="([^"]+)"(?: style="([^"]*)")?/g, (m, tile, style) => {
    const p = places[tile];
    if (!p) return m;
    const n = Math.max(...tile.split(' ').map((w) => w.length));
    const vars = Object.entries({ ...p, n }).map(([k, v]) => `--${k}:${v}`).join(';');
    return `data-tile="${tile}" style="${style ? `${style};` : ''}${vars}"`;
  });
}
