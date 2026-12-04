/**
 * After the build (4 Dec 2026): each prerendered page carries the CSS it
 * needs inline, and the full stylesheets load without blocking the first
 * paint. PageSpeed showed main-*.css and tgx-*.css (49 KB) holding up first
 * paint by ~520 ms on a phone.
 *
 * Beasties keeps only the rules that match elements in that page's HTML, so
 * the page paints styled on arrival. The full files still load (media=print,
 * switched to all on load, <noscript> fallback) before main-*.js has even
 * finished downloading, so anything React adds later is styled too.
 * app.html (login and dashboard shell) has no prerendered content and is left
 * alone.
 */
import fs from 'node:fs';
import path from 'node:path';
import Beasties from 'beasties';

const DIST = path.resolve(import.meta.dirname, '..', 'dist');
const beasties = new Beasties({
  path: DIST,
  publicPath: '/',
  preload: 'media',
  pruneSource: false,
  reduceInlineStyles: false,
  mergeStylesheets: true,
  inlineFonts: false,
  logLevel: 'warn',
});

function htmlFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'assets' || e.name === '.vite' ? [] : htmlFiles(p);
    return e.name.endsWith('.html') ? [p] : [];
  });
}

let done = 0;
let inlined = 0;
for (const file of htmlFiles(DIST)) {
  if (path.relative(DIST, file) === 'app.html') continue;
  const before = fs.readFileSync(file, 'utf8');
  if (!/<link[^>]+rel="stylesheet"[^>]+href="\/assets\//.test(before)) continue;
  const after = await beasties.process(before);
  fs.writeFileSync(file, after);
  inlined += after.length - before.length;
  done += 1;
}
console.log(`✔ critical CSS — ${done} prerendered pages paint without waiting for the stylesheets (+${Math.round(inlined / done / 1024)} KB inline each, on average)`);
