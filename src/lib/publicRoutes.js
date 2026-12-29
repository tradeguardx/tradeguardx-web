/**
 * Every public URL this site owns, in one list.
 *
 * Three things used to disagree about what the site contains, and all three had
 * to be edited by hand: the route table in App.jsx, PRERENDER_ROUTES in
 * vite.config.js, and public/sitemap.xml. A route added to the first and
 * forgotten in the second is an empty shell to a crawler — the one failure mode
 * that makes an SEO page pointless — and forgotten in the third it is a page
 * nothing links to. This file is the source; the other two read it.
 *
 * `scripts/gen-sitemap.mjs` writes the sitemap from this and FAILS THE BUILD if
 * App.jsx declares a public route that is neither listed here nor explicitly
 * excluded below. "Explicitly" is the point: an unrecognised route is an error,
 * not a silent omission, because silence is how the old sitemap drifted.
 *
 * Plain ESM with no JSX and no React imports — vite.config.js and a bare
 * `node scripts/...` both have to load it.
 */

import { CATEGORIES, POSTS, categoryIndexable, categoryPath, postPath } from '../content/blog/posts.js';
import { MT_SCREENS } from '../content/mtScreens.js';

export const SITE = 'https://tradeguardx.com';

/**
 * Indexable pages. `priority` and `changefreq` are sitemap hints only; Google
 * largely ignores them, so they are set once by page class and not tuned.
 *
 * `og` is this page's share card: a bare filename is served from /og/, and an
 * absolute URL is used as given. The venue cards are absolute because they live
 * in the same Supabase bucket as the connect walkthrough screenshots, and for
 * the same reason — a card that names a venue can be corrected without shipping
 * a build. All three were verified 1200x630 and serving 200 before being listed.
 *
 * Cards that do not exist yet are left null and fall back to the site-wide image
 * in useSEO. A page pointing at a missing image gets no preview card at all,
 * which is worse than a generic one.
 *
 * The venue cards (killswitch-for-*) double as the hero art on their page; the
 * guide cards (og-guide-*) do not, because those pages already open with the
 * venue's own walkthrough screenshots and a second picture above them would
 * push the first instruction below the fold.
 *
 * `sitemap: false` means "prerender it, do not submit it". The only case is
 * /help/how-it-works: /help renders that same first article, so the two paths
 * are one page and the article canonicalises to /help. It still has to be
 * prerendered, because the sidebar links to it and an unprerendered internal
 * link is an empty shell to a crawler — but submitting a non-canonical URL in
 * the sitemap is asking Google to index a duplicate.
 */
