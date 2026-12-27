import { sx } from '../dashboard/shell/sx';
import { CARD, RULE_NAME, bandOf, dateKeyDay, headlineOf, moneyOf, toneFg } from './revengeFormat';
import { reportCurrency, ruleCardText, rulesToOffer, suggestRules } from './revengeSuggest';
import { ScoreRing } from './RevengeParts';

/**
 * Setup's discipline score card, read top to bottom in five seconds
 * (27 Dec 2026): score and label, one headline by score, how much of the loss
 * was revenge (a split bar), the worst day, the rules that answer it with
 * the trader's own numbers, one button. Every figure is the server's; a
 * missing piece is left out, never guessed (an amount with no known currency
 * is not shown at all).
 *
 * `thin`: too few trades to score. No number, "Not enough trades yet", and
 * the starter rules, so they can still go on to the rules.
 * `account`: the trading account, for the currency amounts are saved in.
 */

// What each rule does, in a few words, under its name.
const RULE_DOES = {
  'close-after-losses': 'A forced break after a losing streak',
  'daily-loss': 'Trading stops at your daily limit',
  'risk-per-trade': 'Caps what one trade can lose',
  'max-trades-day': 'Caps how many trades a day',
};
// One picture per rule (the same marks as the full report's rule plan).
const RULE_ICON = {
  'close-after-losses': 'M10 9v6M14 9v6M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  'risk-per-trade': 'M12 3v18M5 7h14M5 7l-3 7a3 3 0 006 0zM19 7l-3 7a3 3 0 006 0zM8 21h8',
  'daily-loss': 'M8 3v3M16 3v3M4 9h16M5 5h14v15H5zM10 14.5h4',
  'max-trades-day': 'M4 9h16M4 15h16M10 3L8 21M16 3l-2 18',
};

