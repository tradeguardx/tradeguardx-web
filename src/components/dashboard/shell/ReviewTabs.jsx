import { NavLink, useLocation } from 'react-router-dom';
import { useGuard } from '../../../context/GuardContext';
import { useTradingAccounts } from '../../../context/TradingAccountContext';
import { accountHasTaxCentre } from '../../../lib/venues';
import { reviewTabsFor } from './reviewNav';
import { sx } from './sx';

/**
 * The tab bar over Journal, All trades and the Tax centre.
 *
 * Drawn by the dashboard shell, above the page and above a page lock: when
 * the Journal is locked (plan ended) All trades and Tax stay open, and the
 * way to them must not sit under the blur.
 *
 * Not drawn on a single trade's page; that page has its own way back.
 */
export default function ReviewTabs() {
  const { pathname } = useLocation();
  const { selectedAccount } = useTradingAccounts();
  const guard = useGuard();
  const life = guard.ready ? guard.life : null;
  if (/^\/dashboard\/trades\/.+/.test(pathname)) return null;
  const tabs = reviewTabsFor({ taxOn: accountHasTaxCentre(selectedAccount), pathname });
  if (tabs.length < 2) return null;

  return (
    <nav
      aria-label="Review"
      className="tgx-settings-tabs tgx-review-tabs"
      style={sx('display:flex;gap:4px;margin:-8px 0 20px;border-bottom:1px solid var(--line);overflow-x:auto;scrollbar-width:none')}
    >
      {tabs.map((t) => {
        const on = pathname === t.to || pathname.startsWith(`${t.to}/`);
        const locked = Boolean(life?.locks?.includes(t.id));
        return (
          <NavLink
            key={t.id}
            to={t.to}
            aria-current={on ? 'page' : undefined}
            className="tgx-review-tab"
            style={sx(
              'position:relative;flex:none;display:inline-flex;align-items:center;gap:7px;padding:10px 12px 11px;margin-bottom:-1px;font-size:13.5px;font-weight:600;letter-spacing:-.005em;text-decoration:none;white-space:nowrap;border-bottom:2px solid transparent',
              { color: on ? 'var(--ink)' : 'var(--ink-3)', borderBottomColor: on ? 'var(--mint-solid)' : 'transparent' },
            )}
          >
            {t.label}
            {locked ? (
              <svg aria-label="Locked" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="var(--ink-faint)" strokeWidth="2.6" strokeLinecap="round"><path d="M7 11V8a5 5 0 0110 0v3" /><path d="M5 11h14v10H5z" /></svg>
            ) : null}
          </NavLink>
        );
      })}
    </nav>
  );
}
