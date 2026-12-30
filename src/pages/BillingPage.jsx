import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTradingAccounts } from '../context/TradingAccountContext';
import { useGuard } from '../context/GuardContext';
import { venueFor } from '../lib/venues';
import { useToast } from '../components/common/ToastProvider';
import { clearPendingCheckoutPlan } from '../lib/checkoutIntent';
import {
  openBillingPortal,
  updateSubscriptionPaymentMethod,
  createCheckoutSession,
  changeSubscriptionPlan,
  cancelSubscriptionPlanChange,
  cancelSubscription,
  resumeSubscription,
  fetchPendingPlanChange,
  fetchInvoices,
} from '../api/paymentsApi';
import { usePricingPlans } from '../api/pricingApi';
import { formatMoney } from '../lib/priceBands';
import { journalPeriodBadgeLabel, maxTradingAccountsForPlan } from '../lib/planLimits';
import { billingStateOf, daysUntil, gstInside, savingVsMonthly } from '../lib/billingState';
import { trackBilling } from '../lib/analytics';
import { offerPrice } from '../lib/siteOffer';
import { sx } from '../components/dashboard/shell/sx';
import CelebrationOverlay from '../components/dashboard/CelebrationOverlay';
import { debitMayBeInFlight, MANDATE_NOTE, IN_FLIGHT_NOTE } from '../lib/mandateWindow';
import {
  BAR_COLOUR, BODY, CANCEL_COPY, ENDED_BODY, EVERY, NEXT_LABEL, PER, PLAN_NOTE, STATE_CHIP, STATE_SKIN,
} from './billing/billingCopy';
import { billingPageOf, failedAttemptAt } from '../lib/billingPage';
import { useSubscribeDiscount } from './billing/useSubscribeDiscount';
import SubscribeDiscount from './billing/SubscribeDiscount';
import { openSupport } from '../components/support/supportBus';
import BillingStep from '../components/dashboard/billing/BillingStep';
import DashboardSkeleton from '../components/dashboard/shell/DashboardSkeleton';
import { MtPlansList } from '../components/dashboard/billing/MtBilling';
import { MT_INTERVAL_NAME, MT_UPGRADES } from '../lib/mtBilling';
import { mtCurrency, mtMoney, mtPassPrice, mtPricesFor } from '../lib/mtPricing';
import { bandSync, detectBand } from '../lib/priceBands';
import { formatResumes } from '../components/dashboard/shell/format';
import { isMtAccount } from '../lib/lifecycle';
import { isRazorpayBilled } from '../lib/razorpay';
import { getUserZone } from '../lib/userZone';

/**
 * Plan & billing, after the user has a subscription.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * IT LEADS WITH WHAT THEY HAVE, NOT WITH WHAT WE SELL.
 *
 * It used to show three "Start Pro" cards to someone who had already started
 * Pro, with the trial message repeated twice — once in a banner and again in
 * the subtitle. This page is opened by people checking a date, fixing a card
 * or cancelling, and all three of those were below a sales pitch.
 *
 * Four states, derived from the subscription: trial, active, failed,
 * cancelled. The reference's state switcher is a design tool and is not here.
 * ──────────────────────────────────────────────────────────────────────────
 *
 * WHAT IS MOCKED, AND WHY IT IS NOT PRETENDING.
 *
 * The brief allows typed mocks for fields the API lacks. Two of them would be
 * lies rather than placeholders on a billing page, so they are not mocked:
 *
 *  - The card's brand and last four digits. "Visa •••• 4242" against someone
 *    else's Mastercard is worse than saying nothing, so the row names the
 *    payment method without inventing it.
 *  - A scheduled plan change. "Starts 15 Nov" is read back from the provider
 *    (`GET /payments/subscriptions/plan-change`), never assumed from the last
 *    click, so a schedule applied or cancelled elsewhere does not leave a
 *    stale promise on the page.
 *
 * Invoices: listed here for Razorpay customers, who have no portal. For Dodo's
 * they are in its portal.
 */

const CARD = 'padding:20px;border-radius:20px;background:var(--surface);box-shadow:inset 0 0 0 1px var(--line)';
const H3 = "margin:0;font:600 16px/1.2 'Space Grotesk',sans-serif;letter-spacing:-.015em";
const KICKER = "font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.06em;color:var(--ink-faint)";

/* Said wherever a plan change is: a bigger debit arriving on an AutoPay
   they approved as "monthly" reads like fraud, and a mandate cancelled in
   the bank app is a failed renewal and a guard that switches off. The bank
   writes the notice, so no promise of when. */
const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: getUserZone() }) : null;
const fill = (tpl, vals) => tpl.replace(/\{(\w+)\}/g, (_, k) => vals[k] ?? '');

