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
const invoices = vi.fn(async () => ({ invoices: [] }));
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
  fetchInvoices: (...a) => invoices(...a),
  validateCoupon: (...a) => validate(...a),
}));
vi.mock('../hooks/useActiveOffer', () => ({ useActiveOffer: () => ({ ready: true, offer: siteOffer.value, band: 'in' }) }));
vi.mock('../lib/referralCode', () => ({ getStoredReferralCode: () => null }));
vi.mock('../lib/promoLink', () => ({ getLinkPromoCode: () => null }));
vi.mock('../lib/analytics', () => ({ trackBilling: vi.fn() }));
vi.mock('../components/support/supportBus', () => ({ openSupport: vi.fn() }));
vi.mock('../components/dashboard/billing/BillingStep', () => ({
  default: ({ setupCta, trialEnded }) => <div>billing setup step{setupCta ? ` · ${setupCta.label}` : ''}{trialEnded ? ' · trial ended' : ''}</div>,
}));

import BillingPage from './BillingPage';
import { cancelSubscription, changeSubscriptionPlan, resumeSubscription, updateSubscriptionPaymentMethod } from '../api/paymentsApi';

const sub = (s) => ({ subscription: { status: 'active', source: 'payment', billingInterval: 'monthly', createdAt: '2026-10-08T00:00:00Z', ...s } });
const show = (lifeId, { user = {}, subscription = {}, ctx = {} } = {}) => {
  guard.life = lifecycleView(lifeId, ctx);
  auth.user = { email: 'a@b.c', planKnown: true, ...user };
  auth.subscription = sub(subscription);
  render(<MemoryRouter><BillingPage /></MemoryRouter>);
};

