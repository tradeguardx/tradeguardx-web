/**
 * After the build: each prerendered page asks for its own code file up front
 * (4 Dec 2026). Public pages load on demand now (lazyPages.js), so without
 * this the browser would fetch main-*.js, run it, and only then discover the
 * page's file: one extra round trip on every first visit. A
 * <link rel="modulepreload"> in the HTML starts both downloads together.
 *
 * URL → page file comes from src/pageRoutes.js (the same table lazyPages.js
 * uses); page file → built file, and the files it imports, from Vite's
 * manifest. The entry chunk is already a <script> on the page, so it is
 * skipped.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pageFileFor } from '../src/pageRoutes.js';

const DIST = path.resolve(import.meta.dirname, '..', 'dist');
const manifest = JSON.parse(fs.readFileSync(path.join(DIST, '.vite', 'manifest.json'), 'utf8'));

function filesFor(key, seen = new Set()) {
  const m = manifest[key];
  if (!m || seen.has(key) || m.isEntry) return [];
  seen.add(key);
  return [m.file, ...(m.imports ?? []).flatMap((k) => filesFor(k, seen))];
}

function htmlFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'assets' || e.name === '.vite' ? [] : htmlFiles(p);
    return e.name.endsWith('.html') ? [p] : [];
  });
}

let pages = 0;
let missing = [];
for (const file of htmlFiles(DIST)) {
  const rel = path.relative(DIST, file).replace(/\\/g, '/');
  if (rel === 'app.html' || rel === '404.html') continue;
  const route = '/' + rel.replace(/(^|\/)index\.html$/, '').replace(/\.html$/, '');
  const src = pageFileFor(route);
  if (!src) continue;
  if (!manifest[src]) {
    missing.push(`${route} → ${src}`);
    continue;
  }
  let html = fs.readFileSync(file, 'utf8');
  // The prerender snapshot is taken after the font stylesheet's onload has
  // run, which turned rel="preload" into rel="stylesheet" (render-blocking
  // again). Put the non-blocking form back.
  html = html.replace(/<link rel="stylesheet"( as="style" href="https:\/\/fonts\.googleapis\.com\/[^"]+" onload=)/g, '<link rel="preload"$1');
  fs.writeFileSync(file, html);
  const links = [...new Set(filesFor(src))]
    .filter((f) => !html.includes(`href="/${f}"`))
    .map((f) => `<link rel="modulepreload" as="script" crossorigin="" href="/${f}">`);
  if (links.length) {
    html = html.replace('</head>', `${links.join('')}</head>`);
    fs.writeFileSync(file, html);
  }
  pages += 1;
}
if (missing.length) {
  console.error(`✘ page preloads — no built file for:\n  ${missing.join('\n  ')}`);
  process.exit(1);
}
console.log(`✔ page preloads — ${pages} prerendered pages fetch their own code up front`);
