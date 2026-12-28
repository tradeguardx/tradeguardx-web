import { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTradingAccounts } from '../../context/TradingAccountContext';
import { useToast } from '../common/ToastProvider';
import { fetchRulesBundle, saveRuleInstance, cancelPendingRuleChange } from '../../api/rulesApi';
import { openSupport } from '../support/supportBus';
import { useCooldown } from '../../hooks/useCooldown';
import { useGuard, useSelectedLiveRow } from '../../context/GuardContext';
import { ruleLockNow } from '../../lib/guard';
import { keyStateOf } from '../../lib/lifecycle';
import { riskIsFlat } from '../../lib/riskMode';
import { usesDeltaSignIn } from '../../lib/deltaSignIn';
import { Icon, RULE_GLYPH, ICON, ruleAccent } from './shell/icons';
import { sx } from './shell/sx';
import DailyResetLine from './DailyResetLine';
import VideoLink from '../tutorials/VideoLink';
import NoticeCard from './shell/NoticeCard';
import { currencySymbol, fmtMoney, sessionOf } from '../../lib/session';
import { formatResumes } from './shell/format';
import { BigClock, Hero, Icon as OvIcon, Tiles } from './overview/OverviewParts';
import { profitLockExamples, profitLockSettings, TARGET_ACTIONS, targetActionOf } from '../../lib/profitLock';
import { exitTrailExamples, exitTrailOn, exitTrailSettings } from '../../lib/exitTrail';
import { fieldLabel, OUTCOMES, ruleOutcome, trailingState } from '../../lib/ruleOutcome';

/**
 * Rules — transcribed from the reference (lines 1010–1176) and the Rules &
 * Journal exact-build spec, Part A. Data layer is unchanged: the rules bundle,
 * saveRuleInstance (deferred loosening, immediate tightening), pending-change
 * cancel, the rule lock (settling → locked) and the cooldown all flow through
 * the same endpoints as before. Only the presentation is new.
 */

// Reference plain-English copy per rule (line 2456–2462). Rules the catalog
// adds beyond these seven fall back to their docs summary.
const REF_PLAIN = {
  'daily-loss': 'Counts closed and open loss for the day. At your limit we close everything and lock until the reset.',
  'daily-profit-target': 'Once you reach your target, the day locks so the profit is kept.',
  'stop-loss-alert': 'Alerts you when a trade still has no stop-loss after this time.',
  'risk-per-trade': 'Risk is measured from your entry to your stop-loss.',
  'max-total-loss': 'Measures the drop from your account’s highest point, across all days.',
  'max-trades-day': 'After this many trades, the day locks until the reset.',
  'position-exit': 'One stop-loss and take-profit for all your open positions added up. Trailing can lock part of a profit as it grows. We close them all together.',
  'close-after-losses': 'A short break after a few losses in a row, a longer lock after more.',
};
// Rules whose enforcement is alert-only today (the engine does not close for them).
const PARTIAL = new Set(['max-total-loss', 'stop-loss-alert']);

export function buildFields(template, instance) {
  const raw = Array.isArray(template.definition?.fields) ? template.definition.fields : [];
  const cfg = instance?.config && typeof instance.config === 'object' && !Array.isArray(instance.config)
    ? instance.config
    : {};
  const has = (k) => Object.prototype.hasOwnProperty.call(cfg, k);
  /* A mode the trader picks (`selectable`, e.g. risk per trade: % or a flat
     amount). A rule saved before the mode existed has no `mode`, so read it
     from the limit it did save: showing the other one would put a number on
     screen the engine is not enforcing. */
  const savedMode = raw.find((f) => f.showWhen?.key === 'mode' && has(f.key))?.showWhen.equals;
  /* `legacyValue`: what a rule saved BEFORE a field existed is really doing.
     The default for new rules can change (risk per trade now starts on
     "Alert me only"), but the engine still closes for a rule that never
     saved the choice, and the page must show that, not the new default. */
  const saved = Object.keys(cfg).length > 0;
  return raw.map((f) => ({
    ...f,
    value: has(f.key) ? cfg[f.key]
      : f.key === 'mode' && f.selectable && savedMode ? savedMode
        : saved && f.legacyValue !== undefined ? f.legacyValue
          : f.value,
  }));
}

// Detailed, plain-English documentation per rule — surfaced by the "How it
// works" toggle in each card. Kept accurate to the current engine behaviour
// (soft profit target, kill-switch flatten, cooldown locks).
const RULE_DOCS = {
  'position-exit': {
    summary: 'Closes every open position together at a loss or a profit you choose, without locking the account. Made for hedged positions, where the legs only make sense added up.',
    how: [
      'Adds up all your open positions, plus any leg you already closed since the account was last flat.',
      'Set a loss level, a profit level, trailing, or any mix of them.',
      'Trailing locks part of the profit once you reach a level, and raises that lock as profit grows. If profit falls back to the lock, everything is closed.',
      'Once everything is closed the count starts again from zero for your next positions.',
      'Your daily loss limit still applies on top, and that one does lock the day.',
    ],
    trigger: 'At any of these levels we cancel open orders and close every position at market. Your account is not locked. In a fast move the final result can be worse than the level you set.',
  },
  'daily-loss': {
    summary: 'Caps how much you can lose in a single trading day. When the loss hits your limit, the kill switch closes everything and locks the account until the next daily reset — so one bad day can’t become a blown account.',
    how: [
      'Measured on your trading P&L (realized + unrealized) since the daily reset.',
      'Deposits and withdrawals are ignored — only real trading results count toward the limit.',
      'You can set it as a fixed amount or a percentage of your equity.',
    ],
    trigger: 'The kill switch fires — it cancels open orders, market-closes all positions, and locks the account until the next reset.',
  },
  'daily-profit-target': {
    summary: 'Keeps a winning day a winning day. You choose what happens when the target is reached: lock once the trade closes, close at the target, or trail a lock that rises with profit.',
    how: [
      'Lock after I close my trades: counts booked profit only, and locks as soon as you have no open trade — it never closes a trade.',
      'Close my trades and lock, and Trail my profit: count today’s booked plus open profit, close your open trades and lock.',
      'Deposits and fees are ignored, so adding funds can never look like profit.',
    ],
    trigger: 'The account locks until the next daily reset. Close at target and trail also close your open positions.',
  },
  'max-total-loss': {
    summary: 'A hard floor on total account drawdown across the whole account life — the last line of defence beneath your daily limit.',
    how: [
      'Watches your equity against your starting balance / high-water mark.',
      'Set as a fixed amount or a percentage of the account.',
      'Independent of the daily reset — this one does not reset each day.',
    ],
    trigger: 'Alerts when the account draws down past the configured amount so you can step in before deeper damage.',
  },
  'risk-per-trade': {
    summary: 'Caps how much any single trade can risk, based on where your stop-loss sits. Stops one oversized bet from doing outsized damage.',
    how: [
      'For each open position, it computes the loss your stop-loss implies.',
      'Set the limit as a percentage of your balance or as a flat amount.',
      'Uses the contract size and mark price, so the risk figure is accurate for the contract you actually hold.',
      'Only affects the offending position — the rest of your account is untouched.',
    ],
    trigger: 'If a trade’s stop implies more than your limit, that single position is auto-closed (reduce-only). The rest of the account keeps trading.',
  },
  'max-trades-day': {
    summary: 'Caps how many trades you can take in a day — a guard against overtrading and death-by-a-thousand-cuts.',
    how: [
      'Counts new positions opened since the daily reset.',
      'Trades that were blocked during a cooldown do NOT count against your allowance.',
      'It waits until you’re flat before locking, so it never force-closes a live trade.',
    ],
    trigger: 'Once you hit the cap and the account is flat, trading locks until the next daily reset.',
  },
  'close-after-losses': {
    summary: 'Breaks the revenge-trading spiral: after a run of losing trades in a row, it pauses you so you can reset instead of tilting into more losses.',
    how: [
      'Counts consecutive losing trades. A single winning trade resets the streak to zero.',
      'Two tiers: a shorter soft cooldown first, then a longer hard lock if the streak keeps going.',
      'The streak survives restarts and ignores trades that were blocked during a cooldown.',
    ],
    trigger: 'After the configured losses in a row, trading pauses for the cooldown window; a further streak escalates to the longer lock.',
  },
  'stop-loss-alert': {
    summary: 'Warns you when a position has been sitting open without a stop-loss attached — the single most common way traders turn a small loss into a big one.',
    how: [
      'Watches every open position for an attached stop order.',
      'If a position stays open past your configured window with no stop, it alerts.',
      'This rule alerts only — it does not auto-close, so you stay in control.',
    ],
    trigger: 'Sends an alert (dashboard + your notification channels) so you can add a stop before it hurts.',
  },
};

function ordinal(n) {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
}

/**
 * One-line "what it's actually set to" summary for the collapsed card, built
 * entirely from field values already loaded (no new data) — replaces the
 * generic template description there. Action phrases ("flattens and locks",
 * "closes a bigger trade") describe real, existing rule behavior (matches
 * RULE_DOCS' own "trigger" text above), not a new claim — only the numbers
 * are dynamic. Deliberately does NOT invent behavior a rule doesn't have —
 * e.g. stop-loss-alert only ever alerts, it never auto-closes.
 */
