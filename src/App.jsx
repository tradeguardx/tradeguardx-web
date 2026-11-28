import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';

import Layout from './components/layout/Layout';
import HomePage from './pages/HomePage';
import ReelPreviewPage from './pages/ReelPreviewPage';
import CryptoHomePage from './pages/CryptoHomePage';
import PricingPage from './pages/PricingPage';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import SupportPage from './pages/SupportPage';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage';
import TermsPage from './pages/TermsPage';
import RefundPolicyPage from './pages/RefundPolicyPage';
import DataDeletionPage from './pages/DataDeletionPage';
import PartnerApplyPage from './pages/PartnerApplyPage';
import DocsPage from './pages/DocsPage';
import DocsSlugRedirect from './pages/DocsSlugRedirect';
import SecurityPage from './pages/SecurityPage';
import AboutPage from './pages/AboutPage';
import RoadmapPage from './pages/RoadmapPage';
import ReviewsPage from './pages/reviews/ReviewsPage';
import ReviewLinkPage from './pages/reviews/ReviewLinkPage';
import MyReviewPage from './pages/reviews/MyReviewPage';
import BlogIndexPage from './pages/blog/BlogIndexPage';
import BlogCategoryPage from './pages/blog/BlogCategoryPage';
import BlogPostPage from './pages/blog/BlogPostPage';
import CryptoTaxIndiaPage from './pages/CryptoTaxIndiaPage';
import RiskDisclosurePage from './pages/RiskDisclosurePage';
import NotFoundPage from './pages/NotFoundPage';
import DashboardLayout from './components/dashboard/DashboardLayout';
import ActivateGuardPage from './pages/ActivateGuardPage';
import SetupPage from './pages/SetupPage';
import RevengeReportPage from './pages/RevengeReportPage';
import RevengeLandingPage from './pages/RevengeLandingPage';
import InfluencerLayout from './components/influencer/InfluencerLayout';
import InfluencerOverview from './pages/influencer/InfluencerOverview';
import InfluencerCommissions from './pages/influencer/InfluencerCommissions';
import InfluencerPayouts from './pages/influencer/InfluencerPayouts';
import OverviewPage from './pages/OverviewPage';
import RulesTerminal from './components/dashboard/RulesTerminal';
import JournalPage from './pages/JournalPage';
import EconomicCalendarPage from './pages/EconomicCalendarPage';
import AllTradesPage from './pages/AllTradesPage';
import LiveGuardPage from './pages/LiveGuardPage';
import TradeDetailPage from './pages/TradeDetailPage';
import AccountsPage from './pages/AccountsPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import VerifyEmailPage from './pages/VerifyEmailPage';
import CryptoKillSwitchPage from './pages/CryptoKillSwitchPage';
import MetaTraderKillSwitchPage from './pages/MetaTraderKillSwitchPage';
import MetaTraderHomePage from './pages/MetaTraderHomePage';
import ExchangeIndexPage from './pages/exchanges/ExchangeIndexPage';
import ExchangeHubPage from './pages/exchanges/ExchangeHubPage';
import ExchangeGuidePage from './pages/exchanges/ExchangeGuidePage';
import TutorialsPage from './pages/TutorialsPage';
import DashboardTutorialsPage from './pages/DashboardTutorialsPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import SecuritySettingsPage from './pages/SecuritySettingsPage';
import TaxPage from './pages/TaxPage';
import AlertsPage from './pages/AlertsPage';
import DashboardSupportPage from './pages/DashboardSupportPage';
import RedirectWithSearch from './pages/RedirectWithSearch';
import DashboardLanding from './pages/DashboardLanding';
import BillingPage from './pages/BillingPage';
import ConnectKeyPage from './pages/ConnectKeyPage';
import PreferencesPage from './pages/PreferencesPage';
import ProtectedRoute from './components/common/ProtectedRoute';
import ScrollToTop from './components/common/ScrollToTop';
import ReferralCapture from './components/common/ReferralCapture';
import CommandMenu from './components/common/CommandMenu';
import { ToastProvider } from './components/common/ToastProvider';
import AppErrorBoundary from './components/common/AppErrorBoundary';
import VercelRouteAnalytics from './components/common/VercelRouteAnalytics';
import AnalyticsRouteTracker from './components/common/AnalyticsRouteTracker';
import { SettingsFrame } from './components/dashboard/shell/SettingsTabs';
import ReferPage from './pages/ReferPage';

