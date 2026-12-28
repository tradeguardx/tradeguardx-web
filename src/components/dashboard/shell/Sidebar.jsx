import { useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { usesDeltaSignIn } from '../../../lib/deltaSignIn';
import BrandMark from '../../common/BrandMark';
import { useGuard } from '../../../context/GuardContext';
import { useTradingAccounts } from '../../../context/TradingAccountContext';
import { useAuth } from '../../../context/AuthContext';
import { ICON } from './icons';
import { useUpcomingCalendar } from '../../../hooks/useUpcomingCalendar';
import { sx } from './sx';
import { SETTINGS_TABS, isSettingsPath } from './settingsNav';
import { REVIEW_TABS, isReviewPath } from './reviewNav';

/**
 * Sidebar — transcribed from the reference <aside> (lines 240–299).
 * Every inline style is the reference's, converted mechanically by sx().
 * Badges derive from guard state and counts; nothing is hardcoded.
 *
 * EIGHT ITEMS, NOT FOURTEEN (26 Dec 2026). The list had grown one feature at
 * a time until Tax centre sat at the same level as Rules, and a new user read
 * fourteen destinations before finding the three that protect them.
 *   - Journal holds All trades and the Tax centre as tabs (reviewNav.js).
 *   - The connection item shows only while there is something to connect.
 *     Once connected, it is reached from Accounts, where the account is.
 *   - Economic calendar, Tutorials and Refer a friend sit under More, closed
 *     until asked for, and open by themselves when one of them is the page.
 * Every URL is unchanged, so no link, lock or redirect moved.
 */

const MORE_KEY = 'tgx_nav_more';
function readMore() {
  try { return window.localStorage?.getItem(MORE_KEY) === '1'; } catch { return false; }
}

const GROUP_LABEL = "font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-faint);padding:18px 9px 8px";
const ITEM = "position:relative;width:100%;display:flex;align-items:center;gap:11px;padding:9px 10px;margin-bottom:2px;border:0;border-radius:10px;text-align:left;font-size:13.5px;font-weight:500;letter-spacing:-.005em;text-decoration:none";

/* Badge colours: one per meaning, the same set every page uses. */
const BADGE = { mint: 'var(--mint)', amber: 'var(--ov-warn)', red: 'var(--red)' };

function NavItem({ id, to, label, badge, badgeFg, badgeTone, locked, end, match, onNavigate }) {
  const { pathname } = useLocation();
  const on = match ? match(pathname) : end ? pathname === to : pathname.startsWith(to);
  const d = ICON[id] ?? ['', ''];
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onNavigate}
      className="dsb-item"
      style={sx(ITEM, {
        background: on ? 'linear-gradient(90deg,var(--mint-tint),transparent 78%)' : 'transparent',
        color: on ? 'var(--ink)' : locked ? 'var(--ink-faint)' : 'var(--ink-2)',
      })}
    >
      <span style={sx('position:absolute;left:0;top:9px;bottom:9px;width:2px;border-radius:2px', { background: on ? 'var(--mint-solid)' : 'transparent' })} />
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={on && !locked ? 'var(--mint)' : 'var(--ink-faint)'} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }}>
        <path d={d[0]} />
        <path d={d[1]} />
      </svg>
      <span style={{ flex: 1 }}>{label}</span>
      {badge ? (
        <span data-badge-tone={badgeTone ?? 'neutral'} style={sx("display:inline-flex;align-items:center;gap:5px;font:700 11px/1 Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase", { color: BADGE[badgeTone] ?? badgeFg ?? (on ? 'var(--mint)' : 'var(--ink-faint)') })}>
          {/* Colour, a mark and the word: a dot for a state, a lock for a locked page. */}
          {locked ? (
            <svg aria-hidden width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M7 11V8a5 5 0 0110 0v3" /><path d="M5 11h14v10H5z" /></svg>
          ) : BADGE[badgeTone] ? (
            <span aria-hidden style={sx('width:6px;height:6px;border-radius:50%;background:currentColor')} />
          ) : null}
          {badge}
        </span>
      ) : null}
    </NavLink>
  );
}

