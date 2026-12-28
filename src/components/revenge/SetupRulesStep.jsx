import { useEffect, useMemo, useState } from 'react';
import { sx } from '../dashboard/shell/sx';
import { fetchRulesBundle, saveRuleInstance } from '../../api/rulesApi';
import { currencySymbol } from '../../lib/session';
import { buildFields } from '../dashboard/RulesTerminal';
import { CARD } from './revengeFormat';
import { niceFloor, rulesToOffer, suggestRules } from './revengeSuggest';
import { ruleTitle } from '../../lib/ruleNames';
import { targetActionOf } from '../../lib/profitLock';
import { ruleOutcome } from '../../lib/ruleOutcome';
import { ruleSentences } from '../../lib/ruleSentences';
import { exitTrailOn, exitTrailSettings } from '../../lib/exitTrail';
import { tradingHoursError } from '../../lib/tradingHours';
import OutcomeTag from '../dashboard/OutcomeTag';
import RuleSentenceForm from '../dashboard/RuleSentenceForm';
import { ExitTrailForm } from '../dashboard/TrailForm';
import { Icon, RULE_GLYPH, ICON as UI_ICON } from '../dashboard/shell/icons';

/**
 * Setup, between the discipline score and the plan (owner, 27 Dec 2026):
 * the rules the score pointed at, already filled in with the trader's own
 * numbers, every value editable, saved as a DRAFT.
 *
 * A draft is a real saved rule (user-service accepts rules with no plan:
 * ruleAccess.ts "setup"), so it is still there after the payment page. It
 * enforces nothing until a plan is active, and this step says so: it never
 * says the guard is on.
 *
 * Values, in order: what they already saved > the suggestion from their
 * trades (revengeSuggest) > the rule's own default. A rule with no
 * suggestion shows its default and is just as editable.
 */

/*
 * THE FOUR RULES OF SETUP, FLAT AMOUNTS ONLY (owner, 27 Dec 2026).
 *
 * Daily loss limit, risk per trade, trades per day, profit target: one
 * number each, in the account's currency. No "% of balance" choice here and
 * no second-level settings (warning level, what happens at the target): those
 * keep their defaults and stay editable on the Rules page, as do all the
 * other rules.
 */
/*
 * THE SAME WORDS AS THE RULES PAGE (owner, 28 Dec 2026). Setup used to name
 * and describe these rules in its own words ("Cooldown after losses" here,
 * "Break after losses in a row" there) and never said which ones lock the
 * account. Each row now carries the Rules page's name and its "when this →
 * that" line, with the number typed inside the line.
 * `line(values)`: text, and a field key where that field's box goes.
 */
const TARGET_THEN = {
  after_close: 'account locked once you close your trades',
  close_at_target: 'trades closed, account locked until the reset',
  trail: 'part of the profit is protected and trails up',
};
const SETUP_RULES = [
  { slug: 'daily-loss', fields: ['dailyLossAmount'], line: () => ['Down', 'dailyLossAmount', 'in a day → trades closed, account locked until the reset'] },
  { slug: 'max-trades-day', fields: ['maxTrades'], line: () => ['After', 'maxTrades', 'trades in a day → account locked until the reset'] },
  { slug: 'daily-profit-target', fields: ['dailyTargetAmount'], line: (v) => ['Up', 'dailyTargetAmount', `in a day → ${TARGET_THEN[targetActionOf(v)]}`] },
  { slug: 'close-after-losses', fields: ['consecutiveLosses', 'cooldownHours'], line: () => ['consecutiveLosses', 'losses in a row → trading pauses for', 'cooldownHours', 'hours'] },
].map((r) => ({ ...r, name: ruleTitle(r.slug, r.slug) }));
/* One line for a "more rules" rule that is off. Written here, not read from
   the template's description: those rows are old (one says a rule locks that
   only alerts, one mentions the browser extension). */
