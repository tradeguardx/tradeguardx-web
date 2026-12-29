import TradingHoursNotice from '../components/dashboard/TradingHoursNotice';
import { useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTradingAccounts } from '../context/TradingAccountContext';
import { useGuard, useSelectedLiveRow } from '../context/GuardContext';
import { useShare } from '../context/ShareContext';
import { SkeletonValue } from '../components/dashboard/shell/DashboardSkeleton';
import ShareCardsStrip from '../components/share/ShareCardsStrip';
import { sessionOf, fmtMoney, ruleConfig } from '../lib/session';
import { fetchJournalTrades } from '../api/tradesApi';
import { ICON } from '../components/dashboard/shell/icons';
import { sx } from '../components/dashboard/shell/sx';
import SetupVideoHelp from '../components/dashboard/SetupVideoHelp';
import { heroOf, pillOf } from '../components/dashboard/shell/lifecycleShell';
import { formatResumes, lockReasonLabel } from '../components/dashboard/shell/format';
import { RULE_LOCKS } from '../lib/guard';
import { getUserZone } from '../lib/userZone';
import { nextResetAt } from '../lib/dailyReset';
import { brokerLabel, instrumentOf } from '../lib/labels';
import { resolveAmount } from '../components/dashboard/RuleStatusCards';
import { BigClock, CountUp, DayChart, Hero, NextStep, RevengeCard, SetupRow, Tiles, TradeList } from '../components/dashboard/overview/OverviewParts';
import { readRevengeScore } from '../lib/revengeCache';

