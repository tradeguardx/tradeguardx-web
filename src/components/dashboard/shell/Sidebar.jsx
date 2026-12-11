import { NavLink, Link, useLocation } from 'react-router-dom';
import { useGuard } from '../../../context/GuardContext';
import { useTradingAccounts } from '../../../context/TradingAccountContext';
import { accountHasTaxCentre } from '../../../lib/venues';
import { useDashboardTheme } from '../../../context/DashboardThemeContext';
import { useAuth } from '../../../context/AuthContext';
import { ICON } from './icons';
import { useUpcomingCalendar } from '../../../hooks/useUpcomingCalendar';
import { sx } from './sx';
import { SETTINGS_TABS, isSettingsPath } from './settingsNav';

/**
 * Sidebar — transcribed from the reference <aside> (lines 240–299).
 * Every inline style is the reference's, converted mechanically by sx().
 * Badges derive from guard state and counts; nothing is hardcoded.
 */

const GROUP_LABEL = "font:600 9.5px/1 'JetBrains Mono',monospace;letter-spacing:.18em;text-transform:uppercase;color:var(--ink-faint);padding:18px 9px 8px";
const ITEM = "position:relative;width:100%;display:flex;align-items:center;gap:11px;padding:9px 10px;margin-bottom:2px;border:0;border-radius:10px;text-align:left;font-size:13.5px;font-weight:500;letter-spacing:-.005em;text-decoration:none";

function NavItem({ id, to, label, badge, badgeFg, locked, end, match, onNavigate }) {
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
        <span style={sx("font:600 10px/1 'JetBrains Mono',monospace;letter-spacing:.06em;text-transform:uppercase", { color: badgeFg ?? (on ? 'var(--mint)' : 'var(--ink-faint)') })}>{badge}</span>
      ) : null}
    </NavLink>
  );
}

