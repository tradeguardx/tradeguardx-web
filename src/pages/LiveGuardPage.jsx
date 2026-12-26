import { useEffect, useMemo, useState } from 'react';
import { lockProgressPct } from '../lib/lockProgress';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTradingAccounts } from '../context/TradingAccountContext';
import { useGuard, useSelectedLiveRow } from '../context/GuardContext';
import { useToast } from '../components/common/ToastProvider';
import { FEED, agoLabel, feedOf } from '../lib/liveFeed';
import { SkeletonValue } from '../components/dashboard/shell/DashboardSkeleton';
import { useIsMobile } from '../hooks/useIsMobile';
import { sessionOf, fmtMoney, splitDecimal, ruleConfig } from '../lib/session';
import { computeRule } from '../components/dashboard/RuleStatusCards';
import { stopCellFor } from '../lib/stopLoss';
import { armLockout } from '../api/userApi';
import LockDurationPicker from '../components/dashboard/shell/LockDurationPicker';
import { durationLong, lockEndsAt } from '../lib/lockDuration';
import { OpenTradeLockChoice, PendingLockPanel } from '../components/dashboard/shell/LockChoice';
import { activePending } from '../lib/keptLock';
import { setRuleLockDays } from '../api/tradingAccountsApi';
import { RULE_GLYPH, ruleAccent } from '../components/dashboard/shell/icons';
import { sx } from '../components/dashboard/shell/sx';
import { dayLabel, formatRemaining, formatResumes, zoneLabel } from '../components/dashboard/shell/format';
import { getUserZone } from '../lib/userZone';
import { RULE_LOCKS, ruleLockNow } from '../lib/guard';
import { instrumentOf } from '../lib/labels';
import { ActivityButton, ActivityDrawer } from '../components/dashboard/GuardActivity';
import { useGuardActivity } from '../hooks/useGuardActivity';
import { BigClock, Emblem, Icon as OvIcon, IconDot, Ring } from '../components/dashboard/overview/OverviewParts';

/**
 * Live guard — transcribed from the reference (lines 686–1009).
 * Session hero · cooldown (rule-triggered, its own section) · Commitment
 * controls (manual killswitch + rule lock, inline) · Open positions · Rule panel.
 * The demo-only "Simulate three losses" / "Clear (demo only)" affordances are
 * not built: the app runs on real state.
 */

const MONO_LABEL = "font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-faint)";
const H3 = "margin:0;font:600 16.5px/1.2 'Space Grotesk',sans-serif;letter-spacing:-.018em";
const DAY_ON = "padding:11px 4px;border-radius:11px;font:600 13px/1 'Space Grotesk',sans-serif;border:1px solid var(--ink);background:var(--ink);color:var(--surface)";
const DAY_OFF = "padding:11px 4px;border-radius:11px;font:600 13px/1 'Space Grotesk',sans-serif;border:1px solid var(--line);background:var(--surface-2);color:var(--ink-2)";

/**
 * Release times render in the USER's clock, not the account's reset zone.
 *
 * `trading_accounts.timezone` is the boundary the engine resets on — an
 * internal detail that is UTC on Delta. clockAt formatted in that zone and
 * then appended the literal string "IST", so a UTC account printed
 * "00:00 IST": a time that is neither UTC nor IST. The hardcoded suffix
 * hid it, because the label always looked right. The zone now comes from
 * lib/userZone — the profile's timezone, else the device's.
 */
function clockAt(t) {
  if (!t) return '—';
  const tz = getUserZone();
  const time = new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz });
  return `${time}${zoneLabel(tz) ? ` ${zoneLabel(tz)}` : ''}`;
}
// today / tomorrow / "Sat 29 Nov": a break can run for days (shell/format).
const dayAt = (t) => dayLabel(t);
function pick(o, ...keys) { for (const k of keys) if (o && o[k] != null) return o[k]; return null; }

