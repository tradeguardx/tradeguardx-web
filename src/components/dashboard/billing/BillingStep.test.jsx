import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';

/**
 * The acceptance checks from the billing-step brief, as tests.
 *
 * The ones worth having are about promises: what the headline says, that the
 * price and cadence follow the selected plan, that "due today" is always ₹0
 * during the trial, that the tax wording stays as written, and — the one that
 * caught a real problem — that nothing claims a reminder email we do not send.
 */

const checkout = vi.fn(async () => ({ checkoutUrl: 'https://test.checkout/x' }));
const validate = vi.fn(async () => ({ valid: true, code: 'SAVE15', percentOff: 15, cycles: null }));
/* The free days this user actually gets, from the same function checkout
   uses. Defaults to the full window so the existing cases read as a new
   signup; the cohort cases below override it. */
let eligibility = { trialDays: 7, fullTrialDays: 7 };
vi.mock('../../../api/paymentsApi', () => ({
  createCheckoutSession: (...a) => checkout(...a),
  validateCoupon: (...a) => validate(...a),
  fetchTrialEligibility: async () => eligibility,
}));
vi.mock('../../../api/pricingApi', async () => {
  const { hookFrom } = await import('../../../test/pricingMock');
  const getPricingPlans = async () => [{
    slug: 'pro',
    intervals: [
      { interval: 'monthly', price: 1299, perMonth: 1299, savingsPct: 0 },
      { interval: 'quarterly', price: 3299, perMonth: 1100, savingsPct: 15 },
      { interval: 'yearly', price: 8999, perMonth: 750, savingsPct: 42 },
    ],
  }];
  return { getPricingPlans, usePricingPlans: hookFrom(getPricingPlans) };
});
vi.mock('../../../lib/analytics', () => ({ trackBilling: vi.fn() }));
/* Who invited this user (payments /referral/invited-by). null = nobody. */
const invitedBy = { value: null };
vi.mock('../../../api/referralApi', () => ({ getInvitedBy: async () => invitedBy.value }));
/* The real checkoutCouponCode runs; its inputs are mocked. */
const carried = { referral: null, link: null };
vi.mock('../../../lib/referralCode', () => ({ getStoredReferralCode: () => carried.referral }));
vi.mock('../../../lib/promoLink', () => ({ getLinkPromoCode: () => carried.link }));
/* The applicable site offer, as useActiveOffer hands it over (already
   filtered for audience and expiry). null = none, or not loaded yet. */
const siteOffer = { value: null };
vi.mock('../../../hooks/useActiveOffer', () => ({
  useActiveOffer: () => ({ ready: true, offer: siteOffer.value, band: 'in' }),
}));
const DIWALI = {
  code: 'DIWALI30', discountPct: 30, cycles: 1, intervals: ['monthly', 'quarterly', 'yearly'],
  audience: 'in', headline: 'DIWALI OFFER', title: null, theme: 'diwali', endsAt: Date.parse('2026-11-08T18:29:59Z'),
};
const DIWALI_OK = { valid: true, code: 'DIWALI30', percentOff: 30, cycles: 1 };
const startTrial = vi.fn(async () => ({ started: true }));
const activate = vi.fn(async () => ({ state: 'starting' }));
const refetch = vi.fn(async () => {});
vi.mock('../../../api/subscriptionApi', () => ({ startFreeTrial: (...a) => startTrial(...a) }));
vi.mock('../../../api/exchangeCredentialsApi', () => ({ activateMt: (...a) => activate(...a) }));
const auth = { user: { access: 'none', isTrial: false }, session: { access_token: 't' }, refetchSubscription: (...a) => refetch(...a) };
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => auth }));
const navigate = vi.fn();
vi.mock('react-router-dom', async (orig) => ({ ...(await orig()), useNavigate: () => navigate }));

/* MT mode prices by band; pinned so the test does not depend on the machine's locale. */
vi.mock('../../../lib/priceBands', async (orig) => ({ ...(await orig()), detectBand: async () => 'b' }));

const rulesBundle = { value: { templates: [], instances: [] } };
vi.mock('../../../api/rulesApi', () => ({ fetchRulesBundle: async () => rulesBundle.value }));
const { default: BillingStep } = await import('./BillingStep');
/* The code box sits behind "Have a code?" on paid plans (27 Dec 2026). */
const codeBox = () => {
  const link = screen.queryByRole('button', { name: 'Have a code?' });
  if (link) fireEvent.click(link);
  return screen.getByPlaceholderText('Enter code');
};

beforeEach(() => {
  eligibility = { trialDays: 7, fullTrialDays: 7 };
  checkout.mockClear();
  validate.mockClear();
  validate.mockResolvedValue({ valid: true, code: 'SAVE15', percentOff: 15, cycles: null });
  auth.user = { access: 'none', isTrial: false };
  carried.referral = null;
  carried.link = null;
  siteOffer.value = null;
  invitedBy.value = null;
});

/* What the panel says is charged today (the timeline box is gone, 9 Nov 2026). */
const dueToday = () => {
  const now = screen.getByText('Due today').nextElementSibling?.textContent;
  if (now !== '₹0') return now;
  /* Free days still on offer: the first charge is the "· ₹1,299 on 12 Nov" line. */
  const later = document.body.textContent.match(/(₹[\d,]+) on \d/);
  return later ? later[1] : now;
};