export const PUBLIC_ROUTES = [
  // Core
  { path: '/', priority: '1.0', changefreq: 'weekly', og: null },
  { path: '/pricing', priority: '0.9', changefreq: 'weekly', og: null },
  // Not submitted (4 Dec 2026): a sign-up form is not a search result. Still prerendered and indexable.
  { path: '/signup', priority: '0.8', changefreq: 'monthly', og: null, sitemap: false },

  // Venue pages — the reason this file exists. Every venue is reachable by URL
  // with no JS state involved in routing.
  { path: '/exchanges', priority: '0.9', changefreq: 'weekly', og: null },
  { path: '/exchanges/delta', priority: '0.9', changefreq: 'weekly', og: 'https://pniimryjmmqykjmumpbe.supabase.co/storage/v1/object/public/media/killswitch-for-delta-exchange.png' },
  { path: '/exchanges/delta/api-key', priority: '0.7', changefreq: 'monthly', og: 'https://pniimryjmmqykjmumpbe.supabase.co/storage/v1/object/public/media/og-guide-delta.png' },
  { path: '/exchanges/exness', priority: '0.9', changefreq: 'weekly', og: null },
  { path: '/exchanges/exness/api-key', priority: '0.7', changefreq: 'monthly', og: null },
  { path: '/exchanges/metatrader', priority: '0.9', changefreq: 'weekly', og: 'metatrader.png' },
  { path: '/exchanges/metatrader/connect', priority: '0.7', changefreq: 'monthly', og: 'metatrader.png' },
  { path: '/exchanges/coindcx', priority: '0.9', changefreq: 'weekly', og: 'https://pniimryjmmqykjmumpbe.supabase.co/storage/v1/object/public/media/killswitch-for-coindcx.png' },
  { path: '/exchanges/coindcx/api-key', priority: '0.7', changefreq: 'monthly', og: 'https://pniimryjmmqykjmumpbe.supabase.co/storage/v1/object/public/media/og-guide-coindcx.png' },
  { path: '/exchanges/coindcx/margin', priority: '0.6', changefreq: 'monthly', og: null },
  { path: '/exchanges/shark', priority: '0.9', changefreq: 'weekly', og: 'https://pniimryjmmqykjmumpbe.supabase.co/storage/v1/object/public/media/killswitch-for-shark-exchange.png' },
  { path: '/exchanges/shark/api-key', priority: '0.7', changefreq: 'monthly', og: 'https://pniimryjmmqykjmumpbe.supabase.co/storage/v1/object/public/media/og-guide-shark.png' },
  // Bybit: off the public site for now (owner, 3 Dec 2026, "no crypto outside
  // India"). The pages still load for anyone holding a link, but render
  // noindex and are not submitted. Turning it back on: drop `sitemap: false`
  // here and 'none' in lib/venueRegions.js.
  { path: '/exchanges/bybit', priority: '0.9', changefreq: 'weekly', og: null, sitemap: false },
  { path: '/exchanges/bybit/api-key', priority: '0.7', changefreq: 'monthly', og: null, sitemap: false },
  // BloFin: paused 9 Nov 2026 (owner). Its pages 301 to /exchanges in
  // vercel.json; restoring it is these two routes, VENUE_ORDER in venueSeo.js
  // and the prop_firms row back to 'active'.

  // Head-term landing pages. Both are indexed under these exact paths — they
  // are NOT moved into /exchanges/, whatever the tidier structure would be.
  { path: '/crypto-kill-switch', priority: '0.9', changefreq: 'monthly', og: 'crypto-kill-switch.png' },
  // The MetaTrader homepage (28 Nov 2026): where the homepage's MT card leads.
  { path: '/metatrader', priority: '0.9', changefreq: 'weekly', og: 'metatrader.png' },
  // Every MT4/MT5 broker we connect to, on one readable page (3 Dec 2026).
  { path: '/metatrader/brokers', priority: '0.8', changefreq: 'weekly', og: null },
  { path: '/metatrader-kill-switch', priority: '0.9', changefreq: 'monthly', og: 'metatrader.png' },
  { path: '/crypto-tax-india', priority: '0.8', changefreq: 'monthly', og: 'https://pniimryjmmqykjmumpbe.supabase.co/storage/v1/object/public/media/og-tax.png' },
  { path: '/revenge-report', priority: '0.9', changefreq: 'monthly', og: 'revenge-report.png' },
  // Every video in one place, with VideoObject schema per video (24 Nov 2026).
  { path: '/tutorials', priority: '0.8', changefreq: 'weekly', og: null },

  // Help centre — the seven shared articles. Nothing venue-specific lives here
  // any more; that all moved under /exchanges/<venue>/.
  { path: '/help', priority: '0.8', changefreq: 'monthly', og: null },
  { path: '/help/how-it-works', priority: '0.7', changefreq: 'monthly', og: null, sitemap: false },
  { path: '/help/kill-switch', priority: '0.7', changefreq: 'monthly', og: null },
  { path: '/help/cooldowns', priority: '0.7', changefreq: 'monthly', og: null },
  { path: '/help/rules', priority: '0.7', changefreq: 'monthly', og: null },
  { path: '/help/changing-rules', priority: '0.7', changefreq: 'monthly', og: null },
  { path: '/help/live-dashboard', priority: '0.7', changefreq: 'monthly', og: null },
  { path: '/help/troubleshooting', priority: '0.7', changefreq: 'monthly', og: null },

  // Blog. Posts come from src/content/blog/posts.js, so publishing one is a
  // single entry there (plus its rewrite in vercel.json, which the vercelRoutes
  // test enforces). A category page is always prerendered — the blog links to
  // it — but only submitted once it holds enough posts to not be thin.
  { path: '/blog', priority: '0.8', changefreq: 'weekly', og: null },
  ...POSTS.map((p) => ({ path: postPath(p.slug), priority: '0.7', changefreq: 'monthly', og: p.image ?? null })),
  ...CATEGORIES.map((c) => ({
    path: categoryPath(c.slug),
    priority: '0.5',
    changefreq: 'weekly',
    og: null,
    sitemap: categoryIndexable(c.slug),
  })),

  // Company
  { path: '/security', priority: '0.7', changefreq: 'monthly', og: null },
  // Prerendered but not submitted. It exists for someone deciding whether to
  // trust us with an API key, not to rank for anything.
  { path: '/about', priority: '0.4', changefreq: 'yearly', og: null, sitemap: false },
  { path: '/roadmap', priority: '0.6', changefreq: 'weekly', og: null },
  // Customer reviews. Rendered from the referral service at load; the
  // prerendered copy carries whatever was live at build time.
  { path: '/reviews', priority: '0.7', changefreq: 'daily', og: null },
  { path: '/support', priority: '0.6', changefreq: 'monthly', og: null },
  { path: '/partner-with-us', priority: '0.6', changefreq: 'monthly', og: null },

  // Legal
  { path: '/privacy', priority: '0.3', changefreq: 'yearly', og: null },
  { path: '/terms', priority: '0.3', changefreq: 'yearly', og: null },
  { path: '/refund', priority: '0.3', changefreq: 'yearly', og: null },
  { path: '/data-deletion', priority: '0.3', changefreq: 'yearly', og: null },
  { path: '/risk-disclosure', priority: '0.3', changefreq: 'yearly', og: null },
];

