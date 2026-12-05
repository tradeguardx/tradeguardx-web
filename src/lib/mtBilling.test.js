import { afterEach, describe, expect, it } from 'vitest';
import { mtPlanLine, mtPlanView, mtPriceText } from './mtBilling';
import { setUserZone } from './userZone';

/* Plan & billing for a MetaTrader account (30 Nov 2026): a customer on a $7
   pass saw "Pro · $15/month" on their MetaTrader account. */
describe('mtBilling', () => {
  afterEach(() => setUserZone(null, { persist: false }));

  it('prices: pass $5, seats by band, nothing invented without a band', () => {
    expect(mtPriceText('pass', null)).toBe('$5');
    expect(mtPriceText('monthly', 'b')).toBe('$29/month');
    expect(mtPriceText('yearly', 'a')).toBe('$349/year');
    expect(mtPriceText('monthly', null)).toBeNull();
    // India's rupee seats (4 Dec 2026).
    expect(mtPriceText('monthly', 'in')).toBe('₹2,499/month');
    expect(mtPriceText('yearly', 'in')).toBe('₹21,999/year');
    expect(mtPriceText('pass', 'in')).toBe('₹499');
    expect(mtPriceText('pass', 'b')).toBe('$5');
  });

  it('a running pass: "3-day pass · $5", when it ends, offer the plans', () => {
    setUserZone('Asia/Kolkata', { persist: false });
    const v = mtPlanView({ state: 'pass', periodEnd: new Date(Date.now() + 2 * 86400_000).toISOString(), interval: 'pass', band: 'b' });
    expect(v.title).toBe('3-day pass · $5');
    expect(v.when).toMatch(/^Ends .+ at \d\d:\d\d IST$/);
    expect(v.action).toBe('upgrade');
  });

  it('a pass not yet started says the days start on connect', () => {
    expect(mtPlanView({ state: 'pass', periodEnd: null, interval: 'pass' }).when).toBe('The 3 days start when MetaTrader connects');
  });

  it('monthly renews and is managed in the portal; cancelled says it ends', () => {
    const end = new Date(Date.UTC(2026, 11, 29, 13)).toISOString();
    expect(mtPlanView({ state: 'active', periodEnd: end, interval: 'monthly', band: 'b' })).toMatchObject({ title: 'Monthly · $29/month', when: 'Renews 29 Dec 2026', action: 'manage' });
    expect(mtPlanView({ state: 'ending', periodEnd: end, interval: 'monthly', band: 'b' })).toMatchObject({ chip: 'ENDING', action: 'manage' });
    expect(mtPlanView({ state: 'ending', periodEnd: end, interval: 'monthly', band: 'b' }).when).toMatch(/^Ends 29 Dec 2026/);
  });

  it('ended and none offer a plan and say the account is not protected', () => {
    expect(mtPlanView({ state: 'ended', periodEnd: null, interval: 'pass' })).toMatchObject({ action: 'upgrade', tone: 'red' });
    expect(mtPlanView(null)).toMatchObject({ title: 'No plan yet', action: 'upgrade' });
  });

  it('the one-line summary for the list under Pro', () => {
    expect(mtPlanLine({ state: 'active', periodEnd: new Date(Date.UTC(2026, 11, 29)).toISOString(), interval: 'monthly', band: 'b' })).toBe('Monthly · renews 29 Dec 2026');
  });

  it('an older API without interval/band still reads sensibly', () => {
    expect(mtPlanView({ state: 'active', periodEnd: null }).title).toBe('MetaTrader plan');
    expect(mtPlanView({ state: 'pass', periodEnd: null }).title).toBe('3-day pass · $5');
  });
});
