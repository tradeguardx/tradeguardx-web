/**
 * Writes src/lib/pageDates.js: the date each submitted page last changed, for
 * the sitemap's <lastmod> (29 Nov 2026).
 *
 * Google ignores <changefreq> and <priority>, but uses <lastmod> to decide
 * what to re-crawl, as long as the dates are honest. A date that moves on
 * every build teaches it to ignore the field; one that never moves hides real
 * edits. So each page's date is the newest git commit that touched the files
 * that page is made of (its copy, not shared chrome like the navbar).
 *
 * Run it when pages change, and commit the result:
 *   node scripts/page-dates.mjs
 * It is NOT part of `npm run build`: Vercel clones a shallow history, where
 * `git log` on an older file returns nothing. The build reads the committed file.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { SITEMAP_ROUTES } from '../src/lib/publicRoutes.js';
import { POSTS } from '../src/content/blog/posts.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'src/lib/pageDates.js');

const P = 'src/pages/';

/*
 * The exchange pages and help articles share data files (venueSeo.js,
 * venueGuides.js, exchangeDocs.js). An edit to the MetaTrader block must not
 * re-date the Delta page, so those pages are dated by THEIR lines in the
 * shared file (`git log -L`), not by the file. Page templates are left out on
 * purpose: a template change rarely changes what a page says.
 */
const lines = async (file) => (await fs.readFile(path.join(ROOT, file), 'utf8')).split('\n');

/** 1-based [start, end] from the line matching `start` up to the line before the next `next` match. */
function block(src, start, next, from = 0) {
  const a = src.findIndex((l, i) => i >= from && start.test(l));
  if (a < 0) return null;
  let b = src.findIndex((l, i) => i > a && next.test(l));
  if (b < 0) b = src.length;
  return [a + 1, b];
}