/**
 * Public routes deliberately kept OUT of the sitemap, each with the reason.
 *
 * The reason string is not decoration — it is what stops the next person
 * "fixing" an omission that was a decision. `/login` is the example: it was in
 * the sitemap, and submitting a login form as indexable content invites Google
 * to rank it for the brand name instead of the homepage.
 */
export const EXCLUDED_ROUTES = {
  '/login': 'A login form is not content. Indexing it competes with / for brand queries.',
  '/forgot-password': 'Transactional auth step.',
  '/checkout/pay': 'A payment step, reached from a signed link.',
  '/verify-email': 'Transactional auth step, reached from an email link.',
  '/reset-password': 'Transactional auth step, reached from a tokenised link.',
  '/beta-traders': 'Redirects to /signup.',
  '/beta-testers': 'Redirects to /signup.',
  '/prop-firm': 'Redirects to /. An old address kept so existing links still land somewhere.',
  '/docs': 'Redirects to /help.',
  '/docs/:slug': 'Redirects to /help/:slug, keeping the slug. A redirect is not content.',
  '/home-classic': 'A second copy of the homepage. Rendered noindex; kept only as a reference layout.',
  '/review': 'The personal review-link form (/review?t=…). A form tied to one person’s signed link, not content. Rendered noindex.',
  '/reel-preview': 'A harness for reviewing the share reel. Not a page, not content, and it renders a 17-second animation — indexing it would put a loading loop in front of a search result.',
};

/**
 * The 301s that back the entries above live in vercel.json, because they have
 * to run at the edge. A client-side <Navigate> is not a redirect to a crawler:
 * it answers 200 with the old URL's content, and Google keeps the old URL as a
 * duplicate of wherever it landed.
 *
 *   /help/getting-started  -> /exchanges     the per-venue guide became three
 *   /docs/getting-started  -> /exchanges     listed first; see below
 *   /docs/:slug            -> /help/:slug    used to drop the slug entirely
 *   /docs                  -> /help
 *
 * Order matters: Vercel matches redirects top to bottom, so
 * /docs/getting-started is listed before /docs/:slug. Without it that URL would
 * 301 to /help/getting-started and then 301 again to /exchanges — a two-hop
 * chain for a URL with one correct destination.
 *
 * This note is here rather than in vercel.json because that file is validated
 * against a schema with `additionalProperties: false`, at the top level AND
 * inside each redirect. JSON has no comments, and a "//" key added as one makes
 * the whole file invalid — Vercel then rejects the deployment before it builds,
 * which looks exactly like a slow deploy and shipped nothing for a day.
 * checkVercelConfig() in scripts/gen-sitemap.mjs now fails the build for it.
 */

/** Route prefixes that are never public at all. */
export const PRIVATE_PREFIXES = ['/dashboard', '/influencer'];

/** Every public path gets a snapshot, including the non-canonical ones. */
export const PRERENDER_ROUTES = PUBLIC_ROUTES.map((r) => r.path);

/**
 * Screenshots per page, for <image:image> in the sitemap (29 Nov 2026), so the
 * setup screens can be found in image search and Google knows the page they
 * belong to. Same files and alt text the pages show.
 */
const M = MT_SCREENS;
export const ROUTE_IMAGES = {
  '/blog/connect-metatrader-tradeguardx': Object.values(M),
  '/exchanges/metatrader/connect': [M.chooseMt, M.name, M.plan, M.server, M.login, M.connecting, M.connected, M.rules, M.before, M.after],
};

/** The canonical set, which is what the sitemap submits. */
export const SITEMAP_ROUTES = PUBLIC_ROUTES.filter((r) => r.sitemap !== false);

/** Absolute og:image URL for a route, or undefined to use the site-wide card. */
export function ogImageFor(path) {
  const og = PUBLIC_ROUTES.find((r) => r.path === path)?.og;
  if (!og) return undefined;
  return og.startsWith('http') ? og : `${SITE}/og/${og}`;
}
