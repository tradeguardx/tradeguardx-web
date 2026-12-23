import { describe, expect, it } from 'vitest';
import { buildFields } from './RulesTerminal';

/** The risk-per-trade template as it is in the database from 23 Dec 2026. */
const template = { definition: { fields: [
  { key: 'mode', type: 'select', value: 'percent', selectable: true },
  { key: 'maxRiskPct', type: 'number', value: '1', showWhen: { key: 'mode', equals: 'percent' } },
  { key: 'maxRiskAmount', type: 'number', value: '', showWhen: { key: 'mode', equals: 'amount' } },
  { key: 'onBreach', type: 'select', value: 'alert', legacyValue: 'close' },
] } };
const valueOf = (config, key) => buildFields(template, config ? { config } : null).find((f) => f.key === key).value;

describe('risk per trade: what the page shows for old and new rules', () => {
  it('a new rule starts on a percentage and alert only', () => {
    expect(valueOf(null, 'mode')).toBe('percent');
    expect(valueOf(null, 'onBreach')).toBe('alert');
  });
  it('a rule saved before these fields existed shows what the engine does: its % and close', () => {
    expect(valueOf({ maxRiskPct: 5 }, 'mode')).toBe('percent');
    expect(valueOf({ maxRiskPct: 5 }, 'maxRiskPct')).toBe(5);
    expect(valueOf({ maxRiskPct: 5 }, 'onBreach')).toBe('close');
  });
  it('saved choices always win', () => {
    expect(valueOf({ maxRiskPct: 5, onBreach: 'alert' }, 'onBreach')).toBe('alert');
    expect(valueOf({ mode: 'amount', maxRiskAmount: 500, maxRiskPct: 5 }, 'mode')).toBe('amount');
    expect(valueOf({ maxRiskAmount: 500 }, 'mode')).toBe('amount');
  });
});
