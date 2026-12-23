import { Fragment, useEffect, useState } from 'react';
import { usesDeltaSignIn } from '../lib/deltaSignIn';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTradingAccounts } from '../context/TradingAccountContext';
import { useGuard } from '../context/GuardContext';
import { useToast } from '../components/common/ToastProvider';
import { fetchSupportedProps } from '../api/tradingAccountsApi';
import { disconnectExchangeCredentials } from '../api/exchangeCredentialsApi';
import { checkAccountDeletable, deleteTradingAccount } from '../api/tradingAccountsApi';
import { maxTradingAccountsForPlan } from '../lib/planLimits';
import { brokerLabel } from '../lib/labels';
import VenueMark, { VenueBetaBadge } from '../components/dashboard/VenueMark';
import { StatusPill } from '../components/dashboard/overview/OverviewParts';
import { isMtVenue, venueFor } from '../lib/venues';

/**
 * The typed confirmation is there to make deleting deliberate, not to test
 * typing: "Exness-Test" or "exness - test" for "Exness - Test" is clearly the
 * same account, so spaces and letter case don't count.
 */
const sameName = (typed, name) => {
  const norm = (v) => (v ?? '').replace(/\s+/g, '').toLowerCase();
  return norm(typed) !== '' && norm(typed) === norm(name);
};
import { sx } from '../components/dashboard/shell/sx';
import { getUserZone } from '../lib/userZone';

/**
 * Accounts — transcribed from the reference (lines 1703–1768) plus the
 * disconnect confirm (417–430). One card per account: tag, label, state
 * chip, venue · server-side enforcement, rules-on count, an action that
 * always navigates, and the exchange API connection block.
 *
 * Creation is the existing AddAccountForm, unchanged — it opens in place of
 * the "Add another account" panel. Never a balance figure anywhere here.
 */

function fmtVerified(iso) {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch { return iso; }
}

