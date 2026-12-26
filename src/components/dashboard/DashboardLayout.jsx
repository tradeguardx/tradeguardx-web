import { Suspense, useEffect, useRef, useState } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { TradingAccountProvider } from '../../context/TradingAccountContext';
import { DashboardThemeProvider, useDashboardTheme } from '../../context/DashboardThemeContext';
import { GuardProvider, useGuard } from '../../context/GuardContext';
import { isLivePage } from '../../lib/liveTransport';
import { PrefsProvider, usePrefs } from '../../context/PrefsContext';
import SupportChat from '../support/SupportChat';
import { openSupportChat } from '../support/supportBus';
import { UpgradeWall } from './TrialGate';
import WelcomeCelebration from './WelcomeCelebration';
import PhonePrompt from './PhonePrompt';
import ReviewPrompt from './ReviewPrompt';
import WhatsappPrompt from './WhatsappPrompt';
import BreachToast from './shell/BreachToast';
import { ShareProvider } from '../../context/ShareContext';
import VerifyEmailBanner from './VerifyEmailBanner';
import MirrorBar from './MirrorBar';
import Sidebar from './shell/Sidebar';
import AccountSwitcher from './shell/AccountSwitcher';
import GuardPill from './shell/GuardPill';
import GuardBand from './shell/GuardBand';
import AvatarMenu from './shell/AvatarMenu';
import NotificationPanel from './shell/NotificationPanel';
import { KillSwitchButton, KillSwitchModal } from './shell/KillSwitch';
import BottomTabs from './shell/BottomTabs';
import ReviewTabs from './shell/ReviewTabs';
import { isReviewPath } from './shell/reviewNav';
import LifecycleLock from './shell/LifecycleLock';
import LifecycleToast from './shell/LifecycleToast';
import DashboardSkeleton from './shell/DashboardSkeleton';
import { prefetchDashboard } from '../../lazyPages';
import { lockedRouteOf } from '../../lib/lifecycle';
import { useIsMobile } from '../../hooks/useIsMobile';
import { sx } from './shell/sx';

/**
 * Dashboard shell.
 *
 *   sidebar (252px, off-canvas ≤ 900px)
 *   header  (sticky, blurred): burger · account switcher · guard pill ·
 *           spacer · Edit rules · Kill switch · search · bell · avatar
 *   guard band (only while something is wrong — never dismissible)
 *   banners · page
 *
 * Responsive tiers per the brief: ≤1040 hides search/Edit rules/pill;
 * ≤900 drawer; ≤700 single nowrap header row with the kill switch
 * collapsed to an icon (re-expands to the countdown when armed).
 */