describe('billing step', () => {
  it('says what the step is and what it costs', async () => {
    render(<BillingStep />);
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      /Start your 7-day free trial/,
    );
    expect(screen.getByText('Pay ₹0 today')).toBeTruthy();
    // The date and amount of the first debit, once the server has answered.
    expect(await screen.findByText(/· ₹[\d,]+ on \d{1,2} \w{3} · cancel any time before\./)).toBeTruthy();
  });

  it('shows one guard-off message, and it carries no button', async () => {
    render(<BillingStep />);
    const band = (await screen.findAllByText(/Your guard is off/)).map((n) => n.closest('div'));
    expect(band).toHaveLength(1);
    expect(band[0].querySelector('button')).toBeNull();
  });

  it('never says the key is connected, or ticks it, before it is (s2)', async () => {
    render(<BillingStep stepsDone={1} />);
    expect(await screen.findByText(/Your guard switches on once your key is connected/)).toBeInTheDocument();
    // and it still sells: no detour back to setup before a key exists
    expect(screen.queryByRole('button', { name: 'Continue setup' })).toBeNull();
    expect(screen.queryByText(/Your key is connected/)).toBeNull();
    // the exchange ticked; the key is the next step (2nd), no name step since 27 Dec 2026
    const current = document.querySelector('.steps-lg [aria-current="step"]');
    expect(current?.textContent).toBe('2');
    // and the phone bar says the same step
    expect(document.querySelector('.steps-sm [aria-current="step"]')?.textContent).toMatch(/Connect key/);
  });

  it('says what the bank screen will show before it shows it (no refund promise)', async () => {
    const { container } = render(<BillingStep />);
    await waitFor(() => expect(container.querySelector('[data-autopay-note]')).not.toBeNull());
    const note = container.querySelector('[data-autopay-note]').textContent;
    expect(note).toMatch(/approve AutoPay for ₹1,299 per month/);
    expect(note).toMatch(/₹1 check/);
    expect(note).toMatch(/up to ₹15,000/);
    expect(note).not.toMatch(/refund/i);
  });

  it('keeps every colour on the left side themeable (light mode)', () => {
    const { container } = render(<BillingStep />);
    const left = container.querySelector('.bs-protections')?.parentElement;
    // the dark plan panel is meant to stay dark; the left column must not
    // hardcode the dark theme's near-white text
    expect(left?.innerHTML ?? '').not.toMatch(/#f6f9fc|#a3b0c2|#7f8ca0|rgb\(246, 249, 252\)|rgb\(163, 176, 194\)/i);
  });

  /* Monthly by default. This is the first money conversation with someone who
     signed up today, and a year preselected reads as the choice being made
     for them; the saving is on screen for anyone who wants it. */
  /* The plan comes before the key and the score now (30 Nov 2026), so Back is just "Back". */
  it('in setup, has a Back link; on Plan & billing, has none', () => {
    const onBack = vi.fn();
    const { unmount } = render(<BillingStep onBack={onBack} />);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledTimes(1);
    unmount();
    render(<BillingStep />);
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('in setup, shows the score they just saw as the way back', () => {
    const onBack = vi.fn();
    render(<BillingStep onBack={onBack} revenge={{ score: 41, grade: 'revengeProne', verdict: 'You trade again within minutes of a loss.', months: 1 }} />);
    expect(screen.getByText('You trade again within minutes of a loss.')).toBeTruthy();
    expect(screen.getByText('Revenge-prone')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /back to your revenge score: 41 out of 100/i }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('starts on monthly and prices the button accordingly', async () => {
    render(<BillingStep />);
    expect(await screen.findByRole('radio', { name: /Monthly/ })).toHaveAttribute('aria-checked', 'true');
    // Waits for the eligibility answer: the label starts on the default trial and settles once it lands.
    expect(await screen.findByRole('button', { name: /Start 7 days free · Monthly/ })).toBeTruthy();
  });

  it('follows the selected plan through the button and the timeline', async () => {
    render(<BillingStep />);
    fireEvent.click(await screen.findByRole('radio', { name: /Monthly/ }));
    expect(screen.getByRole('button', { name: /Start 7 days free · Monthly/ })).toBeTruthy();
    expect(dueToday()).toBe('₹1,299');
  });

  it('says ₹0 is due today while there are free days', async () => {
    render(<BillingStep />);
    await screen.findByText('Due today');
    expect(screen.getAllByText('₹0').length).toBeGreaterThan(0);
  });

  /* It used to say ₹0 here unconditionally — to someone about to be charged
     in full because their free week was already used. */
  it('says the full amount is due today when there are no free days', async () => {
    eligibility = { trialDays: 0, fullTrialDays: 7 };
    render(<BillingStep />);
    await screen.findByText('Due today');
    await waitFor(() => expect(screen.queryByText('₹0')).toBeNull());
    expect(screen.getAllByText('₹1,299').length).toBeGreaterThan(0);
  });

  it('before a key exists, says "Continue setup" and goes to onboarding instead of checkout', async () => {
    navigate.mockClear();
    render(<BillingStep setupCta={{ label: 'Continue setup', to: '/dashboard/setup' }} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Continue setup' }));
    expect(navigate).toHaveBeenCalledWith('/dashboard/setup');
    expect(checkout).not.toHaveBeenCalled();
  });

  it('sends the chosen interval to checkout', async () => {
    render(<BillingStep />);
    fireEvent.click(await screen.findByRole('radio', { name: /Quarterly/ }));
    fireEvent.click(screen.getByRole('button', { name: /Start 7 days free · Quarterly/ }));
    await vi.waitFor(() => expect(checkout).toHaveBeenCalled());
    expect(checkout.mock.calls[0][0]).toMatchObject({ planSlug: 'pro', interval: 'quarterly' });
  });

  it('keeps the tax wording exactly, with the claim it qualifies', async () => {
    // It sits inside the tax row, not loose under the list: a legal
    // qualifier with nothing visible to qualify just reads as a worry.
    render(<BillingStep />);
    fireEvent.click(await screen.findByRole('button', { name: /Tax management/ }));
    expect(screen.getByText('Illustrative, not a confirmed liability. Review with your CA.')).toBeTruthy();
  });

  /*
   * trialEmail.ts selects on source='free'; a mandate-backed trial is
   * source='payment', so no reminder is sent for the trial this screen
   * starts. Promising one here would be a lie told at the exact moment
   * someone is deciding to trust us with a recurring mandate.
   */
  it('promises no reminder email, because none is sent', async () => {
    render(<BillingStep />);
    await screen.findByText('Due today');
    expect(screen.queryByText(/email you two days before/i)).toBeNull();
    expect(screen.queryByText(/with a link to cancel/i)).toBeNull();
  });

  it('keeps the detail behind an accordion, closed by default', async () => {
    render(<BillingStep />);
    const row = await screen.findByRole('button', { name: /Rule-based kill switch/ });
    expect(row).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/One red trade becomes five/)).toBeNull();

    fireEvent.click(row);
    expect(row).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/One red trade becomes five/)).toBeTruthy();
  });

  /* Closing something the user did not ask to close is the more annoying of
     the two behaviours, so rows open independently. */
  /* Expanding has to be worth the click: the detail must say something the
     summary did not. The first pass restated it and taught people the
     chevrons were not worth pressing. */
  it('reveals something the summary does not already say', async () => {
    render(<BillingStep />);
    const row = await screen.findByRole('button', { name: /One plan, every exchange, unlimited accounts/ });
    const summary = row.textContent;
    fireEvent.click(row);
    const detail = screen.getByText(/Nothing is shared between them/);
    expect(summary).not.toContain(detail.textContent);
  });

  it('lets more than one row stay open', async () => {
    render(<BillingStep />);
    fireEvent.click(await screen.findByRole('button', { name: /Rule-based kill switch/ }));
    fireEvent.click(screen.getByRole('button', { name: /Manual kill switch/ }));
    expect(screen.getByText(/One red trade becomes five/)).toBeTruthy();
    /* The pain line, which appears only in the expanded detail — the summary
       and the fix share wording, so matching on that proves nothing. */
    expect(screen.getByText(/stop clicking/)).toBeTruthy();
  });

  /* Owner, 27 Dec 2026: an empty box sends people off to hunt for a code. */
  it('keeps the code box behind a small "Have a code?" link', async () => {
    render(<BillingStep />);
    expect(await screen.findByRole('button', { name: 'Have a code?' })).toBeTruthy();
    expect(screen.queryByPlaceholderText('Enter code')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Have a code?' }));
    expect(codeBox()).toBeTruthy();
  });

  it('sends a typed coupon to checkout', async () => {
    render(<BillingStep />);
    fireEvent.change(codeBox(), { target: { value: ' save20 ' } });
    fireEvent.click(await screen.findByRole('button', { name: /Start 7 days free/ }));
    await vi.waitFor(() => expect(checkout).toHaveBeenCalled());
    expect(checkout.mock.calls[0][0]).toMatchObject({ couponCode: 'SAVE20' });
  });

  /*
   * A referral picked up from the link that brought them here. It was only
   * ever applied on the pricing page, so subscribing from setup lost the
   * attribution silently — the referee paid full price and the referrer was
   * never credited for a sale they made.
   */
  /* Owner, 21 Nov 2026: only what is on screen is sent. A saved link code
     used to ride along unseen, and a dead one failed checkout. The referrer
     is still credited server-side through the signup bind. */
  it('never sends a saved referral or link code the buyer cannot see', async () => {
    carried.referral = 'REF123';
    render(<BillingStep />);
    fireEvent.click(await screen.findByRole('button', { name: /Start 7 days free/ }));
    await vi.waitFor(() => expect(checkout).toHaveBeenCalled());
    expect(checkout.mock.calls[0][0].couponCode).toBeUndefined();
  });

  it('does not send a typed code the server refused', async () => {
    validate.mockResolvedValue({ valid: false, reason: 'UNKNOWN' });
    render(<BillingStep />);
    fireEvent.change(codeBox(), { target: { value: 'PRODUCTHUNT' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await vi.waitFor(() => expect(validate).toHaveBeenCalled());
    await screen.findByRole('alert');
    fireEvent.click(await screen.findByRole('button', { name: /Start 7 days free/ }));
    await vi.waitFor(() => expect(checkout).toHaveBeenCalled());
    expect(checkout.mock.calls[0][0].couponCode).toBeUndefined();
  });

  it('lets a typed code beat the one we carried for them', async () => {
    carried.referral = 'REF123';
    render(<BillingStep />);
    fireEvent.change(codeBox(), { target: { value: 'MINE' } });
    fireEvent.click(await screen.findByRole('button', { name: /Start 7 days free/ }));
    await vi.waitFor(() => expect(checkout).toHaveBeenCalled());
    expect(checkout.mock.calls[0][0]).toMatchObject({ couponCode: 'MINE' });
  });

  /* Dodo accepts an unknown code silently, so nothing may claim a discount
     before we have asked Dodo whether the code is real. */
  it('claims nothing until the code has been checked', async () => {
    render(<BillingStep />);
    codeBox();
    expect(screen.getByText(/Press Apply to see the new price/i)).toBeTruthy();
    expect(screen.queryByText(/% off applied/)).toBeNull();
    // The full price still stands until something is actually applied.
    await waitFor(() => expect(dueToday()).toBe('₹1,299'));
  });

  it('prices the selected plan after Apply, and the timeline with it', async () => {
    render(<BillingStep />);
    fireEvent.change(codeBox(), { target: { value: 'save15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await screen.findByText(/15% off applied/);
    // Monthly ₹1,299 less 15% = ₹1,104, on the plan row and in the timeline.
    expect(screen.getAllByText('₹1,104').length).toBeGreaterThan(0);
    expect(dueToday()).toBe('₹1,104');
    /* And the rows above, because a code checked only against the selected
       plan leaves the other two showing a price nobody verified. */
    expect(screen.getByText('₹2,804')).toBeTruthy();
    expect(screen.getByText('₹7,649')).toBeTruthy();
  });

  it('locks an applied code and offers Remove, which puts the full price back', async () => {
    render(<BillingStep />);
    const input = codeBox();
    fireEvent.change(input, { target: { value: 'save15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await screen.findByText(/15% off applied/);
    expect(input).toHaveAttribute('readonly');
    expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove code SAVE15' }));
    expect(input).toHaveValue('');
    expect(input).not.toHaveAttribute('readonly');
    expect(screen.queryByText(/15% off applied/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Apply' })).toBeTruthy();
    await waitFor(() => expect(dueToday()).toBe('₹1,299'));
  });

  it('keeps Apply for a refused code so it can be corrected', async () => {
    validate.mockResolvedValue({ valid: false, reason: 'UNKNOWN' });
    render(<BillingStep />);
    const input = codeBox();
    fireEvent.change(input, { target: { value: 'pRASH84RG' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await screen.findByRole('alert');
    expect(input).not.toHaveAttribute('readonly');
    expect(screen.queryByRole('button', { name: /Remove code/ })).toBeNull();
  });

  it('says how long the discount lasts', async () => {
    validate.mockResolvedValue({ valid: true, code: 'FIRST', percentOff: 50, cycles: 1 });
    render(<BillingStep />);
    fireEvent.change(codeBox(), { target: { value: 'first' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText(/Covers your first payment, then the full price/)).toBeTruthy();
  });

  it('keeps the discount when the plan changes, if it is good there too', async () => {
    render(<BillingStep />);
    fireEvent.change(codeBox(), { target: { value: 'save15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await screen.findByText(/15% off applied/);
    fireEvent.click(screen.getByRole('radio', { name: /Yearly/ }));
    expect(screen.getByText(/15% off applied/)).toBeTruthy();
    expect(dueToday()).toBe('₹7,649');
  });

  /*
   * A Dodo discount carries restricted_to, so a code can be real for monthly
   * and meaningless for yearly. Each row has to show its own verdict.
   */
  it('prices only the intervals the code is actually good for', async () => {
    validate.mockImplementation(async ({ interval }) =>
      interval === 'monthly'
        ? { valid: true, code: 'MONTHLY10', percentOff: 10, cycles: null }
        : { valid: false, reason: 'WRONG_PLAN' },
    );
    render(<BillingStep />);
    fireEvent.change(codeBox(), { target: { value: 'monthly10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await screen.findByText(/10% off applied/);
    expect(screen.getByText('₹1,169')).toBeTruthy();
    // Quarterly and yearly keep their full prices, not a discount we never got.
    expect(screen.getByText('₹3,299')).toBeTruthy();
    expect(screen.getByText('₹8,999')).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: /Yearly/ }));
    expect(screen.getByText(/doesn’t apply to this plan/)).toBeTruthy();
  });

  it.each([
    ['UNKNOWN', /don’t recognise that code/],
    ['EXPIRED', /has expired/],
    ['USED_UP', /fully claimed/],
    ['WRONG_PLAN', /doesn’t apply to this plan/],
  ])('explains a refused code (%s)', async (reason, text) => {
    validate.mockResolvedValue({ valid: false, reason });
    render(<BillingStep />);
    fireEvent.change(codeBox(), { target: { value: 'nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText(text)).toBeTruthy();
  });

  /* Our lookup failing is not their code being wrong. Sending someone to
     check a spelling that is fine wastes their time on our problem. */
  it('blames itself, not the code, when the check fails', async () => {
    validate.mockRejectedValue(new Error('network'));
    render(<BillingStep />);
    fireEvent.change(codeBox(), { target: { value: 'save15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText(/still be applied at checkout/)).toBeTruthy();
  });

  /*
   * Services answer { success, data }. The pricing page read res.data.checkoutUrl
   * and this step read res.checkoutUrl, so one of them was always wrong — the
   * API layer unwraps now and these pin the shape both ends agree on.
   */
  it('follows the checkout url the api returns', async () => {
    render(<BillingStep />);
    fireEvent.click(await screen.findByRole('button', { name: /Start 7 days free/ }));
    await vi.waitFor(() => expect(checkout).toHaveBeenCalled());
    expect(screen.queryByText(/Could not open checkout/)).toBeNull();
  });

  it('reads a coupon verdict straight off the api result', async () => {
    render(<BillingStep />);
    fireEvent.change(codeBox(), { target: { value: 'save15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    // Enveloped, this said "We don't recognise that code" for a valid one.
    expect(await screen.findByText(/15% off applied/)).toBeTruthy();
    expect(screen.queryByText(/don’t recognise/)).toBeNull();
  });

  /* The badge is yearly's per-month against monthly's. A coupon good for
     every interval moves both, so the ratio — and the badge — hold. */
  it('leaves the savings badges alone when the coupon applies to everything', async () => {
    render(<BillingStep />);
    expect(await screen.findByText('SAVE 42%')).toBeTruthy();
    fireEvent.change(codeBox(), { target: { value: 'save15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await screen.findByText(/15% off applied/);
    expect(screen.getByText('SAVE 42%')).toBeTruthy();
    expect(screen.getByText('SAVE 15%')).toBeTruthy();
  });

  /*
   * But a monthly-only code does move it: yearly at ₹750/mo against a
   * discounted ₹1,169 is 36% cheaper, not 42%. Leaving it would advertise a
   * saving the customer cannot get.
   */
  it('recomputes the badges when the coupon is good for one interval only', async () => {
    validate.mockImplementation(async ({ interval }) =>
      interval === 'monthly'
        ? { valid: true, code: 'MONTHLY10', percentOff: 10, cycles: null }
        : { valid: false, reason: 'WRONG_PLAN' },
    );
    render(<BillingStep />);
    fireEvent.change(codeBox(), { target: { value: 'monthly10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await screen.findByText(/10% off applied/);
    expect(screen.queryByText('SAVE 42%')).toBeNull();
    expect(screen.getByText('SAVE 36%')).toBeTruthy();
    // And the per-month subline is measured the same way.
    expect(screen.getByText(/₹750\/mo · billed once a year/)).toBeTruthy();
  });

  it('hides the status band once the guard is on', async () => {
    auth.user = { access: 'trial', isTrial: true };
    render(<BillingStep />);
    await screen.findByText('Due today');
    expect(screen.queryByText(/Your guard is off/)).toBeNull();
  });
});

/**
 * THE NUMBER ON THIS SCREEN MUST BE THE NUMBER WE CHARGE.
 *
 * `TRIAL_DAYS = 7` was written into this file and promised seven free days
 * to everyone. Checkout does not use it — `trialDaysForUser` carries a
 * part-used trial across and gives nothing to one that has already ended.
 * The two disagreed, always against the customer.
 */
describe('billing step — the free window it promises', () => {
  /* Anchored on the pay panel: "Set up billing" appears in more than one
     place, and the day count only renders once prices have loaded. */
  const show = async () => { render(<BillingStep />); await screen.findByText('Choose how you pay'); };

  it('names the carried days for someone part-way through a trial', async () => {
    eligibility = { trialDays: 4, fullTrialDays: 7 };
    await show();
    /* Both the headline and the button carry it — someone who scrolls past
       one must not be able to read the other and get a different number. */
    expect(await screen.findByText(/4-day free trial/)).toBeTruthy(); // headline
    expect(screen.getAllByText(/4 days free/).length).toBeGreaterThanOrEqual(1); // button
    expect(screen.queryByText(/7 days free|7-day free trial/)).toBeNull();
  });

  it('says "1 day", not "1 days", on the last day', async () => {
    eligibility = { trialDays: 1, fullTrialDays: 7 };
    await show();
    expect((await screen.findAllByText(/1 day free/)).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/1 days free/)).toBeNull();
  });

  /*
   * The worst case. 27 users are here: a legacy trial that has already run
   * out. They get ZERO free days and are charged on the spot — and this
   * screen used to tell them "7 days free · ₹0 charged today".
   */
  it('tells a lapsed trialist they are charged today, not that it is free', async () => {
    eligibility = { trialDays: 0, fullTrialDays: 7 };
    await show();
    await waitFor(() => expect(dueToday()).toMatch(/₹[1-9]/));
    expect(screen.queryByText(/days free/)).toBeNull();
    expect(screen.queryByText(/₹0 charged/)).toBeNull();
    expect(screen.queryByText(/Pay ₹0 today/)).toBeNull();
    expect(screen.queryByText(/Nothing is charged today/)).toBeNull();
    expect(screen.getAllByText(/Pay .+ and turn on my guard/).length).toBeGreaterThan(0);
  });

  /* Plan & billing after the free trial, never paid (owner, 26 Dec 2026). */
  it('says the free trial has ended, and that the guard comes back on today', async () => {
    eligibility = { trialDays: 0, fullTrialDays: 0 };
    render(<BillingStep rail={false} trialEnded />);
    await screen.findByText('Choose how you pay');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Your free trial has ended\. Turn your guard back on/);
    await waitFor(() => expect(screen.getByText(/Pro switches your guard back on today/)).toBeTruthy());
    expect(screen.queryByText(/serious trader/)).toBeNull();
    expect(screen.queryByText(/Pay ₹0 today/)).toBeNull();
  });

  /* Paying on the free day charges today (owner, 10 Dec 2026): no "$0 today". */
  it('someone on their free day who picks a plan pays today', async () => {
    eligibility = { trialDays: 0, fullTrialDays: 0 };
    auth.user = { ...auth.user, access: 'trial', isTrial: true, trialAutoRenews: false, trialEndsAt: '2026-12-11T06:07:00Z' };
    await show();
    await waitFor(() => expect(dueToday()).toMatch(/₹[1-9]/));
    expect(screen.getByText(/keep your guard on/)).toBeTruthy();
    expect(screen.getByText(/Pay now and your guard stays on/)).toBeTruthy();
    expect(screen.queryByText(/Pay ₹0 today/)).toBeNull();
    expect(screen.queryByText(/after your free trial/)).toBeNull();
    expect(screen.getAllByText(/Pay ₹[0-9,]+ and keep my guard on/).length).toBeGreaterThan(0);
  });

  /* 9 Nov 2026: nothing is free. The pass is one payment, no coupon, no mandate. */
  it('the free day (8 Dec 2026): first card, selected; Continue starts it with no checkout', async () => {
    eligibility = { trialDays: 0, fullTrialDays: 0 };
    auth.user = { ...auth.user, freeTrialAvailable: true, freeTrialDays: 1 };
    try {
      await show();
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Start your free day/);
      expect(screen.getByRole('radio', { name: /Free trial/ })).toHaveAttribute('aria-checked', 'true');
      expect(screen.queryByText(/Trial Plan|₹199/)).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Turn on my guard free' }));
      await waitFor(() => expect(startTrial).toHaveBeenCalled());
      expect(checkout).not.toHaveBeenCalled();
      expect(refetch).toHaveBeenCalled();
      // The moment is celebrated, then setup moves on to rules (not back here).
      expect(await screen.findByText('Your guard is on')).toBeTruthy();
      expect(screen.getByText(/Next: set your rules and alerts/)).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /Set my rules/ }));
      expect(navigate).toHaveBeenCalledWith('/dashboard/setup');
    } finally {
      auth.user = { access: 'none', isTrial: false };
    }
  });

  it('no free-trial card once it has been used: Pro only', async () => {
    eligibility = { trialDays: 0, fullTrialDays: 0 };
    await show();
    expect(screen.queryByRole('radio', { name: /Free trial/ })).toBeNull();
    expect(screen.queryByText(/Trial Plan|₹199/)).toBeNull();
  });

  /* A number is a promise about money; silence beats a guess. */
  /* 30 Nov 2026: unanswered reads as no free trial (it ended 9 Nov; production answers 0). */
  it('promises no free trial and no day count until the server has answered', async () => {
    eligibility = new Promise(() => {});
    render(<BillingStep />);
    expect(await screen.findByRole('heading', { level: 1 })).not.toHaveTextContent(/free trial/i);
    expect(screen.queryByText(/\d+ days free|\d+-day free trial|Pay ₹0 today/)).toBeNull();
  });
});

/**
 * The site offer (Diwali) in setup: checked for every plan, shown as a card,
 * and applied only when they press it (owner, 12 Nov 2026). Monthly ₹1,299 →
 * ₹909, quarterly ₹3,299 → ₹2,309, yearly ₹8,999 → ₹6,299.
 */
const applyOffer = async () => fireEvent.click(await screen.findByRole('button', { name: 'Apply offer' }));

describe('billing step — the site offer, to apply', () => {
  it('shows the verified offer but keeps list price until it is applied', async () => {
    siteOffer.value = DIWALI;
    validate.mockResolvedValue(DIWALI_OK);
    render(<BillingStep />);
    const card = (await screen.findByText('Diwali offer available')).closest('[data-offer-card]');
    expect(card).toHaveTextContent('30% off your first payment');
    expect(card).toHaveTextContent('DIWALI30');
    expect(validate).toHaveBeenCalledTimes(3);
    expect(validate.mock.calls.map((c) => [c[0].code, c[0].interval]).sort()).toEqual(
      [['DIWALI30', 'monthly'], ['DIWALI30', 'quarterly'], ['DIWALI30', 'yearly']],
    );
    expect(screen.queryByText('₹909')).toBeNull();
    expect(screen.queryByText(/Diwali offer applied/)).toBeNull();
    expect(dueToday()).toBe('₹1,299');
  });

  it('reprices every row when applied, and Remove puts list price back', async () => {
    siteOffer.value = DIWALI;
    validate.mockResolvedValue(DIWALI_OK);
    render(<BillingStep />);
    await applyOffer();
    const chip = await screen.findByText('Diwali offer applied · 30% off your first payment');
    expect(chip.closest('[data-offer-chip]')).toHaveTextContent('DIWALI30');
    expect(screen.queryByText('Diwali offer available')).toBeNull();
    expect(screen.getAllByText('₹909').length).toBeGreaterThan(0);
    expect(screen.getByText('₹2,309')).toBeTruthy();
    expect(screen.getByText('₹6,299')).toBeTruthy();
    expect(dueToday()).toBe('₹909');
    expect(screen.getByText('SAVE 42%')).toBeTruthy();
    // A confetti burst plays from the button, then clears itself.
    expect(document.querySelectorAll('.bs-confetti i').length).toBeGreaterThan(20);
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(screen.queryByText(/Diwali offer applied/)).toBeNull();
    expect(screen.getByText('Diwali offer available')).toBeTruthy();
    expect(dueToday()).toBe('₹1,299');
  });

  it('sends the offer code to checkout once applied', async () => {
    siteOffer.value = DIWALI;
    validate.mockResolvedValue(DIWALI_OK);
    render(<BillingStep />);
    await applyOffer();
    fireEvent.click(await screen.findByRole('button', { name: /Start 7 days free/ }));
    await vi.waitFor(() => expect(checkout).toHaveBeenCalled());
    expect(checkout.mock.calls[0][0]).toMatchObject({ couponCode: 'DIWALI30', interval: 'monthly', skipOffer: false });
  });

  it('tells checkout to leave the offer off when it was not applied', async () => {
    siteOffer.value = DIWALI;
    validate.mockResolvedValue(DIWALI_OK);
    render(<BillingStep />);
    await screen.findByText('Diwali offer available');
    fireEvent.click(await screen.findByRole('button', { name: /Start 7 days free/ }));
    await vi.waitFor(() => expect(checkout).toHaveBeenCalled());
    expect(checkout.mock.calls[0][0].couponCode).toBeUndefined();
    expect(checkout.mock.calls[0][0].skipOffer).toBe(true);
  });

  it('shows no offer before the check has answered', async () => {
    siteOffer.value = DIWALI;
    validate.mockImplementation(() => new Promise(() => {}));
    render(<BillingStep />);
    await screen.findByText('Due today');
    expect(screen.queryByText('₹909')).toBeNull();
    expect(screen.queryByText(/Diwali offer/)).toBeNull();
  });

  it('shows nothing when the server refuses the code', async () => {
    siteOffer.value = DIWALI;
    validate.mockResolvedValue({ valid: false, reason: 'EXPIRED' });
    render(<BillingStep />);
    await vi.waitFor(() => expect(validate).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(dueToday()).toBe('₹1,299'));
    expect(screen.queryByText(/Diwali offer/)).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: /Start 7 days free/ }));
    await vi.waitFor(() => expect(checkout).toHaveBeenCalled());
    expect(checkout.mock.calls[0][0].couponCode).toBeUndefined();
  });

  it('lets a typed code win over the offer', async () => {
    siteOffer.value = DIWALI;
    validate.mockImplementation(async ({ code }) =>
      code === 'DIWALI30' ? DIWALI_OK : { valid: true, code: 'SAVE15', percentOff: 15, cycles: null });
    render(<BillingStep />);
    await applyOffer();
    await screen.findByText(/Diwali offer applied/);
    fireEvent.change(codeBox(), { target: { value: 'save15' } });
    // Typing drops the offer at once: no chip, no card, no unverified price.
    expect(screen.queryByText(/Diwali offer/)).toBeNull();
    expect(screen.queryByText('₹909')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await screen.findByText(/15% off applied/);
    expect(screen.getAllByText('₹1,104').length).toBeGreaterThan(0);
    fireEvent.click(await screen.findByRole('button', { name: /Start 7 days free/ }));
    await vi.waitFor(() => expect(checkout).toHaveBeenCalled());
    expect(checkout.mock.calls[0][0]).toMatchObject({ couponCode: 'SAVE15' });
  });

  it('a saved referral does not hide the offer: the offer is shown to apply', async () => {
    siteOffer.value = DIWALI;
    carried.referral = 'REF123';
    validate.mockResolvedValue(DIWALI_OK);
    render(<BillingStep />);
    await applyOffer();
    await screen.findByText(/Diwali offer applied/);
    fireEvent.click(await screen.findByRole('button', { name: /Start 7 days free/ }));
    await vi.waitFor(() => expect(checkout).toHaveBeenCalled());
    expect(checkout.mock.calls[0][0]).toMatchObject({ couponCode: 'DIWALI30' });
  });

  it('prices only the intervals the offer covers', async () => {
    siteOffer.value = { ...DIWALI, intervals: ['monthly'] };
    validate.mockImplementation(async ({ interval }) =>
      interval === 'monthly' ? DIWALI_OK : { valid: false, reason: 'WRONG_PLAN' });
    render(<BillingStep />);
    await applyOffer();
    await screen.findByText(/Diwali offer applied/);
    expect(screen.getAllByText('₹909').length).toBeGreaterThan(0);
    expect(screen.getByText('₹8,999')).toBeTruthy();
    expect(screen.queryByText('₹6,299')).toBeNull();
    // Yearly selected: not covered — the card says so and nothing is sent.
    fireEvent.click(screen.getByRole('radio', { name: /Yearly/ }));
    expect(screen.queryByText(/Diwali offer applied/)).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: /Start 7 days free/ }));
    await vi.waitFor(() => expect(checkout).toHaveBeenCalled());
    expect(checkout.mock.calls[0][0].couponCode).toBeUndefined();
  });

  it('prices a flat ₹299 off every plan once applied', async () => {
    siteOffer.value = { ...DIWALI, code: 'FLAT299', discountPct: null, amountOff: 299, cycles: null, headline: 'FLAT ₹299 OFF' };
    validate.mockResolvedValue({ valid: true, code: 'FLAT299', percentOff: null, amountOff: 299, cycles: null });
    render(<BillingStep />);
    const card = (await screen.findByText('Flat ₹299 off available')).closest('[data-offer-card]');
    expect(card).toHaveTextContent('₹299 off every payment');
    await applyOffer();
    await screen.findByText('Flat ₹299 off applied · ₹299 off every payment');
    expect(screen.getAllByText('₹1,000').length).toBeGreaterThan(0);
    expect(screen.getByText('₹3,000')).toBeTruthy();
    expect(screen.getByText('₹8,700')).toBeTruthy();
    expect(screen.getByText(/₹725\/mo/)).toBeTruthy();
    expect(dueToday()).toBe('₹1,000');
  });

  it('does nothing without an applicable offer', async () => {
    render(<BillingStep />);
    await screen.findByText('Due today');
    expect(validate).not.toHaveBeenCalled();
    expect(screen.queryByText(/offer applied/)).toBeNull();
  });
});

/*
 * Owner, 21 Nov 2026: a friend's referral discount is shown, not added
 * unseen at checkout. It sits in the coupon box, checked, with Remove.
 */
describe('billing step — a friend\'s referral, shown', () => {
  const REF_OK = { valid: true, code: 'RAHUL10', percentOff: 10, cycles: 1, referral: true };

  it('puts the friend\'s code in the box, applied, and sends it', async () => {
    invitedBy.value = { code: 'RAHUL10', name: 'Rahul M.' };
    validate.mockResolvedValue(REF_OK);
    render(<BillingStep />);
    await screen.findByText('Referral from Rahul M.');
    await screen.findByText(/10% off applied/);
    expect(codeBox().value).toBe('RAHUL10');
    fireEvent.click(await screen.findByRole('button', { name: /Start 7 days free/ }));
    await vi.waitFor(() => expect(checkout).toHaveBeenCalled());
    expect(checkout.mock.calls[0][0]).toMatchObject({ couponCode: 'RAHUL10' });
    expect(checkout.mock.calls[0][0].skipReferral).toBeFalsy();
  });

  it('Remove takes it off for good: checkout is told not to re-add it', async () => {
    invitedBy.value = { code: 'RAHUL10', name: 'Rahul M.' };
    validate.mockResolvedValue(REF_OK);
    render(<BillingStep />);
    await screen.findByText(/10% off applied/);
    fireEvent.click(screen.getByRole('button', { name: 'Remove code RAHUL10' }));
    expect(screen.queryByText('Referral from Rahul M.')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: /Start 7 days free/ }));
    await vi.waitFor(() => expect(checkout).toHaveBeenCalled());
    expect(checkout.mock.calls[0][0].couponCode).toBeUndefined();
    expect(checkout.mock.calls[0][0].skipReferral).toBe(true);
  });

  it('no referral: the box stays empty and nothing extra is sent', async () => {
    render(<BillingStep />);
    fireEvent.click(await screen.findByRole('button', { name: /Start 7 days free/ }));
    await vi.waitFor(() => expect(checkout).toHaveBeenCalled());
    expect(screen.queryByText(/Referral from/)).toBeNull();
    expect(checkout.mock.calls[0][0].couponCode).toBeUndefined();
    expect(checkout.mock.calls[0][0].skipReferral).toBeFalsy();
  });
});


describe('setup: what they are about to switch on (27 Dec 2026)', () => {
  const report = { enoughData: true, score: 28, revengeTrades: 42, checks: [{ id: 'cost', value: 56 }] };
  it('their score and saved rules replace the feature list; the free day hides the code box', async () => {
    eligibility = { trialDays: 0, fullTrialDays: 0 };
    auth.user = { ...auth.user, freeTrialAvailable: true, freeTrialDays: 1 };
    rulesBundle.value = {
      templates: [{ slug: 'daily-loss', name: 'Daily loss protection' }],
      instances: [
        { templateSlug: 'close-after-losses', enabled: true, config: { consecutiveLosses: 2, cooldownHours: 3 } },
        { templateSlug: 'daily-loss', enabled: true, config: { mode: 'amount', dailyLossAmount: 15 } },
        { templateSlug: 'max-trades-day', enabled: false, config: { maxTrades: 3 } },
      ],
    };
    try {
      render(<BillingStep revenge={report} onBack={() => {}} ready={{ accountId: 'acc-1', currency: 'USD' }} />);
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Your guard is ready. Turn it on free for 24 hours.');
      expect(screen.getByText(/Discipline score 28 of 100/)).toBeTruthy();
      expect(screen.getByText('Revenge trades caused 56% of your losses')).toBeTruthy();
      const rules = await screen.findByRole('region', { name: 'Your rules' });
      await within(rules).findByText('$15');
      expect(within(rules).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Daily loss limit$15', 'Cooldown after losses2 losses · 3 h']);
      expect(screen.queryByText('Every device, every terminal')).toBeNull();
      // Free day picked: no code box, no link to one.
      expect(screen.queryByPlaceholderText('Enter code')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Have a code?' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Turn on my guard free' })).toBeTruthy();
      expect(screen.getByText(/tax reports, AI journal, unlimited accounts/)).toBeTruthy();
      expect(screen.getByText(/a lock from your rules stops being enforced; a kill switch you turned on yourself keeps running/)).toBeTruthy();
      // A paid plan picked: the free headline goes.
      fireEvent.click(screen.getByRole('radio', { name: /Monthly/ }));
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Your guard is ready. Turn it on today.');
    } finally {
      auth.user = { access: 'none', isTrial: false };
      rulesBundle.value = { templates: [], instances: [] };
    }
  });
});

describe('MetaTrader mode (same page, MT seat)', () => {
  it('USD seat prices and the $5 pass, MT protections, coupon box, setup rail, checkout per MT account', async () => {
    render(<BillingStep mt={{ accountId: 'ta-mt' }} stepNames={['Choose exchange', 'Name account', 'Choose plan', 'Connect MetaTrader', 'Set your rules']} stepsDone={2} />);
    await waitFor(() => expect(screen.getAllByText('$29').length).toBeGreaterThan(0));
    expect(screen.getByText('$75')).toBeTruthy();
    expect(screen.getByText('$249')).toBeTruthy();
    expect(screen.queryByText('$5')).toBeNull();
    expect(screen.getByText('Every device, every terminal')).toBeTruthy();
    expect(screen.queryByText('Tax management')).toBeNull();
    expect(screen.queryByLabelText(/Coupon code/)).toBeNull();
    expect(screen.getAllByText('Connect MetaTrader').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Step 3 of 5/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Pay .+ and turn on my guard/ }));
    await waitFor(() => expect(checkout).toHaveBeenCalled());
    expect(checkout).toHaveBeenCalledWith(expect.objectContaining({ planSlug: 'mt', interval: 'monthly', tradingAccountId: 'ta-mt' }));
    expect(validate).not.toHaveBeenCalled();
  });

  it('no codes or offers on MetaTrader (owner, 4 Dec 2026): no box, nothing sent', async () => {
    render(<BillingStep mt={{ accountId: 'ta-mt' }} />);
    expect(screen.queryByLabelText(/Coupon code/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Pay .+ and turn on my guard/ }));
    await waitFor(() => expect(checkout).toHaveBeenCalled());
    expect(checkout.mock.calls.at(-1)[0].couponCode).toBeUndefined();
    expect(validate).not.toHaveBeenCalled();
  });

  it('the free day switches a connected MetaTrader account on (no MT pass any more)', async () => {
    auth.user = { ...auth.user, freeTrialAvailable: true, freeTrialDays: 1 };
    try {
      render(<BillingStep mt={{ accountId: 'ta-mt', preview: {} }} />);
      fireEvent.click(screen.getByRole('button', { name: 'Turn on my guard free' }));
      await waitFor(() => expect(activate).toHaveBeenCalledWith(expect.objectContaining({ accountId: 'ta-mt' })));
      expect(checkout).not.toHaveBeenCalled();
    } finally {
      auth.user = { access: 'none', isTrial: false };
    }
  });
});