export default function AccountsPage() {
  const { session, user } = useAuth();
  const { accounts, accountsLoading, refreshTradingAccounts, setSelectedTradingAccountId, selectedTradingAccountId } = useTradingAccounts();
  const guard = useGuard();
  const toast = useToast();
  const navigate = useNavigate();
  const accessToken = session?.access_token;

  const [supportedProps, setSupportedProps] = useState([]);
  const [dc, setDc] = useState(null); // account pending disconnect
  const [dcBusy, setDcBusy] = useState(false);
  /**
   * Delete flow. `del` is the account being considered, `delCheck` the
   * server's answer about whether it may go and what goes with it.
   *
   * The check is asked for BEFORE the confirmation is shown, so the dialog can
   * name what will be destroyed rather than warn in the abstract. Every FK
   * into trading_accounts is ON DELETE CASCADE — the journal, the trades, the
   * breach history, the rules, and the records the tax centre reads.
   */
  const [del, setDel] = useState(null);
  const [delCheck, setDelCheck] = useState(null);
  const [delBusy, setDelBusy] = useState(false);
  const [delTyped, setDelTyped] = useState('');

  const openDelete = async (a) => {
    setDel(a);
    setDelCheck(null);
    setDelTyped('');
    try {
      setDelCheck(await checkAccountDeletable({ accessToken, accountId: a.id }));
    } catch (e) {
      setDelCheck({ deletable: false, blockers: [{ code: 'CHECK_FAILED', message: e?.message || 'Could not check this account.' }], counts: null });
    }
  };

  const confirmDelete = async () => {
    if (!del || !sameName(delTyped, del.name)) return;
    setDelBusy(true);
    try {
      await deleteTradingAccount({ accessToken, accountId: del.id });
      toast.success('Account removed', `${del.name} is gone from your dashboard. Its records are kept for tax.`);
      setDel(null);
      await refreshTradingAccounts();
      await guard.refresh();
    } catch (e) {
      toast.error('Could not delete', e?.message || 'Try again.');
    } finally {
      setDelBusy(false);
    }
  };
  /** Venue chosen from the picker; opening the wizard modal. */

  /**
   * One connection block open at a time — the account you are actually on.
   *
   * Every card used to render its API-connection panel expanded, so with three
   * accounts the page was three full connection blocks deep and connecting a
   * key meant scrolling past the two you did not want. The summary row stays
   * visible on every card (name, guard state, venue, rules on): that is enough
   * to compare accounts at a glance, which is what this page is for. The
   * details behind it — key status, account id, replace/disconnect — are only
   * ever about one account at a time.
   *
   * DERIVED from the selection rather than synced into state. An effect that
   * copied it would cascade a render on every switch and then need a second
   * effect to drop a manual toggle when the selection moved. Tying the
   * override to the selection it was made under does both: change account and
   * the override is no longer current, so it lapses on its own.
   */
  const [override, setOverride] = useState(null);
  const manual = override && override.forSelection === selectedTradingAccountId ? override : null;
  const openId = manual ? manual.id : selectedTradingAccountId || accounts[0]?.id || null;
  const toggleCard = (id) =>
    setOverride({ forSelection: selectedTradingAccountId, id: openId === id ? null : id });

  /*
   * Loaded on mount, not on opening the picker.
   *
   * The card below shows which exchanges we support. It used to name them in a
   * hardcoded sentence and two hardcoded marks, because this list was only
   * fetched once you pressed the button — so the card could not have shown the
   * real answer even if it wanted to. That is how it came to promise "Delta
   * Exchange and CoinDCX" after Shark had shipped, while the picker one tap
   * later offered three. One request on load, and the card cannot drift again.
   */
  useEffect(() => {
    if (!accessToken || supportedProps.length) return undefined;
    let cancelled = false;
    fetchSupportedProps({ accessToken })
      .then((rows) => { if (!cancelled) setSupportedProps(rows); })
      .catch((e) => { if (!cancelled) toast.error('Could not load exchanges', e?.message); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  // Before the subscription answers the plan is unknown, not free. Capping a
  // paying user at the free limit for that second disabled the one button
  // they came to press; the server enforces the real limit either way.
  const planKnown = Boolean(user?.planKnown);
  const maxAccounts = planKnown ? maxTradingAccountsForPlan(user?.plan) : null;
  /* No plan name here: "Your Trial ended plan" and "Your Free plan" were both
     what this used to print. The limit is the same for everyone now; what
     differs is whether a new account is protected. */
  const life = guard.life;
  const capLine = !planKnown
    ? 'Checking your plan…'
    : life?.unprotected
      ? 'Add as many as you trade. Each one is protected once your plan is active.'
      : 'Add as many as you trade.';
  const atCap = planKnown && maxAccounts != null && accounts.length >= maxAccounts;

  const go = (id, to) => { setSelectedTradingAccountId(id); navigate(to); };

  const confirmDisconnect = async () => {
    if (!dc) return;
    setDcBusy(true);
    try {
      const wasSignIn = dcSignIn;
      await disconnectExchangeCredentials({ accessToken, accountId: dc.id });
      await refreshTradingAccounts?.(); await guard.refresh();
      toast.success(wasSignIn ? 'Delta disconnected' : 'Key disconnected', 'Trade history and tax records are untouched.');
      setDc(null);
    } catch (e) { toast.error('Could not disconnect', e?.message || 'Try again.'); }
    finally { setDcBusy(false); }
  };

  const dcState = dc ? guard.stateFor(dc.id) : null;
  const dcSignIn = dc ? usesDeltaSignIn(dc.propFirmSlug, dcState?.connection) : false;
  const dcThing = dcSignIn ? 'Delta sign-in' : 'key';
  const dcBody = dc
    ? dcState.enforcement === 'armed'
      ? `We delete the ${dcThing} immediately and stop enforcing on ${dc.name}. Your rules stay written down, but nothing will close a position for you until ${dcSignIn ? 'you sign in with Delta again' : 'a new key is connected'}. Trade history and tax records are untouched.`
      : `We delete the stored ${dcThing} for ${dc.name}. Nothing is being enforced on this account today, so this changes what we can see, not what we can stop. Trade history and tax records are untouched.`
    : '';

  /*
   * How a card reads (owner, 5 Dec 2026: "make this look better"). Red is
   * for something broken — a key that stopped working, a plan that ended or
   * failed to pay. An account that simply is not set up yet (no key, no plan)
   * reads amber "Setup needed", so a list of new accounts is not a wall of
   * alarm. Protected accounts come first.
   */
  const displayOf = (a) => {
    const st = guard.stateFor(a.id);
    const d = life?.unprotected
      ? { ...st.describe, label: life.accountLabel, tone: 'red', action: life.band?.cta ?? st.describe.action, to: life.band?.to ?? st.describe.to }
      : life?.accountSuffix && !st.describe.loading
        ? { ...st.describe, label: `${st.describe.label} · ${life.accountSuffix}` }
        : st.describe;
    const broken = st.connection?.status === 'failed' || /ended|expired|lapsed|payment|failed|declined|on hold/i.test(String(d.label ?? ''));
    const setup = d.tone === 'red' && !broken && !st.describe.loading;
    // Not fetched yet: say so, never an empty pill or an empty button.
    if (st.describe.loading) return { st, d, tone: 'wait', label: 'Checking…', protectedNow: false, loading: true };
    return { st, d, tone: setup ? 'amber' : d.tone, label: setup ? 'Setup needed' : d.label, protectedNow: d.tone === 'mint' };
  };
  const ordered = [...accounts].sort((x, y) => Number(displayOf(y).protectedNow) - Number(displayOf(x).protectedNow));
  const protectedCount = ordered.filter((a) => displayOf(a).protectedNow).length;
  const groupHead = (text, n) => (
    <p style={sx("margin:20px 0 8px;font:700 11.5px Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3)")}>{text} · {n}</p>
  );

  return (
    <div>
      <div style={sx('margin-bottom:16px')}>
        <h1 style={sx("margin:0;font:600 29px/1.08 'Space Grotesk',sans-serif;letter-spacing:-.035em")}>Accounts</h1>
        <p style={sx('margin:6px 0 0;font-size:13.5px;color:var(--ink-3)')}>Each account has its own rules, its own guard state and its own history. Nothing is shared between them.</p>
      </div>

      {/* Phone: name, venue and one tappable next step; the hint line is the link itself. */}
      <style>{`@media (max-width:640px){
.acct-row{grid-template-columns:auto minmax(0,1fr) auto !important;column-gap:12px !important;row-gap:6px !important;padding:12px 14px !important;align-items:start !important}
.acct-row>.acct-card__chevron{grid-column:3;grid-row:1;margin-top:2px}
.acct-row__rules{grid-column:2;grid-row:2;text-align:left !important;font-size:12px !important}
.acct-row__rules:empty,.acct-row__go:empty{display:none}
.acct-row__hint:not(.is-bad){display:none !important}
.acct-row__go{grid-column:2/4;grid-row:3;justify-self:start;padding:0 !important;border:0 !important;background:none !important;font-size:13px !important;font-weight:600 !important;color:var(--mint) !important}
.acct-row__go.is-bad{color:var(--red) !important}
.acct-row__rules:empty+.acct-row__go{grid-row:2}
}`}</style>
      {accountsLoading && accounts.length === 0 && <p style={sx('font-size:12.5px;color:var(--ink-3)')}>Loading…</p>}

      {ordered.map((a, i) => {
        /* With no active plan every account inherits the plan's label — the
           key is not the problem, so "Watching only" would send them to fix
           the wrong thing (displayOf). */
        const { st, d, tone, label, loading } = displayOf(a);
        const head = protectedCount > 0 && i === 0
          ? groupHead('Protected', protectedCount)
          : i === protectedCount && accounts.length - protectedCount > 0
            ? groupHead('Needs setup', accounts.length - protectedCount)
            : null;
        const locked = st.guard === 'locked';
        /*
         * Whether the key can be released, computed by the SERVER (keyLock.ts)
         * and rendered here. Deliberately not derived on the client: the rule
         * would then exist twice and the button could disagree with the API
         * that enforces it — the same drift that let the dashboard read ARMED
         * over an engine that would not act.
         */
        const kl = a.keyLock ?? null;
        const keyHeld = Boolean(kl?.locked);
        /*
         * The release time, in the READER'S clock.
         *
         * This printed `dailyResetTimeLocal` raw — the stored "HH:MM" with no
         * zone attached. On an account configured 00:00 UTC that renders as
         * "at 00:00" to someone in India, who reasonably reads it as midnight
         * tonight when the key actually releases at 05:30 their time.
         *
         * `keyLock.until` is a real instant, so the browser can say what the
         * reader's own clock will say. Falls back to no time rather than to a
         * zoneless one: saying nothing beats saying the wrong hour.
         */
        const releaseAt = (() => {
          if (!kl?.until) return '';
          const t = new Date(kl.until);
          if (Number.isNaN(t.getTime())) return '';
          try {
            return t.toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: getUserZone() });
          } catch { return ''; }
        })();
        const keyHeldWhy = kl?.reason === 'position_open'
          ? 'You have an open position. The kill switch stays connected until you are flat — close the position and you can disconnect straight away.'
          : `You have traded today, so the key stays connected until your next daily reset${releaseAt ? ` — ${releaseAt} your time` : ''}. This is the same lock your rules are under.`;
        const venue = a.propFirmSlug ? brokerLabel(a.propFirmSlug) : 'No venue yet';
        const conn = st.connection;
        /* Signed in with Delta: there is no key, so nothing here says "key". */
        const viaSignIn = usesDeltaSignIn(a.propFirmSlug, conn);
        const hasKey = conn && conn.status === 'active';
        // "Not connected" is a claim; make it only once the fetch has landed.
        const key = !st.loaded
          ? { has: false, badge: 'Checking…', fg: 'var(--ink-3)', bg: 'var(--surface-3)', scope: 'Reading this account’s key status', note: '' }
          : !hasKey
          ? { has: false, badge: 'Not connected', fg: 'var(--ink-2)', bg: 'var(--surface-3)', scope: isMtVenue(venueFor(a.propFirmSlug)) ? 'No MetaTrader login yet — nothing is enforced on this account.' : viaSignIn ? 'Delta is not connected yet — nothing is enforced on this account.' : 'No API key yet — nothing is enforced on this account.', note: '' }
          : conn.enforcementCapable === false || (st.enforcement === 'watching' && !life?.unprotected)
            ? { has: true, badge: 'Read-only', fg: 'var(--amber)', bg: 'var(--amber-tint)', scope: 'Read-only — we can see your trades but cannot close them', note: locked ? 'Key changes are blocked while the kill switch runs.' : 'Make a new key with trading turned on and we start watching from your next trade.' }
            : { has: true, badge: 'Connected', fg: 'var(--mint)', bg: 'var(--mint-tint)', scope: viaSignIn ? 'We can cancel orders and close positions on this account' : 'This key can cancel orders and close positions', note: locked ? (viaSignIn ? 'Connection changes are blocked while the kill switch runs. That is deliberate: reconnecting would be a way to switch the lockout off.' : 'Key changes are blocked while the kill switch runs. That is deliberate: swapping the key would be a way to switch the lockout off.') : '' };
        const action = d.action;
        const to = d.to;
        const mt = isMtVenue(venueFor(a.propFirmSlug));
        const failedKey = st.loaded && conn?.status === 'failed';
        const actionText = failedKey
          ? (mt ? 'Reconnect MetaTrader' : viaSignIn ? 'Sign in again' : 'Replace key')
          : mt && /connect key/i.test(String(action)) ? 'Connect MetaTrader' : action;
        const inSetup = i >= protectedCount;
        const firstInGroup = i === 0 || i === protectedCount;
        const lastInGroup = i === protectedCount - 1 || i === accounts.length - 1;
        /* One quiet line says what is missing; the group heading already
           says "needs setup", so the row does not shout it again. */
        const hint = loading
          ? 'Checking…'
          : failedKey
            ? (mt ? 'MetaTrader login stopped working' : viaSignIn ? 'Delta sign-in stopped working' : 'API key stopped working')
            : tone === 'red'
              ? label
            : inSetup && !hasKey
              ? (mt ? 'No MetaTrader login yet' : viaSignIn ? 'Delta not connected yet' : 'No API key yet')
              : inSetup && st.rulesOn === 0
                ? 'No rules switched on'
                : null;
        // "No rules switched on" already says 0/n; do not say it twice.
        const showRules = !loading && !locked && hasKey && !(inSetup && st.rulesOn === 0);
        return (
          <div key={a.id}>
          {head}
          <section style={sx('background:var(--surface);border:1px solid var(--line);overflow:hidden', {
            borderTopWidth: firstInGroup ? 1 : 0,
            borderBottomWidth: lastInGroup ? 1 : 0,
            boxShadow: firstInGroup ? 'none' : 'inset 0 1px 0 var(--line)',
            marginBottom: lastInGroup ? 10 : 0,
            borderRadius: `${firstInGroup ? 20 : 0}px ${firstInGroup ? 20 : 0}px ${lastInGroup ? 20 : 0}px ${lastInGroup ? 20 : 0}px`,
          })}>
            <div className="acct-row" style={sx('display:grid;grid-template-columns:auto minmax(0,1fr) auto auto auto;align-items:center;gap:14px;padding:16px 18px')}>
              <VenueMark slug={a.propFirmSlug} name={a.name} size={40} radius={12} />
              <span className="acct-row__name" style={sx('min-width:0')}>
                <span style={sx('display:flex;align-items:center;gap:8px;flex-wrap:wrap')}>
                  <span style={sx('font-size:14.5px;font-weight:600;letter-spacing:-.006em')}>{a.name}</span>
                  {(tone === 'mint' || tone === 'red') && (
                    <StatusPill size="sm" tone={tone} icon={tone === 'mint' ? 'shield' : 'alert'} word={tone === 'mint' ? 'Protected' : 'Action needed'} />
                  )}
                </span>
                <span style={sx('display:flex;align-items:center;gap:6px;margin-top:3px;font-size:12.5px;color:var(--ink-3);flex-wrap:wrap')}>
                  <span>{venue}</span>
                  <VenueBetaBadge slug={a.propFirmSlug} />
                  {hint && (
                    <span className={failedKey || tone === 'red' ? 'acct-row__hint is-bad' : 'acct-row__hint'} style={sx('display:inline-flex;gap:6px;white-space:nowrap', { color: failedKey || tone === 'red' ? 'var(--red)' : 'var(--ink-3)' })}>
                      <span aria-hidden style={sx('color:var(--ink-faint)')}>·</span>{hint}
                    </span>
                  )}
                </span>
              </span>
              <span className="acct-row__rules" style={sx('text-align:right;font-size:12.5px;color:var(--ink-3);white-space:nowrap')}>
                {locked ? 'Locked while the lockout runs' : showRules ? (
                  <><strong style={sx("font:600 15px 'Space Grotesk',sans-serif;color:var(--ink);font-variant-numeric:tabular-nums")}>{st.rulesOn}</strong>/{st.rulesTotal} rules on</>
                ) : null}
              </span>
              {!loading && actionText ? (
                <button type="button" className={tone === 'red' || failedKey ? 'acct-row__go is-bad' : 'acct-row__go'} onClick={() => go(a.id, failedKey ? '/dashboard/connect' : to)} style={sx('padding:8px 13px;border-radius:10px;font-size:12.5px;font-weight:600;white-space:nowrap;cursor:pointer;border:1px solid var(--line-strong);background:var(--surface)', { color: tone === 'red' ? 'var(--red)' : 'var(--ink)' })}>
                  {actionText} <span aria-hidden>→</span>
                </button>
              ) : <span className="acct-row__go" />}
              {/* Its own control, not a click handler on the whole row: the row
                  already holds a primary action, and a card that navigates OR
                  expands depending on where you land is a coin toss. */}
              <button
                type="button"
                onClick={() => toggleCard(a.id)}
                className="acct-card__chevron"
                aria-expanded={openId === a.id}
                aria-label={`${openId === a.id ? 'Hide' : 'Show'} ${a.name} connection details`}
                style={sx('display:grid;place-items:center;width:32px;height:32px;border:0;border-radius:9px;background:transparent;color:var(--ink-3);cursor:pointer;transition:transform .18s ease', { transform: openId === a.id ? 'rotate(180deg)' : 'none' })}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
              </button>
            </div>

            {/* The per-card setup video was removed (owner, 5 Dec 2026): the list
                stays a list. The video is on the connect and setup pages. */}

            {openId === a.id && (
            <div style={sx('padding:16px 19px 18px;border-top:1px solid var(--line);background:var(--surface-2)')}>
              <div style={sx('display:flex;align-items:center;gap:9px;margin-bottom:12px;flex-wrap:wrap')}>
                <span style={sx("font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-faint)")}>{isMtVenue(venueFor(a.propFirmSlug)) ? 'MetaTrader login' : viaSignIn ? `${venue} sign-in` : `${venue} API key`}</span>
                <span style={sx("font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:4px 8px;border-radius:999px", { background: key.bg, color: key.fg })}>{key.badge}</span>
              </div>

              {key.has ? (
                <div style={sx('padding:15px 16px;border:1px solid var(--line);border-radius:13px;background:var(--surface)')}>
                  <div style={sx('display:grid;grid-template-columns:auto 1fr;gap:8px 16px;font-size:12.5px;align-items:baseline')}>
                    {[
                      ['Exchange user', user?.email ?? '—', false],
                      ['Account ID', conn.exchangeAccountId ?? '—', true],
                      ['Last verified', fmtVerified(conn.lastValidatedAt), false],
                    ].map(([k, val, mono]) => (
                      <Fragment key={k}>
                        <span style={sx('color:var(--ink-faint);white-space:nowrap')}>{k}</span>
                        <span style={sx('color:var(--ink);font-weight:600;overflow-wrap:anywhere', mono ? { fontFamily: "'JetBrains Mono',monospace", fontVariantNumeric: 'tabular-nums' } : {})}>{val}</span>
                      </Fragment>
                    ))}
                  </div>
                  <div style={sx('display:flex;align-items:center;gap:8px;margin-top:12px;padding-top:12px;border-top:1px solid var(--line);font-size:12.5px', { color: `var(--${key.has && key.badge === 'Connected' ? 'mint' : 'amber'})` })}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }}><path d="M20 6L9 17l-5-5" /></svg>
                    <span style={sx('color:var(--ink-2)')}>{key.scope}</span>
                  </div>
                  {!locked && (
                    <div style={sx('display:flex;gap:9px;margin-top:13px;flex-wrap:wrap')}>
                      <button type="button" onClick={() => go(a.id, '/dashboard/connect')} style={sx('padding:9px 14px;border:1px solid var(--line-strong);border-radius:9px;background:var(--surface-2);color:var(--ink);font-size:12.5px;font-weight:600')}>{viaSignIn ? 'Sign in again' : 'Replace key'}</button>
                      <button
                        type="button"
                        onClick={() => setDc(a)}
                        disabled={keyHeld}
                        title={keyHeld ? keyHeldWhy : undefined}
                        style={sx('padding:9px 14px;border:1px solid var(--red-line);border-radius:9px;background:transparent;color:var(--red);font-size:12.5px;font-weight:600', keyHeld ? { opacity: 0.45, cursor: 'not-allowed' } : null)}
                      >Disconnect</button>
                    </div>
                  )}
                  {/* Say it before the click, not as a 409 after it. */}
                  {!locked && keyHeld && (
                    <p style={sx('margin:10px 0 0;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--surface-2);font-size:12px;line-height:1.55;color:var(--ink-2)')}>
                      {keyHeldWhy}
                    </p>
                  )}
                  {key.note && <p style={sx('margin:12px 0 0;padding:11px 12px;border:1px solid var(--line);border-radius:10px;background:var(--surface-2);font-size:12px;line-height:1.55;color:var(--ink-2)')}>{key.note}</p>}
                </div>
              ) : (
                <div style={sx('display:flex;align-items:center;gap:12px;padding:14px 15px;border:1px dashed var(--line-strong);border-radius:13px;background:var(--surface);flex-wrap:wrap')}>
                  <span style={sx('flex:1;min-width:min(230px,100%);font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>{key.scope}</span>
                  {/* Only offered with no key attached — a connected key is
                      itself a blocker, so showing Delete beside a live
                      connection would be an button that always refuses. It is
                      still gated server-side; this only avoids offering it. */}
                  {!locked && (
                    <button type="button" onClick={() => openDelete(a)} style={sx('flex:none;padding:9px 12px;border:0;background:none;color:var(--ink-3);font-size:12px;font-weight:600;text-decoration:underline;cursor:pointer')}>Delete account</button>
                  )}
                </div>
              )}
            </div>
            )}
          </section>
          </div>
        );
      })}

      <section style={sx('padding:20px;border:1px dashed var(--line-strong);border-radius:16px;background:var(--surface-2)')}>
        <div style={sx('display:flex;align-items:center;gap:10px;flex-wrap:wrap')}>
          <div style={sx('font-size:14.5px;font-weight:600')}>Add another account</div>
          {/* The venues, shown rather than listed — the marks answer "is my
              exchange here?" faster than the sentence below does. */}
          <div style={sx('display:flex;align-items:center;gap:6px')}>
            {supportedProps.filter((pf) => pf.status !== 'planned').map((pf) => (
              <VenueMark key={pf.brokerId} slug={pf.brokerId} name={pf.name} size={22} radius={7} />
            ))}
          </div>
        </div>
        <p style={sx('margin:7px 0 13px;font-size:12.5px;line-height:1.6;color:var(--ink-2);max-width:70ch')}>{capLine} Pick your exchange and we will walk you through creating the key. <Link to="/dashboard/tutorials" style={sx('color:var(--mint);font-weight:600;text-decoration:none;white-space:nowrap')}>Watch the setup tutorials →</Link></p>
        <button type="button" disabled={atCap} onClick={() => navigate('/dashboard/setup?new=1')} style={sx('padding:10px 15px;border-radius:10px;font-size:12.5px;font-weight:700', atCap ? { border: '1px solid var(--surface-3)', background: 'var(--surface-3)', color: 'var(--ink-3)', cursor: 'not-allowed' } : { border: '1px solid var(--ink)', background: 'var(--ink)', color: 'var(--surface)' })}>{atCap ? `Plan limit reached (${maxAccounts})` : 'Choose an exchange'}</button>
      </section>

      {del && (
        <div data-tgx-modal="1" onClick={() => !delBusy && setDel(null)} role="presentation" style={sx('position:fixed;inset:0;z-index:70;background:rgba(3,5,10,.72);backdrop-filter:blur(6px);display:grid;place-items:center;padding:24px')}>
          <div role="dialog" aria-modal="true" aria-label="Delete account" onClick={(e) => e.stopPropagation()} style={sx('width:min(480px,100%);padding:20px;border:1px solid var(--red-line);border-radius:16px;background:var(--surface);box-shadow:var(--shadow-card)')}>
            <h3 style={sx("margin:0;font:600 16px/1.25 'Space Grotesk',sans-serif")}>Delete {del.name}?</h3>

            {!delCheck ? (
              <p style={sx('margin:10px 0 0;font-size:12.5px;color:var(--ink-3)')}>Checking this account…</p>
            ) : !delCheck.deletable ? (
              <>
                {/* Not an error — the account is simply in a state where this
                    is not allowed yet, and each blocker says what to do. */}
                <p style={sx('margin:10px 0 0;font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>This account cannot be deleted yet:</p>
                <ul style={sx('margin:9px 0 0;padding-left:18px;font-size:12.5px;line-height:1.6;color:var(--ink-2)')}>
                  {delCheck.blockers.map((b) => <li key={b.code}>{b.message}</li>)}
                </ul>
                <div style={sx('display:flex;gap:9px;margin-top:16px')}>
                  <button type="button" onClick={() => setDel(null)} style={sx('padding:10px 14px;border:1px solid var(--line-strong);border-radius:10px;background:var(--surface-2);color:var(--ink);font-size:12.5px;font-weight:700')}>Close</button>
                </div>
              </>
            ) : (
              <>
                {/* Says what actually happens. The account is hidden, not
                    erased: its journal and tax records are retained, because
                    someone tidying a stale account should not also lose the
                    evidence for a filing. Counting what is kept is more
                    honest than a warning about what is lost. */}
                <p style={sx('margin:10px 0 0;font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>
                  {del.name} disappears from your dashboard, the account switcher, the journal and your trades.
                  {delCheck.counts && (delCheck.counts.journalTrades > 0 || delCheck.counts.breachEvents > 0)
                    ? ` Its ${delCheck.counts.journalTrades} journal trade${delCheck.counts.journalTrades === 1 ? '' : 's'} and ${delCheck.counts.breachEvents} breach event${delCheck.counts.breachEvents === 1 ? '' : 's'} are kept for your tax records, not deleted.`
                    : ''}
                </p>
                <p style={sx('margin:8px 0 0;font-size:12px;line-height:1.5;color:var(--ink-3)')}>
                  You cannot undo this yourself — contact support if you need it back.
                </p>
                <label style={sx('display:block;margin-top:14px;font-size:12px;color:var(--ink-3)')}>
                  Type <strong style={sx('color:var(--ink)')}>{del.name}</strong> to confirm
                  <input
                    value={delTyped}
                    onChange={(e) => setDelTyped(e.target.value)}
                    autoComplete="off"
                    style={sx("width:100%;margin-top:6px;padding:10px 12px;border:1px solid var(--line-strong);border-radius:10px;background:var(--surface-2);color:var(--ink);font:400 13px/1.3 'JetBrains Mono',monospace")}
                  />
                </label>
                <div style={sx('display:flex;gap:9px;margin-top:16px;flex-wrap:wrap')}>
                  <button
                    type="button"
                    disabled={delBusy || !sameName(delTyped, del.name)}
                    onClick={confirmDelete}
                    style={sx('flex:1;min-width:150px;padding:11px;border-radius:10px;font-size:12.5px;font-weight:700', sameName(delTyped, del.name) && !delBusy
                      ? { border: '1px solid var(--red-btn)', background: 'var(--red-btn)', color: '#fff' }
                      : { border: '1px solid var(--line)', background: 'var(--surface-3)', color: 'var(--ink-faint)', cursor: 'default' })}
                  >
                    {delBusy ? 'Deleting…' : 'Delete permanently'}
                  </button>
                  <button type="button" disabled={delBusy} onClick={() => setDel(null)} style={sx('padding:11px 15px;border:1px solid var(--line-strong);border-radius:10px;background:var(--surface);color:var(--ink-2);font-size:12.5px;font-weight:600')}>Keep it</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {dc && (
        <div data-tgx-modal="1" onClick={() => !dcBusy && setDc(null)} role="presentation" style={sx('position:fixed;inset:0;z-index:70;background:rgba(3,5,10,.72);backdrop-filter:blur(6px);display:grid;place-items:center;padding:24px')}>
          <div role="dialog" aria-modal="true" aria-labelledby="dc-title" onClick={(e) => e.stopPropagation()} style={sx('width:100%;max-width:430px;border:1px solid var(--line);border-radius:20px;background:var(--surface);box-shadow:var(--shadow-pop);overflow:hidden;animation:tgxSlide .18s ease-out')}>
            <div style={sx('padding:21px 23px 17px')}>
              <h2 id="dc-title" style={sx("margin:0;font:600 17px/1.2 'Space Grotesk',sans-serif;letter-spacing:-.02em")}>{dcSignIn ? `Disconnect Delta from ${dc.name}?` : `Disconnect the key on ${dc.name}?`}</h2>
              <p style={sx('margin:9px 0 0;font-size:13px;line-height:1.6;color:var(--ink-2)')}>{dcBody}</p>
            </div>
            <div style={sx('display:flex;gap:9px;padding:15px 23px;border-top:1px solid var(--line);background:var(--surface-2)')}>
              <button type="button" disabled={dcBusy} onClick={confirmDisconnect} style={sx('flex:1;padding:11px;border:1px solid var(--red-btn);border-radius:10px;background:var(--red-btn);color:#fff;font-size:12.5px;font-weight:700')}>{dcBusy ? 'Disconnecting…' : 'Disconnect key'}</button>
              <button type="button" disabled={dcBusy} onClick={() => setDc(null)} style={sx('padding:11px 15px;border:1px solid var(--line-strong);border-radius:10px;background:var(--surface);color:var(--ink-2);font-size:12.5px;font-weight:600')}>Keep it connected</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