function Shell() {
  const { user } = useAuth();
  const { life, ready } = useGuard();
  const { theme } = useDashboardTheme();
  const { prefs } = usePrefs();
  const { pathname } = useLocation();
  const mainRef = useRef(null);
  const rootRef = useRef(null);
  const headerRef = useRef(null);

  /* The sidebar's brand block takes the header's measured height, so their
     bottom borders meet in one line (owner, 24 Nov 2026). Measured, not a
     shared constant: the header grows with the account switcher's two lines,
     a long name, or a wider font. */
  useEffect(() => {
    const head = headerRef.current;
    const root = rootRef.current;
    if (!head || !root || typeof ResizeObserver === 'undefined') return undefined;
    const sync = () => root.style.setProperty('--tgx-head-h', `${head.offsetHeight}px`);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(head);
    return () => ro.disconnect();
  }, []);
  // 900 matches the tab bar's breakpoint, not the 640 default: the chat
  // button is fixed bottom-right at the same z-index, so wherever the tab bar
  // exists the two occupy the same corner.
  const isMobile = useIsMobile(900);
  const [drawer, setDrawer] = useState(false);
  const [killOpen, setKillOpen] = useState(false);
  const [killNonce, setKillNonce] = useState(0);
  const killBtnRef = useRef(null);

  const billingArea = pathname.includes('/account') || pathname.includes('/billing');
  // Every signed-up user can refer, whatever their plan.
  const referArea = pathname.startsWith('/dashboard/refer');
  /*
   * Screens that carry their own status band.
   *
   * The billing step renders at two routes — inside the setup flow and at
   * /dashboard/activate — and it draws its own "your guard is off" band.
   * Only the setup path was listed here, so the standalone route showed the
   * layout's banner immediately above the step's own: two amber bars, the
   * same four words, stacked. Repetition is not emphasis.
   */
  // The Delta callback says its own piece (connecting, or why it failed): the
  // "Connect Delta" band above it would be a second, contradicting ask.
  const setupFlow = pathname.includes('/dashboard/setup') || pathname.includes('/dashboard/activate') || pathname.includes('/connect/delta/callback');
  /*
   * `needsMandate` deliberately does NOT lock the dashboard.
   *
   * These users have signed up and nothing else. Walling the whole product
   * means they cannot add a trading account or connect a key — the two steps
   * that have to happen BEFORE the ask makes any sense, and the two steps
   * that cost us nothing. They would be staring at a paywall for a product
   * they have not seen a single number of their own in.
   *
   * The gate that matters is server-side and unchanged: rulesService refuses
   * `none`, and the engine never arms without entitlement. So they can set
   * everything up and go precisely as far as switching it on, which is where
   * ActivateGuardPage meets them. A banner keeps the way forward visible on
   * every page.
   */
  /*
   * LOCKS COME FROM THE LIFECYCLE STATE, ONE ROUTE AT A TIME.
   *
   * Live guard and Journal lock while unprotected; setup also locks Trades
   * and Tax until a key exists. Everything else stays usable — Trades, Tax,
   * Rules (view only), Accounts, the kill switch — because none of it is
   * what an unpaid plan withholds, and hiding a user's own history reads as
   * deleting it.
   *
   * `legacyLocked` is the old whole-dashboard wall, kept only for an API
   * that does not send the lifecycle state yet (life === null).
   */
  const lockedRoute = life ? lockedRouteOf(pathname, life.locks) : null;
  /* Only for an API that sends no plan state at all. With planState known, a
     null `life` just means "reloading" (accounts refresh after Continue on
     setup): showing the wall then unmounted setup, which came back on "Name
     the account", so every Continue created another account (10 Dec 2026). */
  const legacyLocked = !life && user?.planState == null && Boolean(user?.isExpired) && !billingArea && !referArea;

  useEffect(() => {
    if (!drawer) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setDrawer(false); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [drawer]);

  useEffect(() => {
    document.body.style.paddingTop = '';
    document.documentElement.style.removeProperty('--tg-promo-h');
    document.documentElement.classList.remove('tg-promo-space');
  }, []);

  /*
   * Land every route at the top. Double rAF so it happens after the auth
   * re-render and the route's first paint.
   *
   * WHY behavior:'instant' RATHER THAN THE DEFAULT. `html` sets
   * `scroll-behavior: smooth`, which makes a bare scrollTo(0, 0) an animation
   * — several hundred milliseconds during which the outgoing route is being
   * torn down and the incoming one is growing. The animation gets interrupted
   * and the new page opens wherever the last one was left, which on a long
   * page means opening Alerts at its footer. 'instant' opts this one scroll
   * out of that; the smooth behaviour stays for anchor links, where it is
   * wanted.
   *
   * The window is the scroller here — <main> has no overflow of its own — but
   * it is reset too, cheaply, so this keeps working if that ever changes.
   */
  useEffect(() => {
    let inner;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => {
        window.scrollTo?.({ top: 0, left: 0, behavior: 'instant' });
        mainRef.current?.scrollTo?.({ top: 0, left: 0, behavior: 'instant' });
      });
    });
    return () => { cancelAnimationFrame(outer); if (inner) cancelAnimationFrame(inner); };
  }, [pathname]);

  return (
    <div
      ref={rootRef}
      data-tgx="1"
      data-dash-theme={theme}
      data-theme={theme}
      data-chrome={prefs.chrome}
      data-density={prefs.density}
      style={sx('display:flex;min-height:100vh;font-size:14px;line-height:1.45;background:var(--bg);color:var(--ink)')}
    >
      {drawer && <div data-tgx-scrim="1" onClick={() => setDrawer(false)} style={sx('position:fixed;inset:0;z-index:85;background:rgba(3,5,10,.6);backdrop-filter:blur(3px)')} />}
      <aside data-tgx-aside="1" data-open={drawer ? '1' : '0'} style={sx('flex:none;width:252px;border-right:1px solid var(--line);background:var(--bg-sidebar);display:flex;flex-direction:column;position:sticky;top:0;height:100vh')}>
        <Sidebar onNavigate={() => setDrawer(false)} />
      </aside>

      <div style={sx('flex:1;min-width:0;display:flex;flex-direction:column')}>
        {/*
          ABOVE THE HEADER, IN NORMAL FLOW.
          
          It was sticky inside <main>, which put it on top of the guard band —
          the two overlapped and the top of the page became unreadable, which
          is a poor result for a bar whose whole job is to be unmissable.
          Whose account this is outranks everything, so it goes first and
          pushes the rest down rather than covering it.
        */}
        <MirrorBar />

        <header ref={headerRef} style={sx('position:sticky;top:0;z-index:20;background:var(--bg-header);backdrop-filter:blur(16px) saturate(1.4);-webkit-backdrop-filter:blur(16px) saturate(1.4);border-bottom:1px solid var(--line)')}>
          <div data-tgx-headbar="1" style={sx('display:flex;align-items:center;gap:14px;padding:11px 24px')}>
            <button type="button" data-tgx-burger="1" onClick={() => setDrawer(true)} aria-label="Menu" style={sx('flex:none;place-items:center;width:36px;height:36px;border:1px solid var(--line);border-radius:10px;background:var(--surface-2);color:var(--ink-2)')}>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
            </button>
            <AccountSwitcher />
            <GuardPill />
            <div style={{ flex: 1 }} />
            {!pathname.startsWith('/dashboard/rules') && (
              <Link to="/dashboard/rules" data-tgx-mdhide="1" className="hdr-edit" style={sx('flex:none;display:flex;align-items:center;gap:8px;padding:8px 13px;border:1px solid var(--line-strong);border-radius:9px;background:var(--surface-2);color:var(--ink);font-size:12.5px;font-weight:600;white-space:nowrap;text-decoration:none')}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" style={{ flex: 'none' }}><path d="M4 7h8M18 7h2M4 17h4M14 17h6" /><circle cx="15" cy="7" r="2.2" /><circle cx="10" cy="17" r="2.2" /></svg>
                Edit rules
              </Link>
            )}
            <span ref={killBtnRef} style={{ display: 'contents' }}>
              <KillSwitchButton onOpen={() => { setKillNonce((n) => n + 1); setKillOpen(true); }} />
            </span>
            {/* Help lives up here on a laptop, not in a bubble floating over the
                page: the bubble sat on the right-hand column and covered a
                trade's P&L, a rule's switch, a share button. */}
            {!isMobile && (
              <button type="button" className="hdr-help" aria-label="Chat with support" title="Chat with support" onClick={() => openSupportChat()} style={sx('flex:none;display:grid;place-items:center;width:34px;height:34px;border:1px solid var(--line);border-radius:9px;background:var(--surface-2);color:var(--ink-3);cursor:pointer')}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.4A8 8 0 1121 12z" /><path d="M8.5 10.5h7M8.5 13.5h4.5" /></svg>
              </button>
            )}
            <NotificationPanel />
            <AvatarMenu />
          </div>
          {/* The band waits for `ready` too: a band that appears, changes
              colour and then disappears is the flicker this gate removes. */}
        </header>

        <BreachToast />

        <main ref={mainRef} data-tgx-main="1" key={pathname} style={sx('flex:1;padding:26px 24px 64px;max-width:1240px;width:100%;margin:0 auto;animation:tgxSlide .22s ease-out')}>
          {/* The notice is a card at the top of the page, not a strip in the
              header. It waits for `ready` (no flicker), and steps aside on a
              locked page, whose lock card already makes the same ask. It
              comes first: protection and money outrank confirming an email. */}
          {!setupFlow && ready && !(lockedRoute && life?.lock) && <GuardBand />}
          <VerifyEmailBanner />
          {/* Journal · All trades · Tax centre. Above the page lock, so the
              open tabs stay in reach while one of them is locked. */}
          {ready && isReviewPath(pathname) && <ReviewTabs />}
          {/* The trial banner used to sit here, directly under the guard band
              and the same size as it — two alarms competing. It is now a line
              inside GuardBand. */}
          {/* One skeleton until everything that decides this page is known,
              then the real page once — never a guess that is replaced. */}
          {!ready ? (
            <DashboardSkeleton />
          ) : lockedRoute && life.lock ? (
            <LifecycleLock lock={life.lock} from={pathname}><Suspense fallback={<DashboardSkeleton />}><Outlet /></Suspense></LifecycleLock>
          ) : legacyLocked ? <UpgradeWall /> : <Suspense fallback={<DashboardSkeleton />}><Outlet /></Suspense>}
        </main>
      </div>

      {/* Mobile only; the CSS reveals it at the same width the sidebar becomes
          a drawer, so there is never both a visible sidebar and a tab bar. */}
      <BottomTabs onMore={() => setDrawer(true)} />

      <KillSwitchModal key={killNonce} open={killOpen} onClose={() => setKillOpen(false)} returnFocusRef={killBtnRef} />
      <WelcomeCelebration />
      <LifecycleToast />
      <PhonePrompt />
      <ReviewPrompt />
      <WhatsappPrompt />
      {/* No floating bubble at any width. On a phone it sat on the bottom tab
          bar; on a laptop it covered the right-hand column. The panel stays
          mounted, opened from the top bar's help button, the Support page and
          every "contact support" link. */}
      <SupportChat launcher={false} />
    </div>
  );
}

export default function DashboardLayout() {
  // Live numbers every second only where they are shown (lib/liveTransport).
  const { pathname } = useLocation();
  // Every other dashboard page, fetched in the background once this one is up
  // (lazyPages.js), so the sidebar never waits on a download.
  useEffect(() => {
    prefetchDashboard();
  }, []);
  return (
    <DashboardThemeProvider>
      <PrefsProvider>
        <TradingAccountProvider>
          <GuardProvider fastLive={isLivePage(pathname)}>
            {/* Inside GuardProvider so the breach toast — which lives in the
                shell, not in a page — can open the share modal. */}
            <ShareProvider>
              <Shell />
            </ShareProvider>
          </GuardProvider>
        </TradingAccountProvider>
      </PrefsProvider>
    </DashboardThemeProvider>
  );
}
