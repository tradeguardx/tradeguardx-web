import { createElement, lazy } from 'react';
import { preloadArticle } from './pages/blog/articles';

/**
 * Pages that load only when someone opens them (owner, 29 Nov 2026). Before
 * this, every page of the site (dashboard, every blog post, every exchange
 * guide) was in the one main-*.js that the homepage downloads, so each new
 * post made every page heavier.
 *
 * `lazyPage` remembers its import, so `preload()` and React.lazy share one
 * request. main.jsx preloads the page for the URL being opened BEFORE the
 * first render: the prerendered HTML stays on screen until the page's code is
 * here, instead of flashing to blank while it downloads.
 */
function lazyPage(load) {
  let promise;
  let mod = null;
  const preload = () =>
    (promise ??= load().then(
      (m) => (mod = m),
      (err) => {
        promise = null; // a later visit may retry
        throw err;
      },
    ));
  const Lazy = lazy(preload);
  // React.lazy suspends once on its first render even when the code is already
  // here, which showed the blank fallback for ~0.3 s on a direct visit (the
  // prerendered page, then nothing, then the page). Once the module has
  // arrived, render it directly.
  function Page(props) {
    return createElement(mod ? mod.default : Lazy, props);
  }
  Page.preload = preload;
  return Page;
}

// Public pages that grow with content.
export const ExchangeIndexPage = lazyPage(() => import('./pages/exchanges/ExchangeIndexPage'));
export const ExchangeHubPage = lazyPage(() => import('./pages/exchanges/ExchangeHubPage'));
export const ExchangeGuidePage = lazyPage(() => import('./pages/exchanges/ExchangeGuidePage'));
export const BlogPostPage = lazyPage(() => import('./pages/blog/BlogPostPage'));
export const ReelPreviewPage = lazyPage(() => import('./pages/ReelPreviewPage'));
export const HomePage = lazyPage(() => import('./pages/HomePage'));

// Signed-in only: a visitor to the homepage never needs any of this.
export const DashboardLayout = lazyPage(() => import('./components/dashboard/DashboardLayout'));
export const DashboardLanding = lazyPage(() => import('./pages/DashboardLanding'));
export const OverviewPage = lazyPage(() => import('./pages/OverviewPage'));
export const LiveGuardPage = lazyPage(() => import('./pages/LiveGuardPage'));
export const ActivateGuardPage = lazyPage(() => import('./pages/ActivateGuardPage'));
export const SetupPage = lazyPage(() => import('./pages/SetupPage'));
export const RulesTerminal = lazyPage(() => import('./components/dashboard/RulesTerminal'));
export const JournalPage = lazyPage(() => import('./pages/JournalPage'));
export const RevengeReportPage = lazyPage(() => import('./pages/RevengeReportPage'));
export const EconomicCalendarPage = lazyPage(() => import('./pages/EconomicCalendarPage'));
export const AllTradesPage = lazyPage(() => import('./pages/AllTradesPage'));
export const TaxPage = lazyPage(() => import('./pages/TaxPage'));
export const TradeDetailPage = lazyPage(() => import('./pages/TradeDetailPage'));
export const AccountsPage = lazyPage(() => import('./pages/AccountsPage'));
export const BillingPage = lazyPage(() => import('./pages/BillingPage'));
export const SecuritySettingsPage = lazyPage(() => import('./pages/SecuritySettingsPage'));
export const ConnectKeyPage = lazyPage(() => import('./pages/ConnectKeyPage'));
export const AlertsPage = lazyPage(() => import('./pages/AlertsPage'));
export const DashboardSupportPage = lazyPage(() => import('./pages/DashboardSupportPage'));
export const DashboardTutorialsPage = lazyPage(() => import('./pages/DashboardTutorialsPage'));
export const MyReviewPage = lazyPage(() => import('./pages/reviews/MyReviewPage'));
export const ReferPage = lazyPage(() => import('./pages/ReferPage'));
export const PreferencesPage = lazyPage(() => import('./pages/PreferencesPage'));
export const InfluencerLayout = lazyPage(() => import('./components/influencer/InfluencerLayout'));
export const InfluencerOverview = lazyPage(() => import('./pages/influencer/InfluencerOverview'));
export const InfluencerCommissions = lazyPage(() => import('./pages/influencer/InfluencerCommissions'));
export const InfluencerPayouts = lazyPage(() => import('./pages/influencer/InfluencerPayouts'));

/*
 * Dashboard routes → page (29 Nov 2026). Opening /dashboard/rules used to
 * download main, THEN the dashboard shell, THEN the Rules page: three trips in
 * a row, and the dashboard felt slower than before the split. The shell and
 * the page are now fetched together, and once the dashboard is open every
 * other page is fetched in the background (prefetchDashboard).
 */