export default function OverviewPage() {
  const { session, user } = useAuth();
  const { selectedAccount, selectedTradingAccountId, accountsLoading } = useTradingAccounts();
  const { selected: g, life, now, subscribeTick } = useGuard();
  const { openShare, items: shareItems, awards: shareAwards, canShare } = useShare();
  const accessToken = session?.access_token;
  const liveRow = useSelectedLiveRow();
  // No key: the row holds the last values the engine wrote, not today's.
  const live = g.keyLive === false ? null : liveRow;
  const s = useMemo(() => sessionOf(live, g.rules), [live, g.rules]);
  const waiting = g.keyLive !== false && liveRow?.source !== 'server';
  const cur = s.currency ?? selectedAccount?.accountCurrency ?? 'USD';

  /* Recent trades, kept with the account they were read for: another
     account's trades never show under this one's name. */
  const [tradesS, setTradesS] = useState({ id: null, v: null });
  const trades = tradesS.id === selectedTradingAccountId ? tradesS.v : null;
  const liveCount = live?.tradeCountToday ?? null;
  useEffect(() => {
    if (!accessToken || !selectedTradingAccountId) return undefined;
    const ctrl = new AbortController();
    const id = selectedTradingAccountId;
    fetchJournalTrades({ accessToken, tradingAccountId: id, limit: 60, signal: ctrl.signal })
      .then((r) => !ctrl.signal.aborted && setTradesS({ id, v: Array.isArray(r) ? r : r?.trades ?? [] }))
      .catch(() => !ctrl.signal.aborted && setTradesS({ id, v: [] }));
    return () => ctrl.abort();
    // Re-read when the engine counts a new trade.
  }, [accessToken, selectedTradingAccountId, liveCount]);

  const locked = g.guard === 'locked';
  /* A minute clock of its own for "day resets in": the guard's `now` only
     moves when something happens on the account. */
  const [minute, setMinute] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setMinute(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  const [setupOpen, setSetupOpen] = useState(false);
  useEffect(() => (locked ? subscribeTick() : undefined), [locked, subscribeTick]);

  const noAccount = !accountsLoading && !selectedAccount;

  /*
   * ONBOARDING IS NOT DONE UNTIL THE GUARD CAN ACT.
   *
   * Having an account is step two of four. Treating it as the finish line
   * meant someone who created one and clicked Overview was dropped here with
   * the flow gone — an account, no key, no subscription, and nothing watching
   * anything. The three gaps below are the remaining steps, so Overview hands
   * them back to the flow until all of them are closed.
   *
   * `tgx_setup_dismissed` is the escape. Someone who pressed "Not now — leave
   * the guard off" has made a decision, and bouncing them to a price every
   * time they click Overview would be badgering rather than helping. The
   * banner keeps saying so; the redirect stops.
   */
  const setupGaps = ['setup', 'key', 'billing'];
  const setupIncomplete = Boolean(g?.gaps?.some((x) => setupGaps.includes(x.key)));
  let setupDismissed = false;
  try {
    setupDismissed = typeof window !== 'undefined' && window.localStorage?.getItem('tgx_setup_dismissed') === '1';
  } catch {
    /* Private window or blocked storage — treat as not dismissed. */
  }

  // ── today, from the account's own day ─────────────────────────────────
  const resetAt = selectedAccount ? nextResetAt(selectedAccount, now) : null;
  const dayStart = resetAt ? resetAt - 86_400_000 : null;
  const today = useMemo(() => {
    if (!trades || dayStart == null) return null;
    return trades
      .filter((t) => t?.closedAt && new Date(t.closedAt).getTime() >= dayStart)
      .map((t) => {
        const pnl = Number(t.realizedPnl ?? t.pnl ?? t.netPnl);
        const side = String(t.side ?? '').toUpperCase();
        return { key: t.tradeUid ?? t.id ?? `${t.symbol}-${t.closedAt}`, symbol: t.symbol, t: new Date(t.closedAt).getTime(), pnl, long: side === 'BUY' || side === 'LONG' };
      })
      .sort((a, b) => a.t - b.t);
  }, [trades, dayStart]);
  const points = useMemo(() => {
    if (!today) return null;
    let cum = 0;
    return today.filter((r) => Number.isFinite(r.pnl)).map((r) => { cum += r.pnl; return { t: r.t, cum, pnl: r.pnl }; });
  }, [today]);
  const won = today ? today.filter((r) => r.pnl > 0).length : 0;
  const lost = today ? today.filter((r) => r.pnl < 0).length : 0;
  const worst = today && today.length ? today.reduce((a, r) => (r.pnl < a.pnl ? r : a), today[0]) : null;

  // ── rules ─────────────────────────────────────────────────────────────
  const instances = g.rules?.instances ?? [];
  const rulesOn = instances.filter((r) => r.enabled !== false).length;
  const ruleIsOn = (slug) => instances.some((r) => r.templateSlug === slug && r.enabled !== false);
  const lossOn = Boolean(s.lossLimit) || ruleIsOn('daily-loss');
  const capOn = ruleIsOn('max-trades-day');
  const cap = Number(ruleConfig(g.rules, 'max-trades-day')?.maxTrades) || null;
  const tradesToday = liveCount ?? today?.length ?? null;
  const budgetLeft = s.lossLimit ? Math.max(0, s.lossLimit - s.budgetUsed) : null;
  const lifeOff = Boolean(life && (life.ended || life.setup));

  /* With no loss limit: what the default one would have done today, from
     today's own trades. Null unless it would really have stopped the day. */
  const lossHint = useMemo(() => {
    if (lossOn || !points?.length) return null;
    const tpl = (g.rules?.templates ?? []).find((t) => t.slug === 'daily-loss');
    const defaults = Object.fromEntries((tpl?.definition?.fields ?? []).map((f) => [f.key, f.value]));
    const limit = resolveAmount(defaults, s.dayBase, 'dailyLossAmount', 'dailyLossPct');
    if (!limit) return null;
    const last = points[points.length - 1].cum;
    const hit = points.find((p) => p.cum <= -limit);
    return hit && last < -limit ? { limit, at: hit.t, kept: -limit - last } : null;
  }, [lossOn, points, g.rules, s.dayBase]);

  // ── the hero: colour + icon + one word, then one big thing ────────────
  const manual = g.lockReason === 'manual';
  const lockName = manual ? null : RULE_LOCKS[g.lockReason]?.name ?? (g.lockReason && lockReasonLabel(g.lockReason) !== 'Rule' ? lockReasonLabel(g.lockReason) : null);
  const venue = selectedAccount ? brokerLabel(selectedAccount.propFirmSlug) : 'your exchange';
  let hero;
  if (locked) {
    hero = {
      tone: 'red', icon: 'lock', word: 'Locked',
      chip: manual ? 'You started it' : lockName ? `By ${lockName}` : null,
      big: <BigClock ms={g.lockRemainingMs} />,
      line: g.lockUntil ? `Trading resumes ${formatResumes(g.lockUntil)}` : null,
      why: `${RULE_LOCKS[g.lockReason]?.why ?? ''} ${g.readOnly ? 'This key is read-only, so we can\u2019t close what you open. The lock is a promise to yourself.' : 'Anything you open is closed straight away. Rules and the key can\u2019t be changed until it ends.'} There is no button that ends it early.`.trim(),
    };
  } else if (!g.loaded) {
    hero = { tone: 'neutral', icon: 'shield', word: 'Checking', big: <SkeletonValue w="5ch" label="Loading guard state" />, line: 'Reading this account\u2026' };
  } else if (lifeOff || (g.guard === 'unprotected' && g.gap && g.gap.key !== 'rules')) {
    const p = pillOf(life, g.describe, g.guard);
    const h = heroOf(life, g.describe, g.guard);
    const action = life?.band?.cta && life?.band?.to ? { label: life.band.cta, to: life.band.to } : g.gap?.cta ? { label: g.gap.cta, to: g.gap.to } : null;
    hero = { tone: p.tone === 'mint' ? 'amber' : p.tone, icon: 'alert', word: 'Not protected', big: lifeOff ? h.title : (g.gap?.title ?? 'Setup isn\u2019t finished'), small: true, action, why: h.sub };
  } else if (g.guard === 'watching') {
    hero = {
      tone: 'amber', icon: 'eye', word: 'Alerts only',
      big: g.readOnly ? 'This key can\u2019t close trades' : 'Your plan has ended', small: true,
      line: g.readOnly ? 'You get alerts. Nothing is closed for you.' : 'Your rules are kept. Nothing is enforced.',
      action: g.describe.cta ? { label: g.describe.cta, to: g.describe.to } : null,
      why: g.describe.sub,
    };
  } else if (rulesOn === 0) {
    hero = {
      tone: 'amber', icon: 'alert', word: 'Not protected',
      big: 'No rules on', line: 'Turn one on and the guard starts watching.',
      action: { label: 'Turn on a rule', to: '/dashboard/rules' },
    };
  } else if (!lossOn) {
    /* Rules are on, but not the one that ends a bad day. This used to read
       "Protected" in green with a small amber tile beside it: the main thing
       missing was the quietest thing on the page (26 Dec 2026). */
    const others = `${rulesOn} other ${rulesOn === 1 ? 'rule is' : 'rules are'} on`;
    hero = {
      tone: 'amber', icon: 'alert', word: 'No loss limit', noLimit: true,
      chip: `${rulesOn} ${rulesOn === 1 ? 'rule' : 'rules'} on`,
      big: 'Nothing ends a bad day yet', small: true,
      line: lossHint
        ? `A ${fmtMoney(lossHint.limit, cur, { decimals: 0 })} daily loss limit would have stopped you at ${timeLabel(lossHint.at)} today and kept about ${fmtMoney(lossHint.kept, cur, { decimals: 0 })}.`
        : `Your ${others}, but no rule closes your trades and locks the day once the losses add up.`,
      action: { label: 'Set a loss limit', to: '/dashboard/rules' },
      why: `A daily loss limit is the rule that stops the day: when today\u2019s loss reaches the amount you choose, we close your positions and lock the account until the day resets. Your rules run on our servers, even with this tab closed.`,
    };
  } else {
    const used = s.budgetPct ?? 0;
    const tone = used >= 80 ? 'red' : used >= 50 ? 'amber' : 'mint';
    hero = {
      tone, icon: 'shield', word: tone === 'mint' ? 'Protected' : 'Near your limit',
      chip: `${rulesOn} ${rulesOn === 1 ? 'rule' : 'rules'} on`,
      ...(waiting
        ? { big: <SkeletonValue w="5ch" label="Loading loss budget" />, line: 'Reading today\u2019s figures\u2026' }
        : budgetLeft != null
          ? { big: <CountUp value={budgetLeft} format={(n) => fmtMoney(n, cur, { decimals: 0 })} />, line: `left of today\u2019s ${fmtMoney(s.lossLimit, cur, { decimals: 0 })} loss limit`, bar: { pct: 100 - used }, ring: { pct: 100 - used, label: 'of limit left' } }
          : cap && tradesToday != null
            ? { big: `${Math.max(0, cap - tradesToday)} trades left`, line: `of ${cap} today`, bar: { pct: (Math.max(0, cap - tradesToday) / cap) * 100 }, ring: { pct: (Math.max(0, cap - tradesToday) / cap) * 100, label: 'of trades left' } }
            : { big: 'Watching', line: 'Every fill is checked against your rules.' }),
      why: `We can\u2019t stop an order being placed in ${venue}\u2019s own app. We close it straight after it opens, then check you are flat. Your rules run on our servers, even with this tab closed.`,
    };
  }

  /* A loss under one cent used to print as a red "$0.00" beside "2 lost",
     while the chart below said −$0.01. Sub-cent amounts get a third decimal,
     so every card on the page tells the same story. */
  const money = (v) => fmtMoney(v, cur, { sign: true, decimals: v && Math.abs(v) < 0.005 && Math.abs(v) >= 0.0005 ? 3 : 2 });
  const flatDay = (v) => v == null || Math.abs(v) < 0.0005;

  // ── Today: four tiles ─────────────────────────────────────────────────
  const msToReset = resetAt ? Math.max(0, resetAt - Math.max(minute, now ?? 0)) : null;
  const resetIn = msToReset == null ? null : durationLabel(msToReset);
  const dayPct = msToReset == null ? null : Math.max(0, Math.min(100, 100 - (msToReset / 86_400_000) * 100));
  const noKey = g.keyLive === false;
  const pnl = s.pnl;
  const closesDiffer = today != null && tradesToday != null && today.length !== tradesToday;
  const tiles = [
    {
      icon: 'wallet', label: 'P&L today',
      tone: flatDay(pnl) ? 'neutral' : pnl < 0 ? 'red' : 'mint',
      fg: pnl == null ? 'var(--ink-3)' : flatDay(pnl) ? 'var(--ink)' : pnl < 0 ? 'var(--red)' : 'var(--mint)',
      dir: noKey || waiting || flatDay(pnl) ? null : pnl > 0 ? 'up' : 'down',
      value: noKey ? '\u2014' : waiting ? <SkeletonValue w="4ch" label="Loading today's P&L" /> : pnl == null ? '\u2014' : <CountUp value={pnl} format={money} />,
      sub: noKey ? 'No key connected' : null,
      /* The day's line under the number: real closed trades only. */
      /* No line on a day the number above calls flat: it would be a grey
         slope under "$0.00". */
      spark: !noKey && !waiting && !flatDay(pnl) && points && points.length > 1 ? points.map((p) => p.cum) : null,
      sparkColor: pnl < 0 ? 'var(--red-solid)' : 'var(--mint-solid)',
    },
    {
      icon: 'trades', label: 'Trades', tone: 'neutral', to: '/dashboard/trades',
      value: tradesToday == null ? '\u2014' : cap ? `${tradesToday} of ${cap}` : String(tradesToday),
      /* The count is the engine's (what the cap rule uses); the dots are
         closed trades. When they differ (a trade closed in two parts), say
         how many closes there were and drop the dots: "1 of 1" over two
         dots read as a mistake. */
      sub: today && today.length ? `${closesDiffer ? `${today.length} closes · ` : ''}${won} won · ${lost} lost` : null,
      pips: today && today.length && today.length <= 30 && !closesDiffer
        ? [...today.map((r) => (r.pnl > 0 ? 'var(--mint-solid)' : r.pnl < 0 ? 'var(--red-solid)' : 'var(--ink-faint)')), ...Array.from({ length: Math.max(0, Math.min(30, cap ?? 0) - today.length) }, () => false)]
        : null,
    },
    worst && worst.pnl < 0
      ? {
        icon: 'down', label: 'Worst trade', tone: 'red', fg: 'var(--red)', dir: 'down', value: money(worst.pnl),
        /* How much of the day's limit this one trade took. */
        sub: s.lossLimit ? `${instrumentName(worst.symbol)} · ${Math.round((Math.abs(worst.pnl) / s.lossLimit) * 100)}% of limit` : instrumentName(worst.symbol),
        bar: s.lossLimit ? Math.min(100, (Math.abs(worst.pnl) / s.lossLimit) * 100) : null,
        barColor: 'var(--red-solid)',
      }
      : { icon: 'down', label: 'Worst trade', tone: 'neutral', value: '\u2014', sub: today ? 'No losing trade today' : null },
    /* The limit itself is the big card's line; said again here it was a
       wasted tile. With a limit on, this one answers the next question:
       when does the day start over. */
    (hero.noLimit || (lossOn && s.lossLimit)) && !lifeOff && resetIn
      ? { icon: 'clock', label: 'Day resets', tone: 'neutral', value: resetIn, sub: `at ${timeLabel(resetAt)} · ${hero.noLimit ? 'new day starts' : 'limits start fresh'}`, bar: dayPct, barColor: 'var(--ink-2)', to: '/dashboard/rules' }
      : lossOn && s.lossLimit
      ? { icon: 'limit', label: 'Loss limit', tone: lifeOff ? 'neutral' : 'mint', value: fmtMoney(s.lossLimit, cur, { decimals: 0 }), sub: lifeOff ? 'Not enforced' : 'Per day', to: '/dashboard/rules' }
      : { icon: 'limit', label: 'Loss limit', tone: 'amber', fg: 'var(--ov-warn)', value: 'None set', sub: locked ? 'Set one when the lock ends' : 'Tap to set one', to: '/dashboard/rules' },
  ];

  /* ── one piece of advice, from their own day ───────────────────────────
     Only when today's trades say something. A missing loss limit is the big
     card's own message now, and "turn on alerts" lives in Your setup below,
     so nothing is said twice. */
  const blockingGap = g.gap && ['setup', 'key', 'billing'].includes(g.gap.key);
  const heroAsks = Boolean(hero.action);
  let step = null;
  if (!step && g.loaded && !blockingGap && !lifeOff && !heroAsks && !capOn && (tradesToday ?? 0) >= 10) {
    step = { icon: 'bulb', title: `${tradesToday} trades today`, line: 'A trade cap ends the day after the number you choose.', cta: 'Set a trade cap', to: '/dashboard/rules' };
  }

  /* ── Your setup: everything still to do, always in view ───────────────── */
  const gap = (k) => g.gaps?.find((x) => x.key === k) ?? null;
  const rulesTotal = (g.rules?.templates ?? []).length || rulesOn;
  /* A running free trial has no card, which the guard counts as a billing gap,
     but the guard IS on: "Off" here contradicted "Protected" above it. */
  const trialOn = gap('billing')?.guarding === true && !life?.unprotected;
  const planBad = !trialOn && (Boolean(gap('billing')) || Boolean(life?.unprotected));
  /* An auto-renewing trial's notice is only news; a plan that will switch the
     guard off (no card, cancelled) is something to do. */
  const planEnding = !planBad && !life?.setup && Boolean(life?.band) && (life.band.tone !== 'neutral' || life.band.cta === 'Choose a plan');
  /* "Pro · payment failed" → "Payment failed": the item has room for the state only. */
  const planWord = (t) => { const w = String(t ?? '').split(' · ').pop(); return w ? w[0].toUpperCase() + w.slice(1) : null; };
  const setupItems = [
    gap('setup')
      ? { id: 'key', icon: 'key', label: 'Account', state: 'bad', value: 'Details missing', cta: 'Finish', to: gap('setup').to }
      : gap('key')
        ? { id: 'key', icon: 'key', label: 'API key', state: 'bad', value: 'Not connected', cta: 'Connect', to: gap('key').to ?? '/dashboard/connect' }
        : g.readOnly
          ? { id: 'key', icon: 'key', label: 'API key', state: 'warn', value: 'Read-only', cta: 'Replace', to: '/dashboard/connect' }
          : { id: 'key', icon: 'key', label: 'API key', state: 'ok', value: 'Working', to: '/dashboard/connect' },
    trialOn
      ? user?.trialFirstLock
        ? { id: 'plan', icon: 'card', label: 'Plan', state: 'warn', value: 'Last free day', cta: 'Choose a plan', to: '/dashboard/account/billing' }
        : { id: 'plan', icon: 'card', label: 'Plan', state: 'ok', value: 'Free trial', to: '/dashboard/account/billing' }
      : planBad
      ? { id: 'plan', icon: 'card', label: 'Plan', state: 'bad', value: planWord(life?.plan) ?? 'Off', cta: life?.band?.cta ?? 'Choose a plan', to: life?.band?.to ?? gap('billing')?.to ?? '/dashboard/activate' }
      : planEnding
        ? { id: 'plan', icon: 'card', label: 'Plan', state: 'warn', value: planWord(life.plan) ?? 'Ends soon', cta: life.band.cta ?? 'Keep it on', to: life.band.to ?? '/dashboard/account/billing' }
        : { id: 'plan', icon: 'card', label: 'Plan', state: 'ok', value: user?.planLabel && user.planLabel !== 'Free' ? user.planLabel : 'Active', to: '/dashboard/account/billing' },
    rulesOn === 0
      ? { id: 'rules', icon: 'rules', label: 'Rules', state: 'bad', value: 'None on', cta: 'Turn on', to: '/dashboard/rules' }
      : { id: 'rules', icon: 'rules', label: 'Rules', state: 'ok', value: `${rulesOn} of ${rulesTotal} on`, to: '/dashboard/rules' },
    lossOn
      ? { id: 'loss', icon: 'limit', label: 'Loss limit', state: 'ok', value: s.lossLimit ? `${fmtMoney(s.lossLimit, cur, { decimals: 0 })} a day` : 'On', to: '/dashboard/rules' }
      : { id: 'loss', icon: 'limit', label: 'Loss limit', state: 'warn', value: 'None set', cta: 'Set one', to: '/dashboard/rules' },
    gap('alerts')
      ? { id: 'alerts', icon: 'bell', label: 'Alerts', state: 'warn', value: 'Off', cta: 'Turn on', to: gap('alerts').to ?? '/dashboard/alerts' }
      : { id: 'alerts', icon: 'bell', label: 'Alerts', state: 'ok', value: 'On', to: '/dashboard/alerts' },
  ];

  const rows = today ? [...today].reverse().slice(0, 6) : [];
  /* Everything done is one quiet tick beside the title, not a row of its own
     between the numbers and the chart. Pressing it opens the list. */
  const allSet = g.loaded && setupItems.every((i) => i.state === 'ok');
  /* The big card already asks for the loss limit: the setup row does not ask
     again. It folds to the pill, which says honestly how much is done. */
  /* Owner, 27 Dec 2026: the row stays in view until every step is done.
     It folds to the pill only when nothing is left. */
  const setupLeft = setupItems.filter((i) => i.state !== 'ok');
  /* While the guard state loads we do not know yet. The row used to draw its
     placeholder and then vanish on every reload for anyone with nothing left
     to do. Now the last answer for this account is remembered, and a first
     visit starts folded: a row sliding in beats one flashing away. */
  const quietKey = selectedTradingAccountId ? `tgx_setup_quiet_${selectedTradingAccountId}` : null;
  const quietNow = setupLeft.length === 0;
  const setupQuiet = g.loaded ? quietNow : readFlag(quietKey) !== '0';
  useEffect(() => {
    if (g.loaded && quietKey) writeFlag(quietKey, quietNow ? '1' : '0');
  }, [g.loaded, quietKey, quietNow]);
  const sendToSetup = !life
    ? setupIncomplete && !setupDismissed
    : life.id === 's0' || (life.setup && !setupDismissed);
  if (noAccount || (sendToSetup && g?.loaded !== false)) {
    return <Navigate to="/dashboard/setup" replace />;
  }

  const setupDone = setupItems.filter((i) => i.state === 'ok').length;
  const revengeSeen = readRevengeScore(selectedTradingAccountId);
  return (
    <div className="ovx">
      {/* The walkthrough only while the key, account or plan is unfinished. */}
      {setupIncomplete && <SetupVideoHelp top={0} bottom={18} hideKey="tgx_overview_video_hidden" />}
      <TradingHoursNotice style={{ marginBottom: 16 }} />

      <div className="ovx-title" style={sx('display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 16px')}>
        <h1 style={sx("margin:0;font:600 26px/1.1 'Space Grotesk',sans-serif;letter-spacing:-.03em")}>Overview</h1>
        {g.loaded && setupQuiet && (
          <button type="button" aria-expanded={setupOpen} onClick={() => setSetupOpen((v) => !v)} className="ovx-allset" style={sx('display:inline-flex;align-items:center;gap:7px;padding:7px 12px 7px 9px;border:1px solid var(--line);border-radius:999px;background:var(--surface);color:var(--ink-2);font-size:12.5px;font-weight:600;cursor:pointer')}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={allSet ? 'var(--mint)' : 'var(--ink-faint)'} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            {allSet ? 'Setup complete' : `${setupDone} of ${setupItems.length} set up`}
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ transform: setupOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}><path d="M6 9l6 6 6-6" /></svg>
          </button>
        )}
      </div>

      <div className="ovx-top">
        <Hero hero={hero} />
        <Tiles tiles={tiles} />
      </div>

      <div className="ovx-stack">
        {(!setupQuiet || setupOpen) && <SetupRow items={setupItems} loading={!g.loaded} startOpen />}
        <DayChart points={points} currency={cur} limit={lossOn && !lifeOff ? s.lossLimit : null} />
        <NextStep step={step} />
        {/* The revenge report: one card, the score when this device has seen it. */}
        {g.loaded && !blockingGap && !lifeOff && <RevengeCard cached={revengeSeen} />}
        <TradeList rows={rows} currency={cur} loading={today === null && Boolean(selectedTradingAccountId)} />
        <ShareCardsStrip
          show={g.loaded && g.guard !== 'unprotected' && g.guard !== 'loading' && canShare && !lifeOff}
          items={shareItems}
          awards={shareAwards}
          onOpenShare={openShare}
        />
      </div>
    </div>
  );
}

function readFlag(key) {
  try { return key ? window.localStorage.getItem(key) : null; } catch { return null; }
}
function writeFlag(key, v) {
  try { window.localStorage.setItem(key, v); } catch { /* private mode: the row just starts folded */ }
}

/** 4h 05m, 38m: how long until the day starts over. */
function durationLabel(ms) {
  const mins = Math.max(1, Math.round(ms / 60_000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

function timeLabel(ms) {
  return new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: getUserZone() });
}

function instrumentName(symbol) {
  return instrumentOf(symbol) ?? symbol ?? '';
}
