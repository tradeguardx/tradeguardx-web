import { describe, expect, it } from 'vitest';
import { bandOf, headlineOf } from './revengeFormat';
import { niceFloor, reportCurrency, ruleCardText, rulesToOffer, suggestRules } from './revengeSuggest';

const base = {
  enoughData: true, score: 28, revengeTrades: 12, currency: 'USD',
  profile: { losses: 14, avgLoss: -8.4 },
  worstDay: { date: '2026-12-06', pnl: -51.86 },
  checks: [{ id: 'streaks', status: 'problem', value: 60, fix: { rule: 'close-after-losses', text: 'x: y' } }],
};

describe('discipline score bands', () => {
  it.each([[0, 'Very poor', 'red'], [10, 'Very poor', 'red'], [20, 'Very poor', 'red'], [21, 'Poor', 'red'], [28, 'Poor', 'red'], [40, 'Poor', 'red'],
    [41, 'Average', 'amber'], [50, 'Average', 'amber'], [60, 'Average', 'amber'], [61, 'Good', 'mint'], [70, 'Good', 'mint'], [80, 'Good', 'mint'],
    [81, 'Excellent', 'mint'], [95, 'Excellent', 'mint'], [100, 'Excellent', 'mint']])('%i is %s (%s)', (score, label, tone) => {
    expect(bandOf(score)).toMatchObject({ label, tone });
  });
  it('has no label without a score', () => {
    expect(bandOf(null)).toBeNull();
    expect(bandOf(undefined)).toBeNull();
  });
  it('one headline per range, and its own line when nothing was found', () => {
    expect(headlineOf({ score: 28, revengeTrades: 5 })).toBe('After a loss, you trade to get it back.');
    expect(headlineOf({ score: 50, revengeTrades: 5 })).toBe('You sometimes trade to win your money back.');
    expect(headlineOf({ score: 70, revengeTrades: 5 })).toBe('You stay calm after most losses.');
    expect(headlineOf({ score: 95, revengeTrades: 0 })).toBe('No revenge trades found.');
    expect(headlineOf({ score: null })).toBeNull();
  });
  it('never says tilt', () => {
    for (let s = 0; s <= 100; s += 1) expect(`${bandOf(s).label} ${bandOf(s).headline}`).not.toMatch(/tilt/i);
  });
});

describe('suggested rule values', () => {
  it('rounds down to a clean number', () => {
    expect(niceFloor(16.8)).toBe(15);
    expect(niceFloor(8.4)).toBe(8);
    expect(niceFloor(1401)).toBe(1000);
    expect(niceFloor(0)).toBeNull();
  });
  it('daily loss is two average losing trades, per-trade one, from their own report', () => {
    const s = suggestRules(base, { accountCurrency: 'USD' });
    expect(s['daily-loss']).toEqual({ amount: 15, currency: 'USD' });
    expect(s['risk-per-trade']).toEqual({ amount: 8, currency: 'USD' });
  });
  it('the daily limit never sits above their worst day', () => {
    const s = suggestRules({ ...base, worstDay: { date: 'x', pnl: -9 } }, { accountCurrency: 'USD' });
    expect(s['daily-loss'].amount).toBe(8);
  });
  it('no amount when the report and the account are in different currencies', () => {
    const s = suggestRules({ ...base, currency: 'INR' }, { accountCurrency: 'USD' });
    expect(s['daily-loss']).toBeUndefined();
    expect(s['risk-per-trade']).toBeUndefined();
  });
  it('no amount with too few losing trades, and nothing at all without enough data', () => {
    expect(suggestRules({ ...base, profile: { losses: 4, avgLoss: -8 } }, { accountCurrency: 'USD' })['daily-loss']).toBeUndefined();
    expect(suggestRules({ ...base, enoughData: false }, { accountCurrency: 'USD' })).toEqual({});
  });
  it('a rule with no number shows its name', () => {
    expect(ruleCardText('daily-loss', undefined, 'Daily loss limit', 'does')).toEqual(['Daily loss limit', 'does']);
    expect(ruleCardText('daily-loss', { amount: 1500, currency: 'INR' }, 'n', 'd')[0]).toBe('₹1,500 a day');
    expect(ruleCardText('risk-per-trade', { amount: 8, currency: 'USD' }, 'n', 'd')[0]).toBe('$8 a trade');
  });
  it('offers the starter rules when the report picks fewer than two', () => {
    expect(rulesToOffer(null, { thin: true })).toEqual(['daily-loss', 'close-after-losses']);
    expect(rulesToOffer(base)).toEqual(['close-after-losses', 'daily-loss']);
    // A rule setup does not offer (risk per trade) is never promised on the card.
    expect(rulesToOffer({ ...base, checks: [{ id: 'sizeUp', status: 'problem', value: 60, fix: { rule: 'risk-per-trade', text: 'x: y' } }] })).not.toContain('risk-per-trade');
  });
});

describe('the currency amounts are shown in', () => {
  it("is the report's, else the account's, else unknown", () => {
    expect(reportCurrency({ currency: 'usd' }, null)).toBe('USD');
    expect(reportCurrency({ currency: 'UNKNOWN' }, { accountCurrency: 'INR' })).toBe('INR');
    expect(reportCurrency({ currency: 'UNKNOWN' }, {})).toBeNull();
    expect(reportCurrency({}, null)).toBeNull();
  });
});
