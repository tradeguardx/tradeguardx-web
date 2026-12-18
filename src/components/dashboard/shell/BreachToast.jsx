import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { useTradingAccounts } from '../../../context/TradingAccountContext';
import { useGuard } from '../../../context/GuardContext';
import { useShare } from '../../../context/ShareContext';
import { acknowledgeBreaches } from '../../../api/breachesApi';
import { sx } from './sx';
import { getUserZone, zoneLabel } from '../../../lib/userZone';
import { alertView } from '../../../lib/alertView';
import AlertCard from './AlertCard';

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
  /* Label, colour, words and button come from the alert's type
     (lib/alertView.js), the same as the bell. */
  const view = alertView(breach, breachAccountName);
  const { tone, kicker, headline, go } = view;
  const canShareThis = canShare && view.share;

  const goThere = () => {
    // Switch to the account that breached first — otherwise Live guard opens
    // on a different account and shows nothing wrong.
    const id = breach.tradingAccountId;
    dismiss();
    if (id && id !== selectedTradingAccountId) setSelectedTradingAccountId?.(id);
    navigate(go.to);
  };
  return (
    <div
      data-tgx-toast="1"
      role="status"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      style={sx('position:fixed;top:76px;right:24px;z-index:80;width:400px;max-width:calc(100vw - 40px);animation:tgxSlide .2s ease-out')}
    >
      <AlertCard
        view={view}
        time={timeOf(breach.createdAt)}
        message={breach.message}
        running={!held}
        durationMs={AUTO_MS}
        onGo={goThere}
        onShare={canShareThis ? share : undefined}
        onDismiss={dismiss}
      />
    </div>
  );
}