export default function RevengeScoreCard({ report, account, periodLabel, thin = false, onContinue, continueLabel, onFull, fullOpen }) {
  const currency = reportCurrency(report, account);
  const money = moneyOf(currency);
  const grade = thin ? null : bandOf(report?.score);
  const tone = grade?.tone ?? 'neutral';
  const n = report?.revengeTrades ?? 0;
  // Good and excellent scores, no revenge trades, or no score: nothing to "fix".
  const calm = thin || tone === 'mint' || !(n > 0);
  const costCheck = report?.checks?.find((c) => c.id === 'cost' && c.value != null);
  const cost = costCheck ? Math.max(0, Math.min(100, Math.round(costCheck.value))) : null;
  const worst = report?.worstDay?.pnl < 0 ? report.worstDay : null;

  const rules = rulesToOffer(report, { thin });
  const suggested = thin ? {} : suggestRules(report, account);
  // "1 month" reads as "last month"; "2 months" as "last 2 months".
  const span = !periodLabel || /^1 /.test(periodLabel) ? 'last month' : `last ${periodLabel}`;
  const barTone = tone === 'neutral' ? 'red' : tone;
  const showBar = !thin && n > 0 && cost != null;

  const cta = calm
    ? (continueLabel ? continueLabel : 'Set up my guard')
    : (continueLabel ? `Fix this: ${continueLabel.toLowerCase()}` : 'Fix this: set up my guard');

  return (
    <section className="rv-pop rvc" style={sx(`position:relative;overflow:hidden;width:100%;max-width:1060px;margin:0 auto;padding:26px 26px 22px;${CARD};border-radius:22px;container-type:inline-size`)}>
      <div className="rvc-grid">
      <div className="rvc-a">
      {!thin && (
        <div style={sx('display:flex;align-items:center;gap:18px')}>
          <span style={sx('position:relative;flex:none;display:grid;place-items:center')}>
            <span aria-hidden className="rv-motion" style={sx('position:absolute;inset:10px;border-radius:50%;filter:blur(22px);opacity:.9;animation:rvPulse 2.8s ease-in-out infinite', { background: tone === 'neutral' ? 'var(--surface-3)' : `var(--${tone}-tint)` })} />
            <span style={sx('position:relative')}><ScoreRing score={report.score} tone={tone} animate size={104} /></span>
          </span>
          <div style={sx('min-width:0')}>
            {grade && <span style={sx('display:inline-flex;padding:5px 11px;border-radius:999px;font-size:13px;font-weight:800', { background: `var(--${tone}-tint)`, color: toneFg(tone) })}>{grade.label}</span>}
            <p style={sx('margin:8px 0 0;font-size:13px;line-height:1.5;color:var(--ink-3)')}>Your discipline score, {span}</p>
          </div>
        </div>
      )}

      <h2 className="rv-in" style={sx(`margin:${thin ? 0 : 20}px 0 0;font:700 25px/1.2 'Space Grotesk',sans-serif;letter-spacing:-.025em;color:var(--ink);text-wrap:balance`, { animationDelay: '.5s' })}>
        {thin ? 'Not enough trades yet' : headlineOf(report) ?? report.verdict}
      </h2>
      <p className="rv-in" style={sx('margin:8px 0 0;font-size:15px;line-height:1.5;font-weight:600;color:var(--ink)', { animationDelay: '.6s' })}>
        {thin
          ? <span style={sx('font-weight:500;color:var(--ink-2)')}>We found {report?.trades || 'no'} closed trade{report?.trades === 1 ? '' : 's'}{report?.minTrades ? `; a discipline score needs ${report.minTrades}` : ''}. You can still set your rules and protect your account today.</span>
          : n > 0
            ? cost != null ? <>{n} revenge trade{n === 1 ? '' : 's'} caused {cost}% of your losses.</> : <>{n} revenge trade{n === 1 ? '' : 's'}, {span}.</>
            : <span style={sx('font-weight:500;color:var(--ink-2)')}>A daily limit protects you on the day that changes.</span>}
      </p>

      {showBar && (
        <div className="rv-in" style={sx('margin-top:16px', { animationDelay: '.7s' })}>
          <div style={sx('height:12px;border-radius:999px;background:var(--surface-3);overflow:hidden')}>
            <div className="rvc-bar" style={sx('height:100%;border-radius:999px', { width: `${Math.max(cost, 3)}%`, background: toneFg(barTone) })} />
          </div>
          <div style={sx('display:flex;justify-content:space-between;gap:10px;margin-top:8px;font-size:12.5px;font-variant-numeric:tabular-nums')}>
            <span style={sx('font-weight:700', { color: toneFg(barTone) })}>{cost}% of losses: revenge trades</span>
            <span style={sx('color:var(--ink-3);text-align:right')}>{100 - cost}% of losses: other trades</span>
          </div>
        </div>
      )}

      {/* No known currency, no amount: never "−1,401" with no unit. */}
      {!thin && worst && currency && (
        <div className="rv-in" style={sx('margin-top:16px;display:flex;align-items:center;justify-content:space-between;gap:14px;padding:15px 17px;border-radius:14px', { animationDelay: '.8s', background: calm ? 'var(--surface-2)' : 'var(--red-tint)' })}>
          <div>
            <div style={sx('font-size:14px;font-weight:600;color:var(--ink)')}>Your worst day</div>
            <div style={sx('margin-top:3px;font-size:12.5px;color:var(--ink-3)')}>{dateKeyDay(worst.date)}</div>
          </div>
          <b style={sx("font:700 28px/1 'Space Grotesk',sans-serif;letter-spacing:-.03em;color:var(--red);font-variant-numeric:tabular-nums;white-space:nowrap")}>{money(worst.pnl, { signed: true })}</b>
        </div>
      )}

      </div>
      <div className="rvc-b">
      <div className="rv-in rvc-rules-wrap" style={sx('margin-top:20px', { animationDelay: '.9s' })}>
        <div style={sx('font-size:14px;font-weight:700;color:var(--ink)')}>{calm ? `Start with ${rules.length === 1 ? 'this rule' : `these ${rules.length} rules`}` : `${rules.length === 1 ? 'This rule targets' : `These ${rules.length} rules target`} this`}</div>
        <div className="rvc-rules" style={sx('margin-top:10px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:10px')}>
          {rules.map((r) => { const [head, small] = ruleCardText(r, suggested[r], RULE_NAME[r] ?? r, RULE_DOES[r] ?? ''); return (
            <div key={r} style={sx('display:flex;align-items:center;gap:12px;padding:12px 14px;border:1px solid var(--mint-line);border-radius:13px;background:var(--surface)')}>
              <span aria-hidden style={sx('flex:none;display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:var(--mint-tint);color:var(--mint)')}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={RULE_ICON[r] ?? RULE_ICON['daily-loss']} /></svg>
              </span>
              <span style={sx('min-width:0')}>
                <span style={sx("display:block;font:600 15px/1.25 'Space Grotesk',sans-serif;color:var(--ink)")}>{head}</span>
                <span style={sx('display:block;margin-top:2px;font-size:12.5px;line-height:1.4;color:var(--ink-3)')}>{small}</span>
              </span>
            </div>
          ); })}
        </div>
      </div>

      <button type="button" onClick={onContinue} className="rv-in rvc-cta" style={sx('margin-top:20px;width:100%;min-height:52px;padding:13px 20px;border:0;border-radius:14px;background:var(--mint-solid);color:var(--on-mint);font-size:15.5px;font-weight:800;cursor:pointer;box-shadow:var(--glow-mint);transition:transform .15s ease,filter .15s ease', { animationDelay: '1s' })}>
        {cta}
      </button>

      {!continueLabel && (
        <p style={sx('margin:14px 0 0;text-align:center;font-size:13px;line-height:1.5;color:var(--ink-2)')}>
          <span aria-hidden className="rv-motion" style={sx('display:inline-block;vertical-align:middle;margin:-2px 7px 0 0;width:7px;height:7px;border-radius:50%;background:var(--red);animation:rvBlink 1.2s ease-in-out infinite')} />
          <b style={sx('color:var(--red);font-weight:700')}>Your guard is off.</b> {calm ? 'Nothing stops a bad day yet.' : 'If it happens again today, nothing stops it.'}
        </p>
      )}

      {!thin && onFull && (
        <div style={sx('margin-top:10px;text-align:center')}>
          <button type="button" onClick={onFull} aria-expanded={fullOpen} style={sx('padding:4px 2px;border:0;background:none;color:var(--ink-2);font-size:13.5px;font-weight:600;text-decoration:underline;text-underline-offset:3px;cursor:pointer')}>
            {fullOpen ? 'Hide the full report' : 'See my full report'}
          </button>
        </div>
      )}

      </div>
      </div>

      {!thin && (
        <p style={sx('margin:18px 0 0;padding-top:14px;border-top:1px solid var(--line);text-align:center;font-size:12px;line-height:1.5;color:var(--ink-3)')}>
          A revenge trade is a trade you take soon after a loss, to win the money back.
        </p>
      )}
    </section>
  );
}