async function venueHubRanges(slug) {
  const f = 'src/lib/venueSeo.js';
  const src = await lines(f);
  const own = block(src, new RegExp(`^    slug: '${slug}',`), /^    slug: '|^export const VENUE_ORDER/);
  const rules = block(src, /^export const ENFORCED_RULES/, /^const VENUE_PAGES/); // shown on every hub
  return [own, rules].filter(Boolean).map((rg) => [f, rg]);
}

async function venueGuideRanges(slug) {
  const f = 'src/lib/venueGuides.js';
  const src = await lines(f);
  const own = block(src, new RegExp(`^  ${slug}: \\{`), /^  [a-z]+: \{|^\};/);
  if (!own) return [];
  const out = [[f, own]];
  // The step lists live in constants above (DELTA_STEPS …): include the ones this block uses.
  const used = new Set(src.slice(own[0] - 1, own[1]).join('\n').match(/\b[A-Z_]+_STEPS\b/g) ?? []);
  for (const name of used) {
    const rg = block(src, new RegExp(`^const ${name} = `), /^const |^export const/);
    if (rg) out.push([f, rg]);
  }
  if (slug === 'metatrader') out.push(['src/content/mtScreens.js', null]);
  return out;
}

async function helpRanges(slug) {
  const f = 'src/lib/exchangeDocs.js';
  const src = await lines(f);
  // Some articles are written JSON-style: "slug": "troubleshooting".
  const own = block(src, new RegExp(`^    "?slug"?: ['"]${slug}['"],`), /^    "?slug"?: ['"]|^\];/);
  return own ? [[f, own]] : [];
}

/** Newest commit date across [file, [start,end] | null] pieces. */
function lastChangedRanges(pieces) {
  let best = null;
  for (const [file, rg] of pieces) {
    const args = rg ? ['log', '-1', '-s', '--format=%cs', `-L${rg[0]},${rg[1]}:${file}`] : ['log', '-1', '--format=%cs', '--', file];
    const d = execFileSync('git', args, { cwd: ROOT }).toString().trim().split('\n')[0];
    if (d && (!best || d > best)) best = d;
  }
  return best;
}

/** Route → the files whose content that page shows. First match wins. */
const SOURCES = [
  ['/', [`${P}CryptoHomePage.jsx`, 'src/landing/tgx-body-a.html', 'src/landing/tgx-body-b.html']],
  ['/pricing', [`${P}PricingPage.jsx`, 'src/components/pricing', 'src/lib/mtPricingContent.js', 'src/lib/pricingContent.js']],
  ['/signup', [`${P}SignupPage.jsx`]],
  ['/exchanges', [`${P}exchanges/ExchangeIndexPage.jsx`, 'src/lib/venueSeo.js', 'src/lib/venueGuides.js']],
  ['/crypto-kill-switch', [`${P}CryptoKillSwitchPage.jsx`]],
  ['/metatrader', [`${P}MetaTraderHomePage.jsx`, 'src/landing/tgx-mt-body.html', 'src/lib/mtFaq.js']],
  ['/metatrader/brokers', [`${P}MtBrokersPage.jsx`, 'src/content/mtCatalogue.json', 'src/lib/mtBrokers.js']],
  ['/metatrader-kill-switch', [`${P}MetaTraderKillSwitchPage.jsx`]],
  ['/crypto-tax-india', [`${P}CryptoTaxIndiaPage.jsx`]],
  ['/revenge-report', [`${P}RevengeLandingPage.jsx`]],
  ['/tutorials', [`${P}TutorialsPage.jsx`, 'src/content/tutorials.js']],
  ['/help', [`${P}DocsPage.jsx`, 'src/lib/exchangeDocs.js']],
  ['/blog', [`${P}blog/BlogIndexPage.jsx`, 'src/content/blog/posts.js']],
  ['/security', [`${P}SecurityPage.jsx`]],
  ['/roadmap', [`${P}RoadmapPage.jsx`]],
  ['/reviews', [`${P}reviews/ReviewsPage.jsx`]],
  ['/support', [`${P}SupportPage.jsx`]],
  ['/partner-with-us', [`${P}PartnerApplyPage.jsx`]],
  ['/privacy', [`${P}PrivacyPolicyPage.jsx`]],
  ['/terms', [`${P}TermsPage.jsx`]],
  ['/refund', [`${P}RefundPolicyPage.jsx`]],
  ['/data-deletion', [`${P}DataDeletionPage.jsx`]],
  ['/risk-disclosure', [`${P}RiskDisclosurePage.jsx`]],
];

function lastChanged(files) {
  const existing = files.filter((f) => {
    try {
      execFileSync('git', ['ls-files', '--error-unmatch', f], { cwd: ROOT, stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  });
  if (!existing.length) return null;
  const out = execFileSync('git', ['log', '-1', '--format=%cs', '--', ...existing], { cwd: ROOT }).toString().trim();
  return out || null;
}

const shallow = execFileSync('git', ['rev-parse', '--is-shallow-repository'], { cwd: ROOT }).toString().trim();
if (shallow === 'true') {
  console.error('✖ page-dates: this clone is shallow, so file dates would be wrong. Run it in a full clone.');
  process.exit(1);
}

const dates = {};
const problems = [];
for (const { path: route } of SITEMAP_ROUTES) {
  // A blog post's date is the one the post itself shows ("Updated …").
  const post = POSTS.find((p) => `/blog/${p.slug}` === route);
  if (post) {
    dates[route] = post.updated;
    continue;
  }
  const guide = /^\/exchanges\/([^/]+)\/[^/]+$/.exec(route);
  const hub = /^\/exchanges\/([^/]+)$/.exec(route);
  const help = /^\/help\/([^/]+)$/.exec(route);
  if (guide || hub || help) {
    const pieces = guide ? await venueGuideRanges(guide[1]) : hub ? await venueHubRanges(hub[1]) : await helpRanges(help[1]);
    const d = pieces.length ? lastChangedRanges(pieces) : null;
    if (!d) problems.push(`${route}: could not find its block in the shared content file`);
    else dates[route] = d;
    continue;
  }
  const hit = SOURCES.find(([m]) => (typeof m === 'string' ? m === route : m.test(route)));
  if (!hit) {
    problems.push(`${route}: no source files listed in scripts/page-dates.mjs`);
    continue;
  }
  const d = lastChanged(hit[1]);
  if (!d) problems.push(`${route}: none of its source files are tracked by git`);
  else dates[route] = d;
}

if (problems.length) {
  console.error(`✖ page-dates:\n  • ${problems.join('\n  • ')}`);
  process.exit(1);
}

const body = Object.entries(dates)
  .map(([k, v]) => `  '${k}': '${v}',`)
  .join('\n');
await fs.writeFile(
  OUT,
  `// GENERATED by scripts/page-dates.mjs: the date each submitted page last changed,\n` +
    `// from git. Feeds <lastmod> in sitemap.xml. Re-run after editing pages; do not edit by hand.\n` +
    `export const PAGE_DATES = {\n${body}\n};\n`,
);
console.log(`✔ pageDates.js — ${Object.keys(dates).length} pages`);
