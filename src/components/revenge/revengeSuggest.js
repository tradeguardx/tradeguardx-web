import { currencySymbol } from '../../lib/session';
import { rulesFrom } from './revengeFormat';

/*
 * STARTING VALUES FOR THE RULES, FROM THE TRADER'S OWN REPORT (27 Dec 2026).
 *
 * Worked out here, from figures the report already carries. Nothing is
 * hardcoded: when the report is too thin a rule is offered with no number,
 * and every value stays editable on the rules step.
 *
 *   Daily loss limit   two average losing trades (the day stops where a
 *                      second typical loss lands), never above the worst day;
 *                      rounded down to a clean number. Needs 10+ losing trades.
 *   Risk per trade     one average losing trade, rounded down. Needs 10+.
 *   Cooldown           after 2 losses in a row when the report shows they keep
 *                      trading after two (its streaks check), otherwise 3.
 *   Trades per day     the report carries no per-day counts: no number.
 *   Profit target      nothing in the report to base one on: no number.
 *
 * AMOUNTS AND CURRENCY. Rule amounts are saved in the account's own currency,
 * and a report can be in another (a Delta history converted to rupees). A
 * rupee figure saved on a dollar account would be wrong by ~85×, so an amount
 * is suggested only when the two currencies are the same.
 */
const MIN_LOSSES = 10;
/* The rules setup offers (SetupRulesStep), so the score card never promises
   one the next step does not have. */
const SETUP_RULES = ['daily-loss', 'close-after-losses', 'max-trades-day'];
export const STARTER_RULES = ['daily-loss', 'close-after-losses'];

/** Largest clean number at or below x: 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8 × 10ⁿ. */
export function niceFloor(x) {
  if (!Number.isFinite(x) || x <= 0) return null;
  const base = 10 ** Math.floor(Math.log10(x));
  let best = 1;
  for (const st of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8]) if (st * base <= x * (1 + 1e-9)) best = st;
  return Number((best * base).toPrecision(3));
}

/**
 * The currency every amount on the score card is in: the report's own, else
 * the account's. Null when neither says: the amount is then not shown at all
 * (never a bare number, never a guessed unit).
 */
export function reportCurrency(report, account) {
  const rc = String(report?.currency ?? '').trim().toUpperCase();
  if (rc && rc !== 'UNKNOWN') return rc;
  const ac = String(account?.accountCurrency ?? account?.currency ?? '').trim().toUpperCase();
  return ac && ac !== 'UNKNOWN' ? ac : null;
}

/** Which rules to offer: the report's own picks, topped up with the starters. */
export function rulesToOffer(report, { thin = false } = {}) {
  const picked = thin || !report ? [] : rulesFrom(report).rules.map((r) => r.rule).filter((r) => SETUP_RULES.includes(r));
  return (picked.length >= 2 ? picked : [...new Set([...picked, ...STARTER_RULES])]).slice(0, 4);
}

/**
 * { 'daily-loss': { amount }, 'risk-per-trade': { amount } } — a key is absent when there is not
 * enough to go on. `accountCurrency` is what the rules page saves amounts in
 * (it shows $ when the account does not say, so that is the comparison too).
 */
export function suggestRules(report, account) {
  const out = {};
  if (!report || !report.enoughData) return out;
  const streak = report.checks?.find((c) => c.id === 'streaks');
  out['close-after-losses'] = { losses: streak && (streak.status === 'problem' || streak.status === 'warning') ? 2 : 3 };
  const cur = reportCurrency(report, account);
  const acct = String(account?.accountCurrency ?? account?.currency ?? 'USD').trim().toUpperCase();
  const avgLoss = Math.abs(Number(report.profile?.avgLoss));
  if (!cur || cur !== acct || !(report.profile?.losses >= MIN_LOSSES) || !(avgLoss > 0)) return out;

  const worst = report.worstDay?.pnl < 0 ? Math.abs(report.worstDay.pnl) : null;
  const daily = niceFloor(worst != null ? Math.min(2 * avgLoss, worst) : 2 * avgLoss);
  const perTrade = niceFloor(avgLoss);
  if (daily) out['daily-loss'] = { amount: daily, currency: cur };
  if (perTrade) out['risk-per-trade'] = { amount: perTrade, currency: cur };
  return out;
}

const amt = (n, cur) => `${currencySymbol(cur)}${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** [headline, small line] for a rule card: its number when there is one. */
export function ruleCardText(slug, suggestion, name, does) {
  if (slug === 'daily-loss' && suggestion?.amount) return [`${amt(suggestion.amount, suggestion.currency)} a day`, 'Daily loss limit'];
  if (slug === 'risk-per-trade' && suggestion?.amount) return [`${amt(suggestion.amount, suggestion.currency)} a trade`, 'Most one trade can lose'];
  if (slug === 'close-after-losses' && suggestion?.losses) return [`${suggestion.losses} losses in a row`, 'Then a cooldown'];
  return [name, does];
}