const DASHBOARD_PAGES = [
  [/^\/dashboard$/, DashboardLanding],
  [/^\/dashboard\/overview$/, OverviewPage],
  [/^\/dashboard\/live$/, LiveGuardPage],
  [/^\/dashboard\/activate$/, ActivateGuardPage],
  [/^\/dashboard\/setup$/, SetupPage],
  [/^\/dashboard\/rules$/, RulesTerminal],
  [/^\/dashboard\/journal$/, JournalPage],
  [/^\/dashboard\/revenge$/, RevengeReportPage],
  [/^\/dashboard\/calendar$/, EconomicCalendarPage],
  [/^\/dashboard\/trades$/, AllTradesPage],
  [/^\/dashboard\/trades\/[^/]+$/, TradeDetailPage],
  [/^\/dashboard\/tax$/, TaxPage],
  [/^\/dashboard\/account\/billing$/, BillingPage],
  [/^\/dashboard\/account\/trading$/, AccountsPage],
  [/^\/dashboard\/account\/security$/, SecuritySettingsPage],
  [/^\/dashboard\/connect$/, ConnectKeyPage],
  [/^\/dashboard\/alerts$/, AlertsPage],
  [/^\/dashboard\/support$/, DashboardSupportPage],
  [/^\/dashboard\/tutorials$/, DashboardTutorialsPage],
  [/^\/dashboard\/review$/, MyReviewPage],
  [/^\/dashboard\/refer$/, ReferPage],
  [/^\/dashboard\/preferences$/, PreferencesPage],
];

/** Pages a signed-in visitor opens first, in order: fetched before the rest. */
const DASHBOARD_FIRST = [DashboardLayout, DashboardLanding, OverviewPage, LiveGuardPage, RulesTerminal];

const idle = (fn) =>
  typeof window !== 'undefined' && 'requestIdleCallback' in window
    ? window.requestIdleCallback(fn, { timeout: 3000 })
    : setTimeout(fn, 300);

let prefetched = false;
/**
 * Fetch every dashboard page in the background, a few at a time while the
 * browser is idle, so a click in the sidebar never waits on a download.
 * Files are content-hashed and cached for a year, so this costs a returning
 * user nothing. Failures are ignored: the page simply loads on click.
 */
export function prefetchDashboard() {
  if (prefetched) return;
  prefetched = true;
  const queue = [...new Set([...DASHBOARD_FIRST, ...DASHBOARD_PAGES.map(([, P]) => P)])];
  const next = () => {
    const batch = queue.splice(0, 3);
    if (!batch.length) return;
    Promise.allSettled(batch.map((P) => P.preload())).then(() => idle(next));
  };
  idle(next);
}

/** A Supabase session in this browser: the visitor is probably signed in. */
function hasStoredSession() {
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i) ?? '';
      if (k.startsWith('sb-') && k.endsWith('-auth-token')) return true;
    }
  } catch {
    /* storage blocked: treat as signed out */
  }
  return false;
}

/** On a public page, a signed-in visitor gets the dashboard shell and Overview ready in the background. */
export function prefetchDashboardIfSignedIn() {
  if (!hasStoredSession()) return;
  idle(() => {
    for (const P of DASHBOARD_FIRST.slice(0, 3)) P.preload().catch(() => {});
  });
}

/** What the page at `pathname` needs before it can render without a blank flash. */
export function preloadsFor(pathname) {
  const p = String(pathname || '/').replace(/\/+$/, '') || '/';
  const blog = /^\/blog\/(?!category\/)([^/]+)$/.exec(p);
  if (blog) return [BlogPostPage.preload(), preloadArticle(blog[1])];
  if (p === '/exchanges') return [ExchangeIndexPage.preload()];
  if (/^\/exchanges\/[^/]+$/.test(p)) return [ExchangeHubPage.preload()];
  if (/^\/exchanges\/[^/]+\/[^/]+$/.test(p)) return [ExchangeGuidePage.preload()];
  if (p.startsWith('/dashboard')) {
    // Shell and page together, not one after the other.
    const page = DASHBOARD_PAGES.find(([re]) => re.test(p))?.[1];
    return page ? [DashboardLayout.preload(), page.preload()] : [DashboardLayout.preload()];
  }
  if (p.startsWith('/influencer')) return [InfluencerLayout.preload()];
  if (p === '/home-classic') return [HomePage.preload()];
  return [];
}

/**
 * Wait for the current page's code, but never for long: a slow or failed
 * chunk must not leave the visitor on a frozen page. Past the cap the app
 * renders anyway and Suspense takes over.
 */
export function preloadCurrentPage(pathname, capMs = 4000) {
  const work = preloadsFor(pathname);
  if (!work.length) return Promise.resolve();
  return Promise.race([
    Promise.allSettled(work),
    new Promise((r) => setTimeout(r, capMs)),
  ]);
}