/* "Connect …" only while there is something to connect: once the account is
   connected the same page is where you look at, or change, the connection. */
function connectLabel(g) {
  const signIn = usesDeltaSignIn(g.account?.propFirmSlug, g.connection);
  const missing = !g.loaded || !g.account || g.gaps?.some((x) => x.key === 'key' || x.key === 'setup');
  if (missing) return signIn ? 'Connect Delta' : 'Connect key';
  return signIn ? 'Delta connection' : 'Connection';
}

export default function Sidebar({ onNavigate }) {
  const guard = useGuard();
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(readMore);
  const { accounts } = useTradingAccounts();
  const { user } = useAuth();
  const g = guard.selected;
  const life = guard.life;
  const ready = guard.ready;
  // Global count of upcoming high-impact releases — not scoped to the range being browsed.
  const upcoming = useUpcomingCalendar();
  const upcomingHigh = (upcoming.data?.days ?? []).reduce((n, d) => n + d.events.filter((e) => e.impact === 3 && e.time_status === 'exact' && new Date(e.event_time_utc).getTime() > guard.now).length, 0);
  // "Pro plan" with one account; the count only earns its place once there are several.
  // Until the subscription answers, say nothing about the plan rather than
  // "Free" — a paying user reading that on every login is a small betrayal.
  const planWord = user?.planKnown ? user.planLabel || 'Free' : '';
  // Blank until ready: "Free plan" → "Trial ended" → "No plan" on a reload
  // was the same flicker as the pages, in miniature.
  const planLine = !ready ? '' : lifecyclePlanLine(life, user, accounts.length) ?? (planWord
    ? (accounts.length > 1 ? `${planWord} · ${accounts.length} accounts` : `${planWord} plan`)
    : (accounts.length > 1 ? `${accounts.length} accounts` : ''));

  const needsConnect = !g.loaded || !g.account || Boolean(g.gaps?.some((x) => x.key === 'key' || x.key === 'setup'));
  const protect = [
    { id: 'overview', to: '/dashboard/overview', label: 'Overview', end: true },
    { id: 'live', to: '/dashboard/live', label: 'Live guard', ...(g.guard === 'armed' ? { badge: 'live', badgeTone: 'mint' } : g.guard === 'locked' ? { badge: 'Locked', badgeTone: 'red' } : g.guard === 'watching' ? { badge: 'Alerts', badgeTone: 'amber' } : { badge: '' }) },
    { id: 'rules', to: '/dashboard/rules', label: 'Rules', badge: g.loaded && g.rulesTotal ? `${g.rulesOn}/${g.rulesTotal}` : '', badgeTone: g.loaded && g.rulesTotal ? (g.rulesOn > 0 ? 'mint' : 'amber') : undefined },
  ];
  const review = [
    // One item for Journal, All trades and the Tax centre: lit on any of them.
    { id: 'journal', to: '/dashboard/journal', label: 'Journal', match: isReviewPath },
    { id: 'revenge', to: '/dashboard/revenge', label: 'Revenge report' },
  ];
  const account = [
    { id: 'accounts', to: '/dashboard/account/trading', label: 'Accounts', badge: accounts.length ? String(accounts.length) : '' },
    // Only while there is something to connect. Afterwards the connection is
    // on the Accounts page, beside the account it belongs to.
    ...(needsConnect || pathname.startsWith('/dashboard/connect')
      ? [{ id: 'connect', to: '/dashboard/connect', label: connectLabel(g), badge: g.loaded && g.account && g.gaps?.some((x) => x.key === 'key') ? '!' : '', badgeTone: 'red' }]
      : []),
    // Its own item: buying should never be hidden under Settings.
    { id: 'plan', to: '/dashboard/account/billing', label: 'Plan & billing' },
    // Alerts and Security are one page with tabs. Each keeps its own URL, so
    // the item is lit on either and opens the first.
    { id: 'settings', to: SETTINGS_TABS[0].to, label: 'Settings', match: isSettingsPath },
  ];
  const more = [
    { id: 'calendar', to: '/dashboard/calendar', label: 'Economic calendar', badge: upcomingHigh ? String(upcomingHigh) : '' },
    { id: 'tutorials', to: '/dashboard/tutorials', label: 'Tutorials' },
    { id: 'refer', to: '/dashboard/refer', label: 'Refer a friend' },
  ];
  /* More opens by itself on one of its own pages, so the lit item is never
     folded away; otherwise it is as the user left it. */
  const insideMore = more.some((i) => pathname.startsWith(i.to));
  const moreShown = moreOpen || insideMore;
  const toggleMore = () => {
    const next = !moreShown;
    setMoreOpen(next);
    try { window.localStorage?.setItem(MORE_KEY, next ? '1' : '0'); } catch { /* blocked storage */ }
  };

  /* Lifecycle badges sit on top of the counts above: a locked page says
     LOCKED, and the "!" goes where the fix is — Plan & billing for a plan
     problem, Connect key only when the key is what is missing. */
  const decorate = (it) => {
    if (!ready) return { ...it, badge: '' };
    // A plan problem's "!" lands on Plan & billing itself (life.badges.plan).
    const mark = it.id === 'settings'
      ? SETTINGS_TABS.map((t) => life?.badges?.[t.id]).find(Boolean)
      : life?.badges?.[it.id];
    if (mark) {
      // Open straight on the tab that needs the fix.
      const tab = it.id === 'settings' ? SETTINGS_TABS.find((t) => life?.badges?.[t.id]) : null;
      return { ...it, ...(tab ? { to: tab.to } : {}), badge: mark, badgeFg: 'var(--red)', badgeTone: 'red' };
    }
    /* Journal is three pages now. It reads LOCKED only when all of them are;
       when just the journal is (plan ended: All trades and Tax stay open),
       the item opens the first page that is still open, not a lock card. */
    if (it.id === 'journal') {
      const open = REVIEW_TABS.find((t) => !life?.locks?.includes(t.id));
      if (!open) return { ...it, badge: 'LOCKED', badgeFg: 'var(--ink-faint)', badgeTone: undefined, locked: true };
      return open.id === 'journal' ? it : { ...it, to: open.to };
    }
    if (life?.locks?.includes(it.id)) return { ...it, badge: 'LOCKED', badgeFg: 'var(--ink-faint)', badgeTone: undefined, locked: true };
    if (it.id === 'rules' && life?.rulesBadge) return { ...it, badge: life.rulesBadge, badgeFg: 'var(--ink-faint)', badgeTone: undefined };
    if (it.id === 'connect' && life?.unprotected) return { ...it, badge: '' };
    return it;
  };

  return (
    <>
      <div data-tgx-brand="1" style={sx('padding:19px 18px 16px;display:flex;align-items:center;gap:11px;border-bottom:1px solid var(--line);box-sizing:border-box')}>
        {/* Same tile + live mark as the landing navbar, in both themes: the app icon is the logo. */}
        <div style={sx('flex:none;width:33px;height:33px;border-radius:7px;background:#0f2f30;display:grid;place-items:center')}>
          <BrandMark className="h-[21px] w-[21px] text-[#00d4aa]" />
        </div>
        <div style={sx('min-width:0;flex:1')}>
          <Link to="/dashboard/overview" onClick={onNavigate} style={sx("font:600 15px/1.1 'Space Grotesk',sans-serif;letter-spacing:-.015em;color:var(--ink);text-decoration:none;display:block")}>TradeGuard<span className="tgx-x">X</span></Link>
          <div style={sx("font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-faint);margin-top:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis")} title={planLine}>{planLine}</div>
        </div>
      </div>

      <nav style={sx('flex:1;overflow-y:auto;padding:6px 10px 10px')} aria-label="Dashboard">
        <div style={sx(GROUP_LABEL, { padding: '14px 9px 8px' })}>Protect</div>
        {protect.map(decorate).map((i) => <NavItem key={i.id} {...i} onNavigate={onNavigate} />)}
        <div style={sx(GROUP_LABEL)}>Review</div>
        {review.map(decorate).map((i) => <NavItem key={i.id} {...i} onNavigate={onNavigate} />)}
        <div style={sx(GROUP_LABEL)}>Account</div>
        {account.map(decorate).map((i) => <NavItem key={i.id} {...i} onNavigate={onNavigate} />)}
        <button
          type="button"
          className="dsb-item dsb-more"
          aria-expanded={moreShown}
          aria-controls="dsb-more-list"
          onClick={toggleMore}
          style={sx(ITEM, { marginTop: '10px', background: 'transparent', color: 'var(--ink-3)', cursor: 'pointer', fontFamily: 'inherit' })}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--ink-faint)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }} aria-hidden><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></svg>
          <span style={{ flex: 1 }}>More</span>
          {/* A release this week is news even with the list closed. */}
          {!moreShown && upcomingHigh ? <span aria-hidden style={sx('width:6px;height:6px;border-radius:50%;background:var(--ov-warn)')} /> : null}
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--ink-faint)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ flex: 'none', transform: moreShown ? 'rotate(180deg)' : 'none', transition: 'transform .18s' }}><path d="M6 9l6 6 6-6" /></svg>
        </button>
        {moreShown && (
          <div id="dsb-more-list" className="dsb-more-list">
            {more.map(decorate).map((i) => <NavItem key={i.id} {...i} onNavigate={onNavigate} />)}
          </div>
        )}
      </nav>

      <div style={sx('flex:none;padding:12px 14px;border-top:1px solid var(--line);display:flex;align-items:center;gap:8px')}>
        <Link to="/dashboard/support" onClick={onNavigate} className="dsb-theme" style={sx('flex:1;display:flex;align-items:center;justify-content:center;gap:7px;padding:8px;border:1px solid var(--line);border-radius:9px;background:var(--surface-2);color:var(--ink-2);font-size:12.5px;font-weight:600;text-decoration:none')}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9.5h8M8 12.5h5" /></svg>
          Support
        </Link>
        <Link to="/dashboard/preferences" onClick={onNavigate} title="Preferences" className="dsb-prefs" style={sx('display:grid;place-items:center;width:34px;height:34px;border:1px solid var(--line);border-radius:9px;background:var(--surface-2);color:var(--ink-3)')}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3.2" /><path d="M19.4 14.4l.9 1.6-2.3 2.3-1.6-.9a7 7 0 01-1.7 1l-.4 1.8h-3.3l-.4-1.8a7 7 0 01-1.7-1l-1.6.9-2.3-2.3.9-1.6a7 7 0 01-.4-1.9L3.7 12l.5-1.9 1.8-.4a7 7 0 01.9-1.7l-.9-1.6L8.3 4l1.6.9a7 7 0 011.7-.9l.4-1.8h3.3" /></svg>
        </Link>
      </div>
    </>
  );
}

/**
 * The line under the logo, from the lifecycle state. Null keeps the plan
 * word line above. Truncation is the container's job — it never wraps.
 */
function lifecyclePlanLine(life, user, accountsCount) {
  if (!life) return null;
  if (life.id === 't1' || life.id === 't6') {
    /* The connect trial ends at the first lock; a day count alone is not true. */
    if (user?.trialFirstLock) return 'Free trial · ends with this lock';
    if (user?.trialEndsAtFirstLock) return 'Free trial · until first lock';
    const d = user?.trialDaysLeft;
    return typeof d === 'number' && d > 0 ? `Trial · ${d} day${d === 1 ? '' : 's'} left` : 'Trial · ends today';
  }
  if (life.id === 'p') return accountsCount > 1 ? `Pro · ${accountsCount} accounts` : 'Pro';
  return life.plan;
}