function App() {
  return (
    <AppErrorBoundary>
        <BrowserRouter>
          <ToastProvider>
            <AuthProvider>
              <VercelRouteAnalytics />
              <AnalyticsRouteTracker />
              <ScrollToTop />
              <ReferralCapture />
              <CommandMenu />
              <Routes>
                <Route path="/" element={<Layout />}>
                  <Route index element={<CryptoHomePage />} />
                  <Route path="home-classic" element={<HomePage noindex />} />
                  {/* Review harness for the share reel. Excluded from the
                      sitemap and prerender — see publicRoutes.js. */}
                  <Route path="reel-preview" element={<ReelPreviewPage />} />
                  {/* Prop-firm page hidden for launch — redirect to the crypto home. */}
                  <Route path="prop-firm" element={<Navigate to="/" replace />} />
                  <Route path="pricing" element={<PricingPage />} />
                  <Route path="login" element={<LoginPage />} />
                  <Route path="signup" element={<SignupPage />} />
                  <Route path="forgot-password" element={<ForgotPasswordPage />} />
                  <Route path="verify-email" element={<VerifyEmailPage />} />
                  {/* Opened from the emailed recovery link — public, since the
                      recovery session is what authorises the change. */}
                  <Route path="reset-password" element={<ResetPasswordPage />} />
                  <Route path="support" element={<SupportPage />} />
                  {/* Beta program retired — redirect old links to signup (free trial). */}
                  <Route path="beta-traders" element={<Navigate to="/signup" replace />} />
                  <Route path="beta-testers" element={<Navigate to="/signup" replace />} />
                  <Route path="privacy" element={<PrivacyPolicyPage />} />
                  <Route path="terms" element={<TermsPage />} />
                  <Route path="refund" element={<RefundPolicyPage />} />
                  <Route path="data-deletion" element={<DataDeletionPage />} />
                  <Route path="risk-disclosure" element={<RiskDisclosurePage />} />
                  <Route path="partner-with-us" element={<PartnerApplyPage />} />
                  {/* /help now serves the exchange docs (navbar "Guides" → /help). */}
                  <Route path="help" element={<DocsPage />} />
                  <Route path="help/:slug" element={<DocsPage />} />
                  {/* Old /docs paths redirect to /help. */}
                  <Route path="docs" element={<Navigate to="/help" replace />} />
                  <Route path="docs/:slug" element={<DocsSlugRedirect />} />
                  <Route path="security" element={<SecurityPage />} />
                  <Route path="about" element={<AboutPage />} />
                  {/* Head-term landing page: "crypto kill switch", "killswitch app". */}
                  {/* Venue pages. Two levels, and the venue hub IS its
                      kill-switch page — there is deliberately no
                      /exchanges/:venue/kill-switch competing with its parent. */}
                  <Route path="exchanges" element={<ExchangeIndexPage />} />
                  <Route path="exchanges/:venue" element={<ExchangeHubPage />} />
                  <Route path="exchanges/:venue/:guide" element={<ExchangeGuidePage />} />
                  <Route path="crypto-kill-switch" element={<CryptoKillSwitchPage />} />
                  <Route path="metatrader" element={<MetaTraderHomePage />} />
                  <Route path="metatrader-kill-switch" element={<MetaTraderKillSwitchPage />} />
                  <Route path="crypto-tax-india" element={<CryptoTaxIndiaPage />} />
                  {/* The free revenge report, for someone not signed in. */}
                  <Route path="revenge-report" element={<RevengeLandingPage />} />
                  {/* Every video, public (24 Nov 2026). Same library in the dashboard. */}
                  <Route path="tutorials" element={<TutorialsPage />} />
                  <Route path="roadmap" element={<RoadmapPage />} />
                  <Route path="reviews" element={<ReviewsPage />} />
                  <Route path="review" element={<ReviewLinkPage />} />
                  <Route path="blog" element={<BlogIndexPage />} />
                  <Route path="blog/category/:category" element={<BlogCategoryPage />} />
                  <Route path="blog/:slug" element={<BlogPostPage />} />
                  {/* Catch-all 404 inside Layout so the page keeps nav + footer.
                      Replaces the previous redirect-to-home that produced soft-404s. */}
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
                <Route path="dashboard" element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
                  {/* Preserve the query string — signup lands on /dashboard?welcome=1
                      and a bare Navigate would drop it, so the welcome never fired. */}
                  {/* Overview for an account that exists, setup for one that
                      does not — see DashboardLanding. The query string still
                      rides along, so signup's ?welcome=1 survives. */}
                  <Route index element={<DashboardLanding />} />
                  <Route path="overview" element={<OverviewPage />} />
                  <Route path="live" element={<LiveGuardPage />} />
                  {/* The paywall. Sits inside the dashboard shell on purpose —
                      they have an account and a key by now, so this is a step
                      in their setup, not a wall thrown across the product. */}
                  <Route path="activate" element={<ActivateGuardPage />} />
                  {/* Setup as a page, not a dialog: six steps, one of which
                      asks for an API key and another for a payment mandate.
                      That is not an interruption to what someone was doing —
                      for a new account it is the whole product until it is
                      finished. */}
                  <Route path="setup" element={<SetupPage />} />
                  <Route path="rules" element={<RulesTerminal />} />
                  <Route path="journal" element={<JournalPage />} />
                  <Route path="revenge" element={<RevengeReportPage />} />
                  <Route path="calendar" element={<EconomicCalendarPage />} />
                  <Route path="trades" element={<AllTradesPage />} />
                  <Route path="tax" element={<TaxPage />} />
                  <Route path="trades/:tradeUid" element={<TradeDetailPage />} />
                  <Route path="account" element={<RedirectWithSearch to="/dashboard/account/trading" />} />
                  <Route path="account/billing" element={<BillingPage />} />
                  <Route path="account/trading" element={<AccountsPage />} />
                  <Route path="account/notifications" element={<RedirectWithSearch to="/dashboard/alerts" />} />
                  <Route path="account/security" element={<SettingsFrame><SecuritySettingsPage /></SettingsFrame>} />
                  <Route path="trading-accounts" element={<RedirectWithSearch to="/dashboard/account/trading" />} />
                  <Route path="billing" element={<RedirectWithSearch to="/dashboard/account/billing" />} />
                  <Route path="connect" element={<ConnectKeyPage />} />
                  <Route path="alerts" element={<SettingsFrame><AlertsPage /></SettingsFrame>} />
                  <Route path="support" element={<DashboardSupportPage />} />
                  <Route path="tutorials" element={<DashboardTutorialsPage />} />
                  <Route path="review" element={<MyReviewPage />} />
                  <Route path="refer" element={<ReferPage />} />
                  <Route path="preferences" element={<PreferencesPage />} />
                  {/* Extension-era routes: the product is server-side only now. */}
                  <Route path="install-extension" element={<RedirectWithSearch to="/dashboard/account/trading" />} />
                  <Route path="pairing" element={<RedirectWithSearch to="/dashboard/connect" />} />
                </Route>
                <Route path="influencer" element={<ProtectedRoute><InfluencerLayout /></ProtectedRoute>}>
                  <Route index element={<Navigate to="/influencer/overview" replace />} />
                  <Route path="overview" element={<InfluencerOverview />} />
                  <Route path="commissions" element={<InfluencerCommissions />} />
                  <Route path="payouts" element={<InfluencerPayouts />} />
                </Route>
              </Routes>
            </AuthProvider>
          </ToastProvider>
        </BrowserRouter>
    </AppErrorBoundary>
  );
}

export default App;
