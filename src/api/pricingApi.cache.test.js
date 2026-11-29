import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/* Price list cache (30 Nov 2026): one shared request, 60 s reuse, the last
   list kept for an instant first paint, currency applied at read time. */
const calls = { n: 0, reply: null };
vi.mock('./httpClient', () => ({
  apiGet: vi.fn(async () => {
    calls.n += 1;
    return calls.reply;
  }),
}));

const PLANS = [{ slug: 'pro', priceMonthly: 1299, intervals: [{ interval: 'monthly', price: 1299 }] }];
const { getPricingPlans, cachedPricingPlans, __resetPricingCache, FRESH_MS } = await import('./pricingApi');

describe('pricing cache', () => {
  beforeEach(() => { __resetPricingCache(); calls.n = 0; calls.reply = { data: { plans: PLANS } }; });
  afterEach(() => vi.useRealTimers());

  it('callers asking together share one request', async () => {
    await Promise.all([getPricingPlans({ band: 'in' }), getPricingPlans({ band: 'in' }), getPricingPlans({ band: 'b' })]);
    expect(calls.n).toBe(1);
  });

  it('reuses a list fetched in the last minute, fetches again after', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await getPricingPlans({ band: 'in' });
    await getPricingPlans({ band: 'in' });
    expect(calls.n).toBe(1);
    vi.setSystemTime(Date.now() + FRESH_MS + 1);
    await getPricingPlans({ band: 'in' });
    expect(calls.n).toBe(2);
  });

  it('keeps the last list for an instant first paint, without a request', async () => {
    expect(cachedPricingPlans('in')).toBeNull();
    await getPricingPlans({ band: 'in' });
    const n = calls.n;
    expect(cachedPricingPlans('in')).toHaveLength(1);
    expect(calls.n).toBe(n);
  });

  it('stores the raw list: the currency is chosen when read, never baked in', async () => {
    await getPricingPlans({ band: 'in' });
    expect(cachedPricingPlans('in')[0].currency).toBe('INR');
    expect(cachedPricingPlans('b')[0].currency).toBe('USD');
  });

  it('one caller aborting does not cancel the shared request for the others', async () => {
    const ctrl = new AbortController();
    const a = getPricingPlans({ band: 'in', signal: ctrl.signal });
    const b = getPricingPlans({ band: 'in' });
    ctrl.abort();
    await expect(a).rejects.toThrow(/Abort/);
    await expect(b).resolves.toHaveLength(1);
    expect(calls.n).toBe(1);
  });

  it('a bad answer is an error and is never stored', async () => {
    calls.reply = { data: { plans: null } };
    await expect(getPricingPlans({ band: 'in' })).rejects.toThrow(/invalid plan data/);
    expect(cachedPricingPlans('in')).toBeNull();
  });
});
