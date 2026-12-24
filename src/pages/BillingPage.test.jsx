import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { lifecycleView } from '../lib/lifecycle';

/*
 * Plan & billing in each lifecycle case (spec §3.9 and each case's section).
 * The case comes from GuardContext; the subscription from AuthContext.
 */
const auth = { user: null, subscription: null };
const guard = { life: null };
const checkout = vi.fn(async () => ({ checkoutUrl: 'https://x' }));
const validate = vi.fn();
const siteOffer = { value: null };

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ session: { access_token: 't', user: { email: 'a@b.c' } }, user: auth.user, subscription: auth.subscription, refetchSubscription: vi.fn() }),
}));
vi.mock('../context/GuardContext', () => ({
  useGuard: () => ({ selected: { rulesOn: 2, rulesTotal: 7 }, life: guard.life, now: Date.UTC(2026, 10, 30, 12) }),
}));
const accts = { list: [{ id: 'a' }], selected: null };
vi.mock('../context/TradingAccountContext', () => ({
  useTradingAccounts: () => ({ accounts: accts.list, selectedAccount: accts.selected, setSelectedTradingAccountId: vi.fn() }),
}));
vi.mock('../components/common/ToastProvider', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }) }));
vi.mock('../api/pricingApi', async () => {
  const { hookFrom } = await import('../test/pricingMock');
  const getPricingPlans = vi.fn(async () => [{ slug: 'pro', intervals: [
    { interval: 'monthly', price: 1299 }, { interval: 'quarterly', price: 3299 }, { interval: 'yearly', price: 8999 },
  ] }]);
  return { getPricingPlans, usePricingPlans: hookFrom(getPricingPlans) };
});
vi.mock('../api/paymentsApi', () => ({
  openBillingPortal: vi.fn(), updateSubscriptionPaymentMethod: vi.fn(), createCheckoutSession: (...a) => checkout(...a),
  changeSubscriptionPlan: vi.fn(), cancelSubscriptionPlanChange: vi.fn(), cancelSubscription: vi.fn(), resumeSubscription: vi.fn(),
  fetchPendingPlanChange: vi.fn(async () => ({ pending: null })),
  validateCoupon: (...a) => validate(...a),
}));
vi.mock('../hooks/useActiveOffer', () => ({ useActiveOffer: () => ({ ready: true, offer: siteOffer.value, band: 'in' }) }));
vi.mock('../lib/referralCode', () => ({ getStoredReferralCode: () => null }));
vi.mock('../lib/promoLink', () => ({ getLinkPromoCode: () => null }));
vi.mock('../lib/analytics', () => ({ trackBilling: vi.fn() }));
vi.mock('../components/support/supportBus', () => ({ openSupport: vi.fn() }));
vi.mock('../components/dashboard/billing/BillingStep', () => ({
  default: ({ setupCta }) => <div>billing setup step{setupCta ? ` · ${setupCta.label}` : ''}</div>,
}));

import BillingPage from './BillingPage';
import { changeSubscriptionPlan } from '../api/paymentsApi';

const sub = (s) => ({ subscription: { status: 'active', source: 'payment', billingInterval: 'monthly', createdAt: '2026-10-08T00:00:00Z', ...s } });
const show = (lifeId, { user = {}, subscription = {}, ctx = {} } = {}) => {
  guard.life = lifecycleView(lifeId, ctx);
  auth.user = { email: 'a@b.c', planKnown: true, ...user };
  auth.subscription = sub(subscription);
  render(<MemoryRouter><BillingPage /></MemoryRouter>);
};

beforeEach(() => { checkout.mockClear(); validate.mockReset(); siteOffer.value = null; accts.list = [{ id: 'a' }]; accts.selected = null; });

