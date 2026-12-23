import { describe, expect, it } from 'vitest';
import { riskIsFlat } from './riskMode';

describe('risk per trade: flat amount or percentage', () => {
  it('the saved mode decides, whatever else is in the config', () => {
    expect(riskIsFlat({ mode: 'amount', maxRiskAmount: 500, maxRiskPct: 1 })).toBe(true);
    expect(riskIsFlat({ mode: 'percent', maxRiskAmount: 500, maxRiskPct: 1 })).toBe(false);
  });
  it('a rule saved before the mode existed is a percentage', () => {
    expect(riskIsFlat({ maxRiskPct: 2 })).toBe(false);
    expect(riskIsFlat({})).toBe(false);
    expect(riskIsFlat(null)).toBe(false);
  });
  it('an amount alone is flat', () => {
    expect(riskIsFlat({ maxRiskAmount: 500 })).toBe(true);
  });
});