export default function BillingPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const toast = useToast();
  const { session, user, subscription, refetchSubscription } = useAuth();
  const { accounts, selectedAccount, setSelectedTradingAccountId } = useTradingAccounts();
  const { selected: g, life, now } = useGuard();

  /* null until the pricing call answers: every amount on this page comes from
     it, and "Pro · —" flashing into "₹1,299" is the flicker we just removed
     from the shell. */
  // The stored price list at once, then the fresh one (api/pricingApi: cached, 30 Nov 2026).
  const plans = usePricingPlans();
  /* Rupees in India, US dollars elsewhere — pricingApi prices plans for the
     visitor's band (lib/priceBands). */
  const currency = (plans ?? []).find((p) => String(p.slug || '').toLowerCase() === 'pro')?.currency ?? 'INR';
  const inr = (n) => formatMoney(n, currency);
  const BANK_NOTICE = (price) => `Your bank will notify you before the ${inr(price)} debit — that's this change, not a new charge.`;
  const [busy, setBusy] = useState('');
  /* The period they pressed Switch on, waiting for a yes. A change of what
     their AutoPay charges is said before it happens, not after. */
  const [confirmSwitch, setConfirmSwitch] = useState(null);
  const [confirming, setConfirming] = useState(false);
  /* What the subscription is scheduled to become. Read from the provider, not
     assumed from the last click — the schedule can also be applied or
     cancelled between page loads. */
  const [pending, setPending] = useState(null);
  /* The plan they just picked, for the celebration. Null when nothing is
     being celebrated. */
  const [celebrating, setCelebrating] = useState(null);

  const accessToken = session?.access_token;

  /*
   * Back from checkout: the payment webhook can land a few seconds after
   * the redirect, so one read straight away can still return the old plan.
   * Read again at 5 s and 15 s — the newest answer always wins (AuthContext
   * drops a slower, older response).
   */
  useEffect(() => {
    if (params.get('checkout') !== 'success') return undefined;
    clearPendingCheckoutPlan();
    refetchSubscription?.();
    const t1 = setTimeout(() => refetchSubscription?.(), 5_000);
    const t2 = setTimeout(() => refetchSubscription?.(), 15_000);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [params, refetchSubscription]);

  /*
   * BACK TO WHERE THEY WERE (spec §1.3).
   *
   * A lock sends people here with ?return=/dashboard/live. It is kept across
   * the trip to checkout, and once protection is back they land on the page
   * they were trying to use. Only dashboard paths: a return link that could
   * point anywhere is an open redirect.
   */
  useEffect(() => {
    const r = params.get('return');
    if (r && /^\/dashboard\/[\w\-/]*$/.test(r)) {
      try { window.sessionStorage.setItem('tgx.billing.return', r); } catch { /* best effort */ }
    }
  }, [params]);
  useEffect(() => {
    if (!life?.protected) return;
    let r = null;
    try { r = window.sessionStorage.getItem('tgx.billing.return'); } catch { /* none */ }
    if (!r) return;
    try { window.sessionStorage.removeItem('tgx.billing.return'); } catch { /* none */ }
    // Only once a payment has actually brought protection back.
    if (params.get('checkout') === 'success' || params.get('return')) navigate(r, { replace: true });
  }, [life?.protected, params, navigate]);
  useEffect(() => {
    if (!accessToken) return;
    let live = true;
    fetchPendingPlanChange({ accessToken })
      .then((r) => { if (live) setPending(r?.pending ?? null); })
      /* Nothing scheduled is the overwhelmingly common answer, and a failed
         read must not block the page or claim a change nobody made. */
      .catch(() => {});
    return () => { live = false; };
  }, [accessToken]);

  const me = subscription ?? null;
  /*
   * BILLED BY RAZORPAY (newer customers in India). Two differences
   * they can see: there is no customer portal, so invoices are listed here;
   * and resuming or changing period needs AutoPay approved again, first
   * charged on the date they already had.
   */
  const viaRazorpay = isRazorpayBilled(me?.subscription);
  const [invoices, setInvoices] = useState(null);
  useEffect(() => {
    if (!accessToken || !viaRazorpay) return undefined;
    let live = true;
    fetchInvoices({ accessToken })
      .then((r) => { if (live) setInvoices(r?.invoices ?? []); })
      .catch(() => { if (live) setInvoices('failed'); });
    return () => { live = false; };
  }, [accessToken, viaRazorpay]);
  /*
   * WHICH PAGE, FROM THE LIFECYCLE CASE.
   *
   * The case (t1 … nr) decides the page state (lifecycle spec §3.9). Before
   * the case is known — or on an API that does not send it — the page falls
   * back to deriving it from the subscription, exactly as it used to.
   */
  const bp = billingPageOf(life, { autoRenews: Boolean(user?.trialAutoRenews), planState: user?.planState ?? null });
  const derived = billingStateOf({
    access: user?.access,
    trial: user?.trialAutoRenews ? { autoRenews: true } : null,
    canceled: user?.subscriptionCanceled,
    subscription: me?.subscription ?? null,
  });
  const state = bp ? (bp.page === 'legacy' ? 'none' : bp.page) : derived;
  const endedFrom = bp?.endedFrom ?? null;
  /* tc counts down to the trial end, pc to the period end (spec ⚠ on tc). */
  const trialCancelled = state === 'cancelled' && (bp ? bp.trial : Boolean(me?.subscription?.trialEndsAt));
  useEffect(() => { trackBilling('billing_page_viewed', { state }); }, [state]);

  const interval = me?.subscription?.billingInterval ?? 'monthly';
  const options = useMemo(() => {
    const rows = (plans ?? []).find((p) => String(p.slug || '').toLowerCase() === 'pro')?.intervals ?? [];
    return ['monthly', 'quarterly', 'yearly']
      .map((id) => {
        const r = rows.find((x) => x.interval === id);
        return r && typeof r.price === 'number' ? { id, name: id[0].toUpperCase() + id.slice(1), price: r.price } : null;
      })
      .filter(Boolean);
  }, [plans]);
  const monthlyPrice = options.find((o) => o.id === 'monthly')?.price ?? null;
  const cur = options.find((o) => o.id === interval) ?? options[0] ?? null;

  /* Buying again: every case that reaches subscribeNow. */
  const buying = state === 'ended';
  /* A failed renewal can also be paid as a NEW subscription on any period
     (24 Dec 2026): the bank refused one amount, a smaller one may go through,
     and a new checkout is where a code applies. The server closes the failed
     subscription once the new one is active.
     Since 30 Dec 2026 every pay button does this, never Dodo's "update card"
     page: in India the fresh checkout is Razorpay. Only a failed RAZORPAY
     payment still takes a new card, on Razorpay itself. */
  const repay = state === 'failed';
  const unpaid = repay || (state === 'ended' && endedFrom === 'unpaid');
  /* GST wording is only true of a plan Dodo is billing now: it is the seller on
     those invoices. A new plan in India is sold by us through Razorpay, and
     we do not charge GST (owner, 30 Dec 2026). */
  const dodoGst = currency === 'INR' && !viaRazorpay && !unpaid && state !== 'ended';
  const intervalIds = useMemo(() => options.map((o) => o.id), [options]);
  const discount = useSubscribeDiscount({ enabled: buying || repay, intervals: intervalIds, token: accessToken });
  const payable = (o) => {
    const d = (buying || repay) && o ? discount.discountFor(o.id) : null;
    return d ? offerPrice(o.price, d) ?? o.price : o?.price;
  };

  /* Trial ends on trialEndsAt; a paid period ends on currentPeriodEnd. Both
     are the same question — "when does the next thing happen" — but reading
     the wrong one tells a trialist their renewal date. */
  const nextAt = state === 'trial' || state === 'confirming' || trialCancelled
    ? me?.subscription?.trialEndsAt ?? me?.subscription?.currentPeriodEnd
    : me?.subscription?.currentPeriodEnd;
  const nextDate = fmtDate(nextAt);
  const left = daysUntil(nextAt);
  const createdAt = me?.subscription?.createdAt ?? null;
  const startedAt = fmtDate(createdAt);

  /*
   * How long the trial actually is, measured rather than assumed.
   *
   * "Day 1 of 7" had the 7 written into it. The server's TRIAL_DAYS is
   * env-driven precisely so a launch offer can be a config flip, so the first
   * 14-day trial would have had this bar counting to seven and reporting a
   * day number from the wrong end. The two dates we already hold say it
   * exactly.
   */
  const trialDays =
    createdAt && me?.subscription?.trialEndsAt
      ? Math.max(1, Math.round((new Date(me.subscription.trialEndsAt) - new Date(createdAt)) / 86400000))
      : 7;

  /* Close enough to the billing date that a UPI debit may already have been
     initiated, in which case "you will not be charged" cannot be promised. */
  const inFlight = debitMayBeInFlight(nextAt);

  const skin = STATE_SKIN[state] ?? STATE_SKIN.active;
  const chip = STATE_CHIP[state] ?? STATE_CHIP.active;

  const portal = useCallback(async (what, tradingAccountId) => {
    if (!accessToken) { toast.error('Not signed in', 'Please sign in again.'); return; }
    setBusy(what);
    try {
      /* Two endpoints, two field names: the portal returns `portalUrl` and
         the payment-method update returns `paymentUpdateUrl`. Reading one
         name for both is what made Update fail silently with "no link". */
      const res = what === 'card'
        ? await updateSubscriptionPaymentMethod({ accessToken, tradingAccountId })
        : await openBillingPortal({ accessToken, tradingAccountId });
      const url = res?.paymentUpdateUrl ?? res?.portalUrl ?? res?.url;
      if (!url) throw new Error('No link came back from the billing provider.');
      window.location.href = url;
    } catch (e) {
      toast.error('Could not open billing', e?.message || 'Please try again.');
      setBusy('');
    }
  }, [accessToken, toast]);

  /*
   * Switching period in place.
   *
   * On trial it applies at once (nothing has been billed yet, so the first
   * charge is simply for the new plan). Once paying it waits for the renewal
   * and shows as pending until then — the server decides which, and sends
   * every change as do-not-bill either way.
   */
  const switchTo = useCallback(async (opt) => {
    if (!accessToken) { toast.error('Not signed in', 'Please sign in again.'); return; }
    trackBilling('billing_plan_change_scheduled', { from: interval, to: opt.id });
    setBusy(`switch:${opt.id}`);
    try {
      const res = await changeSubscriptionPlan({ accessToken, interval: opt.id });
      if (res?.checkoutUrl) { window.location.href = res.checkoutUrl; return; }
      setPending(res?.pending ?? null);
      /*
       * Celebrated, not just toasted — picking a plan is the one decision in
       * this product worth a moment.
       *
       * It does NOT say "upgraded". The change is SCHEDULED: they are still
       * on the old plan until the date below, and nothing has been charged.
       * Congratulating someone on a thing that has not happened yet is how
       * you get a support ticket asking why the price did not change.
       */
      setCelebrating(opt);
      refetchSubscription?.();
    } catch (e) {
      toast.error('Could not change the period', e?.message || 'Please try again.');
    } finally {
      setBusy('');
    }
  }, [accessToken, interval, refetchSubscription, toast]);

  const undoChange = useCallback(async () => {
    if (!accessToken) return;
    trackBilling('billing_plan_change_undone');
    setBusy('undo');
    try {
      const res = await cancelSubscriptionPlanChange({ accessToken });
      setPending(res?.pending ?? null);
      toast.success('Change cancelled', `You stay on ${cur?.name ?? 'your current plan'}.`);
    } catch (e) {
      toast.error('Could not undo it', e?.message || 'Please try again.');
    } finally {
      setBusy('');
    }
  }, [accessToken, cur, toast]);

  /*
   * Cancelling, in place. This used to hand the user to the provider's
   * customer portal and hope they found "Manage subscription" — two hops out
   * of the app to do the one thing we had just offered them a button for.
   */
  const doCancel = useCallback(async () => {
    if (!accessToken) { toast.error('Not signed in', 'Please sign in again.'); return; }
    trackBilling('billing_cancel_confirmed', { state });
    setBusy('cancel');
    try {
      await cancelSubscription({ accessToken });
      setConfirming(false);
      toast.success(
        inFlight ? 'Cancelled' : state === 'trial' ? 'Cancelled — you will not be charged' : 'Cancelled',
        state === 'failed'
          ? 'We have stopped retrying. Your rules, journal and tax history are kept.'
          : `You keep everything until ${nextDate ?? 'the end of your period'}.`,
      );
      refetchSubscription?.();
    } catch (e) {
      toast.error('Could not cancel', e?.message || 'Please try again.');
    } finally {
      setBusy('');
    }
  }, [accessToken, state, nextDate, inFlight, refetchSubscription, toast]);

  /*
   * Resuming, optionally on a different period.
   *
   * This used to be a fresh checkout on the reasoning that "the mandate was
   * ended when they cancelled" — true of an immediate cancellation, which is
   * not the one we perform. Until the period runs out the mandate is still
   * live, so coming back is a flag, not a second AFA and a re-typed UPI id.
   *
   * Checkout is still the answer once the window has actually passed, which
   * the server says with 409 rather than leaving us to guess from a date.
   */
  /*
   * What the switch actually means. The date is the one fact they need: it is
   * when the new price starts and, on a trial, when they are first charged.
   */
  const celebrationLine = (opt) => {
    const when = nextDate ?? 'your next billing date';
    const saved = savingVsMonthly(opt, monthlyPrice);
    const saving = saved > 0 ? ` That is ${inr(saved)} a year less than paying monthly.` : '';
    return state === 'trial'
      ? `Your free days run on exactly as they are — nothing is charged today. From ${when} you are on ${opt.name} at ${inr(opt.price)} ${PER[opt.id]}.${saving} ${BANK_NOTICE(opt.price)}`
      : `You stay on your current plan until ${when}. From then you are on ${opt.name} at ${inr(opt.price)} ${PER[opt.id]}.${saving} ${BANK_NOTICE(opt.price)}`;
  };

  const resume = useCallback(async (toInterval) => {
    if (!accessToken) { toast.error('Not signed in', 'Please sign in again.'); return; }
    trackBilling('billing_resume_clicked', { to: toInterval ?? interval });
    setBusy(toInterval ? `switch:${toInterval}` : 'resume');
    try {
      const res = await resumeSubscription({ accessToken, interval: toInterval });
      if (res?.checkoutUrl) { window.location.href = res.checkoutUrl; return; }
      // Protection never changed, so there is nothing more to say (spec, tc/pc).
      toast.success('Resumed. Nothing changes.', 'Your guard keeps running. Nothing was charged today.');
      refetchSubscription?.();
    } catch (e) {
      if (e?.status === 409) {
        /* Nothing left to un-cancel — buy it again, on the period they asked
           for rather than the one they used to be on. */
        try {
          const res = await createCheckoutSession({ accessToken, planSlug: 'pro', interval: toInterval ?? interval });
          if (!res?.checkoutUrl) throw new Error('Could not open checkout.');
          window.location.href = res.checkoutUrl;
          return;
        } catch (inner) {
          toast.error('Could not resume', inner?.message || 'Please try again.');
        }
      } else {
        toast.error('Could not resume', e?.message || 'Please try again.');
      }
    } finally {
      setBusy('');
    }
  }, [accessToken, interval, refetchSubscription, toast]);

  /*
   * Ended: a new subscription, charged now — there is no second trial, and
   * the server gives a spent trial 0 free days whatever we send.
   */
  const subscribeNow = useCallback(async (toInterval) => {
    if (!accessToken) { toast.error('Not signed in', 'Please sign in again.'); return; }
    trackBilling('billing_subscribe_clicked', { state, interval: toInterval });
    setBusy(`switch:${toInterval}`);
    try {
      const res = await createCheckoutSession({ accessToken, planSlug: 'pro', interval: toInterval, couponCode: discount.codeFor(toInterval), skipReferral: Boolean(discount.skipReferral && !discount.codeFor(toInterval)) });
      if (!res?.checkoutUrl) throw new Error('Could not open checkout.');
      window.location.href = res.checkoutUrl;
    } catch (e) {
      toast.error('Could not open checkout', e?.message || 'Please try again.');
      setBusy('');
    }
  }, [accessToken, state, toast, discount]);

  /*
   * SETUP: THE BILLING SETUP STEP ITSELF.
   *
   * Nothing about a subscription exists yet, so this page is the same step
   * onboarding ends with. Before a key is verified (s0, s2) it used to send
   * people back to onboarding instead of checkout. That turned away someone
   * holding their card (owner, 19 Nov 2026): the plan can be bought first,
   * and the guard switches on once a key is connected. The step says so.
   */
  /*
   * A METATRADER ACCOUNT HAS ITS OWN PLAN (30 Nov 2026).
   *
   * Pro covers crypto and Exness accounts; each MetaTrader account is paid for
   * on its own (mt_seats). This page showed the Pro plan whatever account was
   * selected, so a customer on a $7 MetaTrader pass saw "Pro · $15/month" on
   * their MetaTrader account. With one selected, it shows that account's plan.
   */
  if (isMtAccount(selectedAccount)) {
    const others = (accounts ?? []).filter((a) => !isMtAccount(a)).length;
    return (
      <MtBillingView
        account={selectedAccount}
        accessToken={accessToken}
        email={user?.email ?? session?.user?.email ?? null}
        rulesOn={g?.rulesOn ?? 0}
        rulesTotal={g?.rulesTotal ?? 0}
        now={now}
        busy={busy}
        setBusy={setBusy}
        portal={(what) => portal(what, selectedAccount.id)}
        navigate={navigate}
        proActive={['active', 'trial', 'cancelled', 'comp', 'failed'].includes(state)}
        otherAccounts={others}
        onShowOthers={() => {
          const other = (accounts ?? []).find((a) => !isMtAccount(a));
          if (other) setSelectedTradingAccountId(other.id);
        }}
      />
    );
  }

  /* The trader's own guard for the plan picker's left side: only once a key
     is connected, and never for MetaTrader (its plan page is its own). */
  const mineOf = (status) => (
    selectedAccount?.id && !isMtAccount(selectedAccount) && life?.id !== 's0' && life?.id !== 's2' && g?.connection?.status === 'active'
      ? { accountId: selectedAccount.id, accountName: selectedAccount.name, venueName: selectedAccount.propFirmSlug ? venueFor(selectedAccount.propFirmSlug)?.name : null, currency: selectedAccount.accountCurrency, status }
      : null
  );

  if (plans === null && state !== 'setup' && state !== 'setupEarly' && state !== 'pass') return <DashboardSkeleton />;

  /* A Trial Plan has nothing to manage — no card, no renewal, no cancel.
     What they need is the plan picker, told when the pass runs out. */
  if (state === 'setup' || state === 'setupEarly' || state === 'pass') {
    return (
      <BillingStep
        passUntil={state === 'pass' ? me?.subscription?.currentPeriodEnd ?? life?.endsAt ?? null : null}
        // s0: nothing set up yet · s2: exchange and account done, key not ·
        // otherwise everything before the plan is done (BillingStep's default).
        stepsDone={life?.id === 's0' ? 0 : life?.id === 's2' ? 2 : undefined}
        keyConnected={life?.id !== 's0' && life?.id !== 's2'}
      />
    );
  }

  if (state === 'none') {
    /*
     * NO PLAN — BUT NOT NECESSARILY NOTHING.
     *
     * Two people land here. One has never had anything. The other is part
     * way through a legacy no-card trial: protected today, nothing attached,
     * and `billingStateOf` calls that `none` because every word of the trial
     * state's copy ("nothing is charged until the 15th") is false for a trial
     * with no card behind it.
     *
     * Telling the second "you don't have a plan yet, the first 7 days are
     * free" is wrong twice over. It contradicts the band directly above it,
     * which says their trial is running — and the 7 is a number we will not
     * honour: `trialDaysFor` carries their REMAINING days across, so someone
     * with 5 days left who presses this gets 5, not 7. Promising a week and
     * delivering five days is the kind of small lie that costs the sale at
     * the checkout page, which is where they would find out.
     */
    /* Never-started, free-trial-running and trial-ended people all get the
       picker below: it already words each case (BillingStep), including the
       remaining days carried into checkout during the free trial. */
    /* The old no-card trial, ended but still inside the engine's 3-day grace
       (tx without a card): protected for now, no payment coming. */
    const settling = life?.id === 'tx';
    const guardUntil = settling ? fmtDate(user?.planStateEndsAt) : null;
    /* The plans themselves, not a sentence and a button that leads to them
       (owner, 8 Dec 2026). Same picker as setup's plan step, without the
       setup rail; during the free trial it reads "keep your guard on". The
       old no-card trial still inside its grace keeps its one line. */
    if (!settling) {
      return <BillingStep rail={false} keyConnected={life?.id !== 's0' && life?.id !== 's2'} mine={mineOf(user?.isTrial ? 'on' : 'ready')} />;
    }
    return (
      <div style={sxw('max-width:1120px;margin:0 auto')}>
        <h1 style={sxw("margin:0;font:600 28px/1.1 'Space Grotesk',sans-serif;letter-spacing:-.035em")}>Plan &amp; billing</h1>
        <p style={sxw('margin:6px 0 0;font-size:13.5px;color:var(--ink-3)')}>No extra charges at checkout.</p>
        <section style={sxw(`margin-top:20px;${CARD}`)}>
          <p style={sxw('margin:0 0 14px;font-size:13.5px;line-height:1.55;color:var(--ink-2)')}>
            {`Your free trial has ended and no payment method is set up. Your guard stays on${guardUntil ? ` until ${guardUntil}` : ' for a short while'}. Subscribe to keep it on — your free trial is used, so the first charge is today.`}
          </p>
          <button type="button" onClick={() => navigate('/dashboard/activate')} style={sxw('min-height:44px;padding:11px 18px;border:0;border-radius:11px;background:var(--mint-solid);color:var(--on-mint);font-size:13.5px;font-weight:800')}>
            Subscribe
          </button>
        </section>
      </div>
    );
  }

  /* Free trial used, never paid (owner, 26 Dec 2026): nothing here is theirs
     to manage. No next payment, nothing being protected, no invoices. Show the
     plans, as for someone with no plan at all, told the trial has ended. */
  if (state === 'ended' && endedFrom === 'trial' && !bp?.legacyFree) {
    return <BillingStep rail={false} trialEnded keyConnected={life?.id !== 's0' && life?.id !== 's2'} mine={mineOf('off')} />;
  }

  /* Only trial, cancelled and active have a bar. A failed payment has none:
     there is no grace period, so nothing is counting down (spec, pf). */
  const periodDays = { monthly: 30, quarterly: 91, yearly: 365 }[interval] ?? 30;
  const periodStart = (() => {
    if (!nextAt) return null;
    const d = new Date(nextAt);
    d.setMonth(d.getMonth() - ({ monthly: 1, quarterly: 3, yearly: 12 }[interval] ?? 1));
    return fmtDate(d);
  })();
  const windowDays = trialCancelled ? trialDays : periodDays;
  const bar =
    state === 'trial'
      ? {
          l: left != null ? `Day ${Math.min(trialDays, Math.max(1, trialDays - left + 1))} of ${trialDays}` : 'Trial running',
          r: left != null ? `${left} ${left === 1 ? 'day' : 'days'} left` : '',
          w: left != null ? `${Math.round(((trialDays - left) / trialDays) * 100)}%` : '0%',
        }
      : state === 'cancelled'
        ? { l: 'Protection ends', r: left != null ? `${left} ${left === 1 ? 'day' : 'days'} left` : '', w: left != null ? `${Math.max(2, Math.min(100, Math.round((1 - left / windowDays) * 100)))}%` : '50%' }
        : state === 'active'
          ? { l: periodStart && nextDate ? `${periodStart} → ${nextDate}` : nextDate ? `Renews ${nextDate}` : 'Renews', r: left != null ? `${left} days to renewal` : '', w: left != null ? `${Math.max(2, Math.min(100, Math.round((1 - left / periodDays) * 100)))}%` : '0%' }
          : null;

  const price = inr(cur?.price);
  /* A failed renewal's period end is the NEXT billing date (the provider
     moves it on before the charge settles), so the attempt was one period
     earlier. Printing the period end said "Tried 21 Mar 2027" in December. */
  const failedOn = fmtDate(state === 'failed' ? failedAttemptAt(me?.subscription?.currentPeriodEnd, interval, now) : me?.subscription?.currentPeriodEnd);
  /* The line beside the chip. Dates we do not hold are left out, never guessed. */
  const since = state === 'trial' ? (startedAt ? `Started ${startedAt}` : null)
    : state === 'active' ? (startedAt ? `Member since ${startedAt}` : null)
      : state === 'failed' ? (failedOn ? `Tried ${failedOn}` : null)
        : state === 'cancelled' ? 'Cancelled'
          : state === 'confirming' ? (nextDate ? `Trial ended ${nextDate}` : 'Trial ended')
            : state === 'comp' ? 'Granted by TradeGuardX'
              : state === 'unknown' ? 'Plan details unavailable'
                : state === 'ended'
                  ? bp?.legacyFree ? 'No active plan'
                    : endedFrom === 'pro' ? (failedOn ? `Pro ended ${failedOn}` : 'Pro ended')
                      : endedFrom === 'unpaid' ? (failedOn ? `Ended ${failedOn} · retries failed` : 'Ended · retries failed')
                        : (failedOn ? `Trial ended ${failedOn}` : 'Trial ended')
                  : null;
  const body = state === 'ended'
    ? fill(ENDED_BODY[bp?.legacyFree ? 'legacyFree' : endedFrom ?? 'pro'], { price })
    : fill(BODY[state] ?? '', { date: nextDate ?? 'your renewal date' });
  /* Period picker: trial and active change the plan; ended picks the plan to
     subscribe to; cancelled resumes onto one. Hidden while a payment is
     failing or confirming, and for comp or an unknown plan. */
  const showPeriod = ['trial', 'active', 'cancelled', 'ended', 'failed'].includes(state);
  const neverCharged = state === 'ended' && endedFrom === 'trial';
  const invoiceText = state === 'trial'
    ? `No invoices yet. Your first one arrives on ${nextDate ?? 'your first payment'}, by email and here.`
    : state === 'cancelled' && trialCancelled ? 'No invoices. You won’t be charged.'
      : state === 'comp' ? 'No invoices. Your plan is complimentary.'
        : state === 'unknown' ? 'Invoices are unavailable right now.'
          : neverCharged ? 'No invoices. You were never charged.'
            : state === 'confirming' ? ''
              : viaRazorpay
                ? invoices === 'failed' ? 'Invoices are unavailable right now.' : invoices === null ? 'Loading…' : invoices.length ? '' : 'No invoices yet.'
                : 'Your invoices, with GST, are in the billing portal.';
  const showPortalInvoices = !viaRazorpay && !(state === 'trial' || state === 'comp' || state === 'unknown' || state === 'confirming' || neverCharged || (state === 'cancelled' && trialCancelled));

  const rulesOn = g?.rulesOn ?? 0;
  const rulesTotal = g?.rulesTotal ?? 0;
  const cancelCopy = state === 'cancelled' && trialCancelled
    ? { ...CANCEL_COPY.cancelled, btn: 'Resume trial' }
    : state === 'ended' && endedFrom === 'unpaid'
      ? { ...CANCEL_COPY.ended, btn: `Pay ${inr(payable(cur))}` }
      : CANCEL_COPY[state] ?? null;

  return (
    <div style={sxw('max-width:1120px;margin:0 auto;padding-bottom:40px')}>
      <div style={sxw('display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap')}>
        <div>
          <h1 style={sxw("margin:0;font:600 28px/1.1 'Space Grotesk',sans-serif;letter-spacing:-.035em")}>Plan &amp; billing</h1>
          <p style={sxw('margin:6px 0 0;font-size:13.5px;color:var(--ink-3)')}>{dodoGst ? 'Prices include 18% GST. Invoices are GST-compliant.' : 'No extra charges at checkout.'}</p>
        </div>
      </div>

      <section style={sxw(`position:relative;overflow:hidden;margin-top:20px;border-radius:22px;background:var(--surface);box-shadow:inset 0 0 0 1px ${skin.line}`)}>
        <div aria-hidden style={sxw(`position:absolute;width:440px;height:440px;left:-170px;top:-230px;border-radius:50%;background:radial-gradient(circle,${skin.orb},transparent 66%);pointer-events:none`)} />
        <div style={sxw('position:relative;display:flex;flex-wrap:wrap')}>
          <div style={sxw('flex:1.4 1 380px;min-width:0;padding:24px')}>
            <div style={sxw('display:flex;align-items:center;gap:9px;flex-wrap:wrap')}>
              <span style={sxw(`display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:999px;background:${chip.bg};color:${chip.fg};font:700 11px/1 Manrope,sans-serif;letter-spacing:.06em`)}>
                <span aria-hidden style={sxw(`width:6px;height:6px;border-radius:50%;background:${chip.fg}`)} />
                {chip.label}
              </span>
              {since && <span style={sxw('font-size:12.5px;color:var(--ink-3)')}>{since}</span>}
            </div>

            <div style={sxw('margin-top:14px;display:flex;align-items:baseline;gap:12px;flex-wrap:wrap')}>
              <h2 style={sxw("margin:0;font:600 26px/1.1 'Space Grotesk',sans-serif;letter-spacing:-.03em")}>{state === 'comp' ? 'Pro · complimentary' : state === 'unknown' ? 'Pro' : cur?.name ? `Pro · ${cur.name}` : 'Pro'}</h2>
              {/* A cancelled plan that still prices itself per month reads as
                  a live subscription. The price is no longer a recurring fact
                  about them, so the date they lose it takes its place. */}
              <span style={sxw(`font:600 15px/1 'Space Grotesk',sans-serif;color:${state === 'cancelled' ? 'var(--amber)' : 'var(--ink-2)'}`)}>
                {state === 'cancelled' ? `Ends ${nextDate ?? 'soon'}` : state === 'comp' || state === 'unknown' || cur?.price == null ? '' : `${inr(cur.price)} ${PER[interval]}`}
              </span>
            </div>

            <p style={sxw('margin:10px 0 0;font-size:14px;line-height:1.55;color:var(--ink-2);max-width:58ch')}>
              {body}
            </p>

            {bar && <div style={sxw('margin-top:16px;max-width:460px')}>
              <div style={sxw('display:flex;justify-content:space-between;font-size:12px;color:var(--ink-3)')}>
                <span>{bar.l}</span><span>{bar.r}</span>
              </div>
              <div
                role="progressbar"
                aria-valuenow={parseInt(bar.w, 10) || 0}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={bar.l}
                style={sxw('margin-top:7px;height:6px;border-radius:999px;background:var(--surface-3);overflow:hidden')}
              >
                <div style={sxw(`height:100%;border-radius:999px;width:${bar.w};background:${BAR_COLOUR[state]}`)} />
              </div>
            </div>}

            {buying && <SubscribeDiscount discount={discount} />}

            <div style={sxw('margin-top:18px;display:flex;gap:8px;flex-wrap:wrap')}>
              {state === 'trial' && rulesOn === 0 && (
                <button type="button" onClick={() => navigate('/dashboard/rules')} style={sxw('min-height:44px;padding:11px 18px;border:0;border-radius:11px;background:var(--mint-solid);color:var(--on-mint);font-size:13.5px;font-weight:800')}>
                  Switch on rules
                </button>
              )}
              {state === 'failed' && (
                <button type="button" disabled={busy.startsWith('switch') || busy === 'card'} onClick={() => { trackBilling('billing_pay_now_clicked'); if (viaRazorpay) portal('card'); else subscribeNow(interval); }} style={sxw('min-height:44px;padding:11px 18px;border:0;border-radius:11px;background:var(--red-btn);color:#fff;font-size:13.5px;font-weight:800')}>
                  {busy.startsWith('switch') || busy === 'card' ? 'Opening…' : cur?.price != null ? `Pay ${inr(viaRazorpay ? cur.price : payable(cur))} now` : 'Pay now'}
                </button>
              )}
              {state === 'cancelled' && (
                <button type="button" disabled={busy === 'resume'} onClick={() => resume()} style={sxw('min-height:44px;padding:11px 18px;border:0;border-radius:11px;background:var(--mint-solid);color:var(--on-mint);font-size:13.5px;font-weight:800')}>
                  {busy === 'resume' ? 'Opening…' : trialCancelled ? 'Resume trial' : 'Resume Pro'}
                </button>
              )}
              {state === 'active' && (
                /* TODO(api): the invoice PDF itself. Until payments lists
                   invoices, the last one lives in the provider's portal. */
                <button type="button" disabled={busy === 'portal'} onClick={() => { trackBilling('billing_invoice_downloaded'); portal('portal'); }} style={sxw('min-height:44px;padding:11px 18px;border:0;border-radius:11px;background:var(--mint-solid);color:var(--on-mint);font-size:13.5px;font-weight:800')}>
                  {busy === 'portal' ? 'Opening…' : 'Download last invoice'}
                </button>
              )}
              {state === 'ended' && (
                <button type="button" disabled={busy.startsWith('switch') || busy === 'card'} onClick={() => subscribeNow(interval)} style={sxw('min-height:44px;padding:11px 18px;border:0;border-radius:11px;background:var(--mint-solid);color:var(--on-mint);font-size:13.5px;font-weight:800')}>
                  {busy.startsWith('switch') || busy === 'card' ? 'Opening…' : endedFrom === 'unpaid' ? `Pay ${inr(payable(cur))}` : `Subscribe · ${inr(payable(cur))}`}
                </button>
              )}
              {state === 'unknown' && (
                <button type="button" onClick={() => openSupport('I can’t see my plan details on Plan & billing.')} style={sxw('min-height:44px;padding:11px 18px;border:0;border-radius:11px;background:var(--surface-3);color:var(--ink);font-size:13.5px;font-weight:800')}>
                  Contact support
                </button>
              )}
              {showPeriod && state !== 'ended' && (
                <a href="#change" style={sxw('display:inline-flex;align-items:center;min-height:44px;padding:11px 16px;border-radius:11px;box-shadow:inset 0 0 0 1px var(--line-strong);color:var(--ink);font-size:13.5px;font-weight:700;text-decoration:none')}>
                  {repay ? 'Pay a different way' : 'Change plan'}
                </a>
              )}
            </div>
          </div>

          <div style={sxw('flex:1 1 300px;min-width:0;padding:24px;border-left:1px solid var(--line);display:grid;gap:14px;align-content:start')}>
            <div>
              <div style={sxw(KICKER)}>{NEXT_LABEL[state]}</div>
              <div style={sxw(`margin-top:9px;font:700 30px/1 'Space Grotesk',sans-serif;letter-spacing:-.03em;color:${state === 'failed' ? 'var(--red)' : ['cancelled', 'comp', 'unknown', 'ended'].includes(state) ? 'var(--ink-faint)' : 'var(--ink)'}`)}>
                {state === 'unknown' ? '—' : ['cancelled', 'comp', 'ended'].includes(state) ? 'None' : inr(cur?.price)}
              </div>
              <div style={sxw('margin-top:6px;font-size:12.5px;color:var(--ink-2)')}>
                {state === 'cancelled'
                  ? `${trialCancelled ? 'Trial ends' : 'Plan ends'} ${nextDate ?? ''}`
                  : state === 'failed'
                    /* The provider tries a renewal ONCE, then holds the plan
                       (checked 24 Dec 2026: 15 on hold, none retried in two
                       months). This line used to promise a retry. */
                    ? (viaRazorpay ? 'Did not go through' : 'Not retried automatically') /* Razorpay does retry, for a few days */
                    : state === 'confirming'
                      ? `Charged ${nextDate ?? 'at the end of your trial'} · confirming`
                      : state === 'comp'
                        ? (nextDate ? `Complimentary until ${nextDate}` : 'Complimentary')
                        : state === 'unknown'
                          ? 'Not available'
                          : state === 'ended'
                            ? 'No active plan'
                            : `on ${nextDate ?? '—'} · ${state === 'trial' ? `then ${EVERY[interval]}` : 'auto-renews'}`}
              </div>
            </div>

            {/*
              * The card itself is not named. We have no brand or last four
              * from the API, and "Visa •••• 4242" against someone else's
              * Mastercard is worse than saying nothing on the screen where
              * they are checking what will be charged.
              * TODO(api): surface brand, last4 and expiry on /subscriptions/me.
              */}
            <div style={sxw(`display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:14px;background:var(--surface-2);box-shadow:inset 0 0 0 1px ${state === 'failed' || endedFrom === 'unpaid' ? 'var(--red-line)' : 'var(--line)'}`)}>
              {/*
                * Not "CARD". Most people here pay by UPI mandate, and a card
                * tile on a UPI subscription is the same class of error as
                * printing someone else's last four digits — it describes a
                * payment method we have not been told about.
                * TODO(api): once /subscriptions/me carries the method, show
                * the real brand or "UPI Autopay" here.
                */}
              <span aria-hidden style={sxw('flex:none;width:40px;height:28px;border-radius:6px;background:var(--surface-3);display:grid;place-items:center;color:var(--ink-2)')}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 7h18v12H3z" /><path d="M3 11h18M8 15h4" />
                </svg>
              </span>
              <span style={sxw('flex:1;min-width:0')}>
                <span style={sxw('display:block;font-size:13px;font-weight:700')}>Payment method on file</span>
                <span style={sxw(`display:block;margin-top:2px;font-size:11.5px;color:${state === 'failed' || endedFrom === 'unpaid' ? 'var(--red)' : 'var(--ink-faint)'}`)}>
                  {state === 'failed' || endedFrom === 'unpaid' ? (failedOn ? `Declined by bank on ${failedOn}` : 'Declined by your bank')
                    : state === 'cancelled' ? 'Will not be charged'
                      : state === 'confirming' ? 'Charge pending'
                        : state === 'comp' ? 'No card needed'
                          : state === 'unknown' ? 'Not available'
                            : state === 'ended' ? 'Saved · charged only when you subscribe'
                              : state === 'active' ? 'Default'
                                : nextDate ? `Saved for ${nextDate}` : 'Saved'}
                </span>
              </span>
              {/* Razorpay takes a new card only for a payment that failed; a failed Dodo one is paid afresh. */}
              {state !== 'comp' && state !== 'unknown' && (viaRazorpay ? repay : !unpaid) && (
                <button type="button" disabled={busy === 'card'} onClick={() => portal('card')} style={sxw('flex:none;min-height:36px;padding:7px 11px;border:0;border-radius:9px;background:var(--surface-3);color:var(--ink);font-size:12px;font-weight:700')}>
                  {busy === 'card' ? '…' : 'Update'}
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Every MetaTrader account's own plan, so a $7 pass is never invisible here. */}
      <MtPlansList accounts={accounts} onOpen={setSelectedTradingAccountId} />

      <div style={sxw('margin-top:16px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:16px')}>
        <section style={sxw(CARD)}>
          <h3 style={sxw(H3)}>What your plan is protecting</h3>
          <div style={sxw('margin-top:14px;display:grid;gap:14px')}>
            {/* The ceiling comes from the plan, not from the word
                "unlimited" typed into a template: a Free row would have read
                "1 · unlimited", which is the opposite of true. */}
            <Row
              k="Trading accounts"
              /* MetaTrader accounts have their own plans: Pro does not cover them. */
              v={`${(accounts ?? []).filter((a) => !isMtAccount(a)).length} · ${maxTradingAccountsForPlan(user?.subscribedPlanSlug ?? 'pro') ?? 'unlimited'}`}
            />
            <Row
              k="Rules switched on"
              v={`${rulesOn} of ${rulesTotal}`}
              fg={rulesOn === 0 ? 'var(--amber)' : 'var(--ink)'}
              bar={{ w: rulesTotal ? `${Math.max(2, (rulesOn / rulesTotal) * 100)}%` : '2%', c: rulesOn === 0 ? 'var(--amber-solid)' : 'var(--mint-solid)' }}
              note={rulesOn === 0 ? 'Nothing is being enforced yet.' : null}
              cta={rulesOn === 0 ? { label: 'Switch on rules →', to: '/dashboard/rules' } : null}
              navigate={navigate}
            />
            <Row k="Trade history kept" v={journalPeriodBadgeLabel(user?.subscribedPlanSlug ?? 'pro')} />
          </div>
        </section>

        <section style={sxw(CARD)}>
          <div style={sxw('display:flex;align-items:center;justify-content:space-between;gap:10px')}>
            <h3 style={sxw(H3)}>Billing details</h3>
            {!viaRazorpay && !unpaid && (
              <button type="button" disabled={busy === 'portal'} onClick={() => portal('portal')} style={sxw('min-height:34px;padding:6px 11px;border:0;border-radius:9px;background:var(--surface-3);color:var(--ink);font-size:12px;font-weight:700')}>
                {busy === 'portal' ? '…' : 'Edit'}
              </button>
            )}
          </div>
          {/* Name, state and GSTIN live with the payment provider, not with
              us. Rather than print blanks we show what we hold and send the
              rest to the portal, which is where they are actually editable.
              TODO(api): mirror them onto /subscriptions/me if we ever need
              them on screen. */}
          <div style={sxw('margin-top:12px;display:grid')}>
            <Detail k="Invoice email" v={user?.email ?? session?.user?.email ?? '—'} />
            <Detail
              k="Plan"
              v={cur ? `Pro · ${cur.name}${state === 'cancelled' ? ` · ends ${nextDate ?? 'soon'}` : ''}` : '—'}
            />
            {!viaRazorpay && !unpaid && <Detail k={dodoGst ? 'Billing details & GSTIN' : 'Billing details'} v="Managed in the billing portal" muted />}
          </div>
          {dodoGst && (
            <p style={sxw('margin:10px 0 0;font-size:11.5px;line-height:1.5;color:var(--ink-faint)')}>
              Add a GSTIN to claim input tax credit on your invoices.
            </p>
          )}
        </section>
      </div>

      {showPeriod && <section id="change" style={sxw(`margin-top:16px;${CARD}`)}>
        <div style={sxw('display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap')}>
          <h3 style={sxw(H3)}>{repay ? 'Or pay a different way' : 'Change billing period'}</h3>
          <span style={sxw('font-size:12px;color:var(--ink-faint)')}>Every plan includes all five protections</span>
        </div>
        {repay && (
          <>
            <p data-repay-note="1" style={sxw('margin:8px 0 0;font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>
              Pick any period and pay with a new UPI or card payment today. Your guard switches back on as soon as it goes through, and the failed payment is closed so you are never charged twice.
            </p>
            <SubscribeDiscount discount={discount} />
          </>
        )}
        {pending && (() => {
          /* The one thing the user needs to know between pressing Switch and
             the renewal: what changes, when, and that today costs nothing. */
          const to = options.find((o) => o.id === pending.interval);
          return (
            <div style={sxw('margin-top:13px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 14px;border-radius:13px;background:var(--amber-tint);box-shadow:inset 0 0 0 1px var(--amber-line)')}>
              <p style={sxw('flex:1;min-width:200px;margin:0;font-size:12.5px;line-height:1.5;color:var(--amber)')}>
                Changes to <strong style={sxw('color:var(--amber)')}>{to?.name ?? pending.interval}</strong>
                {to ? ` (${inr(to.price)} ${PER[pending.interval]})` : ''} on {fmtDate(pending.effectiveAt) ?? 'your next renewal'}.
                {cur ? ` You stay on ${cur.name} until then.` : ''} No charge today. {to ? BANK_NOTICE(to.price) : ''}
              </p>
              <button
                type="button"
                disabled={busy === 'undo' || busy.startsWith('switch')}
                onClick={undoChange}
                style={sxw('flex:none;min-height:36px;padding:8px 13px;border:0;border-radius:9px;background:var(--surface-3);color:var(--ink);font-size:12px;font-weight:700')}
              >
                {busy === 'undo' ? '…' : 'Undo'}
              </button>
            </div>
          );
        })()}
        <div style={sxw('margin-top:14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:10px')}>
          {options.map((o) => {
            // With no plan there is no "current" period, only a choice.
            const isCur = o.id === interval && state !== 'ended' && !repay;
            const isPending = pending?.interval === o.id;
            const saving = savingVsMonthly(o, monthlyPrice);
            return (
              <div key={o.id} style={sxw(`display:flex;flex-direction:column;gap:10px;padding:15px;border-radius:15px;background:${isCur ? (state === 'cancelled' ? 'color-mix(in srgb, var(--amber-solid) 5%, transparent)' : 'color-mix(in srgb, var(--mint-solid) 6%, transparent)') : 'var(--surface-2)'};box-shadow:${isCur ? `inset 0 0 0 1.5px ${state === 'cancelled' ? 'var(--amber-solid)' : 'var(--mint-solid)'}` : 'inset 0 0 0 1px var(--line-strong)'}`)}>
                <div style={sxw('display:flex;align-items:center;gap:8px;flex-wrap:wrap')}>
                  <span style={sxw('font-size:14px;font-weight:700')}>{o.name}</span>
                  {isCur && (
                    <span style={sxw(`font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.08em;padding:4px 6px;border-radius:5px;background:${state === 'cancelled' ? 'var(--amber-tint)' : 'var(--mint-tint)'};color:${state === 'cancelled' ? 'var(--amber)' : 'var(--mint)'}`)}>
                      {state === 'cancelled' ? 'ENDING' : 'CURRENT'}
                    </span>
                  )}
                  {isPending && <span style={sxw("font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.08em;padding:4px 6px;border-radius:5px;background:var(--amber-tint);color:var(--amber)")}>SCHEDULED</span>}
                  {!isCur && !isPending && saving > 0 && <span style={sxw("font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.08em;padding:4px 6px;border-radius:5px;background:var(--amber-tint);color:var(--amber)")}>{`SAVE ${inr(saving)}`}</span>}
                </div>
                <div>
                  {payable(o) !== o.price && <s style={sxw('margin-right:6px;font-size:13px;color:var(--ink-faint)')}>{inr(o.price)}</s>}
                  <span style={sxw("font:700 22px/1 'Space Grotesk',sans-serif;letter-spacing:-.025em")}>{inr(payable(o))}</span>{' '}
                  <span style={sxw('font-size:12px;color:var(--ink-3)')}>{payable(o) !== o.price && discount.discountFor(o.id)?.cycles ? `first ${discount.discountFor(o.id).cycles === 1 ? 'payment' : `${discount.discountFor(o.id).cycles} payments`}, then ${inr(o.price)} ${PER[o.id]}` : PER[o.id]}</span>
                </div>
                <div style={sxw('font-size:12px;line-height:1.45;color:var(--ink-2);min-height:34px')}>{PLAN_NOTE[o.id]}</div>
                {/* Changes happen here now. This used to open the provider's
                    customer portal, which lists the subscription and the
                    invoices but has no plan switcher — so "Switch to Yearly"
                    delivered the user to a page where they could not. */}
                {/* Cancelled is NOT a reason to lock the period picker. Someone
                    who cancelled and now wants quarterly is telling us they
                    want to stay — and the only route we offered was "resume
                    first", on a button that opened a fresh checkout. So here
                    the switch resumes them onto the period they picked, and
                    the label says so rather than un-cancelling them quietly. */}
                <button
                  type="button"
                  disabled={(isCur && state !== 'cancelled' && state !== 'ended') || isPending || busy.startsWith('switch') || busy === 'undo' || busy === 'card'}
                  onClick={() => (state === 'ended' || repay ? subscribeNow(o.id) : state === 'cancelled' ? resume(o.id) : setConfirmSwitch(o))}
                  style={sxw(`min-height:42px;padding:10px;border:0;border-radius:10px;background:${state === 'cancelled' || state === 'ended' || repay ? 'var(--mint-solid)' : isCur || isPending ? 'transparent' : 'var(--surface-3)'};color:${state === 'cancelled' || state === 'ended' || repay ? 'var(--on-mint)' : isCur || isPending ? 'var(--ink-faint)' : 'var(--ink)'};font-size:13px;font-weight:700;cursor:${(isCur && state !== 'cancelled' && state !== 'ended') || isPending ? 'default' : 'pointer'}`)}
                >
                  {busy === `switch:${o.id}`
                    ? (state === 'cancelled' ? 'Resuming…' : 'Switching…')
                    : repay ? `Pay ${inr(payable(o))} · ${o.name}`
                    : state === 'ended' ? `Subscribe · ${inr(payable(o))}`
                    : state === 'cancelled' ? `Resume on ${o.name}`
                      : isCur ? 'Your plan'
                        : isPending ? 'Scheduled' : `Switch to ${o.name}`}
                </button>
              </div>
            );
          })}
        </div>
        {confirmSwitch && (
          <div role="dialog" aria-label={`Switch to ${confirmSwitch.name}`} data-confirm-switch="1" style={sxw('margin-top:12px;padding:14px 15px;border-radius:13px;background:color-mix(in srgb, var(--mint-solid) 6%, transparent);box-shadow:inset 0 0 0 1px var(--mint-line)')}>
            <p style={sxw('margin:0;font-size:13px;line-height:1.55;color:var(--ink)')}>
              <strong>Switch to {confirmSwitch.name}?</strong> From {nextDate ?? 'your next renewal'} you pay {inr(confirmSwitch.price)} {EVERY[confirmSwitch.id]}{viaRazorpay ? '. You approve a new AutoPay now, and your current one is closed. The plan is not charged until then.' : ' on your existing AutoPay. Nothing to approve, nothing charged today.'}
            </p>
            <div style={sxw('margin-top:11px;display:flex;gap:8px;flex-wrap:wrap')}>
              <button
                type="button"
                disabled={busy.startsWith('switch')}
                onClick={async () => { const o = confirmSwitch; setConfirmSwitch(null); await switchTo(o); }}
                style={sxw('min-height:40px;padding:9px 15px;border:0;border-radius:10px;background:var(--mint-solid);color:var(--on-mint);font-size:13px;font-weight:800')}
              >
                Switch to {confirmSwitch.name}
              </button>
              <button
                type="button"
                onClick={() => setConfirmSwitch(null)}
                style={sxw('min-height:40px;padding:9px 15px;border:0;border-radius:10px;background:var(--surface-3);color:var(--ink);font-size:13px;font-weight:700')}
              >
                Keep {cur?.name ?? 'my plan'}
              </button>
            </div>
          </div>
        )}
        {state === 'cancelled' && (
          <p style={sxw('margin:12px 0 0;font-size:12.5px;color:var(--ink-faint)')}>
            {viaRazorpay
              ? `Picking a period asks you to approve AutoPay again. The first payment is on ${nextDate ?? 'the day your plan ends'}.`
              : `Your card is still saved, so picking a period brings you back on it. Nothing is charged until ${nextDate ?? 'your trial ends'}.`}
          </p>
        )}
        {state === 'ended' && (
          <p style={sxw('margin:12px 0 0;font-size:12.5px;color:var(--ink-faint)')}>
            Pick the period for your new subscription. It is charged today — there is no second free trial.
          </p>
        )}
      </section>}

      <section style={sxw('margin-top:16px;border-radius:20px;background:var(--surface);box-shadow:inset 0 0 0 1px var(--line);overflow:hidden')}>
        <div style={sxw('padding:18px 20px;border-bottom:1px solid var(--line)')}>
          <h3 style={sxw(H3)}>Invoices</h3>
        </div>
        {/* Dodo's invoices exist only in its portal, and a
            fabricated row on a GST document is not a placeholder. The one
            row shown is the pending first charge, which is a fact we hold. */}
        {state === 'confirming' && cur && (
          <div style={sxw('display:flex;align-items:center;gap:12px;padding:14px 20px;border-bottom:1px solid var(--line);font-size:13px;flex-wrap:wrap')}>
            <span style={sxw('min-width:90px;color:var(--ink-2)')}>{nextDate ?? '—'}</span>
            <span style={sxw('flex:1;min-width:140px')}>
              <span style={sxw('display:block;font-weight:600')}>Pro · {cur.name}</span>
              <span style={sxw('display:block;margin-top:2px;font-size:11.5px;color:var(--ink-faint)')}>Invoice is issued once the payment confirms</span>
            </span>
            <span style={sxw("font:600 13px/1 'Space Grotesk',sans-serif")}>{inr(cur.price)}</span>
            <span style={sxw("font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.08em;padding:5px 7px;border-radius:6px;background:var(--amber-tint);color:var(--amber)")}>PENDING</span>
          </div>
        )}
        {viaRazorpay && Array.isArray(invoices) && invoices.map((i) => (
          <div key={i.id} data-invoice={i.id} style={sxw('display:flex;align-items:center;gap:12px;padding:12px 20px;border-bottom:1px solid var(--line);font-size:13px')}>
            <span style={sxw('flex:1;min-width:0;color:var(--ink-2)')}>{fmtDate(i.date) ?? '—'}</span>
            <span style={sxw("font:600 13px/1 'Space Grotesk',sans-serif")}>{formatMoney(i.amount, i.currency)}</span>
            {i.url && <a href={i.url} target="_blank" rel="noopener noreferrer" style={sxw('display:inline-flex;align-items:center;min-height:40px;font-weight:700;color:var(--ink);text-decoration:underline')}>View</a>}
          </div>
        ))}
        <div style={sxw('padding:22px 20px;text-align:center;font-size:13px;color:var(--ink-3)')}>
          {invoiceText}
          {showPortalInvoices && (
            <div style={sxw('margin-top:12px')}>
              <button type="button" disabled={busy === 'portal'} onClick={() => { trackBilling('billing_invoice_downloaded'); portal('portal'); }} style={sxw('min-height:40px;padding:9px 14px;border:0;border-radius:10px;background:var(--surface-3);color:var(--ink);font-size:12.5px;font-weight:700')}>
                {busy === 'portal' ? 'Opening…' : 'Open invoices'}
              </button>
            </div>
          )}
          {cur && dodoGst && !['comp', 'unknown'].includes(state) && (
            <p style={sxw('margin:10px 0 0;font-size:11.5px;color:var(--ink-faint)')}>
              {`A ${cur.name.toLowerCase()} invoice of ${inr(cur.price)} includes ₹${gstInside(cur.price).toFixed(2)} GST.`}
            </p>
          )}
        </div>
      </section>

      {/* No bottom row while a charge is confirming: it resolves to paid or
          failed on its own, and cannot be cancelled mid-flight (spec, tx). */}
      {cancelCopy && <section style={sxw('margin-top:16px;display:flex;align-items:center;gap:16px;padding:18px 20px;border-radius:20px;box-shadow:inset 0 0 0 1px var(--line);flex-wrap:wrap')}>
        <span style={sxw('flex:1;min-width:240px')}>
          <span style={sxw('display:block;font-size:14px;font-weight:700')}>{cancelCopy.title}</span>
          <span style={sxw('display:block;margin-top:4px;font-size:12.5px;line-height:1.5;color:var(--ink-3)')}>
            {fill(cancelCopy.body, { date: nextDate ?? 'the end of your period' })}
          </span>
        </span>
        <button
          type="button"
          onClick={() => {
            if (state === 'cancelled') { resume(); return; }
            if (state === 'comp' || state === 'unknown') { openSupport('A question about my plan.'); return; }
            if (state === 'ended') { subscribeNow(interval); return; }
            trackBilling('billing_cancel_clicked', { state });
            setConfirming(true);
          }}
          style={sxw(`flex:none;min-height:42px;padding:10px 15px;border:0;border-radius:10px;background:${state === 'cancelled' || state === 'ended' ? 'var(--mint-solid)' : 'transparent'};color:${state === 'cancelled' || state === 'ended' ? 'var(--on-mint)' : state === 'comp' || state === 'unknown' ? 'var(--ink-2)' : 'var(--red)'};font-size:13px;font-weight:700`)}
        >
          {cancelCopy.btn}
        </button>
      </section>}

      <CelebrationOverlay
        open={Boolean(celebrating)}
        onClose={() => {
          setCelebrating(null);
          /* A reload, because this page is built from the subscription row
             the webhook writes, and that lands a moment after Dodo answers.
             Refetching alone can show the pre-change plan for a beat. */
          if (typeof window !== 'undefined') window.location.reload();
        }}
        kicker={celebrating ? `Switching to ${celebrating.name}` : null}
        headline={celebrating ? `${celebrating.name} it is 🎉` : ''}
        sub={celebrating ? celebrationLine(celebrating) : ''}
        cta="Got it"
      />

      {confirming && (
        <div
          role="presentation"
          onClick={() => setConfirming(false)}
          style={sxw('position:fixed;inset:0;z-index:70;background:rgba(3,5,10,.72);backdrop-filter:blur(6px);display:grid;place-items:center;padding:24px')}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={cancelCopy.title}
            onClick={(e) => e.stopPropagation()}
            style={sxw('width:min(460px,100%);padding:22px;border-radius:18px;background:var(--surface);box-shadow:inset 0 0 0 1px var(--red-line)')}
          >
            <h3 style={sxw("margin:0;font:600 18px/1.25 'Space Grotesk',sans-serif")}>{cancelCopy.title}</h3>
            {/* The dialog repeats the consequence rather than asking "are you
                sure": the point of confirming is that they read what happens,
                not that they click twice. */}
            <p style={sxw('margin:10px 0 0;font-size:13px;line-height:1.55;color:var(--ink-2)')}>
              {fill(cancelCopy.body, { date: nextDate ?? 'the end of your period' })}
            </p>
            {/*
              * Cancelling the subscription and revoking the bank mandate are
              * two different things, and we can only do the first. Dodo
              * exposes no way to revoke a UPI mandate — its SDK has no
              * payment-method resource at all — so a customer who cancels and
              * then finds Autopay still listed at their bank concludes the
              * cancellation failed. Telling them where it lives costs a line.
              */}
            <p style={sxw('margin:12px 0 0;font-size:12.5px;line-height:1.5;color:var(--ink-3)')}>
              {MANDATE_NOTE}
            </p>
            {inFlight && (
              /* Indian UPI debits are initiated inside a ~48h window before
                 the date, and nothing we do here stops one already in flight.
                 Shown only to the people it can actually happen to. */
              <p style={sxw('margin:10px 0 0;padding:10px 12px;border-radius:10px;background:var(--amber-tint);box-shadow:inset 0 0 0 1px var(--amber-line);font-size:12.5px;line-height:1.5;color:var(--amber)')}>
                {IN_FLIGHT_NOTE}
              </p>
            )}
            <div style={sxw('margin-top:18px;display:flex;gap:9px;flex-wrap:wrap')}>
              <button type="button" disabled={busy === 'cancel'} onClick={doCancel} style={sxw('flex:1;min-width:150px;min-height:44px;padding:11px;border:0;border-radius:11px;background:var(--red-btn);color:#fff;font-size:13px;font-weight:800')}>
                {busy === 'cancel' ? 'Cancelling…' : 'Yes, cancel'}
              </button>
              <button type="button" onClick={() => setConfirming(false)} style={sxw('flex:1;min-width:150px;min-height:44px;padding:11px;border:0;border-radius:11px;background:var(--surface-3);color:var(--ink);font-size:13px;font-weight:700')}>
                Keep my guard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/*
 * PLAN & BILLING FOR A METATRADER ACCOUNT (30 Nov 2026).
 *
 * The same page as Pro, built from the same parts (hero with progress bar,
 * next payment and payment method, "What your plan is protecting", "Billing
 * details", period cards), filled with the account's own MetaTrader plan
 * (mtSeat: state, periodEnd, interval, band, cancelAtPeriodEnd). MetaTrader
 * is billed in rupees in India, US dollars elsewhere, one plan per MT account.
 *
 * Billed by Dodo: its portal manages the plan, and has no period switcher, so
 * those cards ask support. Billed by Razorpay (India): there is no portal, so
 * cancel, resume and monthly/quarterly switching are here. Yearly is above
 * India's AutoPay limit and still goes through support.
 */
const MT_MONTHS = { monthly: 1, quarterly: 3, yearly: 12 };
const MT_LOOK = {
  active: { skin: 'active', chip: STATE_CHIP.active, next: 'NEXT PAYMENT' },
  ending: { skin: 'cancelled', chip: { ...STATE_CHIP.cancelled, label: 'ENDING' }, next: 'NEXT PAYMENT' },
  pass: { skin: 'trial', chip: { ...STATE_CHIP.trial, label: '3-DAY PASS' }, next: 'NEXT PAYMENT' },
  ended: { skin: 'ended', chip: STATE_CHIP.ended, next: 'NEXT PAYMENT' },
  none: { skin: 'ended', chip: { ...STATE_CHIP.ended, label: 'NO PLAN' }, next: 'NEXT PAYMENT' },
};

function MtBillingView({ account, accessToken, email, rulesOn, rulesTotal, now, busy, setBusy, portal, navigate, proActive, otherAccounts, onShowOthers }) {
  const [error, setError] = useState('');
  const seat = account?.mtSeat ?? null;
  const st = seat?.state ?? 'none';
  const look0 = MT_LOOK[st] ?? MT_LOOK.none;
  /* The free day's seat is stored as a pass; nobody paid for it (8 Dec 2026). */
  const wasFree = seat?.freeTrial === true;
  const free = wasFree && st === 'pass';
  /* An ended free day is still the free day, never "3-day pass" (owner, 18 Dec 2026). */
  const look = free ? { ...look0, chip: { ...look0.chip, label: 'FREE TRIAL' } }
    : wasFree && st === 'ended' ? { ...look0, chip: { ...look0.chip, label: 'TRIAL ENDED' } }
      : look0;
  const skin = STATE_SKIN[look.skin] ?? STATE_SKIN.active;
  const interval = seat?.interval ?? (st === 'pass' ? 'pass' : null);
  /* The seat shows the money it was bought in (an Indian seat bought before
     4 Dec is in dollars); new plans show what checkout charges today: the
     visitor's band, rupees in India. */
  const [buyBand, setBuyBand] = useState(() => bandSync());
  useEffect(() => {
    let on = true;
    detectBand().then((b) => on && setBuyBand(b)).catch(() => {});
    return () => { on = false; };
  }, []);
  const seatBand = seat?.band ?? buyBand;
  const seatMoney = (n) => mtMoney(n, seatBand);
  const buyMoney = (n) => mtMoney(n, buyBand);
  const prices = mtPricesFor(buyBand);
  const curPrice = interval === 'pass' ? mtPassPrice(seatBand) : mtPricesFor(seatBand)[interval] ?? null;
  const end = seat?.periodEnd ? new Date(seat.periodEnd) : null;
  const endDate = end ? fmtDate(end) : null;
  const buying = st === 'pass' || st === 'ended' || st === 'none';

  /* Who bills this account's plan: a list means Razorpay, null means Dodo. */
  const accountId = account?.id;
  const [viaRazorpay, setViaRazorpay] = useState(false);
  const [confirming, setConfirming] = useState(null);
  const [cancelled, setCancelled] = useState(false);
  useEffect(() => {
    if (!accessToken || !accountId || buying) return undefined;
    let live = true;
    fetchInvoices({ accessToken, tradingAccountId: accountId })
      .then((r) => { if (live) setViaRazorpay(Array.isArray(r?.invoices)); })
      .catch(() => {});
    return () => { live = false; };
  }, [accessToken, accountId, buying]);
  const manage = async (key, action) => {
    if (busy) return;
    setBusy(key);
    setError('');
    try {
      const res = await action();
      if (res?.checkoutUrl) { window.location.assign(res.checkoutUrl); return; }
      setConfirming(null);
      if (res?.canceled) setCancelled(true);
    } catch (e) {
      setError(e?.message || 'That did not go through. Please try again.');
    }
    setBusy('');
  };

  // The period the bar spans: the free trial is 24 hours, a pass 72, a seat its billing period.
  let bar = null;
  if (end && (st === 'active' || st === 'ending' || st === 'pass')) {
    const start = new Date(end);
    if (free) start.setTime(end.getTime() - 24 * 3600_000);
    else if (interval === 'pass') start.setTime(end.getTime() - 72 * 3600_000);
    else start.setMonth(start.getMonth() - (MT_MONTHS[interval] ?? 1));
    // `now` is the guard's ticking clock (render stays pure); unknown → the bar just starts.
    const t = Number.isFinite(now) ? now : start.getTime();
    const pct = Math.max(2, Math.min(100, ((t - start.getTime()) / (end.getTime() - start.getTime())) * 100));
    bar = {
      l: `${fmtDate(start)} → ${endDate}`,
      r: st === 'pass' ? `ends ${formatResumes(end.getTime())}` : `${Math.max(0, Math.ceil((end.getTime() - t) / 86400000))} days to ${st === 'ending' ? 'end' : 'renewal'}`,
      w: `${pct}%`,
    };
  }

  /* The free day is stored as a pass seat, but it is 1 day and nobody paid
     (owner, 17 Dec 2026: a free-trial user saw "3-day pass · $5 one-time"). */
  const title = wasFree ? 'MetaTrader · Free trial' : interval ? `MetaTrader · ${MT_INTERVAL_NAME[interval]}` : 'MetaTrader';
  const priceLine = st === 'ending' ? `Ends ${endDate ?? 'soon'}`
    : free ? 'Free · no card'
    : st === 'pass' ? `${seatMoney(curPrice)} one-time`
      : st === 'active' && curPrice != null ? `${seatMoney(curPrice)} ${PER[interval]}` : '';
  const body = st === 'active' ? `Paid and protected. ${account?.name ?? 'This account'} is guarded on our servers whether or not the app is open.`
    : st === 'ending' ? `Cancelled. ${account?.name ?? 'This account'} stays protected until ${endDate ?? 'the end of the period'}, then the guard switches off.`
      : st === 'pass' ? (seat?.freeTrial ? `Your free trial is running. Choose a plan below to keep ${account?.name ?? 'this account'} protected after it ends.` : end ? `Your 3-day pass is running. Choose a plan below to keep ${account?.name ?? 'this account'} protected after it ends.` : 'Your 3-day pass starts when MetaTrader connects.')
        : st === 'ended' ? `${wasFree ? 'Your free trial has ended. ' : ''}${account?.name ?? 'This account'} is not protected. Choose a plan and the guard is back on straight away.`
          : `No plan yet. Each plan covers this one MetaTrader account.`;

  const checkout = async (iv) => {
    if (busy) return;
    setBusy(`mt:${iv}`);
    setError('');
    try {
      const res = await createCheckoutSession({ accessToken, planSlug: 'mt', interval: iv, tradingAccountId: account.id });
      if (!res?.checkoutUrl) throw new Error('Could not open checkout. Please try again.');
      window.location.assign(res.checkoutUrl);
    } catch (e) {
      setError(e?.message || 'Could not open checkout. Please try again.');
      setBusy('');
    }
  };

  const BTN = 'min-height:44px;padding:11px 18px;border:0;border-radius:11px;font-size:13.5px;font-weight:800';
  return (
    <div data-mt-billing style={sxw('max-width:1120px;margin:0 auto;padding-bottom:40px')}>
      <div>
        <h1 style={sxw("margin:0;font:600 28px/1.1 'Space Grotesk',sans-serif;letter-spacing:-.035em")}>Plan &amp; billing</h1>
        <p style={sxw('margin:6px 0 0;font-size:13.5px;color:var(--ink-3)')}>MetaTrader plans are billed in {mtCurrency(buyBand) === 'INR' ? 'rupees' : 'US dollars'}, one plan per MetaTrader account.</p>
      </div>

      <section style={sxw(`position:relative;overflow:hidden;margin-top:20px;border-radius:22px;background:var(--surface);box-shadow:inset 0 0 0 1px ${skin.line}`)}>
        <div aria-hidden style={sxw(`position:absolute;width:440px;height:440px;left:-170px;top:-230px;border-radius:50%;background:radial-gradient(circle,${skin.orb},transparent 66%);pointer-events:none`)} />
        <div style={sxw('position:relative;display:flex;flex-wrap:wrap')}>
          <div style={sxw('flex:1.4 1 380px;min-width:0;padding:24px')}>
            <div style={sxw('display:flex;align-items:center;gap:9px;flex-wrap:wrap')}>
              <span style={sxw(`display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:999px;background:${look.chip.bg};color:${look.chip.fg};font:700 11px/1 Manrope,sans-serif;letter-spacing:.06em`)}>
                <span aria-hidden style={sxw(`width:6px;height:6px;border-radius:50%;background:${look.chip.fg}`)} />
                {look.chip.label}
              </span>
              <span style={sxw('font-size:12.5px;color:var(--ink-3)')}>{account?.name ?? 'MetaTrader account'} · MetaTrader</span>
            </div>
            <div style={sxw('margin-top:14px;display:flex;align-items:baseline;gap:12px;flex-wrap:wrap')}>
              <h2 style={sxw("margin:0;font:600 26px/1.1 'Space Grotesk',sans-serif;letter-spacing:-.03em")}>{title}</h2>
              {priceLine && <span style={sxw(`font:600 15px/1 'Space Grotesk',sans-serif;color:${st === 'ending' ? 'var(--amber)' : 'var(--ink-2)'}`)}>{priceLine}</span>}
            </div>
            <p style={sxw('margin:10px 0 0;font-size:14px;line-height:1.55;color:var(--ink-2);max-width:58ch')}>{body}</p>

            {bar && <div style={sxw('margin-top:16px;max-width:460px')}>
              <div style={sxw('display:flex;justify-content:space-between;gap:10px;font-size:12px;color:var(--ink-3)')}>
                <span>{bar.l}</span><span>{bar.r}</span>
              </div>
              <div role="progressbar" aria-valuenow={parseInt(bar.w, 10) || 0} aria-valuemin={0} aria-valuemax={100} aria-label={bar.l} style={sxw('margin-top:7px;height:6px;border-radius:999px;background:var(--surface-3);overflow:hidden')}>
                <div style={sxw(`height:100%;border-radius:999px;width:${bar.w};background:${st === 'pass' ? BAR_COLOUR.trial : st === 'ending' ? BAR_COLOUR.cancelled : BAR_COLOUR.active}`)} />
              </div>
            </div>}

            <div style={sxw('margin-top:18px;display:flex;gap:8px;flex-wrap:wrap')}>
              {st === 'active' && (
                <button type="button" disabled={busy === 'portal'} onClick={() => portal('portal')} style={sxw(`${BTN};background:var(--mint-solid);color:var(--on-mint)`)}>
                  {busy === 'portal' ? 'Opening…' : 'Download last invoice'}
                </button>
              )}
              {st === 'active' && viaRazorpay && !cancelled && (
                <button type="button" data-mt-cancel onClick={() => setConfirming('cancel')} style={sxw('min-height:44px;padding:11px 16px;border:0;border-radius:11px;background:transparent;box-shadow:inset 0 0 0 1px var(--line-strong);color:var(--ink);font-size:13.5px;font-weight:700')}>
                  Cancel plan
                </button>
              )}
              {st === 'ending' && viaRazorpay && (
                <button type="button" data-mt-resume disabled={busy === 'mt:resume'} onClick={() => manage('mt:resume', () => resumeSubscription({ accessToken, tradingAccountId: accountId }))} style={sxw(`${BTN};background:var(--mint-solid);color:var(--on-mint)`)}>
                  {busy === 'mt:resume' ? 'Opening…' : 'Resume plan'}
                </button>
              )}
              {st === 'ending' && !viaRazorpay && (
                <button type="button" disabled={busy === 'portal'} onClick={() => portal('portal')} style={sxw(`${BTN};background:var(--mint-solid);color:var(--on-mint)`)}>
                  {busy === 'portal' ? 'Opening…' : 'Resume in billing portal'}
                </button>
              )}
              {buying && (
                <a href="#change" style={sxw(`display:inline-flex;align-items:center;${BTN};background:var(--mint-solid);color:var(--on-mint);text-decoration:none`)}>
                  {st === 'pass' ? 'Keep it protected · choose a plan' : 'Choose a plan'}
                </a>
              )}
              {st === 'active' && (
                <a href="#change" style={sxw('display:inline-flex;align-items:center;min-height:44px;padding:11px 16px;border-radius:11px;box-shadow:inset 0 0 0 1px var(--line-strong);color:var(--ink);font-size:13.5px;font-weight:700;text-decoration:none')}>
                  Change plan
                </a>
              )}
            </div>
            {confirming === 'cancel' && (
              <div role="group" aria-label="Cancel this plan" style={sxw('margin-top:14px')}>
                <p style={sxw('margin:0;font-size:13.5px;line-height:1.5;color:var(--ink-2)')}>{`Cancel this plan? The account stays protected until ${endDate ?? 'the end of the period'}. You won't be charged again.`}</p>
                <div style={sxw('margin-top:10px;display:flex;gap:8px;flex-wrap:wrap')}>
                  <button type="button" data-mt-cancel-yes disabled={busy === 'mt:cancel'} onClick={() => manage('mt:cancel', () => cancelSubscription({ accessToken, tradingAccountId: accountId }))} style={sxw(`${BTN};background:var(--surface-3);color:var(--red)`)}>
                    {busy === 'mt:cancel' ? 'Cancelling…' : 'Yes, cancel'}
                  </button>
                  <button type="button" onClick={() => setConfirming(null)} style={sxw(`${BTN};background:var(--surface-3);color:var(--ink)`)}>Keep plan</button>
                </div>
              </div>
            )}
            {cancelled && st === 'active' && <p role="status" style={sxw('margin:12px 0 0;font-size:13px;color:var(--ink-2)')}>{`Cancelled. Protected until ${endDate ?? 'the end of the period'}.`}</p>}
            {error && <p role="alert" style={sxw('margin:12px 0 0;font-size:13px;color:var(--red)')}>{error}</p>}
          </div>

          <div style={sxw('flex:1 1 300px;min-width:0;padding:24px;border-left:1px solid var(--line);display:grid;gap:14px;align-content:start')}>
            <div>
              <div style={sxw(KICKER)}>{look.next}</div>
              <div style={sxw(`margin-top:9px;font:700 30px/1 'Space Grotesk',sans-serif;letter-spacing:-.03em;color:${st === 'active' ? 'var(--ink)' : 'var(--ink-faint)'}`)}>
                {st === 'active' && curPrice != null ? seatMoney(curPrice) : 'None'}
              </div>
              <div style={sxw('margin-top:6px;font-size:12.5px;color:var(--ink-2)')}>
                {st === 'active' ? `on ${endDate ?? '—'} · auto-renews`
                  : st === 'ending' ? `Plan ends ${endDate ?? ''}`
                    : free ? (end ? `Free trial ends ${formatResumes(end.getTime())} · nothing renews` : 'Nothing renews')
                    : st === 'pass' ? (end ? `Pass ends ${formatResumes(end.getTime())} · nothing renews` : 'Nothing renews')
                      : 'No active plan'}
              </div>
            </div>
            <div style={sxw('display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:14px;background:var(--surface-2);box-shadow:inset 0 0 0 1px var(--line)')}>
              <span aria-hidden style={sxw('flex:none;width:40px;height:28px;border-radius:6px;background:var(--surface-3);display:grid;place-items:center;color:var(--ink-2)')}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7h18v12H3z" /><path d="M3 11h18M8 15h4" /></svg>
              </span>
              <span style={sxw('flex:1;min-width:0')}>
                <span style={sxw('display:block;font-size:13px;font-weight:700')}>Payment method on file</span>
                <span style={sxw('display:block;margin-top:2px;font-size:11.5px;color:var(--ink-faint)')}>
                  {st === 'active' ? 'Default' : st === 'ending' ? 'Will not be charged' : free ? 'None needed for the free trial' : st === 'pass' ? 'One-time payment, nothing saved to charge' : 'Charged only when you choose a plan'}
                </span>
              </span>
              {(st === 'active' || st === 'ending') && !viaRazorpay && (
                <button type="button" disabled={busy === 'card'} onClick={() => portal('card')} style={sxw('flex:none;min-height:36px;padding:7px 11px;border:0;border-radius:9px;background:var(--surface-3);color:var(--ink);font-size:12px;font-weight:700')}>
                  {busy === 'card' ? '…' : 'Update'}
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      <div style={sxw('margin-top:16px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:16px')}>
        <section style={sxw(CARD)}>
          <h3 style={sxw(H3)}>What your plan is protecting</h3>
          <div style={sxw('margin-top:14px;display:grid;gap:14px')}>
            <Row k="MetaTrader account" v={`${account?.name ?? '—'} · 1 per plan`} />
            <Row
              k="Rules switched on"
              v={`${rulesOn} of ${rulesTotal}`}
              fg={rulesOn === 0 ? 'var(--amber)' : 'var(--ink)'}
              bar={{ w: rulesTotal ? `${Math.max(2, (rulesOn / rulesTotal) * 100)}%` : '2%', c: rulesOn === 0 ? 'var(--amber-solid)' : 'var(--mint-solid)' }}
              note={rulesOn === 0 ? 'Nothing is being enforced yet.' : null}
              cta={rulesOn === 0 ? { label: 'Switch on rules →', to: '/dashboard/rules' } : null}
              navigate={navigate}
            />
            <Row k="Terminals covered" v="Desktop, phone and web" />
          </div>
        </section>

        <section style={sxw(CARD)}>
          <div style={sxw('display:flex;align-items:center;justify-content:space-between;gap:10px')}>
            <h3 style={sxw(H3)}>Billing details</h3>
            {!viaRazorpay && <button type="button" disabled={busy === 'portal'} onClick={() => portal('portal')} style={sxw('min-height:34px;padding:6px 11px;border:0;border-radius:9px;background:var(--surface-3);color:var(--ink);font-size:12px;font-weight:700')}>
              {busy === 'portal' ? '…' : 'Edit'}
            </button>}
          </div>
          <div style={sxw('margin-top:12px;display:grid')}>
            <Detail k="Invoice email" v={email ?? '—'} />
            <Detail k="Plan" v={interval ? `${title}${st === 'ending' ? ` · ends ${endDate ?? 'soon'}` : ''}` : 'None yet'} />
            <Detail k="Currency" v={mtCurrency(st === 'none' ? buyBand : seatBand) === 'INR' ? 'Indian rupees' : 'US dollars'} />
            {!viaRazorpay && <Detail k="Name & address" v="Managed in the billing portal" muted />}
          </div>
          {proActive && otherAccounts > 0 && (
            <p style={sxw('margin:10px 0 0;font-size:12px;line-height:1.5;color:var(--ink-3)')}>
              Your Pro plan covers your other {otherAccounts === 1 ? 'account' : `${otherAccounts} accounts`}.{' '}
              <button type="button" onClick={onShowOthers} style={sxw('padding:0;border:0;background:none;color:var(--mint);font:inherit;font-weight:700;cursor:pointer')}>See Pro billing →</button>
            </p>
          )}
        </section>
      </div>

      <section id="change" style={sxw(`margin-top:16px;${CARD}`)}>
        <div style={sxw('display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap')}>
          <h3 style={sxw(H3)}>{buying ? 'Choose a plan for this account' : 'Change billing period'}</h3>
          <span style={sxw('font-size:12px;color:var(--ink-faint)')}>Every plan includes all seven rules and the kill switch</span>
        </div>
        <div style={sxw('margin-top:14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:10px')}>
          {MT_UPGRADES.map((iv) => {
            const price = prices[iv];
            const months = MT_MONTHS[iv];
            const saving = prices.monthly * months - price;
            const isCur = !buying && iv === interval;
            const note = iv === 'monthly' ? 'Most flexible. Cancel any month.' : `${buyMoney(Math.round((price / months) * 100) / 100)} a month. Billed ${iv === 'yearly' ? 'once a year' : 'every 3 months'}.`;
            return (
              <div key={iv} data-mt-option={iv} style={sxw(`display:flex;flex-direction:column;gap:10px;padding:15px;border-radius:15px;background:${isCur ? 'color-mix(in srgb, var(--mint-solid) 6%, transparent)' : 'var(--surface-2)'};box-shadow:${isCur ? 'inset 0 0 0 1.5px var(--mint-solid)' : 'inset 0 0 0 1px var(--line-strong)'}`)}>
                <div style={sxw('display:flex;align-items:center;gap:8px;flex-wrap:wrap')}>
                  <span style={sxw('font-size:14px;font-weight:700')}>{MT_INTERVAL_NAME[iv]}</span>
                  {isCur && <span style={sxw("font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.08em;padding:4px 6px;border-radius:5px;background:var(--mint-tint);color:var(--mint)")}>{st === 'ending' ? 'ENDING' : 'CURRENT'}</span>}
                  {!isCur && saving > 0 && <span style={sxw("font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.08em;padding:4px 6px;border-radius:5px;background:var(--amber-tint);color:var(--amber)")}>{`SAVE ${buyMoney(saving)}`}</span>}
                </div>
                <div>
                  <span style={sxw("font:700 22px/1 'Space Grotesk',sans-serif;letter-spacing:-.025em")}>{buyMoney(price)}</span>{' '}
                  <span style={sxw('font-size:12px;color:var(--ink-3)')}>{PER[iv]}</span>
                </div>
                <div style={sxw('font-size:12px;line-height:1.45;color:var(--ink-2);min-height:34px')}>{note}</div>
                {buying ? (
                  <button type="button" data-mt-upgrade={iv} disabled={busy.startsWith('mt:')} onClick={() => checkout(iv)} style={sxw('min-height:42px;padding:10px;border:0;border-radius:10px;background:var(--mint-solid);color:var(--on-mint);font-size:13px;font-weight:700')}>
                    {busy === `mt:${iv}` ? 'Opening checkout…' : `Choose ${MT_INTERVAL_NAME[iv]} · ${buyMoney(price)}`}
                  </button>
                ) : isCur ? (
                  <button type="button" disabled style={sxw('min-height:42px;padding:10px;border:0;border-radius:10px;background:transparent;color:var(--ink-faint);font-size:13px;font-weight:700;cursor:default')}>Your plan</button>
                ) : viaRazorpay && iv !== 'yearly' ? (
                  <button type="button" data-mt-switch={iv} disabled={busy === `mt:${iv}`} onClick={() => manage(`mt:${iv}`, () => changeSubscriptionPlan({ accessToken, interval: iv, tradingAccountId: accountId }))} style={sxw('min-height:42px;padding:10px;border:0;border-radius:10px;background:var(--surface-3);color:var(--ink);font-size:13px;font-weight:700')}>
                    {busy === `mt:${iv}` ? 'Opening…' : `Switch to ${MT_INTERVAL_NAME[iv]}`}
                  </button>
                ) : (
                  <button type="button" onClick={() => openSupport(`Please switch my MetaTrader plan on ${account?.name ?? 'my MetaTrader account'} to ${MT_INTERVAL_NAME[iv]}.`)} style={sxw('min-height:42px;padding:10px;border:0;border-radius:10px;background:var(--surface-3);color:var(--ink);font-size:13px;font-weight:700')}>
                    {`Ask to switch to ${MT_INTERVAL_NAME[iv]}`}
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {!buying && (
          <p style={sxw('margin:12px 0 0;font-size:12.5px;color:var(--ink-faint)')}>
            {viaRazorpay
              ? `Switching asks you to approve AutoPay again. The first payment is on ${endDate ?? 'the day your plan ends'}.`
              : 'Switching a MetaTrader plan’s period is done by support for now: ask and it changes from your next renewal.'}
          </p>
        )}
      </section>
    </div>
  );
}

function Row({ k, v, fg = 'var(--ink)', bar, note, cta, navigate }) {
  return (
    <div>
      <div style={sxw('display:flex;justify-content:space-between;align-items:baseline;gap:10px')}>
        <span style={sxw('font-size:13px;color:var(--ink-2)')}>{k}</span>
        <span style={sxw(`font:700 14px/1 'Space Grotesk',sans-serif;color:${fg}`)}>{v}</span>
      </div>
      {bar && (
        <div style={sxw('margin-top:7px;height:5px;border-radius:999px;background:var(--surface-3);overflow:hidden')}>
          <div style={sxw(`height:100%;border-radius:999px;width:${bar.w};background:${bar.c}`)} />
        </div>
      )}
      {note && (
        <div style={sxw('margin-top:7px;display:flex;align-items:center;gap:8px;font-size:12px;color:var(--amber);flex-wrap:wrap')}>
          {note}
          {cta && (
            <button type="button" onClick={() => navigate(cta.to)} style={sxw('padding:0;border:0;background:none;color:var(--mint);font-size:12px;font-weight:700')}>
              {cta.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Detail({ k, v, muted }) {
  return (
    <div style={sxw('display:flex;justify-content:space-between;gap:14px;padding:9px 0;border-bottom:1px solid var(--line);font-size:13px')}>
      <span style={sxw('color:var(--ink-3)')}>{k}</span>
      <span style={sxw(`text-align:right;font-weight:600;color:${muted ? 'var(--ink-faint)' : 'var(--ink)'}`)}>{v}</span>
    </div>
  );
}

/** The project's inline-style helper, imported under a short name. */
function sxw(...args) {
  return sx(...args);
}