// `sym` is the ACCOUNT's currency symbol, not a constant. These read "$500"
// on every venue before, including Shark, which settles in INR — so a limit
// the engine enforces as ₹500 was described as $500, roughly eighty times
// larger. The percentage variants are currency-free and unchanged.
const n$ = (v) => (Number.isFinite(Number(v)) && v !== '' ? Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 }) : v);
const SUMMARY_FORMATTERS = {
  'daily-loss': (v, sym = '$') =>
    v.mode === 'amount'
      ? `${sym}${n$(v.dailyLossAmount)} · warns at ${sym}${n$(v.warningAmount)} · closes your trades`
      : `${v.dailyLossPct}% · warns at ${v.warningPct}% · closes your trades`,
  'daily-profit-target': (v, sym = '$') => {
    const target = v.mode === 'amount' ? `${sym}${n$(v.dailyTargetAmount)}` : `${v.dailyTargetPct}%`;
    const action = targetActionOf(v);
    if (action === 'close_at_target') return `${target} target · closes your trades at the target`;
    if (action === 'trail') {
      const stepping = Number(v.profitLockStep) > 0 && Number(v.profitLockRaise) > 0;
      return `Trails from ${target} · protects ${sym}${v.profitLockInitial}${stepping ? `, +${sym}${v.profitLockRaise} per ${sym}${v.profitLockStep}` : ''}`;
    }
    return `${target} target · locks after you close your trades`;
  },
  'max-total-loss': (v) => `${v.maxDrawdownPct}% max drawdown`,
  'risk-per-trade': (v, sym = '$') =>
    `${riskIsFlat(v) ? `${sym}${n$(v.maxRiskAmount)} a trade` : `${v.maxRiskPct}% of equity`} · ${v.onBreach === 'alert' ? 'alerts you on a bigger trade' : 'closes a bigger trade'}`,
  'position-exit': (v, sym = '$') => {
    const ok = (x) => x !== '' && x != null && Number(x) > 0;
    const parts = [ok(v.exitLossAmount) ? `SL ${sym}${n$(v.exitLossAmount)}` : null, ok(v.exitProfitAmount) ? `TP ${sym}${n$(v.exitProfitAmount)}` : null, exitTrailOn(v) && ok(v.exitTrailTrigger) ? `trails from ${sym}${n$(v.exitTrailTrigger)}` : null].filter(Boolean);
    return parts.length ? `${parts.join(' · ')} · all open trades together` : 'one SL and TP for all open trades together';
  },
  'max-trades-day': (v) => {
    const n = Number(v.maxTrades);
    return `${v.maxTrades} a day${Number.isFinite(n) ? ' · then the day locks' : ''}`;
  },
  // No hard-lock field means the venue runs one repeating break (Exness first).
  'close-after-losses': (v) =>
    v.hardLossCount == null
      ? `${v.consecutiveLosses} in a row → ${v.cooldownHours}h break, every time`
      : `${v.consecutiveLosses} in a row → ${v.cooldownHours}h lock · ${v.hardLossCount} in a row → ${v.hardCooldownHours}h`,
  'stop-loss-alert': (v) => `alerts after ${v.alertDelaySeconds}s unprotected`,
  hedging: (v) => (v.enabled ? 'blocks opposite-direction trades' : 'off'),
  stacking: (v) => `max ${v.maxPositions} open positions`,
  'minimum-hold': (v) => `min ${v.minHoldMinutes} min hold`,
  'htf-minimum': (v) => `min ${v.minChartMinutes} min chart interval`,
};

/** Falls back to the template description if a formatter is missing or a value isn't loaded yet. */
function ruleSummaryLine(templateSlug, values, fallback, sym = '$') {
  const fmt = SUMMARY_FORMATTERS[templateSlug];
  if (!fmt) return fallback;
  try {
    const line = fmt(values, sym);
    return line && !/undefined|NaN/.test(line) ? line : fallback;
  } catch {
    return fallback;
  }
}

/** Close after N losses, in the user's own numbers rather than "three … five". */
function lossStreakPlain(v) {
  const n = Number(v.consecutiveLosses);
  const h = Number(v.cooldownHours);
  if (!(n > 0) || !(h > 0)) return null;
  const losses = n === 1 ? 'a losing trade' : `${n} losing trades in a row`;
  if (v.hardLossCount == null) {
    return `After ${losses}, trading pauses for ${h}h. The count starts again after each break, and a winning trade resets it. It has to stay below your max trades per day, so the break can come before the day's trades run out.`;
  }
  const hard = Number(v.hardLossCount);
  return `After ${losses}, trading pauses for ${h}h${hard > n ? `; ${hard} in a row locks you for ${v.hardCooldownHours}h` : ''}. A winning trade resets the count.`;
}