describe('Plan & billing with a MetaTrader account (30 Nov 2026)', () => {
  const davis = { id: 'd', name: 'Davis', propFirmSlug: 'exness' };
  const meta5 = { id: 'm', name: 'Meta 5', propFirmSlug: 'mt', mtSeat: { state: 'pass', periodEnd: null, interval: 'pass', band: 'b' } };

  it('the free day (stored as a pass) reads as a 1-day free trial, never "3-day pass · $5" (17 Dec 2026)', async () => {
    const end = new Date(Date.now() + 6 * 3600_000).toISOString();
    const trial = { ...meta5, mtSeat: { state: 'pass', periodEnd: end, interval: 'pass', band: 'b', freeTrial: true } };
    accts.list = [trial];
    accts.selected = trial;
    show('p', { user: { access: 'active' } });
    expect((await screen.findAllByText('MetaTrader · Free trial')).length).toBeGreaterThan(0);
    expect(screen.getByText('FREE TRIAL')).toBeTruthy();
    const text = document.body.textContent;
    expect(text).not.toMatch(/3-day|\$5|one-time|Pass ends/);
    expect(text).toContain('Free · no card');
    expect(text).toMatch(/Free trial ends/);
  });

  it('MetaTrader account selected: the Pro page layout with its own plan ($5 pass), never Pro', async () => {
    accts.list = [davis, meta5];
    accts.selected = meta5;
    show('p', { user: { access: 'active' } });
    expect((await screen.findAllByText('MetaTrader · 3-day pass')).length).toBeGreaterThan(0);
    expect(screen.getByText('3-DAY PASS')).toBeTruthy();
    // Same sections as Pro: next payment, what it protects, billing details, plan cards.
    for (const t of ['NEXT PAYMENT', 'What your plan is protecting', 'Billing details', 'Choose a plan for this account']) expect(screen.getByText(t)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Pro · Monthly|18% GST/);
    // The pass shows the money it was bought in (band B, dollars).
    expect(document.body.textContent).toContain('$5 one-time');
    expect(document.body.textContent).toMatch(/Your Pro plan covers your other account/);
    // Buying here goes through the MetaTrader checkout for this one account.
    fireEvent.click(document.querySelector('[data-mt-upgrade="yearly"]'));
    await waitFor(() => expect(checkout).toHaveBeenCalledWith({ accessToken: 't', planSlug: 'mt', interval: 'yearly', tradingAccountId: 'm' }));
  });

  it('an active MetaTrader monthly plan: price, renewal, invoice, and period changes go to support', async () => {
    accts.list = [meta5];
    accts.selected = { ...meta5, mtSeat: { state: 'active', periodEnd: '2026-12-28T00:00:00Z', interval: 'monthly', band: 'b', cancelAtPeriodEnd: false } };
    show('p', { user: { access: 'active' } });
    expect((await screen.findAllByText('MetaTrader · Monthly')).length).toBeGreaterThan(0);
    expect(screen.getByText('$29 per month')).toBeTruthy();
    expect(screen.getByText('Download last invoice')).toBeTruthy();
    expect(screen.getByText('Your plan')).toBeTruthy();
    expect(screen.getByText('Ask to switch to Yearly')).toBeTruthy();
  });

  it('crypto/Exness account selected: Pro as before, MetaTrader plans listed, Pro counts only its own accounts', async () => {
    accts.list = [davis, meta5];
    accts.selected = davis;
    show('p', { user: { access: 'active' } });
    expect(await screen.findByText('MetaTrader plans')).toBeTruthy();
    expect(document.querySelector('[data-mt-plans]').textContent).toContain('Meta 5');
    expect(document.body.textContent).toMatch(/Trading accounts\s*1 ·/);
  });
});

