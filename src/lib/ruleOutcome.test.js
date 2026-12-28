import { describe, expect, it } from 'vitest';
import { fieldLabel, ruleOutcome, trailingState } from './ruleOutcome';

describe('what each rule does', () => {
  it('says which rules lock, which only close, and which only alert', () => {
    expect(['daily-loss', 'max-trades-day', 'close-after-losses', 'daily-profit-target'].map((s) => ruleOutcome(s))).toEqual(['lock', 'lock', 'lock', 'lock']);
    expect(ruleOutcome('position-exit')).toBe('close');
    expect(ruleOutcome('risk-per-trade', { onBreach: 'alert' })).toBe('alert');
    expect(ruleOutcome('risk-per-trade', { onBreach: 'close' })).toBe('close');
    expect(['max-total-loss', 'stop-loss-alert'].map((s) => ruleOutcome(s))).toEqual(['alert', 'alert']);
    expect(ruleOutcome('something-new')).toBeNull();
  });
  it('points at trailing on the two rules that have it', () => {
    expect(trailingState('daily-profit-target', {})).toBe('available');
    expect(trailingState('daily-profit-target', { targetAction: 'trail' })).toBe('on');
    expect(trailingState('position-exit', { exitTrailOn: true })).toBe('on');
    expect(trailingState('position-exit', {}, false)).toBeNull();
    expect(trailingState('daily-loss', {})).toBeNull();
  });
  it('uses the same four names for trailing in both rules', () => {
    const l = (key, cfg) => fieldLabel('daily-profit-target', { key, label: 'x' }, cfg);
    expect(l('dailyTargetAmount', { targetAction: 'trail' })).toBe('If profit reaches');
    expect(l('dailyTargetAmount', {})).toBe('x');
    expect([l('profitLockInitial'), l('profitLockStep'), l('profitLockRaise')]).toEqual(['Lock profit', 'For every increase in profit by', 'Trail profit by']);
  });
});