export default function LiveGuardPage() {
  const { session } = useAuth();
  const { selectedAccount, selectedTradingAccountId, accountsLoading } = useTradingAccounts();
  const { selected: g, refresh, now, subscribeTick, unreadList } = useGuard();
  const toast = useToast();
  const navigate = useNavigate();
  const accessToken = session?.access_token;
  // The guard's own copy of the live row — the one its lock is read from, so
  // this page's P&L and its lockout can never come from different moments.
  const liveRow = useSelectedLiveRow();
  /*
   * NO KEY, NO LIVE NUMBERS.
   *
   * The engine writes P&L, equity and counters onto the account row while it
   * watches the account, and stops when the key is disconnected — the row then
   * keeps its last values forever. Reading it regardless showed a session P&L,
   * "target hit" and a trade count from weeks ago as if they were today's.
   * Hidden only once we KNOW the key is gone (keyLive === false), never while
   * loading.
   */
  const noLiveKey = g.keyLive === false;
  const live = noLiveKey ? null : liveRow;
  const s = useMemo(() => sessionOf(live, g.rules), [live, g.rules]);
  // sessionOf has no currency without a row; fall back to the account's own,
  // never to a "$" on a rupee account.
  const cur = s.currency ?? selectedAccount?.accountCurrency ?? 'USD';
  const [activityOpen, setActivityOpen] = useState(false);
  // A new unread alert re-reads the activity list at once (warnings that do
  // not move the live row would otherwise wait for the backstop).
  const alertKey = unreadList?.[0]?.id ?? '';
  const activity = useGuardActivity({ accessToken, tradingAccountId: selectedTradingAccountId, currency: cur, account: selectedAccount, liveRow, alertKey });
  const fmt0 = (v) => fmtMoney(v, cur, { decimals: 0 });

  // ── positions ───────────────────────────────────────────────────────
  /*
   * POSITIONS BELONG TO ONE ACCOUNT.
   *
   * They were plain state, kept across an account switch until the new
   * account's fetch landed — and `posOpen` decides whether the kill switch
   * arms directly or asks how to treat the open trade. So for a moment after
   * switching, the PREVIOUS account's open trade decided what this account's
   * kill switch offered. A response for the old account could also land late
   * (the POSITION_OPEN retry below runs without the poll's abort signal) and
   * write the old list back.
   *
   * Stored with the id it was fetched for; a mismatch reads as unknown
   * (null), exactly as on first load. Unknown arms the same way it always did
   * on first load — the server still refuses with POSITION_OPEN if a trade is
   * open, which brings up the choice — so the kill switch behaves as before.
   */
  /* Read from the activity list's trades (useGuardActivity), which is kept
     per account id and re-read the moment the live row shows a trade open or
     close; a separate /trades poll every 15 s used to fetch the same rows.
     `activity.trades` is null until a fetch for THIS account has succeeded. */
  const positions = useMemo(
    () => (Array.isArray(activity.trades) ? activity.trades.filter((x) => String(pick(x, 'status') || '').toUpperCase() === 'OPEN') : null),
    [activity.trades],
  );
  const loadPositions = activity.refresh;
  const posOpen = (positions?.length ?? 0) > 0;

  /*
   * ── feed freshness (lib/liveFeed) ─────────────────────────────────────
   * `waiting`: no row from the server yet for this account — every live
   * figure is a skeleton, never "$0.00" / "Flat so far" / "0 trades".
   * `stale`: a position is open and the engine has gone quiet (restart,
   * dropped exchange socket). The figures stay — they are the last we know —
   * but the strip says "Delayed" / "Reconnecting" instead of "Guard live".
   * Positions still unknown count as flat: no stale verdict from unloaded data.
   */
  const feed = noLiveKey ? null : feedOf(liveRow, { now, positionsOpen: positions == null ? null : posOpen });
  const waiting = feed?.status === FEED.LOADING;
  const stale = feed?.status === FEED.DELAYED || feed?.status === FEED.RECONNECTING;
  // "Updated 8s ago" has to move, and Delayed has to arrive on time: tick the
  // shared clock while a position is open (the only time age is judged).
  useEffect(() => (posOpen && !noLiveKey ? subscribeTick() : undefined), [posOpen, noLiveKey, subscribeTick]);

  // ── kill switch (inline) ────────────────────────────────────────────
  const [hours, setHours] = useState(3);
  const [rlHelp, setRlHelp] = useState(false);
  const [stage, setStage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  /* A half-finished arm (stage) or a POSITION_OPEN refusal (blocked) was
     about the account it happened on. Switching starts the next one clean. */
  const [controlsFor, setControlsFor] = useState(selectedTradingAccountId);
  if (controlsFor !== selectedTradingAccountId) {
    setControlsFor(selectedTradingAccountId);
    setStage(0);
    setBlocked(false);
  }
  const isMobile = useIsMobile();
  /**
   * Commitment controls are collapsed on a phone.
   *
   * They are two long explanations and seven buttons at the bottom of the
   * screen this product tells you to keep open while trading — and they are
   * deliberately things you do once, while calm, not things you check. Open by
   * default they pushed everything else up and made the page feel like a
   * settings screen.
   *
   * Collapsing them hides CONTROLS, never STATUS: an active lockout renders in
   * its own section above this one, and stays there. null means "not chosen
   * yet", so the default can depend on width without an effect.
   */
  const [controlsOpen, setControlsOpen] = useState(null);
  const armed = g.guard === 'locked';
  // Must come AFTER `armed` — reading it above its declaration is a temporal
  // dead zone error that only shows at runtime, which is how it reached the
  // smoke test rather than the build.
  const showControls = controlsOpen ?? (armed || !isMobile);
  // Lockout needs a key that can act — not rules. See canLockOutOf in guard.js.
  const noEnforce = !armed && !g.canLockOut;
  const ksGap = g.gap && g.gap.key !== 'alerts' && g.gap.key !== 'rules' ? g.gap : null;
  const pendingLock = !armed ? activePending(g.pendingLock) : null;
  // With a trade open the user chooses how the lock starts (LockChoice.jsx).
  const openChoice = !armed && !noEnforce && !pendingLock && (blocked || posOpen);
  const armable = !armed && !noEnforce && !pendingLock && !blocked && !posOpen;
  const openSymbols = [...new Set((positions ?? []).map((x) => pick(x, 'symbol')).filter(Boolean))];
  const arm = async (whenOpen) => {
    setBusy(true);
    try {
      const res = await armLockout({ accessToken, tradingAccountId: selectedTradingAccountId, hours, whenOpen });
      await refresh();
      if (res?.status === 'pending') toast.success(`Kill switch on — ${durationLong(hours)}`, 'Your open trade stays. Any new trade is closed.');
      else if (whenOpen === 'close_now') toast.success(`Locked out for ${durationLong(hours)}`, 'Closing your open positions now.');
      else toast.success(`Locked out for ${durationLong(hours)}`, 'Orders placed anywhere in the meantime get closed on sight.');
      setStage(0);
      setBlocked(false);
    } catch (err) {
      const code = err?.details?.error?.code;
      if (code === 'POSITION_OPEN') { setBlocked(true); setStage(0); loadPositions(); }
      else toast.error('Could not start the lockout', err?.details?.error?.message || err?.message || 'Please try again.');
    } finally { setBusy(false); }
  };
  const noEnforceBody = g.readOnly ? 'The key on this account is read-only, so we could not close anything the lockout was meant to stop.' : ksGap ? ksGap.body : 'Connect a key that can close positions and the lockout has something behind it.';
  const noEnforceCta = g.readOnly ? 'Replace the key' : ksGap ? ksGap.cta : 'Connect a key';
  const noEnforceTo = g.readOnly ? '/dashboard/connect' : ksGap ? ksGap.to : '/dashboard/connect';
  const armedBody = g.readOnly
    ? 'Clears on its own, then the account trades again. Rule and key changes are blocked so you cannot undo it — but the key here is read-only, so we cannot close anything you open in the meantime. This one holds because you decided it does.'
    : 'Clears on its own, then the account trades again. Support can lift it early if something real happens — you cannot.';
  const manual = g.lockReason === 'manual';
  /**
   * Which rule locked you out, and why the clock reads what it does.
   *
   * A max-trades lockout runs to your next daily reset, so at 17:09 it shows
   * "6h 51m" — which looks like an arbitrary seven-hour penalty unless the
   * screen says it is the rest of the day. It didn't, and that is exactly
   * the question it produced.
   */
  const lockInfo = manual ? null : RULE_LOCKS[g.lockReason] ?? null;
  // TODO(api): the lockout carries no armed-at; elapsed is estimated from the longest window.

  // ── cooldown (rule-triggered) ───────────────────────────────────────
  const cdRule = ruleConfig(g.rules, 'close-after-losses');
  const cdActive = g.guard === 'locked' && g.lockReason === 'consecutive_losses' && !!cdRule;
  const cdHours = Number(cdRule?.cooldownHours) || 3;
  const cdPct = cdActive ? `${Math.max(0, Math.min(100, (1 - g.lockRemainingMs / (cdHours * 3600_000)) * 100)).toFixed(1)}%` : '0%';

  // ── rule lock ───────────────────────────────────────────────────────
  const rl = ruleLockNow(g.rules?.ruleLock ?? null, now);
  const rlSettling = Boolean(rl?.settling);
  // Tick every second while the rule lock or its setup window runs, so the timer moves.
  // Tick while EITHER clock runs. This only watched the rule lock, so an
  // account lockout with no rule lock beside it showed a frozen countdown
  // that moved on the guard poll instead of once a second.
  useEffect(
    () => (rl?.locked || rl?.settling || g.guard === 'locked' ? subscribeTick() : undefined),
    [rl?.locked, rl?.settling, g.guard, subscribeTick],
  );
  const [pick_, setPick] = useState(null);
  const rlPick = pick_ ?? rl?.days ?? 0;
  const rlLocked = Boolean(rl?.locked);
  const [rlBusy, setRlBusy] = useState(false);
  const applyLock = async () => {
    setRlBusy(true);
    try {
      await setRuleLockDays({ accessToken, accountId: selectedTradingAccountId, days: rlPick });
      await refresh();
      toast.success(rlPick === 0 ? 'Rule lock off' : `Rule lock set to ${rlPick} days`, rlPick === 0 ? 'Rules are editable until your first trade each day.' : 'From your next save, every rule locks for that long.');
    } catch (e) {
      const code = e?.details?.error?.code ?? e?.code;
      if (code === 'RULES_LOCKED' || e?.status === 423) { await refresh(); toast.error('The lock is already running', 'The window cannot be changed until it lifts — the countdown is above.'); }
      else toast.error('Could not change the lock', e?.message || 'Try again.');
    }
    finally { setRlBusy(false); }
  };

  // ── session ─────────────────────────────────────────────────────────
  const pnlSign = s.pnl == null ? 0 : Math.sign(s.pnl);
  const fg = pnlSign < 0 ? 'var(--red)' : pnlSign > 0 ? 'var(--mint)' : 'var(--ink)';
  const glow = pnlSign < 0 ? 'var(--red-tint)' : pnlSign > 0 ? 'var(--mint-tint)' : 'transparent';
  // A row with no P&L in it is "no reading", not zero.
  const pnlStr = noLiveKey || s.pnl == null ? '—' : fmtMoney(s.pnl, cur, { sign: true });
  const [pnlMain, pnlDec] = splitDecimal(pnlStr);
  const usedPct = s.budgetPct ?? 0;
  const towardTarget = s.target && s.pnl > 0 ? Math.min(100, (s.pnl / s.target) * 100) : 0;
  const hasLimits = g.setupDone && !!(s.lossLimit || s.target);
  const budgetLeft = s.lossLimit ? fmt0(Math.max(0, s.lossLimit - s.budgetUsed)) : '—';
  const lossLimit = s.lossLimit ? fmt0(-s.lossLimit) : '—';
  const target = s.target ? fmt0(s.target) : '—';
  const summary = noLiveKey
    ? 'No key is connected to this account, so nothing is being watched and there is nothing live to show. Connect a key and today\u2019s P&L, limits and trade count appear here.'
    : waiting
    ? 'Reading the latest figures for this account\u2026'
    : s.pnl == null
    ? 'No reading for today yet. Your P&L, loss budget and trade count appear here as soon as the engine reports one.'
    : !hasLimits
    ? 'No trades yet, and no limits to show. Your loss limit and daily target appear here once setup is finished.'
    : g.readOnly
      ? `You are ${Math.round(usedPct)}% into today's loss budget. The key on this account is read-only, so at 100% we alert you and log it — we cannot close anything. Replace the key to make these limits enforceable.`
      : pnlSign < 0
        ? (s.lossLimit
          ? `You are ${Math.round(usedPct)}% into today's loss budget. At 100% the guard closes everything and locks the day.`
          : 'Down so far today. No daily loss limit is set on this account, so the guard will not close the day on a loss.')
        : pnlSign === 0
          ? (s.lossLimit && s.target
            ? `Flat so far. The guard closes the day at ${lossLimit} down, or locks it in at ${target} up.`
            : s.lossLimit
              ? `Flat so far. The guard closes the day at ${lossLimit} down.`
              : `Flat so far. The day locks itself in at ${target} up.`)
          /*
           * "Banked" only when it is: with a trade still open the figure
           * includes unrealised P&L that can still go (20 Nov: an open short
           * showed "Banked"). And no target means no lock-in to promise; the
           * sentence used to print "locks itself at —".
           */
          : `${posOpen ? 'Up so far today, including your open trade.' : 'Banked so far today.'} ${s.target
            ? `The day locks itself at ${target} so the gain survives.`
            : s.lossLimit
              ? `No daily target is set, so the day stays open; your ${lossLimit} loss limit still applies.`
              : 'No daily target is set, so the day stays open.'}`;
  const fillLeft = pnlSign < 0 ? `${50 - usedPct / 2}%` : '50%';
  const fillWidth = pnlSign < 0 ? `${usedPct / 2}%` : `${towardTarget / 2}%`;
  const fillBg = pnlSign < 0 ? 'var(--red-solid)' : 'var(--mint-solid)';
  const markerLeft = pnlSign < 0 ? `${50 - usedPct / 2}%` : `${50 + towardTarget / 2}%`;
  /**
   * The right half of the hero used to be an equity sparkline. There is no
   * intraday equity series behind it, so it drew a hardcoded flat line —
   * `M0 48 L320 48` — which read as "nothing is happening" when something
   * was. A chart that cannot move is worse than no chart.
   *
   * What we DO have, live and per fill, is every rule the user switched on
   * and how close each one is to firing. That is the more useful question
   * anyway: not "what did equity do" but "what stops me next".
   */

  // ── live rules ──────────────────────────────────────────────────────
  const templates = new Map((g.rules?.templates ?? []).map((t) => [t.slug, t]));
  const onRules = (g.rules?.instances ?? []).filter((r) => r.enabled !== false);
  const liveRules = onRules.map((r) => {
    const t = templates.get(r.templateSlug);
    const gl = RULE_GLYPH[r.templateSlug] ?? ['M12 3l7 3v6c0 4.2-2.9 7.6-7 9-4.1-1.4-7-4.8-7-9V6l7-3z', ''];
    const acc = ruleAccent(r.templateSlug);
    let st;
    if (!g.loaded) st = { label: '…', bg: 'var(--surface-3)', fg: 'var(--ink-3)', live: 'Checking this account', bar: '0%' };
    else if (g.guard === 'unprotected') st = { label: 'Not on', bg: 'var(--surface-3)', fg: 'var(--ink-3)', live: 'Nothing is watching this rule yet', bar: '0%' };
    else if (g.guard === 'watching') st = { label: 'Alerts only', bg: 'var(--amber-tint)', fg: 'var(--amber)', live: 'Watching, but this key cannot close a position', bar: '0%' };
    else {
      const c = live ? computeRule(r.templateSlug, r.config, live, live.accountSize, fmt0) : null;
      const label = c?.tone === 'danger' ? 'Triggered' : c?.tone === 'warn' ? 'Close' : c?.tone === 'target' ? 'Target hit' : 'Armed';
      const pctRaw = c?.bar ? c.bar.pct : c?.pips ? (c.pips.filled / c.pips.total) * 100 : 0;
      const bar = `${Math.max(2, pctRaw)}%`;
      const tone = label === 'Triggered' ? { bg: 'var(--red-tint)', fg: 'var(--red)' } : label === 'Close' ? { bg: 'var(--amber-tint)', fg: 'var(--amber)' } : { bg: 'var(--mint-tint)', fg: 'var(--mint)' };
      st = { label, live: c?.status || c?.trigger || t?.description || '', bar, pct: Number.isFinite(pctRaw) ? pctRaw : 0, headline: c?.headline ?? c?.value ?? null, ...tone };
    }
    return { slug: r.templateSlug, name: t?.name ?? r.templateSlug, d1: gl[0], d2: gl[1], accent: acc.color, tint: acc.tint, ...st };
  });


  const tradeCap = Number(ruleConfig(g.rules, 'max-trades-day')?.maxTrades);
  const tradesUsed = live?.tradeCountToday ?? 0;
  const atTradeCap = tradeCap > 0 && tradesUsed >= tradeCap;


  // ── session card state (spec §3) — derived, never stored ────────────
  const cap = tradeCap > 0 ? tradeCap : null;
  const nearCap = cap != null && cap - tradesUsed <= 1;
  const rulesOn = onRules.length;
  const rulesTotal = (g.rules?.templates ?? []).length || rulesOn;
  const enforcing = rulesOn > 0 && !g.readOnly;
  const locked = g.guard === 'locked';

  const band = !enforcing
    ? null
    : usedPct >= 80 || atTradeCap
      ? 'danger'
      : usedPct >= 50 || nearCap
        ? 'caution'
        : 'calm';

  // The sweep speed IS the signal. These three numbers are the spec.
  const SWEEP = { calm: '3.4s', caution: '2.2s', danger: '1.4s' };

  /* Locked → Released fills as the lock is served (lib/lockProgress.js). It
     used to drain, which showed a fresh lock as nearly released. */
  const armedAt = g.account?.cooldownArmedAt ? Date.parse(g.account.cooldownArmedAt) : null;
  const servedPct = `${Math.max(2, lockProgressPct({
    remainingMs: g.lockRemainingMs,
    untilMs: g.lockUntil ? Number(new Date(g.lockUntil)) : null,
    armedAtMs: Number.isFinite(armedAt) ? armedAt : null,
    windowMs: cdActive ? cdHours * 3600_000 : null,
  })).toFixed(1)}%`;

  /**
   * §6.2 wants an intraday equity curve. Nothing persists one — the
   * reference prototype fakes it with two fixed zigzags chosen by pnlSign,
   * which is a drawing, not a measurement. Wired so the chart appears the
   * moment a real series exists and stays absent until then.
   */
  const equitySeries = null;

  const gauge = noLiveKey || waiting || s.pnl == null || !enforcing
    ? null
    : s.lossLimit
      ? { pct: 100 - usedPct, tone: usedPct >= 80 ? 'red' : usedPct >= 50 ? 'amber' : 'mint', label: 'of limit left' }
      : cap != null
        ? { pct: (Math.max(0, cap - tradesUsed) / cap) * 100, tone: atTradeCap ? 'red' : nearCap ? 'amber' : 'mint', label: 'of trades left' }
        : null;

  /* Today's closed trades in order, for the dots. Only when the list agrees
     with the engine's own count: a list that is behind must not colour them. */
  const todayPnl = (() => {
    if (!Array.isArray(activity.trades) || activity.dayStart == null) return null;
    const rows = activity.trades
      .filter((t) => t?.closedAt && new Date(t.closedAt).getTime() >= activity.dayStart)
      .sort((a, b) => new Date(a.closedAt) - new Date(b.closedAt))
      .map((t) => Number(t.realizedPnl ?? t.pnl ?? t.netPnl));
    return rows.length <= tradesUsed ? rows : null;
  })();

  // ── Tiles (§8) ──────────────────────────────────────────────────────
  const TONE = {
    neutral: { tn: 'neutral', line: 'var(--line)', bg: 'var(--surface-2)', tagFg: 'var(--ink-3)' },
    amber: { tn: 'amber', line: 'var(--amber-line)', bg: 'var(--amber-tint)', tagFg: 'var(--amber)' },
    red: { tn: 'red', line: 'var(--red-line)', bg: 'var(--red-tint)', tagFg: 'var(--red)' },
  };
  const tone = (name, extra) => ({ ...TONE[name], ...extra });
  const releaseAt = clockAt(g.lockUntil);
  const tradesLeft = cap != null ? Math.max(0, cap - tradesUsed) : null;

  const tiles = [
    tone(usedPct > 70 ? 'red' : usedPct > 0 ? 'amber' : 'neutral', {
      k: 'Loss budget left', ic: 'limit',
      tag: hasLimits ? `${Math.round(usedPct)}% used` : null,
      v: budgetLeft,
      bar: `${Math.min(100, Math.max(0, usedPct))}%`,
      barBg: usedPct > 70 ? 'var(--red-solid)' : 'var(--amber-solid)',
      fg: usedPct > 70 ? 'var(--red)' : 'var(--ink)',
      note: locked ? 'Frozen at the lockout' : s.lossLimit ? 'At 0 we close the day' : 'No daily loss limit set',
      noteFg: 'var(--ink-3)',
    }),
    tone(atTradeCap ? 'red' : nearCap ? 'amber' : 'neutral', {
      k: 'Trades today', ic: 'trades',
      tag: null,
      v: cap != null ? `${tradesUsed} / ${cap}` : String(tradesUsed),
      fg: atTradeCap ? 'var(--red)' : 'var(--ink)',
      /* One dot per allowed trade: green or red for today's closed trades in
         order, dark for one still open, empty for what is left. */
      pips: cap != null && cap <= 30
        ? Array.from({ length: cap }, (_, i) => (i >= tradesUsed ? false : todayPnl && i < todayPnl.length ? (todayPnl[i] > 0 ? 'var(--mint-solid)' : todayPnl[i] < 0 ? 'var(--red-solid)' : 'var(--ink-faint)') : true))
        : cap != null ? Array.from({ length: 12 }, (_, i) => i < Math.round((tradesUsed / cap) * 12)) : null,
      pipFg: atTradeCap ? 'var(--red-solid)' : 'var(--ink)',
      bar: '0%',
      barBg: 'var(--ink)',
      note: locked
        ? g.readOnly ? `You committed to no entries until ${releaseAt}` : `No entries until ${releaseAt}`
        : cap == null ? 'No cap set' : atTradeCap ? 'At your cap — no more entries today' : nearCap ? 'One trade left before the cap' : `${tradesLeft} left before the cap`,
      noteFg: locked ? (g.readOnly ? 'var(--amber)' : 'var(--red)') : atTradeCap ? 'var(--red)' : nearCap ? 'var(--amber)' : 'var(--ink-3)',
    }),
    tone('neutral', {
      k: 'Toward target', ic: 'target', tn: towardTarget > 0 ? 'mint' : 'neutral',
      tag: null,
      v: s.target ? `${Math.round(towardTarget)}%` : '—',
      bar: `${Math.min(100, Math.max(0, towardTarget))}%`,
      barBg: 'var(--mint-solid)',
      fg: 'var(--ink)',
      note: locked ? 'Paused while locked' : !s.target ? 'No daily target set' : towardTarget >= 100 ? 'Target hit — the day is locked in' : 'Day locks itself when it lands',
      noteFg: 'var(--ink-3)',
    }),
    tone(g.readOnly || rulesOn === 0 ? 'amber' : 'neutral', {
      k: 'Rules armed', ic: 'shield', ...(g.readOnly || rulesOn === 0 ? null : { tn: 'mint' }),
      tag: g.readOnly ? 'alert only' : null,
      v: `${rulesOn} / ${rulesTotal}`,
      bar: `${rulesTotal ? Math.round((rulesOn / rulesTotal) * 100) : 0}%`,
      barBg: g.readOnly ? 'var(--amber-solid)' : 'var(--mint-solid)',
      fg: 'var(--ink)',
      note: g.readOnly ? 'Read-only key — we can alert you, not close' : rulesOn === 0 ? 'No rules are on' : 'Works even with this tab closed',
      noteFg: g.readOnly || rulesOn === 0 ? 'var(--amber)' : 'var(--ink-3)',
    }),
  ];
  /* No key: the three account figures are unknown, not zero. Rules armed stays —
     it is configuration, read from the rules themselves, and still true. */
  /* Locked: the day is over and nothing here can still go wrong, so the tiles
     stop shouting. The figures stay; the alarm colours go. */
  if (locked) {
    for (const t of tiles) {
      if (t.noteFg === 'var(--amber)') continue; // a read-only key is still a real warning
      Object.assign(t, TONE.neutral, { tn: 'neutral', fg: 'var(--ink)', noteFg: 'var(--ink-3)', barBg: 'var(--ink-faint)', pipFg: 'var(--ink-2)' });
    }
  }
  /* A tile for a rule that is not set was a dash over an empty bar: two of
     the four on an account with no loss limit and no target. Once the figures
     are in, only tiles that have something to say are shown (27 Dec 2026). */
  const dayTile = locked && !noLiveKey
    ? [tone('neutral', {
      k: 'Day closed at', ic: 'wallet', tn: pnlSign < 0 ? 'red' : pnlSign > 0 ? 'mint' : 'neutral', tag: null,
      v: waiting ? <SkeletonValue w="4ch" label="Loading today's P&L" /> : <>{pnlMain}{pnlDec != null && <span style={sx('font-size:.6em;opacity:.6')}>.{pnlDec}</span>}</>,
      fg, bar: null, note: 'Final until the day resets', noteFg: 'var(--ink-3)',
    })]
    : [];
  const shownTiles = noLiveKey || waiting ? [...dayTile, ...tiles] : [...dayTile, ...tiles].filter((t) => !(t.k === 'Loss budget left' && !s.lossLimit) && !(t.k === 'Toward target' && !s.target));
  if (noLiveKey) {
    for (const t of tiles.slice(0, 3)) {
      Object.assign(t, TONE.neutral, { tn: 'neutral', v: '—', tag: null, bar: '0%', pips: null, fg: 'var(--ink-3)', note: 'No key connected', noteFg: 'var(--ink-3)' });
    }
    tiles[3].note = 'Rules are set, but no key is connected to act on them';
  } else if (waiting) {
    /* Not loaded is not zero: skeletons until the first live row lands. */
    for (const t of tiles.slice(0, 3)) {
      Object.assign(t, TONE.neutral, { tn: 'neutral', v: <SkeletonValue w="3.4ch" label={`Loading ${t.k.toLowerCase()}`} />, tag: null, bar: '0%', pips: null, fg: 'var(--ink-3)', note: 'Reading\u2026', noteFg: 'var(--ink-3)' });
    }
  }


  const cardLine = locked ? 'var(--red-line)' : band === 'danger' ? 'var(--red-line)' : band === 'caution' ? 'var(--amber-line)' : 'var(--line)';
  /* A lockout is the guard doing its job. It was a plain white card, and on
     the page people record and share it read as dull (owner, 27 Dec 2026):
     it now carries the same wash the trading state has, in red. */
  const cardWash = locked
    ? 'radial-gradient(90% 150% at 0% 0%, var(--red-tint), transparent 60%), radial-gradient(60% 120% at 100% 30%, var(--red-tint), transparent 70%)'
    : band === 'danger'
    ? 'radial-gradient(90% 140% at 0% 0%, var(--red-tint), transparent 62%)'
    : band === 'caution'
      ? 'radial-gradient(80% 130% at 0% 0%, var(--amber-tint), transparent 58%)'
      : `radial-gradient(80% 130% at 0% 0%, var(--${pnlSign < 0 ? 'red' : 'mint'}-tint), transparent 58%)`;

  const strip = locked
    ? { label: 'Locked out', meta: g.readOnly ? 'Lockout is a commitment — this key cannot block orders' : 'New trades are closed as soon as they open', right: '', tone: 'var(--red)', bg: 'var(--surface-2)' }
    : noLiveKey
      ? { label: 'Not watching', meta: 'No key connected — nothing on this account is being watched', right: '', tone: 'var(--ink-3)', bg: 'var(--surface-2)', sweep: SWEEP.calm }
    : waiting
      ? { label: 'Connecting', meta: 'Reading the latest from this account', right: '', tone: 'var(--ink-3)', bg: 'var(--surface-2)', sweep: SWEEP.calm }
    : stale
      ? feed.status === FEED.RECONNECTING
        ? { label: 'Reconnecting', meta: 'The live feed has gone quiet. The figures below are the last we received.', right: `updated ${agoLabel(feed.ageMs)}`, tone: 'var(--amber)', bg: 'var(--amber-tint)', sweep: SWEEP.calm }
        : { label: 'Delayed', meta: 'No update for a few seconds while a position is open — the figures below may be behind.', right: `updated ${agoLabel(feed.ageMs)}`, tone: 'var(--amber)', bg: 'var(--amber-tint)', sweep: SWEEP.calm }
    : !enforcing
      ? g.readOnly
        ? { label: 'Watching', meta: 'Alerts only — this key cannot close positions', right: 'updates as fills land', tone: 'var(--amber)', bg: 'var(--surface-2)', sweep: SWEEP.calm }
        : { label: 'Not on', meta: 'Switch on a rule to start', right: 'updates as fills land', tone: 'var(--amber)', bg: 'var(--surface-2)', sweep: SWEEP.calm }
      : band === 'danger'
        ? { label: 'Near the limit', meta: atTradeCap ? 'Trade cap reached — the next entry is blocked' : `${Math.round(usedPct)}% of today's loss budget used — the guard is close to closing the day`, right: 'one bad fill from a close', tone: 'var(--red)', bg: 'var(--red-tint)', sweep: SWEEP.danger }
        : band === 'caution'
          ? { label: 'Getting close', meta: nearCap ? 'One trade left before your cap' : `${Math.round(usedPct)}% of today's loss budget used`, right: 'slow down here', tone: 'var(--amber)', bg: 'var(--amber-tint)', sweep: SWEEP.caution }
          : { label: 'Guard live', meta: `${rulesOn} rules armed · positions closed from our servers`, right: feed?.status === FEED.LIVE && feed.ageMs != null ? `updated ${agoLabel(feed.ageMs)}` : 'updates as fills land', tone: 'var(--mint)', bg: 'var(--surface-2)', sweep: SWEEP.calm };


  if (!accountsLoading && !selectedAccount) {
    return (
      <div>
        <div style={sx('margin-bottom:18px')}>
          <h1 style={sx("margin:0;font:600 29px/1.08 'Space Grotesk',sans-serif;letter-spacing:-.035em")}>Live guard</h1>
        </div>
        <section style={sx('border:1px solid var(--line);border-radius:18px;background:var(--surface);box-shadow:var(--shadow-card);padding:21px')}>
          <p style={sx('margin:0 0 14px;font-size:13.5px;line-height:1.55;color:var(--ink-2)')}>Add a trading account and this page becomes the live view of your session.</p>
          <button type="button" onClick={() => navigate('/dashboard/account/trading')} style={sx('padding:10px 14px;border:1px solid var(--ink);border-radius:9px;background:var(--ink);color:var(--surface);font-size:12.5px;font-weight:700')}>Add an account</button>
        </section>
      </div>
    );
  }

  return (
    <div>
      <div style={sx('margin-bottom:18px;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap')}>
        <div style={sx('min-width:0;flex:1 1 200px')}>
          <h1 style={sx("margin:0;font:600 29px/1.08 'Space Grotesk',sans-serif;letter-spacing:-.035em")}>Live guard</h1>
        </div>
        {/* What the guard did, and how the rules work — in a drawer on demand. */}
        <ActivityButton counts={activity.counts} onClick={() => setActivityOpen(true)} />
      </div>
      <ActivityDrawer
        open={activityOpen}
        onClose={() => setActivityOpen(false)}
        items={activity.items}
        counts={activity.counts}
        dayStart={activity.dayStart}
        rules={g.rules}
        currency={cur}
        equity={live?.currentEquity ?? null}
        keyLive={g.keyLive}
      />

      {/* ── Session card (build spec §4–§9) ──────────────────────────────
          Colour and motion both mean distance to the limit. The sweep gets
          faster as risk rises; the danger edge breathes. Numbers never
          animate. An account that cannot act — read-only key, or no rules
          on — never gets a risk band painted on it. */}
      <section className="live-card" style={sx('position:relative;margin-bottom:18px;overflow:hidden;border-radius:22px;background:var(--surface);box-shadow:var(--shadow-lift);transition:border-color .4s ease', { border: `1px solid ${cardLine}` })}>
        <div style={sx('position:absolute;inset:0;transition:background .6s ease', { background: cardWash })} />
        <div style={sx('position:absolute;inset:0;background-image:linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px);background-size:38px 38px;mask-image:radial-gradient(90% 120% at 20% 0%,#000,transparent 70%);-webkit-mask-image:radial-gradient(90% 120% at 20% 0%,#000,transparent 70%);pointer-events:none')} />
        {band === 'danger' && !locked && (
          <div aria-hidden style={sx('position:absolute;inset:0;border-radius:22px;pointer-events:none;z-index:2;box-shadow:inset 0 0 0 1.5px var(--red-solid),inset 0 0 40px -12px var(--red-solid);animation:tgxBreathe 1.8s ease-in-out infinite')} />
        )}

        {/* Status strip */}
        <div style={sx('position:relative;overflow:hidden;display:flex;align-items:center;gap:11px;flex-wrap:wrap;padding:13px 28px', { borderBottom: `1px solid ${cardLine}`, background: strip.bg })}>
          {locked ? (
            null
          ) : (
            <div aria-hidden style={sx('position:absolute;top:0;bottom:0;left:0;width:26%;pointer-events:none', { background: `linear-gradient(90deg, transparent, ${strip.tone}22, transparent)`, animation: `tgxSweep ${strip.sweep} linear infinite` })} />
          )}
          <span aria-hidden style={sx('position:relative;flex:none;width:8px;height:8px;border-radius:50%;animation:tgxHalo 1.8s ease-out infinite', { background: strip.tone, '--halo-c': strip.tone })} />
          <span style={sx("position:relative;font:700 11px/1 Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase", { color: strip.tone })}>{strip.label}</span>
          <span style={sx('position:relative;font-size:12.5px;color:var(--ink-2)')}>{strip.meta}</span>
          <span style={sx('flex:1')} />
          {strip.right && <span style={sx('position:relative;font-size:12px;font-weight:600;color:var(--ink-3)')}>{strip.right}</span>}
        </div>

        <div className="lg-body" style={sx('position:relative;padding:26px 28px 30px')}>
          {locked ? (
            /* ── Body: locked (§7) ── */
            <div style={sx('display:flex;gap:30px;align-items:center')}>
              <div style={sx('flex:1;min-width:0')}>
                <div style={sx("font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-faint)")}>Trading resumes in</div>
                {/* "6d 12h 48m", not 156:48:17: a week-long lock in hours ran off
                    a phone screen, and nobody thinks in 156 hours. */}
                <div className="lg-clock" style={sx("margin-top:12px;font:700 60px/1 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums;letter-spacing:-.04em;color:var(--red);white-space:nowrap")}><BigClock ms={g.lockRemainingMs} /></div>
                <div style={sx('margin-top:12px;font-size:13px;line-height:1.55;color:var(--ink-2)')}>
                  Releases at <strong style={sx('color:var(--ink);font-weight:700')}>{clockAt(g.lockUntil)} {dayAt(g.lockUntil)}</strong> · {/* An unknown reason is not guessed at: "a rule started this" showed on
                      an account with no rules on. */}
                  {manual ? 'You started this lock' : lockInfo ? `Locked by ${lockInfo.name}` : 'Locked'}
                </div>
                {/* Locked → Released: a thick bar with a lit marker where the
                    lock stands now. */}
                <div style={sx('position:relative;margin-top:22px;height:12px;border-radius:999px;background:var(--surface-3);box-shadow:inset 0 1px 2px rgba(15,23,42,.08)')}>
                  <div style={sx('height:100%;border-radius:999px;transition:width .6s ease;background:linear-gradient(90deg, color-mix(in srgb, var(--red-solid) 55%, #fff), var(--red-solid));box-shadow:0 4px 14px -4px var(--red-solid)', { width: servedPct })} />
                  <span aria-hidden className="lg-knob" style={sx('position:absolute;top:50%;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;background:var(--surface);border:5px solid var(--red-solid);box-shadow:0 2px 8px rgba(15,23,42,.18);animation:tgxHalo 1.8s ease-out infinite;transition:left .6s ease', { left: servedPct, '--halo-c': 'var(--red-solid)' })} />
                </div>
                <div style={sx("display:flex;justify-content:space-between;gap:12px;margin-top:11px;font:700 11px/1 Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-faint)")}>
                  <span>Locked</span><span style={sx('color:var(--red)')}>{formatRemaining(g.lockRemainingMs)} left</span><span>Released</span>
                </div>
                {/* What the lock means, as three chips. */}
                <div className="lg-chips" style={sx('display:flex;flex-wrap:wrap;gap:8px;margin-top:20px')}>
                  {(g.readOnly
                    ? [['alert', 'amber', 'New trades not blocked: read-only key']]
                    : [['cross', 'red', 'New trades closed on open']]
                  ).concat([
                    ['lock', 'red', 'Rules and key frozen'],
                    ['check', 'mint', 'Journal still open'],
                  ]).map(([icon, tn, label]) => (
                    <span key={label} className="lg-chip" style={sx('display:inline-flex;align-items:center;gap:7px;padding:6px 12px 6px 7px;border-radius:999px;font-size:12.5px;font-weight:600;color:var(--ink-2)')}>
                      <span aria-hidden style={sx('flex:none;width:20px;height:20px;border-radius:50%;display:grid;place-items:center', { background: `var(--${tn}-tint)`, color: `var(--${tn})` })}><OvIcon name={icon} size={11} stroke={2.8} /></span>
                      {label}
                    </span>
                  ))}
                </div>
              </div>
              <Emblem icon="lock" tone="red" size={184} />
            </div>
          ) : (
            /* ── Body: running (§6) ── */
            <div style={sx('display:flex;align-items:center;justify-content:space-between;gap:26px;flex-wrap:wrap')}>
              <div style={sx('flex:1;min-width:min(280px,100%)')}>
                <div style={sx("font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-faint)")}>Today · session P&amp;L</div>
                <div style={sx("margin-top:12px;font:700 62px/1 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums;letter-spacing:-.05em", { color: fg, textShadow: `0 0 48px ${glow}` })}>{waiting ? <SkeletonValue w="4.5ch" label="Loading today's P&L" /> : <>{pnlMain}{pnlDec != null && <span style={sx('font-size:.52em;letter-spacing:-.02em;opacity:.55')}>.{pnlDec}</span>}</>}</div>
                <div style={sx('margin-top:12px;font-size:13px;line-height:1.55;color:var(--ink-2);max-width:52ch;text-wrap:pretty')}>{summary}</div>
              </div>

              {/* §6.2 slot. The spec's sparkline needs an intraday equity
                  series; the reference fakes it with two hardcoded zigzags
                  picked by pnlSign. Nothing persists a real one, so the whole
                  slot — chart AND its time axis — renders only once a series
                  exists. It used to hold a dashed box reading "appears here
                  once the session has points to plot" above a hardcoded
                  09:15–now axis: the session already HAS points by the time
                  anyone reads that, 09:15 is the NSE equity open and means
                  nothing on a 24/7 crypto account, and an axis under an empty
                  box is furniture for a chart that cannot arrive. Better to
                  show nothing and let the P&L take the width. */}
              {/* How much of today's limit is left, as a gauge: the same ring
                  as Overview. Only from a live reading with a limit behind it. */}
              {gauge && <Ring pct={gauge.pct} tone={gauge.tone} label={gauge.label} />}
              {equitySeries && (
                <div style={sx('flex:1;min-width:min(260px,100%);max-width:420px;position:relative')}>
                  <svg viewBox="0 0 320 96" preserveAspectRatio="none" style={sx('width:100%;height:96px;display:block')}>
                    <path d={equitySeries.fill} fill={fg} opacity=".10" />
                    <path d={equitySeries.line} fill="none" stroke={fg} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ filter: `drop-shadow(0 0 7px ${glow})`, strokeDasharray: 440, animation: 'tgxDraw 1.4s cubic-bezier(.4,0,.2,1) both' }} />
                  </svg>
                  {pnlSign !== 0 && (
                    <span aria-hidden style={sx('position:absolute;width:10px;height:10px;border-radius:50%;right:-5px;animation:tgxHalo 1.6s ease-out infinite', { top: `calc(${equitySeries.endTop} - 5px)`, background: fg, boxShadow: '0 0 0 3px var(--surface)', '--halo-c': fg })} />
                  )}
                  {/* Whatever builds the series owns these labels — the axis
                      must describe the points actually plotted. */}
                  <div style={sx("display:flex;justify-content:space-between;font:700 11px/1 Manrope,sans-serif;letter-spacing:.08em;color:var(--ink-faint);margin-top:6px")}>
                    <span>{equitySeries.startLabel}</span><span>{equitySeries.resolutionLabel}</span><span>now</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── Tiles (§8) ── */}
          {/* 196px meant one tile per row on a phone, so the four numbers a
              trader checks mid-session — budget left, trades used, progress to
              target, rules armed — ran past a screen and a half, and the
              session P&L bar below them was never visible at the same time.
              They are a dashboard, not a list: two across reads in one glance.
              150px fits two from 312px up. */}
          <div className="lg-tiles" style={sx('display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:12px;margin-top:26px')}>
            {shownTiles.map((tile) => (
              <div key={tile.k} className="lg-tile" data-tone={tile.tn ?? 'neutral'} style={sx('padding:15px 16px 14px;border-radius:18px', { '--lg-line': tile.line })}>
                <div style={sx('display:flex;align-items:center;gap:9px;min-width:0')}>
                  <span className="lg-tile__ic" style={sx('display:inline-flex;flex:none')}><IconDot name={tile.ic} tone={tile.tn} size={30} /></span>
                  <span className="ovx-tile-label" style={sx('flex:1;min-width:0;font-size:12.5px;font-weight:600;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis')}>{tile.k}</span>
                </div>
                <div style={sx('display:flex;align-items:baseline;justify-content:space-between;gap:8px')}>
                  <div className="lg-tile__v" style={sx("margin-top:13px;font:700 27px/1 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums;letter-spacing:-.03em", { color: tile.fg })}>{tile.v}</div>
                  {tile.tag && <span style={sx("flex:none;font:700 11px/1 Manrope,sans-serif", { color: tile.tagFg })}>{tile.tag}</span>}
                </div>
                {tile.pips ? (
                  <div style={sx('display:flex;gap:3px;margin-top:11px')}>
                    {tile.pips.map((on, i) => <span key={i} style={sx('flex:0 1 12px;min-width:3px;height:5px;border-radius:999px', { background: typeof on === 'string' ? on : on ? tile.pipFg : 'var(--surface-3)' })} />)}
                  </div>
                ) : tile.bar == null ? null : (
                  <div style={sx('margin-top:11px;height:5px;border-radius:999px;background:var(--surface-3);overflow:hidden')}>
                    <div style={sx('height:100%;border-radius:999px;transition:width .5s ease', { width: tile.bar, background: tile.barBg })} />
                  </div>
                )}
                <div className="lg-tile__note" style={sx('margin-top:9px;font-size:11.5px;line-height:1.4', { color: tile.noteFg })}>{tile.note}</div>
              </div>
            ))}
          </div>

          {/* ── Loss-to-target gauge (§9). Hidden when locked — it describes
                a session in progress. ── */}
          {!locked && !hasLimits && (
            <div style={sx('display:flex;align-items:center;gap:11px;flex-wrap:wrap;margin-top:24px;padding:14px 16px;border:1px dashed var(--line-strong);border-radius:13px;background:var(--surface-2)')}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--ink-faint)" strokeWidth="1.8" strokeLinecap="round" style={{ flex: 'none' }}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>
              {/*
                * POINT AT WHAT IS ACTUALLY MISSING.
                *
                * This offered exactly two destinations — rules, or the
                * accounts page — and chose between them on `setupDone` alone.
                * So a user whose only outstanding step was BILLING pressed
                * "Finish setup" and landed on their list of accounts, which
                * was already complete. The guard context has worked out the
                * first unmet gap and where it is fixed; this just has to ask.
                */}
              <span style={sx('flex:1;min-width:min(220px,100%);font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>
                No limits yet. Every threshold is a percentage of your account balance, so the loss and target scale appears once setup is finished.
                {g.gap?.short ? ` Outstanding: ${g.gap.short}.` : ''}
              </span>
              <button
                type="button"
                onClick={() => navigate(g.gap?.to ?? (g.setupDone ? '/dashboard/rules' : '/dashboard/setup'))}
                style={sx('flex:none;padding:8px 13px;border:1px solid var(--line-strong);border-radius:9px;background:var(--surface);color:var(--ink);font-size:12px;font-weight:700')}
              >
                {g.gap?.cta ?? (g.setupDone ? 'Choose rules' : 'Finish setup')}
              </button>
            </div>
          )}
          {!locked && hasLimits && (
            <div style={sx('margin-top:28px')}>
              <div style={sx('position:relative;height:14px;border-radius:999px;background:var(--surface-3);box-shadow:inset 0 1px 3px rgba(0,0,0,.4);overflow:hidden')}>
                <div style={sx('position:absolute;top:0;bottom:0;left:0;width:50%;background:var(--red-tint)')} />
                <div style={sx('position:absolute;top:0;bottom:0;right:0;width:50%;background:var(--mint-tint)')} />
                <div style={sx('position:absolute;top:0;bottom:0;left:50%;width:1px;background:var(--line-strong)')} />
                <div style={sx('position:absolute;top:0;bottom:0;border-radius:999px', { background: fillBg, left: fillLeft, width: fillWidth, boxShadow: `0 0 18px -2px ${fillBg}` })} />
              </div>
              <div style={sx('position:relative;height:20px')}>
                <span aria-hidden style={sx('position:absolute;width:12px;height:12px;border-radius:50%;top:-2px;transform:translateX(-50%);animation:tgxHalo 2s ease-out infinite;transition:left .6s cubic-bezier(.4,0,.2,1)', { left: markerLeft, '--halo-c': fg })} />
                <div style={sx('position:absolute;top:-7px;transform:translateX(-50%);width:3px;height:22px;border-radius:2px;transition:left .6s cubic-bezier(.4,0,.2,1)', { left: markerLeft, background: fg, boxShadow: `0 0 0 3px var(--surface),0 0 16px ${glow}` })} />
              </div>
              {/* "Breakeven" names the divider pinned at left:50% above, so it
                  is positioned the same way rather than being the middle child
                  of a space-between row — as the middle child its position was
                  set by how wide the two end labels happened to be, which put
                  it ~1.7% off the line it names, and further off in the
                  read-only variant where the copy on each side changes length.
                  The end labels are capped short of centre so they can never
                  run into it. */}
              <div style={sx('position:relative;display:flex;justify-content:space-between;gap:14px;font-size:11.5px;color:var(--ink-3)')}>
                <span style={sx('max-width:calc(50% - 58px)')}><strong style={sx('color:var(--red);font-weight:700;font-variant-numeric:tabular-nums')}>{lossLimit}</strong> <span className="lg-track__more">{g.readOnly ? 'loss limit — we alert you, we cannot close' : 'loss limit — guard closes everything'}</span><span className="lg-track__short">loss limit</span></span>
                <span style={sx("position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);white-space:nowrap;font:700 11px/1 Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-faint)")}>Breakeven</span>
                <span style={sx('max-width:calc(50% - 58px);text-align:right')}><strong style={sx('color:var(--mint);font-weight:700;font-variant-numeric:tabular-nums')}>{target}</strong> <span className="lg-track__more">{g.readOnly ? 'target — we alert you, nothing locks' : 'target — day locks, gains kept'}</span><span className="lg-track__short">target</span></span>
              </div>
            </div>
          )}
        </div>
      </section>


      {/* ── Cooldown — rule-triggered ─────────────────────────────────── */}
      {cdActive && (
        <section style={sx('margin-bottom:18px;padding:18px 20px;border:1px solid var(--amber-line);border-radius:16px;background:var(--amber-tint);box-shadow:var(--shadow-card)')}>
          <div style={sx('display:flex;align-items:center;gap:8px')}>
            <span style={sx('width:7px;height:7px;border-radius:50%;background:var(--amber-solid);animation:tgxPulse 2s ease-in-out infinite')} />
            <span style={sx('font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--amber);font-weight:700')}>Cooldown running — a rule stopped you, not you</span>
          </div>
          <div style={sx('display:flex;align-items:baseline;gap:12px;margin-top:11px;flex-wrap:wrap')}>
            <span style={sx("font:700 38px/1 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums;letter-spacing:-.035em;color:var(--ink)")}>{formatRemaining(g.lockRemainingMs)}</span>
            <span style={sx('font-size:12.5px;color:var(--ink-2)')}>until you can open again</span>
          </div>
          <div style={sx('margin-top:13px;height:5px;border-radius:999px;background:var(--surface-3);overflow:hidden')}><div style={sx('height:100%;border-radius:999px;background:var(--amber-solid)', { width: cdPct })} /></div>
          <div style={sx('display:flex;justify-content:space-between;gap:12px;margin-top:9px;font-size:11.5px;color:var(--ink-3);flex-wrap:wrap')}>
            <span>Triggered by your Close-after-N-losses rule</span>
            <span style={sx('text-align:right;white-space:nowrap')}>New orders allowed from <strong style={sx('color:var(--ink);font-weight:700;font-variant-numeric:tabular-nums')}>{clockAt(g.lockUntil)}</strong></span>
          </div>
          <p style={sx('margin:12px 0 0;padding-top:12px;border-top:1px solid var(--amber-line);font-size:12.5px;line-height:1.55;color:var(--ink-2);max-width:92ch')}>Open positions were closed when the lock started, and anything you open before it ends is closed straight away and does not count as a trade. A losing streak is where revenge trading starts. The clock runs down on its own; there is nothing to cancel.</p>
        </section>
      )}

      {/* ── Commitment controls ───────────────────────────────────────── */}
      <section style={sx('margin-bottom:18px;border:1px solid var(--line);border-radius:22px;background:var(--surface);box-shadow:var(--shadow-card);overflow:hidden')}>
        {/* Title and chevron on one line, description beneath.
            One wrapping flex row put the chevron next to the description at
            phone width, where it read as a control belonging to that sentence
            rather than to the section. */}
        <div style={sx('padding:16px 20px;border-bottom:1px solid var(--line)')}>
          <div style={sx('display:flex;align-items:center;gap:11px')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--ink)" strokeWidth="1.8" strokeLinecap="round" style={{ flex: 'none' }}><path d="M12 3v7" /><path d="M6.4 6.8a8 8 0 1011.2 0" /></svg>
            <h3 style={sx("flex:1;min-width:0;margin:0;font:600 16px/1.2 'Space Grotesk',sans-serif")}>Commitment controls</h3>
            {/* A chevron, not a labelled pill. "Show" in a bordered button read
                as the section's primary action, which it is not — the actions
                are inside it. Same control as the one on Accounts, so a
                collapsed section looks the same wherever you meet one. */}
            <button
              type="button"
              onClick={() => setControlsOpen(!showControls)}
              aria-expanded={showControls}
              aria-label={showControls ? 'Hide commitment controls' : 'Show commitment controls'}
              style={sx('flex:none;display:grid;place-items:center;width:32px;height:32px;border:1px solid var(--line);border-radius:10px;background:var(--surface);color:var(--ink-3);cursor:pointer;transition:transform .18s ease', { transform: showControls ? 'rotate(180deg)' : 'none' })}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
            </button>
          </div>
          <p style={sx('margin:8px 0 0;font-size:11.5px;line-height:1.5;color:var(--ink-3)')}>{armed && !manual ? `${lockInfo ? 'A rule locked this account' : 'This account is locked'} — the details are below. These two controls are the ones you throw yourself.` : 'Separate from your rules. Both are switches you throw while calm, and neither has an undo.'}</p>
        </div>
        {showControls && (
        <div className="tgx-cells" style={sx('display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr))')}>

          <div style={sx('padding:19px 20px;display:flex;flex-direction:column')}>
            <div style={sx('display:flex;align-items:center;gap:9px;margin-bottom:5px')}>
              <span style={sx('width:26px;height:26px;border-radius:8px;display:grid;place-items:center;background:var(--red-tint);color:var(--red)')}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><path d="M12 4v7" /><path d="M6.8 7.4a7.4 7.4 0 1010.4 0" /></svg>
              </span>
              {/* A rule-armed lockout renders in this panel too. Calling it
                  "Manual killswitch" while it is showing a lock the engine
                  armed is how a user ends up asking why THEY set 7 hours. */}
              <h4 style={sx("margin:0;font:600 14.5px/1.2 'Space Grotesk',sans-serif")}>{armed && !manual ? (lockInfo ? 'Locked by a rule' : 'Locked') : 'Manual killswitch'}</h4>
            </div>
            {!armed && !pendingLock && (
              <p style={sx('margin:0 0 13px;font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>Lock yourself out of this account for a window you choose. <strong style={sx('color:var(--ink);font-weight:700')}>You can&rsquo;t call it off yourself</strong> — there is no off button, only the clock. Support can lift it if something real happens.</p>
            )}

            {noEnforce && (
              <div style={sx('padding:13px 14px;border:1px solid var(--amber-line);border-radius:11px;background:var(--amber-tint)')}>
                <div style={sx('font-size:12.5px;font-weight:700;color:var(--amber)')}>Nothing could enforce a lockout yet</div>
                <p style={sx('margin:5px 0 10px;font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>{noEnforceBody} A lockout you can walk around is not a commitment, so we would rather not offer it here.</p>
                <button type="button" onClick={() => navigate(noEnforceTo)} style={sx('padding:7px 11px;border:1px solid var(--line-strong);border-radius:8px;background:var(--surface);color:var(--ink);font-size:12px;font-weight:700')}>{noEnforceCta}</button>
              </div>
            )}

            {pendingLock && <PendingLockPanel pending={pendingLock} />}

            {openChoice && (
              <div style={sx('margin-top:auto')}>
                <OpenTradeLockChoice symbols={openSymbols} hours={hours} setHours={setHours} busy={busy} onArm={arm} />
              </div>
            )}

            {armable && (
              <div style={sx('margin-top:auto')}>
                <div style={sx('display:flex;align-items:center;min-height:15px;margin-bottom:11px')}>
                  <span style={sx("font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-faint)")}>Lock duration</span>
                </div>
                <div style={sx('margin-bottom:14px')}>
                  <LockDurationPicker hours={hours} setHours={setHours} disabled={stage === 1} />
                </div>
                {stage === 0 && <button type="button" className="ks-arm" onClick={() => setStage(1)} style={sx('width:100%;padding:11px;border:1px solid var(--red-line);border-radius:10px;background:var(--red-tint);color:var(--red);font-size:13px;font-weight:700')}>Arm the lockout</button>}
                {stage === 1 && (
                  <div style={sx('padding:13px 14px;border:1px solid var(--red-line);border-radius:11px;background:var(--red-tint)')}>
                    <div style={sx('font-size:12.5px;font-weight:700;color:var(--red)')}>Read this before you confirm</div>
                    <p style={sx('margin:5px 0 11px;font-size:12.5px;line-height:1.5;color:var(--ink-2)')}>You will not be able to trade this account for {durationLong(hours)}, until {formatResumes(lockEndsAt(hours))}. There is no cancel. Orders placed anywhere in the meantime get closed on sight.</p>
                    <div style={sx('display:flex;gap:8px')}>
                      <button type="button" disabled={busy} onClick={() => arm()} style={sx('flex:1;padding:10px;border:1px solid var(--red-solid);border-radius:9px;background:var(--red-solid);color:#fff;font-size:12.5px;font-weight:700')}>{busy ? 'Arming…' : `Lock me out for ${durationLong(hours)}`}</button>
                      <button type="button" disabled={busy} onClick={() => setStage(0)} style={sx('padding:10px 13px;border:1px solid var(--line-strong);border-radius:9px;background:var(--surface);color:var(--ink-2);font-size:12.5px;font-weight:600')}>Back</button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {armed && lockInfo && (
              <p style={sx('margin:0 0 13px;font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>{lockInfo.why}</p>
            )}

            {armed && (
              <div style={sx('padding:16px 17px;border:1px solid var(--red-line);border-radius:12px;background:var(--red-tint)')}>
                <div style={sx('display:flex;align-items:center;gap:8px')}>
                  <span style={sx('width:7px;height:7px;border-radius:50%;background:var(--red-solid);animation:tgxPulse 2s ease-in-out infinite')} />
                  <span style={sx('font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--red);font-weight:700')}>{manual ? 'Manual lockout' : lockInfo ? lockInfo.name : 'Lockout'}</span>
                </div>
                {/* No second clock here. The countdown is the big one at the top of
                    this page; this card says what holds the lock and until when. */}
                <div style={sx("margin-top:10px;font:600 17px/1.3 'Space Grotesk',sans-serif;letter-spacing:-.015em;color:var(--ink)")}>
                  Until {dayAt(g.lockUntil)} at <span style={sx('font-variant-numeric:tabular-nums')}>{clockAt(g.lockUntil)}</span>
                </div>
                <div style={sx('margin-top:5px;font-size:12.5px;line-height:1.5;color:var(--ink-2)')}>
                  {manual ? 'You started this lock. It cannot be ended early.' : lockInfo?.daily ? 'It lifts at your daily reset. There is no early exit.' : 'There is no early exit.'}
                </div>
                {!lockInfo && <p style={sx('margin:11px 0 0;padding-top:11px;border-top:1px solid var(--red-line);font-size:12.5px;line-height:1.5;color:var(--ink-2)')}>{armedBody}</p>}
              </div>
            )}
          </div>

          <div style={sx('padding:19px 20px;display:flex;flex-direction:column')}>
            <div style={sx('display:flex;align-items:center;gap:9px;margin-bottom:5px')}>
              <span style={sx('width:26px;height:26px;border-radius:8px;display:grid;place-items:center;background:var(--mint-tint);color:var(--mint)')}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><path d="M6 11V8.4a6 6 0 1112 0V11" /><path d="M5 11h14v9H5z" /></svg>
              </span>
              <h4 style={sx("margin:0;font:600 14.5px/1.2 'Space Grotesk',sans-serif")}>Rule lock</h4>
            </div>
            <p style={sx('margin:0 0 13px;font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>Freezes your rules so they can&rsquo;t be edited, loosened or tightened, until it ends.</p>

            {rlLocked && (
              <div style={sx('padding:16px 17px;border:1px solid var(--mint-line);border-radius:12px;background:var(--mint-tint)')}>
                {/* Same build as the lock box beside it: label row with a dot,
                    one headline size, one body size. They sat side by side
                    with different type (17px against 22px). */}
                <div style={sx('display:flex;align-items:center;gap:8px')}>
                  <span style={sx('width:7px;height:7px;border-radius:50%;background:var(--mint-solid)')} />
                  <span style={sx('font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--mint);font-weight:700')}>Rules frozen</span>
                </div>
                {/* A day lock ends with the day, and the page's one countdown is
                    already at the top: here it is a time, not a third clock. */}
                <div style={sx("margin-top:10px;font:600 17px/1.3 'Space Grotesk',sans-serif;letter-spacing:-.015em;color:var(--ink);font-variant-numeric:tabular-nums")}>{rl?.mode === 'day' && rl?.lockedUntil ? `Until ${dayAt(rl.lockedUntil)} at ${clockAt(rl.lockedUntil)}` : rl?.lockedUntil ? formatRemaining(new Date(rl.lockedUntil).getTime() - now) : `${rl?.days} days`}</div>
                <p style={sx('margin:5px 0 0;font-size:12.5px;line-height:1.5;color:var(--ink-2)')}>{rl?.mode === 'day' ? 'It lifts at your daily reset.' : `Armed for ${rl?.days} days.`} Only <a href="mailto:support@tradeguardx.com">support</a> can end it early.</p>
              </div>
            )}

            {!rlLocked && noEnforce && (
              <div style={sx('padding:13px 14px;border:1px solid var(--line);border-radius:11px;background:var(--surface-2)')}>
                <div style={sx('font-size:12.5px;font-weight:700')}>No rules to lock yet</div>
                <p style={sx('margin:5px 0 0;font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>A freeze window only means something once rules are switched on and something can enforce them. Finish setup and this becomes your commitment.</p>
              </div>
            )}

            {!rlLocked && !noEnforce && (
              <div style={sx('margin-top:auto')}>
                {rlSettling && (
                  <div style={sx('display:flex;align-items:center;gap:12px;padding:11px 13px;margin-bottom:12px;border:1px solid var(--amber-line);border-radius:10px;background:var(--amber-tint)')}>
                    <span style={sx("flex:none;font:700 20px/1 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums;letter-spacing:-.02em;color:var(--amber)")}>{formatRemaining(Date.parse(rl.locksAt) - now)}</span>
                    <span style={sx('font-size:12px;line-height:1.5;color:var(--ink-2)')}><strong style={sx('color:var(--amber);font-weight:700')}>Setup window running.</strong> You can still change the length now; when it closes your active rules freeze for {rl.days} days.</span>
                  </div>
                )}
                <div style={sx('display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:15px;margin-bottom:10px')}>
                  <span style={sx("font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-faint)")}>Choose your commitment</span>
                  <button type="button" onClick={() => setRlHelp((v) => !v)} aria-expanded={rlHelp} aria-controls="rl-help" style={sx('display:inline-flex;align-items:center;gap:6px;padding:0;border:0;background:none;font-size:11.5px;font-weight:600;color:var(--ink-3)')}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" /><circle cx="12" cy="12" r="2.6" /></svg>
                    {rlHelp ? 'Hide' : 'What each option means'}
                  </button>
                </div>
                <div style={sx('display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:4px')} aria-hidden>
                  {[0, 3, 7, 30].map((d) => <span key={d} style={sx("text-align:center;font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-faint);min-height:9px")}>{d === 7 ? 'Default' : ''}</span>)}
                </div>
                <div style={sx('display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:12px')} role="radiogroup" aria-label="Rule lock window">
                  {[0, 3, 7, 30].map((d) => <button key={d} type="button" role="radio" aria-checked={rlPick === d} onClick={() => setPick(d)} style={sx(rlPick === d ? DAY_ON : DAY_OFF)}>{d === 0 ? 'Off' : `${d}d`}</button>)}
                </div>
                {rlHelp && (
                  <div id="rl-help" style={sx('display:grid;gap:7px;margin-bottom:13px;padding:11px 12px;border:1px solid var(--line);border-radius:9px;background:var(--surface-2);animation:tgxDrawer .16s ease-out')}>
                    {[['Off', 'Editable until your first trade of the day. After that they hold until the daily reset.'], ['3 days', 'Active rules lock for three days.'], ['7 days', 'Active rules lock for a week. This is the default.'], ['30 days', 'Active rules lock for a month.']].map(([k, v]) => (
                      <div key={k} style={sx('display:flex;gap:9px;font-size:12px;line-height:1.5;color:var(--ink-3)')}><span style={sx('flex:none;width:48px;font-weight:700;color:var(--ink-2)')}>{k}</span><span>{v}</span></div>
                    ))}
                    <p style={sx('margin:4px 0 0;padding-top:9px;border-top:1px solid var(--line);font-size:12px;color:var(--ink-2);line-height:1.5')}>{rlPick === 0 ? 'Off does not mean always editable. Rules stay editable until your first trade of the day — after that they hold until the next daily reset.' : `Active rules lock for ${rlPick} days. You cannot shorten the window once it is running, and you cannot edit a rule until it expires.`}</p>
                  </div>
                )}
                <button type="button" className="rl-arm" disabled={rlBusy || rlPick === (rl?.days ?? 0)} onClick={applyLock} style={sx('width:100%;padding:11px;border:1px solid var(--mint-line);border-radius:10px;background:var(--mint-tint);color:var(--mint);font-size:13px;font-weight:700')}>{rlBusy ? 'Saving…' : rlPick === 0 ? 'Use the daily setting' : `Lock active rules for ${rlPick} days`}</button>
              </div>
            )}
          </div>
        </div>
        )}
      </section>

      {/* ── Open positions ────────────────────────────────────────────── */}
      <section id="positions" style={sx('margin-bottom:18px;border:1px solid var(--line);border-radius:18px;background:var(--surface);box-shadow:var(--shadow-card);overflow:hidden')}>
        <div style={sx('padding:15px 18px;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:12px')}>
          <h3 style={sx(H3)}>Open positions</h3>
          <span style={sx('font-size:11.5px;color:var(--ink-3)')}>{posOpen ? `${positions.length} open · unrealised counts toward your loss budget` : 'flat'}</span>
        </div>
        {posOpen ? (
          <div>
            <div style={sx('display:grid;grid-template-columns:1.1fr .7fr .8fr .8fr .9fr .9fr;gap:12px;padding:10px 18px;border-bottom:1px solid var(--line);background:var(--surface-2);font-size:10.5px;letter-spacing:.07em;text-transform:uppercase;color:var(--ink-faint);font-weight:600')}>
              <span>Symbol</span><span>Side</span><span>Size</span><span>Entry</span><span>Stop</span><span style={{ textAlign: 'right' }}>Unrealised</span>
            </div>
            {positions.map((p) => {
              const side = String(pick(p, 'side') || '').toUpperCase();
              const long = side === 'BUY' || side === 'LONG';
              // Price when we have one; "set" when the venue only says a stop
              // exists (Shark); "none set" only when we know there is none.
              const stop = stopCellFor(p);
              /**
               * `pnl` on an OPEN journal row is the realised result, which is
               * null until the position closes — Number(null) is 0, so every
               * open position rendered a confident "$0.00" that was not a
               * reading at all. The live figure comes from the engine, which
               * writes each open position's P&L to the account row
               * (open_pnl, keyed by the same symbol) every few seconds. A
               * venue whose engine does not write it yet shows a dash, never
               * an invented zero.
               */
              const upnlRaw = live?.openPnl?.[pick(p, 'symbol')] ?? pick(p, 'unrealizedPnl', 'unrealisedPnl');
              const upnl = upnlRaw == null || upnlRaw === '' ? NaN : Number(upnlRaw);
              return (
                <div key={pick(p, 'tradeUid', 'trade_uid') || p.id} style={sx('display:grid;grid-template-columns:1.1fr .7fr .8fr .8fr .9fr .9fr;gap:12px;padding:13px 18px;border-bottom:1px solid var(--line);font-size:13px;align-items:center;font-variant-numeric:tabular-nums')}>
                  <span style={sx('font-weight:600')}>{instrumentOf(pick(p, 'symbol')) || '—'}</span>
                  <span style={sx('font-size:11.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase', { color: long ? 'var(--mint)' : 'var(--red)' })}>{long ? 'Long' : 'Short'}</span>
                  <span>{pick(p, 'quantity', 'volume') ?? '—'}</span>
                  <span>{pick(p, 'entryPrice', 'entry_price') ?? '—'}</span>
                  <span style={{ color: stop.tone === 'none' ? 'var(--amber)' : stop.tone === 'unknown' ? 'var(--ink-faint)' : 'var(--ink-2)' }}>{stop.text}</span>
                  <span style={sx('text-align:right;font-weight:600', { color: Number.isFinite(upnl) ? (upnl < 0 ? 'var(--red)' : 'var(--mint)') : 'var(--ink-3)' })}>{Number.isFinite(upnl) ? fmtMoney(upnl, cur, { sign: true }) : '—'}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <div style={sx('padding:30px 18px;text-align:center;color:var(--ink-3);font-size:13px')}>{positions === null ? 'Loading…' : 'Flat. Nothing open on this account right now.'}</div>
        )}
      </section>

      {/* ── Rule panel ────────────────────────────────────────────────── */}
      <section style={sx('border:1px solid var(--line);border-radius:18px;background:var(--surface);box-shadow:var(--shadow-card);overflow:hidden')}>
        <div style={sx('padding:15px 18px;border-bottom:1px solid var(--line)')}>
          <h3 style={sx(H3)}>Rule panel</h3>
          <p style={sx('margin:5px 0 0;font-size:12.5px;color:var(--ink-3)')}>Only the rules you switched on. Each one&rsquo;s live status against this account, recomputed on every fill.</p>
        </div>
        {liveRules.length === 0 && (
          <div style={sx('padding:34px 20px;text-align:center')}>
            <div style={sx('font-size:13.5px;font-weight:600')}>No rules switched on</div>
            <p style={sx('margin:6px auto 13px;font-size:12.5px;line-height:1.55;color:var(--ink-3);max-width:44ch')}>Nothing is being enforced on this account. Switch on a rule and its live status appears here.</p>
            <button type="button" onClick={() => navigate('/dashboard/rules')} style={sx('padding:8px 14px;border:1px solid var(--line-strong);border-radius:9px;background:var(--surface);color:var(--ink);font-size:12.5px;font-weight:700')}>Choose rules</button>
          </div>
        )}
        {/* Lines drawn by the cells themselves: an unfilled column stays white
            instead of showing as a grey block. */}
        <div style={sx('display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,208px),1fr));margin:0 -1px -1px 0')}>
          {liveRules.map((r) => (
            <div key={r.slug} style={sx('padding:15px 17px;border-right:1px solid var(--line);border-bottom:1px solid var(--line)')}>
              <div style={sx('display:flex;align-items:center;justify-content:space-between;gap:9px;margin-bottom:10px')}>
                <span style={sx('width:26px;height:26px;border-radius:8px;display:grid;place-items:center', { background: r.tint, color: r.accent })}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={r.d1} /><path d={r.d2} /></svg>
                </span>
                <span style={sx('font-size:10.5px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;padding:3px 8px;border-radius:999px', { background: r.bg, color: r.fg })}>{r.label}</span>
              </div>
              <div style={sx('font-size:13.5px;font-weight:600')}>{r.name}</div>
              <div style={sx('margin-top:5px;font-size:12px;color:var(--ink-3);font-variant-numeric:tabular-nums')}>{r.live}</div>
              <div style={sx('margin-top:10px;height:4px;border-radius:999px;background:var(--surface-3);overflow:hidden')}><div style={sx('height:100%;border-radius:999px', { background: r.fg, width: r.bar })} /></div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
