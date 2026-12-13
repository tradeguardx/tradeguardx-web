import { describe, expect, it } from 'vitest';
import { notifView } from './notifView';

describe('notifView', () => {
  it('reads a closed trade', () => {
    const v = notifView({ message: 'Trade closed: RIVERUSD • BUY · P&L: -259.8040 USD (-4.93%) · Fees paid: 4.2017 USD (not counted in your limits) · Held: 4m' });
    expect(v.kind).toBe('closed');
    expect(v.title).toMatch(/Long closed$/);
    expect(v.amountTone).toBe('red');
    expect(v.amount).toMatch(/259\.80/);
    expect(v.detail).toBe('−4.93% · held 4m');
  });
  it('reads an opened trade', () => {
    const v = notifView({ message: 'Trade opened: AAVEUSD • SELL · Size: 152 @ 86.751 · Notional: 13186.15 USD' });
    expect(v.kind).toBe('opened');
    expect(v.title).toMatch(/Short opened$/);
    expect(v.detail).toBe('152 @ 86.751');
  });
  it('leaves anything else alone', () => {
    expect(notifView({ message: 'Daily loss limit reached. Positions closed.' }).kind).toBe('alert');
    expect(notifView({}).kind).toBe('alert');
  });
});