const MORE_WHY = {
  'risk-per-trade': 'Keeps one trade from being too big.',
  'max-total-loss': 'Alerts you when your account falls too far from its highest point.',
  'stop-loss-alert': 'Reminds you when a trade has no stop-loss.',
  'position-exit': 'One stop-loss and take-profit for all your open trades together.',
  'trading-hours': 'Trade only in the hours and on the days you choose.',
};
const FIELD_LABEL = { consecutiveLosses: 'Losses in a row', cooldownHours: 'Cooldown hours' };
const CHOICE_LABEL = { onBreach: 'If a trade goes over' };
const SETUP_SLUGS = SETUP_RULES.map((r) => r.slug);
const AMOUNT_FIELD = { 'daily-loss': 'dailyLossAmount', 'daily-profit-target': 'dailyTargetAmount' };

/**
 * Every rule comes pre-filled (owner, 27 Dec 2026): what they saved, else a
 * number from their own trades, else a default. The defaults are the rule
 * template's own (the same ones the Rules page starts from); where a daily
 * loss limit is known the others follow it: the profit target is one and a
 * half times it. The cooldown starts after 2 losses in a row when their
 * report shows they keep trading after two, otherwise after the template's 3.
 */
function prefill(templates, suggested) {
  const def = (slug, key) => Number(templates.find((t) => t.slug === slug)?.definition?.fields?.find((f) => f.key === key)?.value) || null;
  const daily = suggested['daily-loss']?.amount ?? def('daily-loss', 'dailyLossAmount');
  return {
    'daily-loss': daily,
    'daily-profit-target': suggested['daily-loss'] ? niceFloor(daily * 1.5) : def('daily-profit-target', 'dailyTargetAmount') ?? (daily ? niceFloor(daily * 1.5) : null),
  };
}

function startValues(template, instance, amount, losses) {
  const fields = buildFields(template, instance);
  const v = fields.reduce((acc, f) => ({ ...acc, [f.key]: f.value }), {});
  if (fields.some((f) => f.key === 'mode')) v.mode = 'amount'; // flat only
  const amountKey = AMOUNT_FIELD[template.slug];
  const cfg = instance?.config ?? {};
  if (amountKey && !(Number(cfg[amountKey]) > 0)) v[amountKey] = amount != null ? String(amount) : '';
  if (template.slug === 'close-after-losses' && !instance && losses) v.consecutiveLosses = String(losses);
  if (template.slug === 'max-trades-day' && !instance) v.maxTrades = '3';
  return v;
}

