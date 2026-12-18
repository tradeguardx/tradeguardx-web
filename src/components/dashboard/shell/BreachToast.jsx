import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { useTradingAccounts } from '../../../context/TradingAccountContext';
import { useGuard } from '../../../context/GuardContext';
import { useShare } from '../../../context/ShareContext';
import { acknowledgeBreaches } from '../../../api/breachesApi';
import { sx } from './sx';
import { getUserZone, zoneLabel } from '../../../lib/userZone';
import { isUnenforced, ruleNameOf } from '../../../lib/lifecycle';
import { symbolsInText } from '../../../lib/labels';
import { IconDot } from '../overview/OverviewParts';

/**
 * Breach toast — reference lines 394–415. Shows the newest unacknowledged
 * breach on ANY of the user's accounts, once, while the dashboard is open.
 * Auto-dismisses after 9s (the thin bar on top runs down; resting the
 * pointer on it holds it open); "See what happened" goes to Live guard.
 *
 * Deliberately not scoped to the selected account. A kill switch firing is
 * the most urgent thing this product ever says, and which account happens to
 * be on screen has nothing to do with which account is in trouble — someone
 * watching CoinDCX would have seen nothing while their Delta account was
 * being flattened. The row names its account, and switching to it is one
 * click on "See what happened".
 *
 * Reads the unread list GuardContext already polls rather than polling
 * /breaches itself: it was the third consumer of that endpoint on a 30s
 * timer, asking for rows the context had fetched seconds earlier.
 */
const AUTO_MS = 9_000;

function timeOf(iso) {
  // The user's zone and ITS label — a hard-coded " IST" told a Dubai trader
  // their account was flattened an hour and a half before it was.
  try {
    const tz = getUserZone();
    const label = zoneLabel(tz);
    return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }) + (label ? ` ${label}` : '');
  } catch { return ''; }
}