/** Live "what this does" for the profit lock, from the numbers being typed. */
function ProfitLockPreview({ values, sym }) {
  const check = profitLockSettings(values);
  const m = (n) => `${sym}${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  return (
    <div data-profit-lock-preview="1" style={sx('margin-bottom:15px;padding:11px 13px;border:1px solid var(--line);border-radius:10px;background:var(--surface-2);font-size:12.5px;line-height:1.55;color:var(--ink-2);max-width:82ch')}>
      {check.error ? (
        <span style={sx('color:var(--amber)')}>{check.error}</span>
      ) : (
        <>
          <div style={sx('display:grid;gap:3px')}>
            {profitLockExamples(check.params).map(([peak, floor]) => (
              <span key={peak}>Profit reaches <strong>{m(peak)}</strong> → we close if it falls back to <strong>{m(floor)}</strong></span>
            ))}
          </div>
          <span style={sx('display:block;margin-top:6px;color:var(--ink-3)')}>
            Counts all of today&apos;s trades, open and closed. After a close the account is locked until the daily reset.
            {check.params.step == null ? ' Fill in the last two boxes to make the protected amount rise.' : ' The protected amount never moves down.'}
          </span>
        </>
      )}
    </div>
  );
}

/**
 * "Combined SL & TP" in the trader's own numbers. The name alone does
 * not say that the legs are ADDED UP, which is the whole point for a hedge.
 */
export function positionExitExample(values, sym = '$') {
  const pos = (x) => (x !== '' && x != null && Number(x) > 0 ? Number(x) : null);
  const loss = pos(values?.exitLossAmount);
  const profit = pos(values?.exitProfitAmount);
  const m = (n) => `${sym}${Number(n.toFixed(2)).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  if (loss != null) return `−${m(loss * 1.6)} and +${m(loss * 0.6)} = −${m(loss)} → both closed`;
  if (profit != null) return `+${m(profit * 1.5)} and −${m(profit * 0.5)} = +${m(profit)} → both closed`;
  return null;
}

function PositionExitExample({ values, sym }) {
  const line = positionExitExample(values, sym);
  if (!line) return null;
  return (
    <div data-position-exit-example="1" style={sx('margin-bottom:14px;font-size:12.5px;color:var(--ink-3)')}>
      Example: <span style={sx('color:var(--ink-2);font-weight:600')}>{line}</span>
    </div>
  );
}

/** What the four trailing boxes do, in the amounts being typed. */
export function ExitTrailPreview({ values, sym = '$' }) {
  const check = exitTrailSettings(values);
  if (!check) return null;
  const m = (n) => `${sym}${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  return (
    <div data-exit-trail-preview="1" style={sx('margin-bottom:15px;padding:11px 13px;border:1px solid var(--line);border-radius:10px;background:var(--surface-2);font-size:12.5px;line-height:1.55;color:var(--ink-2);max-width:82ch')}>
      {check.error ? <span style={sx('color:var(--amber)')}>{check.error}</span> : (
        <>
          <div style={sx('display:grid;gap:3px')}>
            {exitTrailExamples(check.params, values.exitProfitAmount).map(([peak, floor]) => (
              <span key={peak}>Profit reaches <strong>{m(peak)}</strong> → we close if it falls back to <strong>{m(floor)}</strong></span>
            ))}
          </div>
          <span style={sx('display:block;margin-top:6px;color:var(--ink-3)')}>
            The lock never moves down, and your account is not locked after a close. In a fast move the close can land below it.
          </span>
        </>
      )}
      <span style={sx('display:block;margin-top:6px;color:var(--ink-2)')}>
        Counts only the trades open now, added up, and starts again once they are all closed. To protect the whole day&apos;s profit, use <strong>Daily Profit Target</strong> and choose Trail.
      </span>
    </div>
  );
}

const OUTCOME_TONE = {
  red: { background: 'var(--red-tint)', color: 'var(--red)' },
  blue: { background: 'color-mix(in srgb,var(--blue) 12%,transparent)', color: 'var(--blue)' },
  amber: { background: 'var(--ov-warn-tint)', color: 'var(--ov-warn)' },
};

/** The three things a rule can do, said once above the list. */
export function OutcomeLegend() {
  return (
    <div data-rule-legend="1" style={sx('display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-bottom:18px')}>
      {Object.entries(OUTCOMES).map(([k, o]) => (
        <div key={k} style={sx('padding:11px 13px;border:1px solid var(--line);border-radius:14px;background:var(--surface)')}>
          <span style={sx('display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:700;padding:3px 8px 3px 6px;border-radius:999px', OUTCOME_TONE[o.tone])}><OvIcon name={o.icon} size={11} stroke={2.6} />{o.label}</span>
          <span style={sx('display:block;margin-top:6px;font-size:12.5px;line-height:1.45;color:var(--ink-2)')}>{o.legend}</span>
        </div>
      ))}
    </div>
  );
}

function fmtLockDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

/**
 * The rule lock, stated plainly. Two states:
 *  - settling: saved in the last 15 minutes; the lock has not engaged yet, so
 *    more edits are allowed — this is what lets someone set up all their
 *    rules in one sitting.
 *  - locked: nothing can change until the date shown.
 * Support can lift it, and the copy says so. A lock with no escape at all
 * will eventually meet someone with a real reason.
 */
/** Live "time remaining" — d/h/m while there's a long way to go, m:ss inside the last hour. */
function useCountdown(iso) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!iso) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [iso]);
  const ms = iso ? Math.max(0, new Date(iso).getTime() - now) : 0;
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const label = !iso ? '' : d > 0 ? `${d}d ${h}h ${m}m` : h > 0 ? `${h}h ${m}m` : `${m}:${String(sec).padStart(2, '0')}`;
  return { label, ms, now };
}

const SETTLE_MS = 15 * 60_000;

const BTN_SOLID = 'padding:9px 14px;border:1px solid var(--ink);border-radius:9px;background:var(--ink);color:var(--surface);font-size:12.5px;font-weight:700';
const BTN_GHOST = 'padding:9px 14px;border:1px solid var(--line-strong);border-radius:9px;background:var(--surface);color:var(--ink-2);font-size:12.5px;font-weight:600';
const INPUT = "width:100%;padding:9px 11px;border:1px solid var(--line-strong);border-radius:9px;background:var(--surface);color:var(--ink);font:600 14px/1.2 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums";

function fieldDisplay(field, value, sym = '$') {
  if (field.key === 'targetAction') return TARGET_ACTIONS[targetActionOf({ targetAction: value })].label;
  if (field.type === 'select') return (field.options || []).find((o) => o.value === value)?.label ?? String(value ?? '—');
  if (field.type === 'toggle') return value ? 'On' : 'Off';
  if (value === '' || value == null) return '—';
  const pre = field.prefix === '$' ? sym : field.prefix;
  return `${pre ? `${pre}` : ''}${value}${field.suffix ? ` ${field.suffix}` : ''}`;
}

/** Rules the rule lock does not hold. Must match user-service outsideRuleLock. */
export function outsideRuleLock(slug) {
  return slug === 'position-exit';
}

function RuleRow({ rule, accessToken, tradingAccountId, isRetail, onSaved, cooled, ruleLocked: accountRuleLocked, lockNote: accountLockNote, frozenNote, cooldownNote, expanded, onToggleExpand, enforcement, currency, viewOnly = false, viewOnlyWhy = 'plan', onViewOnlyPoke, startHere = false }) {
  // The account's settlement currency, not a constant: rule templates are
  // shared across venues but an amount is only meaningful in the currency the
  // account actually settles in.
  const sym = currencySymbol(currency);
  const toast = useToast();
  const isOn = rule.enabled;
  /* "Combined SL & TP" manages the positions open now; it is not a limit
     set for the day. The rule lock does not hold it (the server agrees), so
     it stays editable while the other rules show their lock. */
  const free = outsideRuleLock(rule.templateSlug ?? rule.id);
  const ruleLocked = accountRuleLocked && !free;
  const lockNote = free ? 'Change any time' : accountLockNote;
  // Reference A7/A8 derivations. Off wins over everything.
  const state = !isOn ? 'off' : enforcement === 'armed' ? 'on' : enforcement === 'watching' ? 'alerts' : 'inactive';
  const status = { off: 'Off', on: 'On', alerts: 'Alerts only', inactive: 'Not working yet' }[state];
  // Colour follows the STATE, not the words. Keying it on the label meant any
  // rewording of user-facing copy quietly turned the pill grey.
  /* Said three ways — colour, icon, word — for people who glance (Dec 2026).
     A frozen rule is still On; the lock icon says it cannot change. */
  const tone = state === 'on' ? { bg: 'var(--mint-tint)', fg: 'var(--mint)' } : state === 'alerts' ? { bg: 'var(--ov-warn-tint)', fg: 'var(--ov-warn)' } : { bg: 'var(--surface-3)', fg: 'var(--ink-3)' };
  const pillIcon = state === 'on' ? (ruleLocked || cooled ? 'lock' : 'check') : state === 'alerts' ? 'eye' : state === 'inactive' ? 'alert' : 'off';
  /* Plain On / Off is already said by the group heading and the switch, so
     the pill only appears when it adds something: frozen, alerts only, not
     working. Three "Off"s on one row was noise, and on a phone it wrapped. */
  /* Frozen is said by the page's status card and the lock in the switch. */
  const showPill = state === 'alerts' || (state === 'inactive' && enforcement !== 'loading');
  /* viewOnly: no active plan. The rules are saved and shown as they are,
     but nothing here changes them — editing a rule nothing enforces gives a
     false sense of being covered. The rule lock keeps its own clock. */
  const onUnlocked = isOn && !ruleLocked && !cooled && !viewOnly;
  const toggleBlocked = isOn && (ruleLocked || cooled) && !viewOnly;
  const editable = isOn && !ruleLocked && !cooled && !viewOnly;
  const frozen = isOn && ruleLocked && !cooled;
  const isCooled = isOn && cooled;

  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [editing, setEditing] = useState(false);
  const hasMode = rule.fields.some((f) => f.key === 'mode');
  /* Risk per trade lets the trader choose % or a flat amount (23 Dec 2026);
     every other rule's mode stays pinned by venue. */
  const modeSelectable = rule.fields.some((f) => f.key === 'mode' && f.selectable);
  const [values, setValues] = useState(() => {
    const base = rule.fields.reduce((acc, f) => ({ ...acc, [f.key]: f.value }), {});
    // Mode is pinned, never user-selectable: retail states limits in dollars,
    // prop firms in percent of account size.
    if (hasMode && !modeSelectable) base.mode = isRetail ? 'amount' : 'percent';
    return base;
  });
  const visibleFields = rule.fields.filter((f) => (f.key !== 'mode' || modeSelectable) && (!f.showWhen || values[f.showWhen.key] === f.showWhen.equals));

  const configFromValues = () => {
    const relevant = new Set(rule.fields.filter((f) => !f.showWhen || values[f.showWhen.key] === f.showWhen.equals).map((f) => f.key));
    const config = {};
    for (const k of Object.keys(values)) {
      if (!relevant.has(k)) continue;
      const field = rule.fields.find((x) => x.key === k);
      let val = values[k];
      if (field?.type === 'number' && typeof val === 'string' && val !== '') { const n = Number(val); if (!Number.isNaN(n)) val = n; }
      config[k] = val;
    }
    return config;
  };

  /** Flip on/off. Off is a loosening the backend may defer; on is immediate. */
  const toggleEnabled = async () => {
    if (busy || viewOnly) return;
    const next = !rule.enabled;
    setBusy(true);
    try {
      const res = await saveRuleInstance({
        accessToken, tradingAccountId, templateSlug: rule.id, enabled: next,
        // A rule with no saved instance yet is created with its current limits.
        ...(rule.hasSavedInstance ? {} : { config: configFromValues() }),
      });
      if (res?.deferred?.effectiveAt) {
        const when = new Date(res.deferred.effectiveAt);
        toast.success('Scheduled', `${rule.name} turns off ${when.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}. It stays active until then — you can cancel before it lands.`);
      } else {
        toast.success(next ? 'Rule on' : 'Rule off', `${rule.name} is now ${next ? 'active' : 'inactive'}.`);
      }
      onSaved?.();
    } catch (err) {
      toast.error('Could not update', err?.details?.error?.message || err?.message || 'Please try again.');
    } finally { setBusy(false); }
  };

  const handleSave = async () => {
    if (!accessToken || !tradingAccountId || busy) return;
    // The engine ignores a profit lock it cannot use, so refuse to save one.
    if ((rule.templateSlug ?? rule.id) === 'daily-profit-target' && targetActionOf(values) === 'trail') {
      const check = profitLockSettings(configFromValues());
      if (check.error) { toast.error('Check the amounts', check.error); return; }
    }
    if ((rule.templateSlug ?? rule.id) === 'position-exit') {
      const check = exitTrailSettings(configFromValues());
      if (check?.error) { toast.error('Check the amounts', check.error); return; }
    }
    // A blank limit is a rule that is on and stops nothing (the engine skips it).
    if ((rule.templateSlug ?? rule.id) === 'risk-per-trade') {
      const cfg = configFromValues();
      const limit = Number(riskIsFlat(cfg) || cfg.mode === 'amount' ? cfg.maxRiskAmount : cfg.maxRiskPct);
      if (!(limit > 0)) { toast.error('Enter a limit', cfg.mode === 'amount' ? 'Type the most you want to risk on one trade.' : 'Type the % of your balance you want to risk on one trade.'); return; }
    }
    setBusy(true);
    try {
      const res = await saveRuleInstance({ accessToken, tradingAccountId, templateSlug: rule.id, config: configFromValues(), enabled: rule.enabled !== false });
      if (res?.deferred?.effectiveAt) {
        const when = new Date(res.deferred.effectiveAt);
        const hrs = Math.max(1, Math.round((when.getTime() - Date.now()) / 3600000));
        toast.success('Tightening applied — loosening scheduled', `Making a limit looser waits ${hrs}h (protects you from impulse changes). It takes effect ${when.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}.`);
      } else {
        toast.success('Saved', `${rule.name} updated.`);
      }
      setEditing(false);
      onSaved?.();
    } catch (e) {
      toast.error('Save failed', e?.message || 'Try again.');
    } finally { setBusy(false); }
  };

  const cancelPending = async (e) => {
    e.stopPropagation();
    setCancelling(true);
    try { await cancelPendingRuleChange({ accessToken, tradingAccountId, templateSlug: rule.id }); onSaved?.(); }
    finally { setCancelling(false); }
  };

  const slug = rule.templateSlug ?? rule.id;
  const accent = ruleAccent(slug, rule.enabled !== false && Boolean(rule.enabled));
  const glyph = RULE_GLYPH[slug] ?? ICON.rules;
  const lossPlain = slug === 'close-after-losses' ? lossStreakPlain(values) : null;
  const plain = lossPlain || (slug === 'daily-profit-target' && rule.fields.some((f) => f.key === 'targetAction')
    ? TARGET_ACTIONS[targetActionOf(values)].note
    : null) || REF_PLAIN[slug] || (RULE_DOCS[slug] ? `${RULE_DOCS[slug].summary} ${RULE_DOCS[slug].trigger}` : rule.description);
  const summary = ruleSummaryLine(rule.id, values, rule.description, sym);
  const outcomeKey = ruleOutcome(slug, values);
  const outcome = outcomeKey ? OUTCOMES[outcomeKey] : null;
  const trailing = trailingState(slug, values, rule.fields.some((f) => f.key === 'targetAction' || f.key === 'exitTrailOn'));

  return (
    <div id={`rule-${rule.id}`} style={sx('border-bottom:1px solid var(--line);scroll-margin-top:90px')}>
      <button type="button" onClick={onToggleExpand} aria-label={`${rule.name}: ${status}`} className="rx-row" style={sx('width:100%;display:flex;align-items:center;gap:13px;padding:15px 18px;border:0;background:transparent;text-align:left;color:var(--ink)')}>
        <span className="rx-ico" style={sx('flex:none;width:32px;height:32px;border-radius:9px;display:grid;place-items:center', { background: accent.tint, color: accent.color })}>
          <Icon d1={glyph[0]} d2={glyph[1]} stroke={1.7} size={17} />
        </span>
        <span style={sx('flex:1;min-width:0')}>
          <span style={sx('display:flex;align-items:center;gap:8px;flex-wrap:wrap')}>
            <span style={sx('font-size:14px;font-weight:600;letter-spacing:-.005em')}>{rule.name}</span>
            {showPill && <span data-tgx-rxpill="1" style={sx('display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:700;padding:3px 8px 3px 6px;border-radius:999px', { background: tone.bg, color: tone.fg })}>
              <OvIcon name={pillIcon} size={12} stroke={2.6} />{status}
            </span>}
            {outcome && <span data-rule-outcome={outcomeKey} style={sx('display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:700;padding:3px 8px 3px 6px;border-radius:999px;white-space:nowrap', OUTCOME_TONE[outcome.tone])}>
              <OvIcon name={outcome.icon} size={11} stroke={2.6} />{outcome.label}
            </span>}
            {trailing && <span data-rule-trailing={trailing} style={sx('font-size:11px;font-weight:700;padding:3px 8px;border-radius:999px;white-space:nowrap', trailing === 'on' ? { background: 'var(--mint-tint)', color: 'var(--mint)' } : { background: 'var(--surface-3)', color: 'var(--ink-2)' })}>
              {trailing === 'on' ? 'Trailing on' : 'Has profit trailing'}
            </span>}
            {startHere && <span style={sx('font-size:11.5px;font-weight:700;padding:3px 8px;border-radius:999px;background:var(--ov-warn-tint);color:var(--ov-warn)')}>Start here</span>}
          </span>
          <span style={sx('display:block;font-size:12.5px;color:var(--ink-3);margin-top:3px')}>{summary}</span>
        </span>
        {rule.pendingEffectiveAt && (
          <span style={sx('flex:none;display:inline-flex;align-items:center;gap:6px')} title={`${rule.pendingEnabled === false ? 'This rule turns off' : 'Looser limit takes effect'} ${new Date(rule.pendingEffectiveAt).toLocaleString()}`}>
            <span style={sx('font-size:10.5px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;padding:4px 9px;border-radius:999px;background:color-mix(in srgb,var(--blue) 12%,transparent);color:var(--blue)')}>{rule.pendingEnabled === false ? 'Turns off when lock lifts' : 'Looser limit pending'}</span>
            <span role="button" tabIndex={0} onClick={cancelPending} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') cancelPending(e); }} title="Keep the current, stricter setting" style={sx('font-size:10.5px;font-weight:700;padding:4px 8px;border-radius:999px;border:1px solid var(--line-strong);color:var(--ink-2)')}>{cancelling ? 'Cancelling…' : 'Cancel'}</span>
          </span>
        )}

        {viewOnly ? (
          <span role="switch" aria-checked={isOn} aria-disabled="true" title={viewOnlyWhy === 'setup' ? 'Switches on once setup is finished' : 'Saved, not enforced while your plan is inactive'} onClick={(e) => { e.stopPropagation(); onViewOnlyPoke?.(); }} style={sx('flex:none;position:relative;display:block;width:38px;height:22px;border-radius:999px;border:1px solid var(--line);background:var(--surface-3);cursor:not-allowed;opacity:.6')}>
            <span style={sx('position:absolute;top:2px;width:16px;height:16px;border-radius:50%;background:var(--ink-faint)', { left: isOn ? '18px' : '2px' })} />
          </span>
        ) : onUnlocked ? (
          <span role="switch" tabIndex={0} aria-checked="true" aria-label={`Turn off ${rule.name}`} title="Turn this rule off"
            onClick={(e) => { e.stopPropagation(); void toggleEnabled(); }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); void toggleEnabled(); } }}
            style={sx('flex:none;position:relative;display:block;width:38px;height:22px;border-radius:999px;background:var(--mint-solid);cursor:pointer', { opacity: busy ? 0.5 : 1 })}>
            <span style={sx('position:absolute;top:3px;left:19px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.35)')} />
          </span>
        ) : toggleBlocked ? (
          <span role="switch" aria-checked="true" aria-disabled="true" title="Locked — you set this window yourself" onClick={(e) => e.stopPropagation()} style={sx('flex:none;position:relative;display:block;width:38px;height:22px;border-radius:999px;background:var(--mint-tint);border:1px solid var(--mint-line);cursor:not-allowed')}>
            <span style={sx('position:absolute;top:2px;left:18px;width:16px;height:16px;border-radius:50%;background:var(--mint);display:grid;place-items:center')}>
              <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="var(--surface)" strokeWidth="3" strokeLinecap="round"><path d="M8 10V7.5a4 4 0 018 0V10" /><path d="M6 10h12v9H6z" /></svg>
            </span>
          </span>
        ) : (
          <span role="switch" tabIndex={0} aria-checked="false" aria-label={`Turn on ${rule.name}`} title="Turn this rule on"
            onClick={(e) => { e.stopPropagation(); void toggleEnabled(); }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); void toggleEnabled(); } }}
            style={sx('flex:none;position:relative;display:block;width:38px;height:22px;border-radius:999px;background:var(--surface-3);border:1px solid var(--line);cursor:pointer', { opacity: busy ? 0.5 : 1 })}>
            <span style={sx('position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:var(--ink-faint)')} />
          </span>
        )}

        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" style={{ flex: 'none', color: expanded ? 'var(--ink)' : 'var(--ink-3)' }}><path d={expanded ? 'M7 14l5-5 5 5' : 'M7 10l5 5 5-5'} /></svg>
      </button>

      {expanded && (
        <div data-tgx-rxpanel="1" style={sx('padding:2px 18px 19px 63px')}>
          <p style={sx('margin:0 0 15px;font-size:13px;line-height:1.6;color:var(--ink-2);max-width:82ch')}>{plain}</p>

          <div style={sx('display:flex;gap:10px;flex-wrap:wrap;margin-bottom:15px')}>
            {visibleFields.map((field) => (
              <div key={field.key} style={sx('min-width:132px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--surface-2)', editing ? { minWidth: 180 } : {}, field.key === 'targetAction' ? { flexBasis: '100%' } : {})}>
                <div style={sx('font-size:10.5px;letter-spacing:.07em;text-transform:uppercase;color:var(--ink-faint);font-weight:600')}>{fieldLabel(slug, field, values)}</div>
                {!editing ? (
                  <div style={sx("margin-top:5px;font:600 15px/1 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums")}>{fieldDisplay(field, values[field.key], sym)}</div>
                ) : field.key === 'targetAction' ? (
                  /* Three ways to act on the target: a list, not a button row,
                     so each says what it does and it fits a phone. */
                  <div role="radiogroup" aria-label={fieldLabel(slug, field, values)} style={sx('margin-top:8px;display:grid;gap:6px')}>
                    {(field.options || []).map((opt) => {
                      const on = targetActionOf(values) === opt.value;
                      return (
                        <button key={opt.value} type="button" role="radio" aria-checked={on} onClick={() => setValues((v) => ({ ...v, [field.key]: opt.value }))}
                          style={sx('display:block;width:100%;text-align:left;padding:9px 11px;border-radius:9px', { border: `1px solid ${on ? 'var(--ink)' : 'var(--line)'}`, background: on ? 'var(--surface)' : 'transparent' })}>
                          <span style={sx('display:block;font-size:13px;font-weight:700;color:var(--ink)')}>{TARGET_ACTIONS[opt.value]?.label ?? opt.label}</span>
                          <span style={sx('display:block;margin-top:2px;font-size:12px;line-height:1.45;color:var(--ink-3)')}>{TARGET_ACTIONS[opt.value]?.note}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : field.type === 'select' ? (
                  <div style={sx('margin-top:6px;display:flex;gap:4px')}>
                    {(field.options || []).map((opt) => {
                      const on = values[field.key] === opt.value;
                      return <button key={opt.value} type="button" onClick={() => setValues((v) => ({ ...v, [field.key]: opt.value }))} style={sx('padding:6px 10px;border-radius:7px;font-size:12px;font-weight:600', { border: `1px solid ${on ? 'var(--ink)' : 'var(--line)'}`, background: on ? 'var(--ink)' : 'var(--surface)', color: on ? 'var(--surface)' : 'var(--ink-2)' })}>{opt.label}</button>;
                    })}
                  </div>
                ) : field.type === 'toggle' ? (
                  <button type="button" role="switch" aria-checked={Boolean(values[field.key])} onClick={() => setValues((v) => ({ ...v, [field.key]: !v[field.key] }))} style={sx('margin-top:6px;position:relative;display:block;width:38px;height:22px;border-radius:999px;padding:0', { background: values[field.key] ? 'var(--mint-solid)' : 'var(--surface-3)', border: `1px solid ${values[field.key] ? 'var(--mint-solid)' : 'var(--line)'}` })}>
                    <span style={sx('position:absolute;top:2px;width:16px;height:16px;border-radius:50%', { left: values[field.key] ? '18px' : '2px', background: values[field.key] ? '#fff' : 'var(--ink-faint)' })} />
                  </button>
                ) : (
                  <div style={sx('margin-top:6px;display:flex;align-items:center;gap:6px')}>
                    {/* The template ships prefix:"$" from the database and one
                        template serves every venue, so a dollar sign appears
                        beside an amount the engine enforces in rupees. The
                        account is the only thing that knows better. */}
                    {field.prefix && <span style={sx('font-size:13px;color:var(--ink-3)')}>{field.prefix === '$' ? sym : field.prefix}</span>}
                    <input type={field.type === 'number' ? 'number' : 'text'} value={values[field.key] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [field.key]: e.target.value }))} aria-label={fieldLabel(slug, field, values)} style={sx(INPUT)} />
                    {field.suffix && <span style={sx('font-size:13px;color:var(--ink-3)')}>{field.suffix}</span>}
                  </div>
                )}
              </div>
            ))}
          </div>

          {slug === 'daily-profit-target' && targetActionOf(values) === 'trail' && <ProfitLockPreview values={values} sym={sym} />}
          {slug === 'position-exit' && <PositionExitExample values={values} sym={sym} />}
          {slug === 'position-exit' && <ExitTrailPreview values={values} sym={sym} />}

          {PARTIAL.has(slug) && (
            <div style={sx('padding:12px 14px;margin-bottom:14px;border:1px solid var(--ov-warn-line);border-radius:10px;background:var(--ov-warn-tint);font-size:12.5px;line-height:1.5;color:var(--ink-2)')}>
              <strong style={sx('color:var(--ov-warn);font-weight:700')}>Alerts only.</strong> This rule does not close trades.
            </div>
          )}

          {viewOnly ? (
            <div style={sx('padding:11px 13px;border:1px solid var(--line);border-radius:10px;background:var(--surface-2);font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>
              {viewOnlyWhy === 'setup'
                ? <>You can switch this on and set its limits once setup is finished. <button type="button" onClick={onViewOnlyPoke} style={sx('padding:0;border:0;background:none;color:var(--mint);font:inherit;font-weight:700;text-decoration:underline;cursor:pointer')}>What’s left?</button></>
                : isOn ? 'Saved and switched on — not enforced while your plan is inactive.' : 'Saved and switched off.'}
            </div>
          ) : !isOn ? (
            <div style={sx('display:flex;align-items:center;gap:10px;padding:11px 13px;border:1px solid var(--line);border-radius:10px;background:var(--surface-2);font-size:12.5px;line-height:1.55;color:var(--ink-2);flex-wrap:wrap')}>
              <span style={sx('flex:1;min-width:min(220px,100%)')}>Off. You can turn it on any time, even while other rules are locked.{lockNote ? <span style={sx('display:block;margin-top:4px;font-size:11.5px;color:var(--ink-3)')}>{lockNote}</span> : null}</span>
              {editing ? (
                <>
                  <button type="button" disabled={busy} onClick={handleSave} style={sx(BTN_SOLID)}>{busy ? 'Saving…' : 'Save limits'}</button>
                  <button type="button" disabled={busy} onClick={() => setEditing(false)} style={sx(BTN_GHOST)}>Cancel</button>
                </>
              ) : (
                <>
                  {!cooled && <button type="button" onClick={() => setEditing(true)} style={sx(BTN_GHOST)}>Edit limits</button>}
                  <button type="button" disabled={busy} onClick={toggleEnabled} style={sx('flex:none;padding:8px 13px;border:1px solid var(--mint-line);border-radius:9px;background:var(--mint-tint);color:var(--mint);font-size:12.5px;font-weight:700')}>{busy ? 'Turning on…' : 'Turn this rule on'}</button>
                </>
              )}
            </div>
          ) : editable ? (
            <div style={sx('display:flex;gap:9px;flex-wrap:wrap')}>
              {editing ? (
                <>
                  <button type="button" disabled={busy} onClick={handleSave} style={sx(BTN_SOLID)}>{busy ? 'Saving…' : 'Save changes'}</button>
                  <button type="button" disabled={busy} onClick={() => setEditing(false)} style={sx(BTN_GHOST)}>Cancel</button>
                  {lockNote && <span style={sx('align-self:center;font-size:11.5px;color:var(--ink-3)')}>{lockNote}</span>}
                </>
              ) : (
                <>
                  <button type="button" onClick={() => setEditing(true)} style={sx(BTN_SOLID)}>Edit rule</button>
                  <button type="button" disabled={busy} onClick={toggleEnabled} style={sx(BTN_GHOST)}>{busy ? 'Updating…' : 'Turn off'}</button>
                  {lockNote && <span style={sx('align-self:center;font-size:11.5px;color:var(--ink-3)')}>{lockNote}</span>}
                </>
              )}
            </div>
          ) : frozen ? (
            <div style={sx('display:flex;align-items:flex-start;gap:9px;padding:11px 13px;border:1px solid var(--mint-line);border-radius:9px;background:var(--mint-tint);font-size:12.5px;line-height:1.55;color:var(--ink-2);max-width:74ch')}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--mint)" strokeWidth="1.8" strokeLinecap="round" style={{ flex: 'none', marginTop: 1 }}><path d="M7 11V8.4a5 5 0 0110 0V11" /><path d="M6 11h12v8H6z" /></svg>
              <span>
                <strong style={sx('color:var(--mint);font-weight:700')}>{frozenNote?.title ?? 'Frozen by your rule lock'}</strong>{' '}
                {frozenNote?.body}
                <br />
                <button
                  type="button"
                  onClick={() => openSupport('I would like my rule lock released early.\n\nReason: ')}
                  style={sx('margin-top:7px;padding:0;border:0;background:none;font:inherit;font-weight:700;color:var(--mint);text-decoration:underline;cursor:pointer')}
                >
                  Need it released sooner? Ask support
                </button>
                <span style={sx('color:var(--ink-3)')}> &middot; we usually reply within 30 minutes</span>
                {/* "Why can't I change this?" is asked right here. */}
                <span style={sx('display:block;margin-top:8px')}><VideoLink lesson="rule-lock" label="Why rules lock: watch the video" source="rules_frozen" /></span>
              </span>
            </div>
          ) : isCooled ? (
            <div style={sx('display:flex;align-items:flex-start;gap:9px;padding:11px 13px;border:1px solid var(--red-line);border-radius:9px;background:var(--red-tint);font-size:12.5px;line-height:1.55;color:var(--ink-2);max-width:74ch')}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--red)" strokeWidth="1.9" strokeLinecap="round" style={{ flex: 'none', marginTop: 1 }}><path d="M12 4v7" /><path d="M6.8 7.4a7.4 7.4 0 1010.4 0" /></svg>
              <span>
                <strong style={sx('color:var(--red);font-weight:700')}>{cooldownNote?.title ?? 'Locked out'}</strong>{' '}
                {cooldownNote?.body}
                {/*
                  A WAY OUT THAT IS A CONVERSATION, NOT A BUTTON.
                  
                  A lockout you can end yourself is not a lockout — the whole
                  value is that the person who set it does not get a vote
                  later. But people do lock themselves out by mistake: a limit
                  typed in the wrong units, a rule set on the wrong account.
                  Without a stated route out, that person is left guessing
                  whether anyone will answer, which is how a safety feature
                  turns into a support ticket written in anger.
                  
                  So: one tap, the message already written, and a stated
                  response time — because "contact support" with no timeframe
                  reads as "you are stuck".
                */}
                <br />
                <button
                  type="button"
                  onClick={() => openSupport("My account is locked out and I would like it released early.\n\nReason: ")}
                  style={sx('margin-top:7px;padding:0;border:0;background:none;font:inherit;font-weight:700;color:var(--red);text-decoration:underline;cursor:pointer')}
                >
                  Ask support to release it
                </button>
                <span style={sx('color:var(--ink-3)')}> &middot; we usually reply within 30 minutes, here or at <a href="mailto:support@tradeguardx.com" style={sx('color:var(--ink-3)')}>support@tradeguardx.com</a></span>
              </span>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

export default function RulesTerminal() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const { accounts, accountsLoading, selectedTradingAccountId, selectedAccount } = useTradingAccounts();
  // While the account is locked the API rejects rule edits, so the UI blocks
  // them rather than letting someone type a change that cannot save.
  const { locked: cooldownLocked, untilMs: cooldownUntilMs, reason: cooldownReason } = useCooldown({ accessToken: session?.access_token, tradingAccountId: selectedTradingAccountId, account: selectedAccount });
  const { selected: guardSel, now: guardNow, subscribeTick, life } = useGuard();
  const liveRow = useSelectedLiveRow();
  // No edit CTA here: the shell's band already offers Pay / Subscribe.
  /* Setup not finished (no account, no key, or never started a trial): every
     rule is shown, none can be switched — the card above them names the one
     step left. A rule switched "on" with the guard off reads as protection
     that is not there. */
  const inSetup = Boolean(life?.setup);
  const rulesViewOnly = Boolean(life?.unprotected) || inSetup;
  const gateRef = useRef(null);
  const [gatePulse, setGatePulse] = useState(0);
  const pokeGate = useCallback(() => {
    try { gateRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch { /* jsdom */ }
    setGatePulse((n) => n + 1);
  }, []);
  const cooled = cooldownLocked || guardSel.guard === 'locked';
  const [bundle, setBundle] = useState(null);
  const ruleLock = ruleLockNow(bundle?.ruleLock ?? null, guardNow);
  const ruleLocked = Boolean(ruleLock?.locked);
  // Tick every second while a lock or its setup window runs.
  useEffect(() => (ruleLock?.locked || ruleLock?.settling || cooled ? subscribeTick() : undefined), [ruleLock?.locked, ruleLock?.settling, cooled, subscribeTick]);
  const [bundleLoading, setBundleLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);
  // Accordion: at most one rule open at a time.
  const [expandedRuleId, setExpandedRuleId] = useState(null);
  const toggleExpandedRule = useCallback((ruleId) => setExpandedRuleId((cur) => (cur === ruleId ? null : ruleId)), []);

  const load = useCallback(async () => {
    const token = session?.access_token;
    if (!token || !selectedTradingAccountId) { setBundle(null); setBundleLoading(false); return; }
    setBundleLoading(true); setLoadError('');
    try {
      const data = await fetchRulesBundle({ accessToken: token, tradingAccountId: selectedTradingAccountId });
      setBundle(data); setLoadError(''); setReloadNonce((n) => n + 1);
    } catch (e) {
      setLoadError(e?.message || 'Could not load rules'); setBundle(null);
    } finally { setBundleLoading(false); }
  }, [session?.access_token, selectedTradingAccountId]);
  useEffect(() => { const t = setTimeout(load, 0); return () => clearTimeout(t); }, [load]);

  const instanceBySlug = useMemo(() => { const m = new Map(); (bundle?.instances || []).forEach((i) => m.set(i.templateSlug, i)); return m; }, [bundle]);
  const displayRules = useMemo(() => {
    if (!bundle?.templates?.length) return [];
    return bundle.templates.map((t) => {
      const inst = instanceBySlug.get(t.slug);
      return {
        id: t.slug, templateSlug: t.slug, name: t.name, description: t.description,
        hasSavedInstance: Boolean(inst),
        enabled: inst ? inst.enabled !== false : false,
        pendingEnabled: inst?.pendingEnabled ?? null, pendingEffectiveAt: inst?.pendingEffectiveAt ?? null,
        fields: buildFields(t, inst),
      };
    });
  }, [bundle, instanceBySlug]);

  // One plan, and every rule is on it: nothing here is ever behind an upgrade.
  // Whether a rule can be edited follows the lifecycle case (viewOnly).
  const availableRules = displayRules;
  const onCount = availableRules.filter((r) => r.enabled).length;
  const total = availableRules.length;

  // Lock label (spec A3): locked → time left; unlocked → the chosen window.
  const lockTarget = ruleLock?.locked ? ruleLock.lockedUntil : ruleLock?.settling ? ruleLock.locksAt : null;
  const { label: lockLeft, ms: lockMs } = useCountdown(lockTarget);
  const graceShow = Boolean(ruleLock?.settling && !ruleLock?.locked && !cooled);
  const dayMode = ruleLock?.mode === 'day';
  // Said before the click, not learned from a 423 afterwards.
  const lockNote = ruleLocked
    ? 'Turning a rule on adds it to the running lock'
    : dayMode
      ? 'Locks for the day at your first trade'
      : ruleLock?.settling
        ? `Rules lock for ${ruleLock.days} days when the window closes`
        : ruleLock?.days
          ? `Rules lock for ${ruleLock.days} days, 15 minutes after you save`
          : '';
  /*
   * THE FROZEN CARD SAYS WHAT YOU CHOSE, AND WHEN IT ENDS.
   *
   * It used to read "On and frozen by your rule lock — you chose this window",
   * which is true and useless: it names neither the window nor the date, so
   * someone looking at a rule they cannot edit learns nothing they can act on
   * and has no idea how long they are waiting.
   *
   * Three facts, in the order they are wanted: how long it releases in, that
   * THEY picked that length and when, and the way out if they picked wrong.
   * Leading with their own decision matters — a lock reads as the product
   * doing something to you unless the sentence reminds you it was your call.
   */
  const frozenNote = dayMode
    ? {
        title: 'Set for today\u2019s session',
        body: 'You have traded today, so the rules that are on hold until your daily reset. Tomorrow, set them before your first trade.',
      }
    : {
        title: ruleLock?.lockedUntil
          ? `Frozen until ${fmtLockDate(ruleLock.lockedUntil)}`
          : 'Frozen by your rule lock',
        body: ruleLock?.days
          ? `You chose a ${ruleLock.days}-day lock the last time you saved your rules.`
          : 'You chose this window the last time you saved your rules.',
      };

  /*
   * THE LOCKOUT CARD, SAID WITHOUT REFERENCE TO ANOTHER FEATURE.
   *
   * It read "Different lock, different reason: this one stops you trading…",
   * which only parses if you already know there are two kinds of lock and that
   * the other one is explained on a different card. Someone who has never set
   * a rule lock has nothing to compare it to — it is a sentence written by
   * someone holding both concepts at once.
   *
   * And it never said when the lockout ends, which is the only thing a
   * locked-out person actually wants to know.
   */
  const cooldownNote = {
    title: cooldownUntilMs
      ? `Locked out until ${fmtLockDate(new Date(cooldownUntilMs).toISOString())}`
      : 'Locked out',
    body: `${
      cooldownReason === 'manual' || cooldownReason === 'manual_lock'
        ? 'You armed the kill switch yourself.'
        : cooldownReason
          ? `Your ${String(cooldownReason).replace(/[_-]+/g, ' ')} rule stopped trading on this account.`
          : 'A rule stopped trading on this account.'
    } Rules cannot be edited while a lockout runs \u2014 raising the limit that locked you would be a way straight out of it.`,
  };

  const firstLock = (bundle?.instances ?? []).length <= 1;
  const graceSec = Math.floor(lockMs / 1000);
  // MM:SS inside the hour; d/h/m beyond it (never a five-digit minute count).
  const graceClock = graceSec >= 3600 ? lockLeft : `${String(Math.floor(graceSec / 60)).padStart(2, '0')}:${String(graceSec % 60).padStart(2, '0')}`;

  const showSkeleton = Boolean(session?.access_token) && !loadError && (accountsLoading || (Boolean(selectedTradingAccountId) && bundleLoading));

  const rowProps = (rule) => ({
    key: `${rule.id}-${reloadNonce}`, rule, accessToken: session?.access_token, tradingAccountId: selectedTradingAccountId,
    isRetail: bundle?.isRetail, onSaved: load, cooled, ruleLocked, lockNote, frozenNote, cooldownNote, enforcement: guardSel.enforcement,
    expanded: expandedRuleId === rule.id, onToggleExpand: () => toggleExpandedRule(rule.id),
    viewOnly: rulesViewOnly,
    viewOnlyWhy: inSetup ? 'setup' : 'plan',
    onViewOnlyPoke: inSetup ? pokeGate : undefined,
    // Shark settles in INR. Without this the amount fields and summaries show
    // a dollar sign beside a number the engine enforces as rupees.
    currency: selectedAccount?.accountCurrency,
  });

  /* Open one rule from anywhere on the page (a tile, the hero). */
  const openRule = (id) => {
    setExpandedRuleId(id);
    setTimeout(() => { try { document.getElementById(`rule-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch { /* jsdom */ } }, 30);
  };
  const sym = currencySymbol(selectedAccount?.accountCurrency);
  const ruleOf = (id) => availableRules.find((r) => r.id === id) ?? null;
  const valuesOf = (r) => {
    const v = Object.fromEntries((r?.fields ?? []).map((f) => [f.key, f.value]));
    if ((r?.fields ?? []).some((f) => f.key === 'mode' && !f.selectable)) v.mode = bundle?.isRetail ? 'amount' : 'percent';
    return v;
  };
  const loaded = Boolean(bundle) && !showSkeleton;
  const supportLink = (msg, label) => (
    <button type="button" onClick={() => openSupport(msg)} style={sx('display:inline;padding:0;border:0;background:none;font:inherit;font-weight:700;color:var(--mint);text-decoration:underline;cursor:pointer')}>{label}</button>
  );

  /* ── The one status, said big (same build as Overview) ──────────────── */
  let hero = null;
  /* The ring beside the status: the three rules that end a bad day (loss
     limit, trade cap, close after losses), how many of them are on. */
  const core = ['daily-loss', 'max-trades-day', 'close-after-losses'].map(ruleOf).filter(Boolean);
  const coreOn = core.filter((r) => r.enabled).length;
  const coreRing = core.length ? { pct: (coreOn / core.length) * 100, text: `${coreOn}/${core.length}`, label: 'key rules on' } : null;
  if (loaded && !inSetup) {
    const onOf = `${onCount} of ${total} rules on`;
    if (rulesViewOnly) {
      hero = {
        tone: 'neutral', icon: 'eye', word: 'Not enforced', big: `${onCount} of ${total}`, ring: coreRing,
        line: 'Your rules are saved. They act on your trades again once your plan is on.',
        action: life?.band?.cta && life?.band?.to ? { label: life.band.cta, to: life.band.to } : { label: 'Choose a plan', to: '/dashboard/account/billing' },
      };
    } else if (cooled) {
      /* No clock here. The countdown lives on Live guard (and in the top
         bar on every page); three pages each ticking the same lock was
         noise. This card says what the lock means for THIS page. */
      hero = {
        tone: 'red', icon: 'lock', word: 'Locked out', chip: onOf,
        big: 'Rules are frozen', small: true,
        line: cooldownUntilMs ? `Trading resumes ${formatResumes(cooldownUntilMs)}. Nothing here can change until then.` : 'Nothing here can change until trading resumes.',
        action: { label: 'See the countdown', to: '/dashboard/live' },
        why: <>{cooldownNote.body} {supportLink('My account is locked out and I would like it released early.\n\nReason: ', 'Ask support to release it')} · we usually reply within 30 minutes.</>,
      };
    } else if (onCount > 0 && guardSel.enforcement === 'unprotected' && (guardSel.gaps ?? []).some((x) => x.key === 'key' || x.key === 'setup')) {
      /* Rules on, but nothing can act: the key is not working. The rows say
         "Not working yet"; this card says why and where to fix it. */
      const fix = guardSel.gap?.cta && guardSel.gap?.to ? { label: guardSel.gap.cta, to: guardSel.gap.to } : { label: 'Reconnect key', to: '/dashboard/connect' };
      hero = {
        tone: 'red', icon: 'key', word: 'Not working', big: `${onCount} of ${total}`, ring: coreRing,
        line: usesDeltaSignIn(selectedAccount?.propFirmSlug, guardSel?.connection)
          ? 'rules on, but Delta is not connected, so no rule can act on your trades.'
          : 'rules on, but your key is not connected, so no rule can act on your trades.',
        action: fix,
      };
    } else if (ruleLocked) {
      hero = {
        tone: 'mint', icon: 'lock', word: dayMode ? 'Set for today' : 'Frozen', chip: onOf,
        big: <BigClock ms={lockMs} />,
        /* How much of the lock you chose is still to run. A day lock has no
           start we know, so it keeps the plain clock. */
        ring: !dayMode && ruleLock?.days && ruleLock?.lockedUntil ? { pct: (lockMs / (ruleLock.days * 86_400_000)) * 100, label: 'of lock left' } : null,
        line: dayMode
          ? 'until your daily reset. You can still turn on a rule that is off.'
          : `left on the ${ruleLock?.days ? `${ruleLock.days}-day ` : ''}lock you chose. You can still turn on a rule that is off.`,
        why: <>{dayMode
          ? 'You have traded today, so the rules that are on hold until the daily reset. Tomorrow, set your rules before your first trade.'
          : 'You can read every rule but not change one, not even to make it stricter. That is the point of the lock: no changes in the heat of the moment.'}{' '}
          {supportLink(`I'd like my rule lock released early. It's locked until ${fmtLockDate(ruleLock?.lockedUntil)}. Reason: `, 'Need it lifted? Ask support')}
          <span style={sx('display:block;margin-top:8px')}><VideoLink lesson="rule-lock" label="Rule lock explained" source="rules_lock" /></span></>,
      };
    } else if (graceShow) {
      hero = {
        tone: 'amber', icon: 'alert', word: 'Setup window', chip: onOf,
        big: graceClock,
        bar: { pct: (lockMs / SETTLE_MS) * 100 },
        ring: { pct: (lockMs / SETTLE_MS) * 100, label: 'of window left' },
        line: `Change anything you like. When the clock runs out your rules lock for ${ruleLock?.days ? `${ruleLock.days} days` : 'the session'}.`,
        action: { label: 'Change the lock', to: '/dashboard/live' },
        why: firstLock ? 'First time setting rules, so you get fifteen minutes to adjust freely before the lock takes hold.' : 'You saved just now, so you have fifteen minutes to finish any other changes before the lock takes hold.',
      };
    } else if (onCount === 0) {
      hero = {
        tone: 'amber', icon: 'alert', word: 'No rules on', big: `0 of ${total}`, ring: coreRing,
        line: 'Nothing stops a bad day yet. Start with a daily loss limit.',
        action: ruleOf('daily-loss') ? { label: 'Set a loss limit', onClick: () => openRule('daily-loss') } : null,
      };
    } else if (guardSel.enforcement === 'loading') {
      /* No verdict before data: the key and plan are still being checked. */
      hero = { tone: 'neutral', icon: 'shield', word: 'Checking', big: `${onCount} of ${total}`, line: `rules on. Checking your ${usesDeltaSignIn(selectedAccount?.propFirmSlug, guardSel?.connection) ? 'connection' : 'key'}\u2026` };
    } else if (guardSel.enforcement === 'watching') {
      hero = guardSel.readOnly
        ? {
            tone: 'amber', icon: 'eye', word: 'Alerts only', big: `${onCount} of ${total}`, ring: coreRing,
            line: 'rules on. Your key is read-only, so rules alert but cannot close trades.',
            action: { label: 'Replace key', to: '/dashboard/connect' },
          }
        : {
            tone: 'amber', icon: 'eye', word: 'Alerts only', big: `${onCount} of ${total}`, ring: coreRing,
            line: 'rules on. Your plan does not let us close trades right now, so rules only alert.',
            action: { label: 'Plan & billing', to: '/dashboard/account/billing' },
          };
    } else {
      hero = {
        tone: 'mint', icon: 'shield', word: 'Protected', big: `${onCount} of ${total}`, ring: coreRing,
        line: ruleLock?.days
          ? `rules on. They lock for ${ruleLock.days} days, 15 minutes after you save.`
          : dayMode ? 'Rules are set for the day once you take your first trade.' : 'Changes you save apply right away.',
      };
    }
  }

  /* ── Four tiles: the numbers that stop a bad day, tap to open the rule ── */
  /* Today, from the engine's own row: shown on a tile only once the server
     has answered and the key is live, never a guess. */
  const live = guardSel.keyLive === false || liveRow?.source !== 'server' ? null : liveRow;
  const today = sessionOf(live, bundle);
  const tradesToday = live?.tradeCountToday ?? null;
  const tile = (id, icon, label, fmt, more) => {
    const r = ruleOf(id);
    if (!r) return null;
    if (!r.enabled) return { icon, tone: 'amber', label, value: 'None set', fg: 'var(--ov-warn)', sub: 'Tap to set one', onClick: () => openRule(id) };
    const v = valuesOf(r);
    const [value, sub] = fmt(v);
    return { icon, tone: 'mint', label, value, sub, onClick: () => openRule(id), ...(more?.(v) ?? null) };
  };
  const lossUsed = () => {
    if (today.lossLimit == null || today.budgetPct == null) return null;
    const p = today.budgetPct;
    return {
      sub: `${fmtMoney(today.budgetUsed, today.currency, { decimals: 0 })} used today`,
      bar: p, barColor: p >= 80 ? 'var(--red-solid)' : p >= 50 ? 'var(--ov-warn-solid)' : 'var(--ink-2)',
      subFg: p >= 80 ? 'var(--red)' : undefined,
    };
  };
  const capUsed = (v) => {
    const cap = Number(v.maxTrades);
    if (tradesToday == null || !cap || cap > 30) return null;
    const over = tradesToday >= cap;
    return {
      sub: `${tradesToday} used today`, subFg: over ? 'var(--red)' : undefined,
      pips: Array.from({ length: cap }, (_, i) => (i < tradesToday ? (over ? 'var(--red-solid)' : 'var(--ink-2)') : false)),
    };
  };
  const tiles = loaded && !inSetup ? [
    tile('daily-loss', 'limit', 'Loss limit', (v) => [v.mode === 'amount' ? `${sym}${Number(v.dailyLossAmount).toLocaleString()}` : `${v.dailyLossPct}%`, 'a day'], lossUsed),
    tile('max-trades-day', 'trades', 'Trade cap', (v) => [`${v.maxTrades}`, 'trades a day'], capUsed),
    tile('close-after-losses', 'streak', 'Losses in a row', (v) => [`${v.consecutiveLosses} in a row`, `then a ${v.cooldownHours}h break`]),
    {
      icon: 'lock', tone: ruleLocked ? 'mint' : 'neutral', label: 'Rule lock', to: '/dashboard/live',
      value: dayMode ? (ruleLocked ? 'Today' : 'Daily') : ruleLock?.days ? `${ruleLock.days} days` : 'Off',
      sub: dayMode ? (ruleLocked ? 'Set until the reset' : 'Set at your first trade') : ruleLocked ? 'Frozen now' : ruleLock?.days ? 'after you save' : 'Change on Live guard',
    },
  ].filter(Boolean) : [];

  const onRules = availableRules.filter((r) => r.enabled);
  const offRules = availableRules.filter((r) => !r.enabled);
  const groupHead = (icon, tone, title, n) => (
    <div style={sx('display:flex;align-items:center;gap:9px;margin:0 0 10px')}>
      <span style={sx('display:grid;place-items:center;width:24px;height:24px;border-radius:50%', tone === 'mint' ? { background: 'var(--mint-tint)', color: 'var(--mint)' } : { background: 'var(--surface-3)', color: 'var(--ink-3)' })}><OvIcon name={icon} size={13} stroke={2.6} /></span>
      <h2 style={sx("margin:0;font:600 16px/1.2 'Space Grotesk',sans-serif;letter-spacing:-.015em")}>{title}</h2>
      <span style={sx('font-size:12.5px;font-weight:600;color:var(--ink-3)')}>{n}</span>
    </div>
  );

  return (
    <div className="ovx" style={sx('animation:tgxSlide .22s ease-out')}>
      <div style={sx('margin-bottom:16px;max-width:78ch')}>
        <h1 style={sx("margin:0;font:600 26px/1.1 'Space Grotesk',sans-serif;letter-spacing:-.03em")}>Rules</h1>
        <DailyResetLine account={selectedAccount} />
      </div>

      {inSetup && <SetupGate ref={gateRef} pulse={gatePulse} lifeId={life.id} keyState={keyStateOf(guardSel?.connection)} signIn={usesDeltaSignIn(selectedAccount?.propFirmSlug, guardSel?.connection)} onGo={() => navigate('/dashboard/setup')} />}

      {loadError && <p style={sx('margin:0 0 16px;font-size:12.5px;color:var(--ov-warn)')}>{loadError}</p>}

      {session?.access_token && !accountsLoading && accounts.length === 0 && (
        <p style={sx('margin:0 0 16px;padding:13px 15px;border:1px solid var(--line);border-radius:12px;background:var(--surface-2);font-size:12.5px;color:var(--ink-2)')}>
          Add a trading account to save rules for it. <Link to="/dashboard/account/trading" style={sx('color:var(--mint);font-weight:700;text-decoration:underline')}>Trading accounts</Link>
        </p>
      )}

      {hero && (
        <div className="ovx-top">
          <Hero hero={hero} />
          {tiles.length > 0 && <div className="rx-tiles"><Tiles tiles={tiles} /></div>}
        </div>
      )}

      {!showSkeleton && <OutcomeLegend />}
      {showSkeleton ? (
        <div style={sx('border:1px solid var(--line);border-radius:22px;background:var(--surface);box-shadow:var(--shadow-card);overflow:hidden')}>
          {[0, 1, 2, 3].map((i) => <div key={i} style={sx('height:64px;border-bottom:1px solid var(--line);background:var(--surface-2);animation:tgxPulse 1.4s ease-in-out infinite')} />)}
        </div>
      ) : (
        <>
          {onRules.length > 0 && (
            <section aria-label="Rules that are on" style={sx('margin-bottom:20px')}>
              {groupHead('check', 'mint', 'On', onRules.length)}
              <div className="rx-group" style={sx('border:1px solid var(--line);border-radius:22px;background:var(--surface);box-shadow:var(--shadow-card);overflow:hidden')}>
                {onRules.map((rule) => <RuleRow {...rowProps(rule)} />)}
              </div>
            </section>
          )}
          {offRules.length > 0 && (
            <section aria-label="Rules that are off" style={sx('margin-bottom:20px')}>
              {groupHead('off', 'neutral', 'Off', offRules.length)}
              <div className="rx-group" style={sx('border:1px solid var(--line);border-radius:22px;background:var(--surface);box-shadow:var(--shadow-card);overflow:hidden')}>
                {offRules.map((rule) => <RuleRow {...rowProps(rule)} startHere={onCount === 0 && !rulesViewOnly && rule.id === 'daily-loss'} />)}
              </div>
            </section>
          )}
        </>
      )}

      {/* Read once, then never again: below the rules, not above them. */}
      <section style={sx('margin-bottom:18px;border:1px solid var(--line);border-radius:22px;background:var(--surface);box-shadow:var(--shadow-card);overflow:hidden')}>
        <div style={sx('display:flex;align-items:center;gap:12px;padding:15px 21px;border-bottom:1px solid var(--line)')}>
          <h2 style={sx("margin:0;font:600 15px/1.2 'Space Grotesk',sans-serif;letter-spacing:-.015em")}>How your protection fits together</h2>
        </div>
        <div className="rt-explain" style={sx('display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr))')}>
          {[
            ['1', 'Switch on the rules you want', <>Every rule is off until you turn it on. Off rules do nothing at all — no alerts, no closing. Start with two.<span style={sx('display:block;margin-top:9px')}><VideoLink lesson="set-up-rules" label="How to set up your kill switch" source="rules_setup" /></span></>],
            ['2', 'Rule lock holds them there', <>Rules that are <strong style={sx('color:var(--ink);font-weight:700')}>on</strong> freeze for the window you pick — 7 days by default. Rules that are <strong style={sx('color:var(--ink);font-weight:700')}>off</strong> can always be turned on.<span style={sx('display:block;margin-top:9px')}><VideoLink lesson="rule-lock" label="Rule lock explained" source="rules_lock" /></span></>],
            ['3', 'Killswitch is the manual one', <>Separate from rules. It stops you trading this account for a few hours, whatever your rules say. Set it on <button type="button" onClick={() => navigate('/dashboard/live')} style={sx('padding:0;border:0;background:none;color:var(--mint);font:inherit;font-weight:700;text-decoration:underline')}>Live guard</button>.</>],
          ].map(([n, title, body], idx) => (
            <div key={n} className="rt-explain__card" style={sx('padding:17px 21px', idx < 2 ? { borderRight: '1px solid var(--line)' } : {})}>
              <div style={sx('display:flex;align-items:center;gap:9px;margin-bottom:8px')}>
                <span style={sx("width:22px;height:22px;flex:none;border-radius:7px;background:var(--surface-3);display:grid;place-items:center;font:600 11px/1 'Space Grotesk',sans-serif;color:var(--ink-2)")}>{n}</span>
                <span style={sx('font-size:13.5px;font-weight:600')}>{title}</span>
              </div>
              <p style={sx('margin:0;font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>{body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/* The one step setup still needs, above the rules it unlocks. */
const SETUP_STEP_NAMES = ['Exchange', 'Key', 'Discipline score', 'Rules', 'Plan'];
function setupGateCopy(lifeId, keyState, signIn = false) {
  /* MetaTrader connects first, then the plan step (8 Dec 2026). */
  if (lifeId === 'mn') return { step: 2, title: 'Connect MetaTrader to use these rules', body: 'Finish setup: connect MetaTrader on MetaApi’s secure page, then switch protection on. About a minute.', cta: 'Continue setup' };
  if (lifeId === 'ms') return { step: 4, title: 'Switch protection on to use these rules', body: 'MetaTrader is connected. Finish the plan step in setup and every rule below switches on.', cta: 'Continue setup' };
  if (lifeId === 'mk') return { step: 2, title: 'Connect MetaTrader to use these rules', body: 'Your plan is paid. Connect MetaTrader on MetaApi’s secure page and the rules below act on it.', cta: 'Connect MetaTrader' };
  if (lifeId === 's0') return { step: 1, title: 'Add your trading account to use these rules', body: 'Pick your exchange and name the account — about a minute. Every rule below switches on with your plan.', cta: 'Continue setup' };
  if (lifeId === 's2' && signIn) {
    return keyState === 'failed'
      ? { step: 2, title: 'Sign in with Delta again to use these rules', body: 'The Delta sign-in stopped working, so no rule can act on your trades. Sign in again, then choose a plan.', cta: 'Sign in again' }
      : { step: 2, title: 'Connect Delta to use these rules', body: 'Rules act through your Delta account — closing positions and locking the account when a limit is hit. About half a minute.', cta: 'Connect Delta' };
  }
  if (lifeId === 's2') {
    return keyState === 'failed'
      ? { step: 2, title: 'Reconnect your key to use these rules', body: 'Your key is disconnected, so no rule can act on your trades. Reconnect it, then choose a plan.', cta: 'Reconnect key' }
      : { step: 2, title: 'Connect your exchange key to use these rules', body: 'Rules act through your key — closing positions and locking the account when a limit is hit. About two minutes.', cta: 'Connect key' };
  }
  /* Connected, no plan: step 5 of 5, the same number the line under the logo
     gives (lifecycle s3). Since 27 Dec 2026: exchange, key, score, rules, plan. */
  return { step: 5, title: 'Your rules switch on with your plan', body: `${signIn ? 'Delta is' : 'Your key is'} connected. Start your free trial or choose Pro, then switch on the rules you want and set your limits.`, cta: 'Choose a plan' };
}

const SetupGate = forwardRef(function SetupGate({ lifeId, keyState, signIn = false, pulse, onGo }, ref) {
  const c = setupGateCopy(lifeId, keyState, signIn);
  return (
    <NoticeCard
      ref={ref}
      key={pulse}
      className={pulse ? 'rt-gate--poke' : ''}
      /* MetaTrader setup has 5 steps; crypto and Exness have 6 (plan first, 30 Nov 2026). */
      eyebrow={`Setup · step ${c.step} of ${lifeId === 'ms' || lifeId === 'mk' || lifeId === 'mn' ? 4 : 5}`}
      title={c.title}
      body={c.body}
      cta={{ label: c.cta, onClick: onGo }}
      style={{ marginBottom: 18 }}
    >
      <ol aria-label="Setup progress" style={sx('margin:14px 0 0;padding:0;list-style:none;display:flex;gap:6px;max-width:420px')}>
        {SETUP_STEP_NAMES.map((stepName, i) => {
          const name = signIn && stepName === 'Key' ? 'Delta' : stepName;
          const done = i < c.step - 1;
          const here = i === c.step - 1;
          return (
            <li key={name} title={name} aria-current={here ? 'step' : undefined} style={sx('flex:1;height:5px;border-radius:999px', { background: done ? 'var(--mint-solid)' : here ? 'var(--mint-line)' : 'var(--surface-3)' })}>
              <span style={sx('position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)')}>{name}{done ? ' — done' : here ? ' — next' : ''}</span>
            </li>
          );
        })}
      </ol>
    </NoticeCard>
  );
});