export default function SetupRulesStep({ accessToken, account, report, thin = false, onContinue, next = 'plan' }) {
  const [bundle, setBundle] = useState(null);
  const [error, setError] = useState('');
  const [state, setState] = useState(null); // slug → { on, values }
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  const sym = currencySymbol(account?.accountCurrency);

  const suggested = useMemo(() => (thin ? {} : suggestRules(report, account)), [report, account, thin]);
  // Which rules start on: the ones their report points at (two starters when it has nothing to say).
  const offered = useMemo(() => rulesToOffer(report, { thin: thin || !report?.enoughData }), [report, thin]);

  useEffect(() => {
    if (!accessToken || !account?.id) return undefined;
    let alive = true;
    fetchRulesBundle({ accessToken, tradingAccountId: account.id })
      .then((b) => {
        if (!alive) return;
        // Each rule's starting state, once: saved, else suggested, else default.
        const saved = new Map((b?.instances ?? []).map((i) => [i.templateSlug, i]));
        const first = {};
        const amounts = prefill(b?.templates ?? [], suggested);
        for (const t of b?.templates ?? []) {
          const inst = saved.get(t.slug);
          if (!SETUP_SLUGS.includes(t.slug)) {
            // "More rules": off unless they already saved it on; the Rules page's own defaults.
            const v = buildFields(t, inst).reduce((acc, f) => ({ ...acc, [f.key]: f.value }), {});
            if ((t.definition?.fields ?? []).some((f) => f.key === 'mode' && !f.selectable)) v.mode = 'amount';
            first[t.slug] = { on: inst ? inst.enabled !== false : false, values: v };
            continue;
          }
          // Trades per day is always on to begin with, at 3 (owner, 27 Dec 2026).
          const on = inst ? inst.enabled !== false : offered.includes(t.slug) || t.slug === 'max-trades-day';
          first[t.slug] = { on, values: startValues(t, inst, amounts[t.slug], suggested['close-after-losses']?.losses) };
        }
        setBundle(b);
        setState(first);
      })
      .catch((e) => { if (alive) setError(e?.message || 'Could not load the rules.'); });
    return () => { alive = false; };
    // Read once per account: `suggested` and `offered` are settled by the time the step shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, account?.id]);

  const templates = useMemo(() => {
    const by = new Map((bundle?.templates ?? []).map((t) => [t.slug, t]));
    return SETUP_RULES.map((r) => by.get(r.slug)).filter(Boolean);
  }, [bundle]);
  /* MORE RULES (owner, 28 Dec 2026: "same rule page here also"). Every other
     rule this account has, in the Rules page's own form, closed by default so
     a new trader is not slowed down. Only rules that read as sentences. */
  const moreTemplates = useMemo(
    () => (bundle?.templates ?? []).filter((t) => !SETUP_SLUGS.includes(t.slug) && ruleSentences(t.slug, {})),
    [bundle],
  );
  const [showMore, setShowMore] = useState(false);
  const instances = useMemo(() => new Map((bundle?.instances ?? []).map((i) => [i.templateSlug, i])), [bundle]);

  const set = (slug, key, value) => setState((s) => ({ ...s, [slug]: { ...s[slug], values: { ...s[slug].values, [key]: value } } }));
  const toggle = (slug) => setState((s) => ({ ...s, [slug]: { ...s[slug], on: !s[slug].on } }));

  const metaOf = (slug) => SETUP_RULES.find((r) => r.slug === slug);
  const setValuesOf = (slug) => (fn) => setState((s) => ({ ...s, [slug]: { ...s[slug], values: typeof fn === 'function' ? fn(s[slug].values) : fn } }));
  /** Why a "more rules" rule that is on cannot be saved as typed, or null. */
  const moreProblem = (t, values) => {
    if (t.slug === 'trading-hours') return tradingHoursError(values);
    if (t.slug === 'position-exit') {
      const set = (k) => Number(values[k]) > 0;
      if (!set('exitLossAmount') && !set('exitProfitAmount') && !exitTrailOn(values)) return 'Enter a stop-loss, a take-profit or trailing.';
      return exitTrailSettings(values)?.error ?? null;
    }
    if (t.slug === 'risk-per-trade') return Number(values.mode === 'amount' ? values.maxRiskAmount : values.maxRiskPct) > 0 ? null : 'Enter the most you want to risk on one trade.';
    const blank = buildFields(t, null).find((f) => f.type === 'number' && (!f.showWhen || values[f.showWhen.key] === f.showWhen.equals) && !(Number(values[f.key]) > 0));
    return blank ? `Enter a number for “${blank.label}”.` : null;
  };
  // Only this step's own fields, in its order.
  const visible = (t) => {
    const all = buildFields(t, instances.get(t.slug));
    return metaOf(t.slug).fields.map((k) => all.find((f) => f.key === k)).filter(Boolean);
  };

  const configOf = (t, values) => {
    const config = {};
    for (const f of buildFields(t, instances.get(t.slug))) {
      if (f.showWhen && values[f.showWhen.key] !== f.showWhen.equals) continue;
      let val = values[f.key];
      if (f.type === 'number' && typeof val === 'string' && val !== '') { const n = Number(val); if (!Number.isNaN(n)) val = n; }
      config[f.key] = val;
    }
    /* The warning level is not asked for here: three quarters of the limit,
       unless they already saved one that still sits below it. */
    if (t.slug === 'daily-loss') {
      const limit = Number(config.dailyLossAmount);
      const had = Number(instances.get(t.slug)?.config?.warningAmount);
      config.warningAmount = had > 0 && had < limit ? had : Number((limit * 0.75).toPrecision(3));
    }
    /* The longer lock must come later than the cooldown they set here. */
    if (t.slug === 'close-after-losses' && !(Number(config.hardLossCount) > Number(config.consecutiveLosses))) {
      config.hardLossCount = Number(config.consecutiveLosses) + 2;
    }
    return config;
  };

  const nextLabel = next === 'plan' ? 'Continue to choose a plan' : 'Finish setup';

  const save = async () => {
    if (busy || !state) return;
    setSaveError('');
    // A rule that is on with a blank or zero limit stops nothing.
    for (const t of templates) {
      const st = state[t.slug];
      if (!st?.on) continue;
      const blank = visible(t).find((f) => f.type === 'number' && !(Number(st.values[f.key]) > 0));
      if (blank) { setSaveError(`${metaOf(t.slug).name}: enter a number for “${FIELD_LABEL[blank.key] ?? blank.label}”, or switch the rule off.`); return; }
    }
    for (const t of moreTemplates) {
      const st = state[t.slug];
      if (!st?.on) continue;
      const why = moreProblem(t, st.values);
      if (why) { setShowMore(true); setSaveError(`${ruleTitle(t.slug, t.name)}: ${why} Or switch the rule off.`); return; }
    }
    setBusy(true);
    try {
      for (const t of [...templates, ...moreTemplates]) {
        const st = state[t.slug];
        const inst = instances.get(t.slug);
        if (!st.on && !inst) continue; // never saved, switched off here: nothing to write
        await saveRuleInstance({ accessToken, tradingAccountId: account.id, templateSlug: t.slug, config: configOf(t, st.values), enabled: st.on });
      }
      await onContinue?.();
    } catch (e) {
      setSaveError(e?.details?.error?.message || e?.message || 'Could not save your rules. Please try again.');
    } finally { setBusy(false); }
  };

  if (error) {
    return (
      <div style={sx(`padding:22px;${CARD}`)}>
        <div style={sx("font:600 17px/1.3 'Space Grotesk',sans-serif")}>We couldn’t load the rules just now</div>
        <p style={sx('margin:6px 0 14px;font-size:13.5px;color:var(--ink-3)')}>{error} You can set them on the Rules page afterwards.</p>
        <button type="button" onClick={onContinue} style={sx('padding:11px 18px;border:0;border-radius:11px;background:var(--mint-solid);color:var(--on-mint);font-size:13.5px;font-weight:800;cursor:pointer')}>{nextLabel}</button>
      </div>
    );
  }
  if (!state) return <div aria-busy="true" aria-label="Loading your rules" style={sx(`height:260px;${CARD};background:var(--surface-2)`)} />;

  /* One row per rule, all four in a single card: picture, the Rules page's
     name, one line that says what happens with the number typed inside it,
     the switch. The number shows even when the rule is off (greyed), so the
     row never collapses. */
  /* The Rules page's own picture, name and tag, so a rule looks the same in both places. */
  const glyph = (slug, on) => {
    const g = RULE_GLYPH[slug] ?? UI_ICON.rules;
    return (
      <span aria-hidden="true" className="srs-ico" style={sx('display:grid;place-items:center;width:38px;height:38px;border-radius:11px;transition:background .15s ease,color .15s ease', on ? { background: 'var(--mint-tint)', color: 'var(--mint)' } : { background: 'var(--surface-3)', color: 'var(--ink-3)' })}>
        <Icon d1={g[0]} d2={g[1]} stroke={1.7} size={18} />
      </span>
    );
  };
  const title = (slug, name, on, values) => (
    <div style={sx('display:flex;align-items:center;gap:8px;flex-wrap:wrap')}>
      <span style={sx("font:600 15.5px/1.25 'Space Grotesk',sans-serif", { color: on ? 'var(--ink)' : 'var(--ink-2)' })}>{name}</span>
      <OutcomeTag kind={ruleOutcome(slug, values ?? state[slug]?.values)} />
    </div>
  );
  const sw = (slug, name, on) => (
    <button type="button" role="switch" aria-checked={on} aria-label={`${name}: ${on ? 'on' : 'off'}`} onClick={() => toggle(slug)} className="srs-sw"
      style={sx('flex:none;position:relative;width:44px;height:26px;border:0;border-radius:999px;cursor:pointer;transition:background .15s ease', { background: on ? 'var(--mint-solid)' : 'var(--surface-3)' })}>
      <span style={sx('position:absolute;top:3px;width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(15,23,42,.3);transition:left .15s ease', { left: on ? '21px' : '3px' })} />
    </button>
  );
  /* A "more rules" row: the Rules page's sentences, shown once it is switched on. */
  const moreCard = (t, i) => {
    const st = state[t.slug];
    const name = ruleTitle(t.slug, t.name);
    const fields = buildFields(t, instances.get(t.slug)).filter((f) => (f.key !== 'mode' || f.selectable) && (!f.showWhen || st.values[f.showWhen.key] === f.showWhen.equals));
    return (
      <section key={t.slug} aria-label={`${name} rule`} className="srs-row" style={sx(i ? 'border-top:1px solid var(--line)' : '')}>
        {glyph(t.slug, st.on)}
        <div className="srs-text" style={sx('min-width:0')}>
          {title(t.slug, name, st.on, st.values)}
          {st.on ? (
            <div style={sx('margin-top:10px')}>
              <RuleSentenceForm spec={ruleSentences(t.slug, st.values)} fields={fields} values={st.values} setValues={setValuesOf(t.slug)} editing sym={sym} />
              {t.slug === 'position-exit' && exitTrailOn(st.values) && <ExitTrailForm values={st.values} setValues={setValuesOf(t.slug)} editing sym={sym} />}
            </div>
          ) : (
            <div style={sx('margin-top:3px;font-size:13px;line-height:1.5;color:var(--ink-3)')}>{MORE_WHY[t.slug] ?? ''}</div>
          )}
        </div>
        {sw(t.slug, name, st.on)}
      </section>
    );
  };

  const card = (t, i) => {
    const st = state[t.slug];
    const fields = visible(t);
    const { name, line } = metaOf(t.slug);
    const byKey = new Map(fields.map((f) => [f.key, f]));
    const choices = fields.filter((f) => f.type === 'select');
    const box = (f) => (
      <span key={f.key} style={sx('display:inline-flex;vertical-align:middle;align-items:center;gap:4px;margin:2px 0;padding:0 9px;height:36px;line-height:1;border:1px solid var(--line-input);border-radius:9px;transition:opacity .15s ease', st.on ? { background: 'var(--surface)' } : { background: 'var(--surface-2)', opacity: 0.6 })}>
        {f.prefix && <span style={sx('font-size:13px;font-weight:600;color:var(--ink-3)')}>{f.prefix === '$' ? sym : f.prefix}</span>}
        <input
          id={`srs-${t.slug}-${f.key}`}
          aria-label={FIELD_LABEL[f.key] ?? f.label}
          type="number" inputMode="decimal" min="0" step="any"
          disabled={!st.on}
          value={st.values[f.key] ?? ''}
          onChange={(e) => set(t.slug, f.key, e.target.value)}
          style={sx("border:0;outline:0;background:transparent;font:700 15px/1 'Space Grotesk',sans-serif;color:var(--ink);font-variant-numeric:tabular-nums", { width: f.prefix ? 76 : 44 })}
        />
      </span>
    );
    return (
      <section key={t.slug} aria-label={`${name} rule`} className="srs-row" style={sx(i ? 'border-top:1px solid var(--line)' : '')}>
        {glyph(t.slug, st.on)}
        <div className="srs-text" style={sx('min-width:0')}>
          {title(t.slug, name, st.on)}
          <div style={sx('margin-top:4px;font-size:13.5px;line-height:1.6', { color: st.on ? 'var(--ink-2)' : 'var(--ink-3)' })}>
            {/* Plain text flow, so a long line wraps word by word around the box on a phone. */}
            {line(st.values).map((part, n) => (byKey.has(part) ? box(byKey.get(part)) : <span key={part}>{n ? ' ' : ''}{part}{' '}</span>))}
          </div>
        </div>
        {sw(t.slug, name, st.on)}
        {st.on && choices.map((f) => (
          <div key={f.key} className="srs-choice" style={sx('display:flex;align-items:center;gap:10px;flex-wrap:wrap')}>
            <span style={sx('font-size:12.5px;font-weight:600;color:var(--ink-3)')}>{CHOICE_LABEL[f.key] ?? f.label}</span>
            <span role="group" aria-label={f.label} style={sx('display:inline-flex;padding:3px;gap:3px;border:1px solid var(--line);border-radius:10px;background:var(--surface-2)')}>
              {(f.options ?? []).map((o) => {
                const on = st.values[f.key] === o.value;
                return (
                  <button key={o.value} type="button" aria-pressed={on} onClick={() => set(t.slug, f.key, o.value)}
                    style={sx('padding:6px 12px;border:0;border-radius:7px;font-size:12.5px;font-weight:700;cursor:pointer', on ? { background: 'var(--surface)', color: 'var(--ink)', boxShadow: '0 1px 2px rgba(15,23,42,.14)' } : { background: 'transparent', color: 'var(--ink-3)' })}>
                    {o.label}
                  </button>
                );
              })}
            </span>
          </div>
        ))}
      </section>
    );
  };

  const anyOn = templates.some((t) => state[t.slug]?.on);
  const anySuggested = templates.some((t) => suggested[t.slug] && !instances.get(t.slug));

  return (
    <div className="srs" style={sx('width:100%;container-type:inline-size')}>
      {anySuggested && (
        <p style={sx('margin:0 0 14px;font-size:13.5px;line-height:1.55;color:var(--ink-2)')}>
          The numbers below come from your own trades. Change any of them.
        </p>
      )}
      <div style={sx(`${CARD};border-radius:18px;overflow:hidden`)}>
        {templates.map(card)}
      </div>
      {moreTemplates.length > 0 && (
        <>
          <button type="button" aria-expanded={showMore} onClick={() => setShowMore((v) => !v)}
            style={sx('margin-top:12px;width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:13px 18px;border:1px solid var(--line);border-radius:14px;background:var(--surface);cursor:pointer;text-align:left')}>
            <span>
              <span style={sx("display:block;font:600 14.5px/1.3 'Space Grotesk',sans-serif;color:var(--ink)")}>More rules</span>
              <span style={sx('display:block;margin-top:2px;font-size:12.5px;color:var(--ink-3)')}>{moreTemplates.map((t) => ruleTitle(t.slug, t.name)).join(', ')}</span>
            </span>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--ink-3)" strokeWidth="2" strokeLinecap="round" style={{ flex: 'none' }}><path d={showMore ? 'M7 14l5-5 5 5' : 'M7 10l5 5 5-5'} /></svg>
          </button>
          {showMore && (
            <div style={sx(`${CARD};border-radius:18px;overflow:hidden;margin-top:10px`)}>
              {moreTemplates.map(moreCard)}
            </div>
          )}
        </>
      )}
      <p style={sx('margin:12px 2px 0;font-size:12.5px;line-height:1.5;color:var(--ink-3)')}>
        You can change all of these any time on the Rules page.
      </p>

      {saveError && <p role="alert" style={sx('margin:14px 0 0;padding:11px 13px;border:1px solid var(--red-line);border-radius:11px;background:var(--red-tint);color:var(--red);font-size:13px;font-weight:600')}>{saveError}</p>}

      {/* Save, or skip: never a dead end, the rules can always be set later
          (owner, 27 Dec 2026). The two buttons, right-aligned; stacked on a
          phone, main button first. */}
      <div className="srs-foot" style={sx('margin-top:16px')}>
        <div className="srs-btns">
          <button type="button" onClick={() => onContinue?.()} disabled={busy} className="srs-skip" style={sx('min-height:48px;padding:12px 20px;border:1px solid var(--line-strong);border-radius:13px;background:var(--surface);color:var(--ink-2);font-size:14.5px;font-weight:700;cursor:pointer;white-space:nowrap')}>
            Skip for now
          </button>
          <button type="button" onClick={save} disabled={busy} className="rvc-cta srs-save" style={sx('min-height:48px;padding:12px 22px;border:0;border-radius:13px;background:var(--mint-solid);color:var(--on-mint);font-size:15px;font-weight:800;cursor:pointer;box-shadow:var(--glow-mint);display:inline-flex;align-items:center;justify-content:center;gap:8px;white-space:nowrap', busy ? { opacity: 0.7 } : {})}>
            {busy ? 'Saving…' : anyOn ? (next === 'plan' ? 'Save rules and choose a plan' : 'Save rules and finish') : nextLabel}
            {!busy && <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>}
          </button>
        </div>
      </div>
    </div>
  );
}