export default function BreachToast() {
  const { session } = useAuth();
  const { accounts, selectedTradingAccountId, setSelectedTradingAccountId } = useTradingAccounts();
  const { unreadList } = useGuard();
  const { openShare, canShare } = useShare();
  const navigate = useNavigate();
  const [breach, setBreach] = useState(null);
  const [seen, setSeen] = useState(() => new Set());
  // Reading it should not race a timer: the countdown waits while the
  // pointer (or keyboard focus) is on the toast, and starts over after.
  const [held, setHeld] = useState(false);
  const accessToken = session?.access_token;

  // Newest unread breach on any account that has not been shown yet.
  const candidate = useMemo(
    () => (unreadList ?? []).find((b) => !seen.has(b.id)) ?? null,
    [unreadList, seen],
  );
  const breachAccountName = breach
    ? accounts.find((a) => a.id === breach.tradingAccountId)?.name ?? 'your account'
    : '';

  useEffect(() => {
    if (candidate) setBreach(candidate);
  }, [candidate]);

  const dismiss = () => {
    if (!breach) return;
    setSeen((s) => new Set(s).add(breach.id));
    acknowledgeBreaches({ accessToken, ids: [breach.id] }).catch(() => {});
    setBreach(null);
  };

  // Sharing the save hides the toast — the modal would otherwise open behind
  // it and the 9s timer would keep running underneath. Unlike dismiss() this
  // does not acknowledge: the breach stays unread for the bell, same as the
  // timeout path, because opening a share card is not reading the breach.
  const share = () => {
    if (!breach) return;
    setSeen((s) => new Set(s).add(breach.id));
    setBreach(null);
    openShare('trade');
  };

  useEffect(() => {
    if (!breach || held) return undefined;
    // Time running out is not the user reading it: hide, but leave it unread for the bell.
    const t = setTimeout(() => { setSeen((s) => new Set(s).add(breach.id)); setBreach(null); }, AUTO_MS);
    return () => clearTimeout(t);
  }, [breach, held]);

  if (!breach) return null;
  /*
   * Three kinds, three faces. A rule the guard acted on is red "Limit hit"
   * and goes to Live guard. A rule reached with no plan is amber "Not
   * enforced" and goes to Plan & billing — Live guard is locked for them, so
   * sending them there led to a locked page. A warning is amber, not a hit.
   */
  const notEnforced = isUnenforced(breach);
  /*
   * The guard could NOT act: a trade opened under a lock that was not closed,
   * or the key dying while a lock was on. Red, said plainly, and never offered
   * as a "save" to share — on 7 Nov 2026 these read "Cooldown block fired".
   */
  const notBlocked = breach.breachType === 'trade_not_blocked';
  const keyDead = /_key_invalid$/.test(String(breach.breachType || ''));
  const lockOff = keyDead && breach.context?.lockBypassed === true;
  /* A connection that stopped working is not a limit: it read "LIMIT HIT ·
     Metatrader key invalid hit on …" (18 Dec 2026). And its all-clear is
     green, not a hit. */
  const unprotected = keyDead && !lockOff;
  const restored = breach.breachType === 'protection_restored';
  const failed = notBlocked || lockOff || unprotected;
  const warning = !notEnforced && !failed && !restored && String(breach.severity).toLowerCase() === 'warning';
  const tone = restored ? 'mint' : failed ? 'red' : notEnforced || warning ? 'amber' : 'red';
  const kicker = restored ? 'Protected again' : notBlocked ? 'Not blocked' : lockOff ? 'Lock not enforced' : unprotected ? 'Not protected' : notEnforced ? 'Not enforced' : warning ? 'Warning' : 'Limit hit';
  // The rule by the name it has on the Rules page, not its slug with the
  // dashes taken out ("Max trades day").
  const name = ruleNameOf(breach.ruleSlug || breach.breachType);
  const headline = restored
    ? `${breachAccountName} is protected again`
    : unprotected
      ? `${breachAccountName} is not protected`
      : notBlocked
    ? `Trade not blocked on ${breachAccountName}`
    : lockOff
      ? `Your lock is no longer enforced on ${breachAccountName}`
      : notEnforced ? `${name} reached on ${breachAccountName}`
        : warning ? `${name}: getting close on ${breachAccountName}` : `${name} hit on ${breachAccountName}`;
  /* "Share this save" belongs to the moment the guard stepped in. On a
     warning nothing has been saved yet, and the green button was the
     loudest thing on an amber card. */
  const canShareThis = canShare && !notEnforced && !failed && !warning && !restored;
  const go = notEnforced && breach.context?.reason === 'unentitled'
    ? { label: 'See plans', to: '/dashboard/account/billing' }
    : unprotected ? { label: 'Check connection', to: '/dashboard/connect' }
    : restored ? { label: 'Open Live guard', to: '/dashboard/live' }
    // On a warning nothing has happened yet; the useful place is the screen
    // that shows how close they are.
    : { label: warning ? 'Open Live guard' : 'See what happened', to: '/dashboard/live' };

  const goThere = () => {
    // Switch to the account that breached first — otherwise Live guard opens
    // on a different account and shows nothing wrong.
    const id = breach.tradingAccountId;
    dismiss();
    if (id && id !== selectedTradingAccountId) setSelectedTradingAccountId?.(id);
    navigate(go.to);
  };
  const BTN = 'display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:8px 12px;white-space:nowrap;border-radius:10px;font-size:12.5px;font-weight:700;cursor:pointer';

  return (
    <div
      data-tgx-toast="1"
      role="status"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      style={sx('position:fixed;top:76px;right:24px;z-index:80;width:400px;max-width:calc(100vw - 40px);border-radius:18px;background:var(--surface);box-shadow:var(--shadow-pop);overflow:hidden;animation:tgxSlide .2s ease-out', { border: `1px solid var(--${tone}-line)` })}
    >
      {/* Time left, as a bar that runs down. Restarts when the hold ends. */}
      <div aria-hidden style={sx('height:3px;background:var(--surface-3)')}>
        <div key={held ? 'held' : 'run'} className="tgx-toast__bar" style={sx('height:100%;transform-origin:left', { background: `var(--${tone}-solid)`, animation: held ? 'none' : `tgxToastBar ${AUTO_MS}ms linear forwards` })} />
      </div>
      <div style={sx('position:relative;display:flex;align-items:flex-start;gap:12px;padding:15px 16px')}>
        <IconDot name={restored ? 'check' : failed || warning || notEnforced ? 'alert' : 'shield'} tone={tone} size={36} />
        <div style={sx('flex:1;min-width:0')}>
          <div style={sx('display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-height:20px;padding-right:28px')}>
            <span style={sx("font:700 11px/1 Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase", { color: `var(--${tone})` })}>{kicker}</span>
            <span style={sx('font-size:11.5px;color:var(--ink-faint);font-variant-numeric:tabular-nums')}>{timeOf(breach.createdAt)}</span>
          </div>
          <div style={sx("margin-top:5px;font:600 15px/1.35 'Space Grotesk',sans-serif;letter-spacing:-.01em;color:var(--ink)")}>{headline}</div>
          <p style={sx('margin:4px 0 0;font-size:13px;line-height:1.55;color:var(--ink-2)')}>{symbolsInText(breach.message)}</p>
          <div style={sx('display:flex;gap:8px;margin-top:12px;flex-wrap:wrap')}>
            <button type="button" onClick={goThere} style={sx(BTN, 'border:0;background:var(--ink);color:var(--surface)')}>
              {go.label}
            </button>
            {canShareThis && (
              <button type="button" onClick={share} style={sx(BTN, 'border:1px solid var(--mint-line);background:var(--mint-tint);color:var(--mint)')}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V3M7 8l5-5 5 5" /><path d="M5 13v6h14v-6" /></svg>
                Share this save
              </button>
            )}
          </div>
        </div>
        <button type="button" onClick={dismiss} aria-label="Dismiss" style={sx('position:absolute;top:9px;right:9px;display:grid;place-items:center;width:30px;height:30px;border:0;border-radius:9px;background:transparent;color:var(--ink-3);cursor:pointer')}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
    </div>
  );
}