describe('Plan & billing, case by case', () => {
  it('s0 / s2: the billing setup step, and it sells: no "Continue setup" detour before a key exists', async () => {
    show('s2');
    expect(await screen.findByText('billing setup step')).toBeTruthy();
    expect(screen.queryByText(/Continue setup/)).toBeNull();
  });

  it('s3: the billing setup step as it is', async () => {
    show('s3');
    expect(await screen.findByText('billing setup step')).toBeTruthy();
  });

  it('te: PLAN ENDED, never charged, Subscribe charges now', async () => {
    show('te', { user: { access: 'expired', isExpired: true }, subscription: { status: 'trialing', source: 'free', currentPeriodEnd: '2026-10-01T00:00:00Z' } });
    expect(await screen.findByText('PLAN ENDED')).toBeTruthy();
    expect(screen.getByText(/Your free trial has ended, so nothing is protecting your accounts/)).toBeTruthy();
    expect(screen.getByText('No invoices. You were never charged.')).toBeTruthy();
    expect(screen.getByText('Your data is safe')).toBeTruthy();
    // The hero button and the Monthly card both offer it.
    expect((await screen.findAllByRole('button', { name: 'Subscribe · ₹1,299' })).length).toBe(2);
  });

  describe('trial ended, an offer is on', () => {
    const lapsed = { user: { access: 'expired', isExpired: true }, subscription: { status: 'trialing', source: 'free', currentPeriodEnd: '2026-10-01T00:00:00Z' } };
    const OFFER = { code: 'DIWALI25', discountPct: 25, cycles: 1, intervals: ['monthly', 'quarterly', 'yearly'], audience: 'in', headline: 'DIWALI OFFER', title: null };

    it('prices every button at the offer and sends the code', async () => {
      siteOffer.value = OFFER;
      validate.mockResolvedValue({ valid: true, code: 'DIWALI25', percentOff: 25, cycles: 1 });
      show('te', lapsed);
      const buttons = await screen.findAllByRole('button', { name: 'Subscribe · ₹974' });
      expect(buttons.length).toBe(2);
      expect(screen.getByText('Diwali offer applied · 25% off your first payment')).toBeTruthy();
      expect(screen.getByText(/first payment, then ₹1,299 per month/)).toBeTruthy();
      fireEvent.click(buttons[0]);
      await waitFor(() => expect(checkout).toHaveBeenCalledWith(expect.objectContaining({ interval: 'monthly', couponCode: 'DIWALI25' })));
    });

    it('shows list price until the server confirms the offer', async () => {
      siteOffer.value = OFFER;
      validate.mockResolvedValue({ valid: false, reason: 'EXPIRED' });
      show('te', lapsed);
      expect((await screen.findAllByRole('button', { name: 'Subscribe · ₹1,299' })).length).toBe(2);
      expect(screen.queryByText(/applied/)).toBeNull();
    });

    it('takes a typed code and reprices', async () => {
      validate.mockResolvedValue({ valid: true, code: 'SAVE10', percentOff: 10, cycles: null });
      show('te', lapsed);
      fireEvent.click(await screen.findByRole('button', { name: 'Have a coupon?' }));
      fireEvent.change(screen.getByLabelText('Coupon code'), { target: { value: 'save10' } });
      fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
      const good = await screen.findAllByRole('button', { name: 'Subscribe · ₹1,169' });
      fireEvent.click(good[0]);
      await waitFor(() => expect(checkout).toHaveBeenCalledWith(expect.objectContaining({ couponCode: 'SAVE10' })));
    });

    it('a refused code is not sent, so checkout can still apply the offer', async () => {
      validate.mockResolvedValue({ valid: false, reason: 'UNKNOWN' });
      show('te', lapsed);
      fireEvent.click(await screen.findByRole('button', { name: 'Have a coupon?' }));
      fireEvent.change(screen.getByLabelText('Coupon code'), { target: { value: 'NOPE' } });
      fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
      expect(await screen.findByText('We don’t recognise that code.')).toBeTruthy();
      fireEvent.click(screen.getAllByRole('button', { name: 'Subscribe · ₹1,299' })[0]);
      await waitFor(() => expect(checkout).toHaveBeenCalled());
      expect(checkout.mock.calls[0][0].couponCode).toBeUndefined();
    });

    it('a failed retry (pg) gets no coupon field: it pays through the portal', async () => {
      siteOffer.value = OFFER;
      show('pg', { user: { access: 'expired' }, subscription: { status: 'past_due' } });
      await screen.findAllByRole('button', { name: /^Pay / });
      expect(screen.queryByRole('button', { name: 'Have a coupon?' })).toBeNull();
      expect(validate).not.toHaveBeenCalled();
    });
  });

  it('lf: no active plan, never the word "Free"', async () => {
    show('lf', { user: { access: 'free' }, subscription: { status: 'active', source: 'free' } });
    expect(await screen.findByText('No active plan', { selector: 'span' })).toBeTruthy();
    expect(screen.getByText(/Your account has no active plan/)).toBeTruthy();
    expect(screen.queryByText(/\bFree plan\b/)).toBeNull();
  });

  it('pf: amount due, no grace bar, and cancelling closes the failed payment', async () => {
    show('pf', { user: { access: 'expired', isExpired: true }, subscription: { status: 'past_due', currentPeriodEnd: '2026-10-15T00:00:00Z' } });
    expect(await screen.findByText('PAYMENT FAILED')).toBeTruthy();
    expect(screen.getByText('AMOUNT DUE')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Pay ₹1,299 now' })).toBeTruthy();
    expect(screen.queryByText(/Grace period/)).toBeNull();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByText(/This closes the failed payment for good/)).toBeTruthy();
    expect(screen.queryByText('Change billing period')).toBeNull();
  });

  it('tx: confirming, a PENDING invoice, no cancel', async () => {
    show('tx', { user: { access: 'trial', isTrial: true, trialAutoRenews: true }, subscription: { status: 'trialing', trialEndsAt: '2026-10-09T00:00:00Z' }, ctx: { autoRenews: true } });
    expect(await screen.findByText('CONFIRMING PAYMENT')).toBeTruthy();
    expect(screen.getByText('PENDING')).toBeTruthy();
    expect(screen.queryByText('Cancel free trial')).toBeNull();
    expect(screen.queryByText('Cancel subscription')).toBeNull();
  });

  it('ac: complimentary, no invoices, no cancel — contact support', async () => {
    show('ac', { user: { access: 'active' }, subscription: { source: 'admin', currentPeriodEnd: '2027-03-31T00:00:00Z' } });
    expect(await screen.findByText('COMPLIMENTARY')).toBeTruthy();
    expect(screen.getByText('No invoices. Your plan is complimentary.')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Contact support' }).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Cancel/)).toBeNull();
  });

  it('nr: checking, never styled as an error', async () => {
    show('nr', { user: { access: 'active' } });
    expect(await screen.findByText('CHECKING YOUR PLAN')).toBeTruthy();
    expect(screen.getByText('Invoices are unavailable right now.')).toBeTruthy();
  });

  it('tc: uses the trial end, says "Resume trial", no invoices', async () => {
    show('tc', { user: { access: 'trial', isTrial: true, subscriptionCanceled: true }, subscription: { status: 'canceled', trialEndsAt: '2026-10-15T00:00:00Z', currentPeriodEnd: null }, ctx: { endsAt: '2026-10-15T00:00:00Z' } });
    expect(await screen.findByText('CANCELLED')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Resume trial' }).length).toBeGreaterThan(0);
    expect(screen.getByText(/Trial ends 15 Oct/)).toBeTruthy();
    expect(screen.getByText('No invoices. You won’t be charged.')).toBeTruthy();
  });

  it('t1: the trial cancel line says the guard stays on until the end (spec ⚠)', async () => {
    show('t1', { user: { access: 'trial', isTrial: true, trialAutoRenews: true }, subscription: { status: 'trialing', trialEndsAt: '2026-10-15T00:00:00Z' }, ctx: { autoRenews: true } });
    expect(await screen.findByText('FREE TRIAL')).toBeTruthy();
    expect(screen.getByText(/Your guard stays on until 15 Oct 2026, then switches off\./)).toBeTruthy();
  });
});

describe('switching period on the same AutoPay', () => {
  it('asks first, says it is the existing AutoPay, and only then switches', async () => {
    changeSubscriptionPlan.mockClear();
    changeSubscriptionPlan.mockResolvedValue({ pending: null });
    show('p', { user: { access: 'active' }, subscription: { status: 'active', currentPeriodEnd: '2026-10-18T00:00:00Z' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Switch to Quarterly' }));
    // nothing sent yet: the question comes first
    expect(changeSubscriptionPlan).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Switch to Quarterly' });
    expect(dialog.textContent).toMatch(/₹3,299 every 3 months on your existing AutoPay\. Nothing to approve, nothing charged today\./);
    fireEvent.click(screen.getByRole('button', { name: /Keep/ }));
    expect(screen.queryByRole('dialog', { name: 'Switch to Quarterly' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Switch to Quarterly' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Switch to Quarterly' }).at(-1));
    await waitFor(() => expect(changeSubscriptionPlan).toHaveBeenCalledWith(expect.objectContaining({ interval: 'quarterly' })));
  });
});
