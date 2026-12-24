import { describe, expect, it } from 'vitest';
import { billingPageOf } from './billingPage';
import { lifecycleView } from './lifecycle';

const pageFor = (id, opts) => billingPageOf(lifecycleView(id), opts);

describe('Plan & billing renders the spec’s page state for every case', () => {
  it.each([
    ['s0', 'setupEarly'], ['s2', 'setupEarly'], ['s3', 'setup'],
    ['p', 'active'], ['pf', 'failed'], ['tc', 'cancelled'], ['pc', 'cancelled'],
    ['te', 'ended'], ['pe', 'ended'], ['pg', 'ended'], ['lf', 'ended'],
    ['ac', 'comp'], ['nr', 'unknown'],
  ])('%s → %s', (id, page) => {
    expect(pageFor(id, { autoRenews: true }).page).toBe(page);
  });

  it('a card trial is `trial`, then `confirming`; without a card it keeps the legacy card', () => {
    expect(pageFor('t1', { autoRenews: true }).page).toBe('trial');
    expect(pageFor('tx', { autoRenews: true }).page).toBe('confirming');
    expect(pageFor('t6', { autoRenews: false }).page).toBe('legacy');
    expect(pageFor('tx', { autoRenews: false }).page).toBe('legacy');
  });

  it('passes endedFrom only for ended', () => {
    expect(pageFor('te').endedFrom).toBe('trial');
    expect(pageFor('lf').endedFrom).toBe('trial');
    expect(pageFor('pe').endedFrom).toBe('pro');
    expect(pageFor('pg').endedFrom).toBe('unpaid');
    expect(pageFor('p').endedFrom).toBeUndefined();
  });

  it('uses the trial end for tc and the period end for pc', () => {
    expect(pageFor('tc').trial).toBe(true);
    expect(pageFor('pc').trial).toBe(false);
  });

  /* Paid, then deleted every account: the shell says s0, but this page is
     about the subscription, which still renews. */
  it('a paying user with no accounts still sees their plan, not the setup step', () => {
    expect(billingPageOf(lifecycleView('s0'), { planState: 'p' }).page).toBe('active');
    expect(billingPageOf(lifecycleView('s2'), { planState: 'tc' }).page).toBe('cancelled');
    expect(billingPageOf(lifecycleView('s2'), { planState: 'te' }).page).toBe('ended');
    expect(billingPageOf(lifecycleView('s0'), { planState: 'none' }).page).toBe('setupEarly');
  });

  it('is null when the case is unknown', () => {
    expect(billingPageOf(null)).toBeNull();
  });
});

describe('failedAttemptAt', () => {
  const now = Date.parse('2026-12-24T06:00:00Z');
  it('is one period before the next billing date', async () => {
    const { failedAttemptAt } = await import('./billingPage');
    expect(failedAttemptAt('2027-03-21T18:11:00Z', 'quarterly', now)).toBe('2026-12-21T18:11:00.000Z');
    expect(failedAttemptAt('2027-01-21T07:13:00Z', 'monthly', now)).toBe('2026-12-21T07:13:00.000Z');
  });
  it('also when that next billing date has itself passed', async () => {
    const { failedAttemptAt } = await import('./billingPage');
    expect(failedAttemptAt('2026-12-09T01:29:00Z', 'monthly', now)).toBe('2026-11-09T01:29:00.000Z');
  });
  it('never guesses a future or missing date', async () => {
    const { failedAttemptAt } = await import('./billingPage');
    expect(failedAttemptAt('2028-03-21T00:00:00Z', 'monthly', now)).toBeNull();
    expect(failedAttemptAt(null, 'monthly', now)).toBeNull();
    expect(failedAttemptAt('2027-03-21T18:11:00Z', 'quarterly', undefined)).not.toBeUndefined();
  });
});
