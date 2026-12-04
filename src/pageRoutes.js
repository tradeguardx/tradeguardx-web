/**
 * Public URL → the page file that renders it (4 Dec 2026).
 *
 * Plain data with no imports, read by two things that must agree:
 *   - lazyPages.js, to fetch the page's code before the first render (so the
 *     prerendered HTML is never replaced by a blank screen);
 *   - scripts/add-page-preloads.mjs, which writes <link rel="modulepreload">
 *     for that same file into the page's prerendered HTML, so the browser
 *     downloads it alongside main-*.js instead of after it.
 *
 * Every public page used to be inside main-*.js, so a homepage visitor also
 * downloaded pricing, terms, the tax page and the rest. A URL missing here
 * still works (Suspense loads it), it just waits one extra round trip.
 */
export const PUBLIC_PAGE_ROUTES = [
  [/^\/$/, 'src/pages/CryptoHomePage.jsx'],
  [/^\/pricing$/, 'src/pages/PricingPage.jsx'],
  [/^\/login$/, 'src/pages/LoginPage.jsx'],
  [/^\/signup$/, 'src/pages/SignupPage.jsx'],
  [/^\/forgot-password$/, 'src/pages/ForgotPasswordPage.jsx'],
  [/^\/verify-email$/, 'src/pages/VerifyEmailPage.jsx'],
  [/^\/reset-password$/, 'src/pages/ResetPasswordPage.jsx'],
  [/^\/support$/, 'src/pages/SupportPage.jsx'],
  [/^\/privacy$/, 'src/pages/PrivacyPolicyPage.jsx'],
  [/^\/terms$/, 'src/pages/TermsPage.jsx'],
  [/^\/refund$/, 'src/pages/RefundPolicyPage.jsx'],
  [/^\/data-deletion$/, 'src/pages/DataDeletionPage.jsx'],
  [/^\/risk-disclosure$/, 'src/pages/RiskDisclosurePage.jsx'],
  [/^\/partner-with-us$/, 'src/pages/PartnerApplyPage.jsx'],
  [/^\/help(\/[^/]+)?$/, 'src/pages/DocsPage.jsx'],
  [/^\/security$/, 'src/pages/SecurityPage.jsx'],
  [/^\/about$/, 'src/pages/AboutPage.jsx'],
  [/^\/roadmap$/, 'src/pages/RoadmapPage.jsx'],
  [/^\/reviews$/, 'src/pages/reviews/ReviewsPage.jsx'],
  [/^\/review$/, 'src/pages/reviews/ReviewLinkPage.jsx'],
  [/^\/blog$/, 'src/pages/blog/BlogIndexPage.jsx'],
  [/^\/blog\/category\/[^/]+$/, 'src/pages/blog/BlogCategoryPage.jsx'],
  [/^\/blog\/[^/]+$/, 'src/pages/blog/BlogPostPage.jsx'],
  [/^\/crypto-tax-india$/, 'src/pages/CryptoTaxIndiaPage.jsx'],
  [/^\/revenge-report$/, 'src/pages/RevengeLandingPage.jsx'],
  [/^\/crypto-kill-switch$/, 'src/pages/CryptoKillSwitchPage.jsx'],
  [/^\/metatrader$/, 'src/pages/MetaTraderHomePage.jsx'],
  [/^\/metatrader\/brokers$/, 'src/pages/MtBrokersPage.jsx'],
  [/^\/metatrader-kill-switch$/, 'src/pages/MetaTraderKillSwitchPage.jsx'],
  [/^\/tutorials$/, 'src/pages/TutorialsPage.jsx'],
  [/^\/exchanges$/, 'src/pages/exchanges/ExchangeIndexPage.jsx'],
  [/^\/exchanges\/[^/]+$/, 'src/pages/exchanges/ExchangeHubPage.jsx'],
  [/^\/exchanges\/[^/]+\/[^/]+$/, 'src/pages/exchanges/ExchangeGuidePage.jsx'],
  [/^\/home-classic$/, 'src/pages/HomePage.jsx'],
];

/** "/pricing/" → "src/pages/PricingPage.jsx", or null. */
export function pageFileFor(pathname) {
  const p = String(pathname || '/').replace(/\/+$/, '') || '/';
  return PUBLIC_PAGE_ROUTES.find(([re]) => re.test(p))?.[1] ?? null;
}