beforeEach(() => { checkout.mockClear(); invoices.mockClear(); resumeSubscription.mockClear(); validate.mockReset(); siteOffer.value = null; accts.list = [{ id: 'a' }]; accts.selected = null; });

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

  it('billed by Razorpay: cancel, resume and switch are on the page, for that account only', async () => {
    const seat = { state: 'active', periodEnd: '2026-12-28T00:00:00Z', interval: 'monthly', band: 'in', cancelAtPeriodEnd: false };
    accts.list = [meta5];
    accts.selected = { ...meta5, mtSeat: seat };
    cancelSubscription.mockResolvedValueOnce({ canceled: true });
    show('p', { user: { access: 'active' } });
    fireEvent.click(await screen.findByText('Cancel plan'));
    expect(cancelSubscription).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Yes, cancel'));
    await waitFor(() => expect(cancelSubscription).toHaveBeenCalledWith({ accessToken: 't', tradingAccountId: 'm' }));
    expect(await screen.findByText(/^Cancelled\. Protected until/)).toBeTruthy();
    expect(screen.getByText('Ask to switch to Yearly')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/billing portal/);
    fireEvent.click(screen.getByText('Switch to Quarterly'));
    await waitFor(() => expect(changeSubscriptionPlan).toHaveBeenCalledWith({ accessToken: 't', interval: 'quarterly', tradingAccountId: 'm' }));
  });

  it('billed by Razorpay and cancelled: resumes here', async () => {
    accts.list = [meta5];
    accts.selected = { ...meta5, mtSeat: { state: 'ending', periodEnd: '2026-12-28T00:00:00Z', interval: 'monthly', band: 'in', cancelAtPeriodEnd: true } };
    show('p', { user: { access: 'active' } });
    fireEvent.click(await screen.findByText('Resume plan'));
    await waitFor(() => expect(resumeSubscription).toHaveBeenCalledWith({ accessToken: 't', tradingAccountId: 'm' }));
  });

  it('billed by Dodo: still its portal, no cancel button of ours', async () => {
    invoices.mockResolvedValueOnce({ invoices: null });
    accts.list = [meta5];
    accts.selected = { ...meta5, mtSeat: { state: 'ending', periodEnd: '2026-12-28T00:00:00Z', interval: 'monthly', band: 'b', cancelAtPeriodEnd: true } };
    show('p', { user: { access: 'active' } });
    expect(await screen.findByText('Resume in billing portal')).toBeTruthy();
    await waitFor(() => expect(invoices).toHaveBeenCalledWith({ accessToken: 't', tradingAccountId: 'm' }));
    expect(screen.queryByText('Resume plan')).toBeNull();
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

  /* Free trial used, never paid (owner, 26 Dec 2026): the plans themselves,
     not an empty plan card with "Next payment: None". The picker's own tests
     cover its offer, coupon and charge-today wording. */
  it('te: trial ended, never charged, gets the plan picker told the trial ended', async () => {
    show('te', { user: { access: 'expired', isExpired: true }, subscription: { status: 'trialing', source: 'free', currentPeriodEnd: '2026-10-01T00:00:00Z' } });
    expect(await screen.findByText('billing setup step · trial ended')).toBeTruthy();
    expect(screen.queryByText('PLAN ENDED')).toBeNull();
    expect(screen.queryByText('What your plan is protecting')).toBeNull();
    expect(screen.queryByText('Billing details')).toBeNull();
  });

  describe('a retry that failed', () => {
    const OFFER = { code: 'DIWALI25', discountPct: 25, cycles: 1, intervals: ['monthly', 'quarterly', 'yearly'], audience: 'in', headline: 'DIWALI OFFER', title: null };

    const PAST_DUE = { status: 'past_due', currentPeriodEnd: '2026-10-15T00:00:00Z' };
    beforeEach(() => { updateSubscriptionPaymentMethod.mockReset(); checkout.mockResolvedValue({}); });

    it.each([
      ['pf', { access: 'expired', isExpired: true }],
      ['pg', { access: 'expired' }],
    ])('%s, billed by Dodo: every pay button opens a fresh checkout, never the update-card page', async (life, user) => {
      show(life, { user, subscription: { ...PAST_DUE, externalSubscriptionId: 'sub_1' } });
      const [pay] = await screen.findAllByRole('button', { name: /^Pay ₹1,299/ });
      expect(screen.queryByRole('button', { name: 'Update' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
      expect(document.body.textContent).not.toMatch(/18% GST|GSTIN|includes ₹[\d.,]+ GST/);
      fireEvent.click(pay);
      await waitFor(() => expect(checkout).toHaveBeenCalledWith(expect.objectContaining({ planSlug: 'pro', interval: 'monthly' })));
      expect(updateSubscriptionPaymentMethod).not.toHaveBeenCalled();
    });

    it('billed by Razorpay: Pay now still takes a new card there', async () => {
      show('pf', { user: { access: 'expired', isExpired: true }, subscription: { ...PAST_DUE, externalSubscriptionId: 'rzp_sub_1' } });
      updateSubscriptionPaymentMethod.mockResolvedValue({});
      fireEvent.click(await screen.findByRole('button', { name: 'Pay ₹1,299 now' }));
      await waitFor(() => expect(updateSubscriptionPaymentMethod).toHaveBeenCalled());
      expect(checkout).not.toHaveBeenCalled();
    });

    it('pg: the live offer applies to the fresh checkout, and the button shows that price', async () => {
      siteOffer.value = OFFER;
      validate.mockResolvedValue({ valid: true, discountPct: 25 });
      show('pg', { user: { access: 'expired' }, subscription: { status: 'past_due' } });
      expect((await screen.findAllByRole('button', { name: /^Pay ₹974/ })).length).toBeGreaterThan(0);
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

describe('billed by Razorpay', () => {
  const RZP = { externalSubscriptionId: 'rzp_sub_1', currentPeriodEnd: '2026-12-18T00:00:00Z' };

  it('lists the invoices here and offers nothing that needs a portal', async () => {
    invoices.mockResolvedValueOnce({ invoices: [{ id: 'inv_1', date: '2026-11-18T06:00:00Z', amount: 1299, currency: 'INR', url: 'https://rzp.io/1' }] });
    show('p', { user: { access: 'active' }, subscription: RZP });
    expect((await screen.findByRole('link', { name: 'View' })).getAttribute('href')).toBe('https://rzp.io/1');
    for (const name of ['Open invoices', 'Edit', 'Update']) expect(screen.queryByRole('button', { name })).toBeNull();
    expect(document.body.textContent).not.toMatch(/billing portal|GST-compliant/);
  });

  it('says a change of period needs AutoPay approved again', async () => {
    show('p', { user: { access: 'active' }, subscription: RZP });
    fireEvent.click(await screen.findByRole('button', { name: 'Switch to Quarterly' }));
    expect(screen.getByRole('dialog', { name: 'Switch to Quarterly' }).textContent).toMatch(/You approve a new AutoPay now.*not charged until then/);
  });

  it('a Dodo customer is never asked for the list', async () => {
    invoices.mockClear();
    show('p', { user: { access: 'active' }, subscription: { externalSubscriptionId: 'sub_1', currentPeriodEnd: '2026-12-18T00:00:00Z' } });
    expect(await screen.findByRole('button', { name: 'Open invoices' })).toBeTruthy();
    expect(invoices).not.toHaveBeenCalled();
    expect(resumeSubscription).not.toHaveBeenCalled();
  });
});