export default function Sidebar({ onNavigate }) {
  const guard = useGuard();
  const { accounts, selectedAccount } = useTradingAccounts();
  /* The tax centre covers Indian exchanges only (Delta, CoinDCX, Shark). On
     an Exness or BloFin account there is nothing behind the link, so it is
     not offered — the page itself still explains why if reached by URL. */
  const taxOn = accountHasTaxCentre(selectedAccount);
  const { isDark, toggleTheme } = useDashboardTheme();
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

  const protect = [
    { id: 'overview', to: '/dashboard/overview', label: 'Overview', end: true },
    { id: 'live', to: '/dashboard/live', label: 'Live guard', badge: g.guard === 'armed' ? 'live' : '' },
    { id: 'rules', to: '/dashboard/rules', label: 'Rules', badge: g.loaded && g.rulesTotal ? `${g.rulesOn}/${g.rulesTotal}` : '' },
    // The calendar's job is the news-time auto-lock, so it sits with protection
    // rather than under a heading of its own.
    { id: 'calendar', to: '/dashboard/calendar', label: 'Economic calendar', badge: upcomingHigh ? String(upcomingHigh) : '' },
  ];
  const review = [
    { id: 'journal', to: '/dashboard/journal', label: 'Journal' },
    { id: 'revenge', to: '/dashboard/revenge', label: 'Revenge report' },
    { id: 'trades', to: '/dashboard/trades', label: 'All trades' },
    ...(taxOn ? [{ id: 'tax', to: '/dashboard/tax', label: 'Tax centre' }] : []),
  ];
  const setup = [
    { id: 'accounts', to: '/dashboard/account/trading', label: 'Accounts', badge: accounts.length ? String(accounts.length) : '' },
    { id: 'connect', to: '/dashboard/connect', label: 'Connect key', badge: g.loaded && g.account && g.guard !== 'armed' ? '!' : '' },
    { id: 'tutorials', to: '/dashboard/tutorials', label: 'Tutorials' },
    // Its own item: buying should never be hidden under Settings.
    { id: 'plan', to: '/dashboard/account/billing', label: 'Plan & billing' },
    // Alerts and Security are one page with tabs. Each keeps its own URL, so
    // the item is lit on either and opens the first.
    { id: 'settings', to: SETTINGS_TABS[0].to, label: 'Settings', match: isSettingsPath },
    { id: 'refer', to: '/dashboard/refer', label: 'Refer a friend' },
  ];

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
      return { ...it, ...(tab ? { to: tab.to } : {}), badge: mark, badgeFg: 'var(--red)' };
    }
    if (life?.locks?.includes(it.id)) return { ...it, badge: 'LOCKED', badgeFg: 'var(--ink-faint)', locked: true };
    if (it.id === 'rules' && life?.rulesBadge) return { ...it, badge: life.rulesBadge, badgeFg: 'var(--ink-faint)' };
    if (it.id === 'connect' && life?.unprotected) return { ...it, badge: '' };
    return it;
  };

  return (
    <>
      <div data-tgx-brand="1" style={sx('padding:19px 18px 16px;display:flex;align-items:center;gap:11px;border-bottom:1px solid var(--line);box-sizing:border-box')}>
        {/* Brand-kit symbol (11 Dec 2026): Tile + Teal on dark, Mint tile + Deep teal on light. */}
        <div style={sx('flex:none;width:33px;height:33px;border-radius:7px;background:var(--brand-tile);display:grid;place-items:center')}>
          <svg width="21" height="21" viewBox="9 4 46 57" fill="none" stroke="var(--brand-mark)" strokeWidth="5.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M32 6 C38.5 9.5 45.5 11 53 11 V30 C53 44.5 44 53.5 32 59 C20 53.5 11 44.5 11 30 V11 C18.5 11 25.5 9.5 32 6 Z" /><path d="M23 32.5 L29.5 39 L41.5 27" /></svg>
        </div>
        <div style={sx('min-width:0;flex:1')}>
          <Link to="/dashboard/overview" onClick={onNavigate} style={sx("font:600 15px/1.1 'Space Grotesk',sans-serif;letter-spacing:-.015em;color:var(--ink);text-decoration:none;display:block")}>TradeGuardX</Link>
          <div style={sx("font:500 9.5px/1 'JetBrains Mono',monospace;letter-spacing:.16em;text-transform:uppercase;color:var(--ink-faint);margin-top:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis")} title={planLine}>{planLine}</div>
        </div>
      </div>

      <nav style={sx('flex:1;overflow-y:auto;padding:6px 10px 10px')} aria-label="Dashboard">
        <div style={sx(GROUP_LABEL, { padding: '14px 9px 8px' })}>Protect</div>
        {protect.map(decorate).map((i) => <NavItem key={i.id} {...i} onNavigate={onNavigate} />)}
        <div style={sx(GROUP_LABEL)}>Review</div>
        {review.map(decorate).map((i) => <NavItem key={i.id} {...i} onNavigate={onNavigate} />)}
        <div style={sx(GROUP_LABEL)}>Setup</div>
        {setup.map(decorate).map((i) => <NavItem key={i.id} {...i} onNavigate={onNavigate} />)}
      </nav>

      <div style={sx('flex:none;padding:12px 14px;border-top:1px solid var(--line);display:flex;align-items:center;gap:8px')}>
        <button type="button" onClick={toggleTheme} className="dsb-theme" style={sx('flex:1;display:flex;align-items:center;justify-content:center;gap:7px;padding:8px;border:1px solid var(--line);border-radius:9px;background:var(--surface-2);color:var(--ink-2);font-size:12.5px;font-weight:600')}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="4.2" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4" /></svg>
          {isDark ? 'Light' : 'Dark'}
        </button>
        <Link to="/dashboard/support" onClick={onNavigate} title="Support" aria-label="Support" className="dsb-prefs" style={sx('display:grid;place-items:center;width:34px;height:34px;border:1px solid var(--line);border-radius:9px;background:var(--surface-2);color:var(--ink-3)')}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9.5h8M8 12.5h5" /></svg>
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
    const d = user?.trialDaysLeft;
    return typeof d === 'number' && d > 0 ? `Trial · ${d} day${d === 1 ? '' : 's'} left` : 'Trial · ends today';
  }
  if (life.id === 'p') return accountsCount > 1 ? `Pro · ${accountsCount} accounts` : 'Pro';
  return life.plan;
}
