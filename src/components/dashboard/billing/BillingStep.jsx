import MtConnectedProof from '../MtConnectedProof';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { createCheckoutSession, validateCoupon, fetchTrialEligibility } from '../../../api/paymentsApi';
import { startFreeTrial } from '../../../api/subscriptionApi';
import { activateMt } from '../../../api/exchangeCredentialsApi';
import { usePricingPlans } from '../../../api/pricingApi';

/** One empty list, so `plans` keeps its identity until the API answers. */
const NO_PLANS = [];
import { getInvitedBy } from '../../../api/referralApi';
import { bandSync, detectBand, formatMoney, planForBand } from '../../../lib/priceBands';
import { mtCurrency, mtPricesFor } from '../../../lib/mtPricing';
import { trackBilling } from '../../../lib/analytics';
import { useActiveOffer } from '../../../hooks/useActiveOffer';
import { offerCoversInterval, offerLabel, discountWording, offerPrice } from '../../../lib/siteOffer';

/* Months each payment covers, to spread a flat amount off into a per-month figure. */
const MONTHS = { monthly: 1, quarterly: 3, yearly: 12 };
import { MT_PROTECTIONS, PROTECTIONS, GLYPH, COUPON_REFUSAL } from './billingContent';
import NoticeCard from '../shell/NoticeCard';
import GuardReady from './GuardReady';
import CelebrationOverlay from '../CelebrationOverlay';
import { formatResumes } from '../shell/format';
import ConfettiBurst from './ConfettiBurst';
import StepsBar from '../shell/StepsBar';
import { Chip, ScoreRing } from '../../revenge/RevengeParts';
import { GRADE, PERIODS } from '../../revenge/revengeFormat';
import { getUserZone } from '../../../lib/userZone';

/**
 * Setup step 4 — the only screen in the product that asks for money.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * IT SELLS THE PROTECTIONS, NOT THE PRICE.
 *
 * What it replaced showed three messages that all said the same thing — a red
 * "billing is not set up" band, an amber "your guard is off" box, and a "set
 * up billing" heading — above three plan cards with no statement of what the
 * money buys. Repetition is not emphasis; it reads as nagging, and the plans
 * were being chosen blind.
 *
 * Now: one status band, a headline that is the user's own problem, and five
 * protections each shown as pain → fix → proof. The plan choice sits beside
 * them in a sticky panel, so the thing being bought and the price of it are
 * on screen together.
 * ──────────────────────────────────────────────────────────────────────────
 *
 * Built to reference/billing-setup.reference.dc.html. Colours, sizes, radii,
 * shadows and strings are copied from it exactly.
 */

function Glyph({ d, size = 15, width = 2 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {d.map((p) => <path key={p} d={p} />)}
    </svg>
  );
}

/* Setup's order since 27 Dec 2026: key, discipline score, rules, then the plan (SetupPage STEPS). */
const STEP_NAMES = ['Choose exchange', 'Connect key', 'Your discipline score', 'Set your rules', 'Get alerts', 'Choose plan'];
const PLAN_STEP = STEP_NAMES.indexOf('Choose plan');

/* Fallback only, when the pricing endpoint fails: the rupee plan, re-priced
   for the visitor's band like the real one (lib/priceBands). */
const PLAN_FALLBACK = {
  slug: 'pro',
  priceMonthly: 1299,
  intervals: [
    { interval: 'monthly', price: 1299, perMonth: 1299, savingsPct: 0 },
    { interval: 'quarterly', price: 3299, perMonth: 1100, savingsPct: 15 },
    { interval: 'yearly', price: 8999, perMonth: 750, savingsPct: 42 },
  ],
};

const PER = { monthly: 'per month', quarterly: 'per quarter', yearly: 'per year' };
const SUB = { monthly: 'Billed every month', quarterly: 'billed every 3 months', yearly: 'billed once a year' };
const NEXT = { monthly: 'every month', quarterly: 'every 3 months', yearly: 'every year' };
/* The offer for someone who has never started. What any given user actually
   gets comes from the server — see `trialDays` below. */
const TRIAL_DAYS = 3;

const fmtDay = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: getUserZone() });

/**
 * `setupCta` — Plan & billing renders this step before a key is verified
 * (s0, s2). A trial cannot start then, so the button names the step that is
 * actually next and goes there instead of to checkout.
 *
 * `stepsDone` — how many of the setup steps are finished (default: all before the plan;
 * everything but billing). Plan & billing passes fewer in s0/s2, so the
 * step list and the band never tick "Connect key" for a key that is not
 * connected.
 *
 * `onBack` — setup only: this step fills the screen, so it carries its own
 * way back to the revenge score. Plan & billing passes nothing.
 * `revenge` — the report setup just showed. With it, the way back is the
 * score itself: the reason for the trial, one tap from the button that
 * starts it. Without it (skipped, too few trades), a plain back link.
 */
/*
 * `mt` = { accountId }: the same page for a MetaTrader account (owner,
 * 28 Nov 2026). Seat prices for the visitor's band (rupees in India since
 * 4 Dec 2026, US dollars elsewhere), the MT pass in the Trial Plan row, the MT protections, no setup steps, no
 * coupons or offers (MT checkout takes none), checkout per MT account.
 */
export default function BillingStep({ onStarted, setupCta, stepsDone: stepsDoneIn, onBack, onEditRules, revenge, passUntil = null, mt = null, stepNames = STEP_NAMES, confirming = false, returnTo, keyConnected = false, signIn = false, rail = true, trialEnded = false, ready = null , mine = null}) {
  /* Setup passes its own step names and position (MetaTrader pays at step 3). */
  const names = stepNames;
  const last = names.length - 1;
  const stepsDone = stepsDoneIn ?? PLAN_STEP;
  const planSlug = mt ? 'mt' : 'pro';
  const navigate = useNavigate();
  const { user, session, refetchSubscription } = useAuth();
  // Stored list at once, then fresh (api/pricingApi). [] until the first-ever answer, as before.
  const plans = usePricingPlans() ?? NO_PLANS;
  const [mtBand, setMtBand] = useState(() => bandSync());
  useEffect(() => {
    if (!mt) return undefined;
    let on = true;
    detectBand().then((b) => on && setMtBand(b)).catch(() => {});
    return () => { on = false; };
  }, [mt]);
  /*
   * Monthly, not yearly.
   *
   * The reference defaulted to the longest commitment because it is the best
   * per-month price. But this is the first money conversation with someone
   * who signed up today, and a year preselected reads as the choice being
   * made for them. The saving is on screen for anyone who wants it.
   */
  /* THE FREE DAY (owner, 8 Dec 2026) replaces the paid Trial Plan: the first
     card, selected, while the server says this account has never had it.
     Otherwise monthly is selected and the card is not shown. */
  const freeTrialOn = user?.freeTrialAvailable === true;
  /* With an exchange connected the server gives the longer connect trial. */
  const freeTrialDays = (!mt && keyConnected && user?.connectTrialDays) || (user?.freeTrialDays ?? 1);
  const [plan, setPlan] = useState(() => (freeTrialOn ? 'tester' : 'monthly'));
  const pickedByHand = useRef(false);
  /* The moment it starts (owner, 8 Dec 2026): a celebration card, then on to
     rules — never back to this screen, which then reads as a sales page. */
  const [celebrate, setCelebrate] = useState(null); // { endsAt } once started
  /* A no-card trial running now (the free day): this screen is then about
     keeping the guard on afterwards, not about starting a trial. */
  const inFreeTrial = Boolean(user?.isTrial) && !user?.trialAutoRenews;
  useEffect(() => {
    if (pickedByHand.current) return;
    setPlan(freeTrialOn ? 'tester' : 'monthly');
  }, [freeTrialOn]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const rowRefs = useRef([]);
  const [openRows, setOpenRows] = useState([]);
  const [coupon, setCoupon] = useState('');
  /* null = not asked yet. Cleared whenever the code or the plan changes, so
     a discount can never be shown against a price it was not checked for. */
  const [applied, setApplied] = useState(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  /* The site offer is shown, not applied: it goes on when they press Apply
     (owner, 12 Nov 2026). `offerRun` counts presses so the applied animation
     replays each time it goes on. */
  const [offerOn, setOfferOn] = useState(false);
  const [offerRun, setOfferRun] = useState(0);
  /* Where the confetti bursts from: the Apply offer button, while it plays. */
  const [burstAt, setBurstAt] = useState(null);

  const toggleRow = (id) =>
    setOpenRows((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));


  /*
   * HOW MANY FREE DAYS THIS PERSON ACTUALLY GETS.
   *
   * Not TRIAL_DAYS. Checkout calls `trialDaysForUser`, which carries a
   * part-used trial across and gives nothing to one that has already ended —
   * so a hardcoded 7 here promised days the charge would not honour, and told
   * a lapsed trialist "₹0 today" before debiting them in full.
   *
   * `null` until it answers, and no day-count is stated before then: every
   * number on this screen is a promise about money.
   */
  const [trialDays, setTrialDays] = useState(null);
  useEffect(() => {
    const token = session?.access_token;
    if (!token || mt) return undefined;
    let alive = true;
    fetchTrialEligibility({ accessToken: token })
      .then((r) => { if (alive && typeof r?.trialDays === 'number') setTrialDays(r.trialDays); })
      .catch(() => { /* Stays null; the screen says "free trial" without a count. */ });
    return () => { alive = false; };
  }, [session?.access_token, mt]);
  useEffect(() => { trackBilling('billing_step_viewed', mt ? { venue: 'mt' } : undefined); }, [mt]);

  /* Rupees in India, US dollars elsewhere: the plan says which (pricingApi
     re-prices it for the visitor's band); checkout charges the same band. */
  const proPlan = useMemo(() => {
    if (mt) {
      const p = mtPricesFor(mtBand);
      const monthly = p.monthly;
      return {
        currency: mtCurrency(mtBand),
        intervals: ['monthly', 'quarterly', 'yearly'].map((interval) => {
          const perMonth = p[interval] / MONTHS[interval];
          return { interval, price: p[interval], perMonth, savingsPct: interval === 'monthly' ? 0 : (1 - perMonth / monthly) * 100 };
        }),
      };
    }
    const live = plans.find((p) => String(p.slug || '').toLowerCase() === 'pro');
    return live?.intervals?.length ? live : planForBand(PLAN_FALLBACK, bandSync());
  }, [plans, mt, mtBand]);
  const currency = proPlan.currency ?? 'INR';
  const isInr = currency === 'INR';
  const money = (n) => formatMoney(n, currency);

  /* Real prices win over the fallback; the layout does not change. */
  const options = useMemo(() => {
    const rows = proPlan.intervals ?? [];
    const fmt = (n) => formatMoney(n, proPlan.currency ?? 'INR');
    return ['monthly', 'quarterly', 'yearly']
      .map((id) => {
        const r = rows.find((x) => x.interval === id);
        if (!r || typeof r.price !== 'number') return null;
        return {
          id,
          name: id[0].toUpperCase() + id.slice(1),
          price: r.price,
          /* The per-month figure, carried so the savings badge and the
             subline can be recomputed when a coupon lands. Without it the
             comparison fell back to the full price and measured yearly's
             ₹8,999 against monthly's ₹1,299 — a negative saving, so no badge
             rendered at all. */
          perMonth: r.perMonth ?? r.price,
          per: PER[id],
          sub: id === 'monthly' ? SUB.monthly : `${fmt(r.perMonth)}/mo · ${SUB[id]}`,
          save: Math.round(r.savingsPct || 0),
          next: NEXT[id],
        };
      })
      .filter(Boolean);
  }, [proPlan]);

  const cur = options.find((o) => o.id === plan) ?? options[0];
  /* The free-trial card (slug kept as 'tester' from the old paid Trial Plan).
     Kept out of `options` so coupons, offers and savings stay about Pro alone. */
  const isPass = freeTrialOn && plan === 'tester';

  /*
   * A code they typed beats the one we carry for them.
   *
   * `checkoutCouponCode` is the referral or promo picked up from the link
   * that brought them here, and it was only ever applied on the pricing
   * page — so anyone who arrived through a referral and subscribed from
   * setup lost the attribution silently: they paid full price and the
   * referrer was never credited for a sale they made.
   */
  /* No codes or offers on MetaTrader (owner, 4 Dec 2026): each account
     costs us a MetaApi fee every month. The box is hidden and payments
     ignores any code it is sent. */
  const typed = mt ? '' : coupon.trim().toUpperCase();

  /*
   * THE SITE OFFER, OFFERED — AND CHECKED BEFORE IT IS SHOWN.
   *
   * When an offer is live for this visitor (useActiveOffer: loaded, in its
   * audience, not ended) and nothing else would be sent — no typed code, no
   * referral, no promo-link code — its code is validated for every interval,
   * the same calls Apply makes. A confirmed offer is shown as a card with its
   * own Apply button; prices change only once they press it (owner, 12 Nov
   * 2026 — it used to go on by itself). A code the server refuses is never
   * shown at all.
   */
  const { offer } = useActiveOffer();
  const offerCode =
    !mt && !typed && offer && options.some((o) => offerCoversInterval(offer, o.id)) ? offer.code : null;
  const [offerCheck, setOfferCheck] = useState(null);
  const intervalKey = options.map((o) => o.id).join(',');
  const token = session?.access_token;
  useEffect(() => {
    if (!offerCode || !token) return undefined;
    let alive = true;
    Promise.all(
      intervalKey.split(',').map((iv) =>
        validateCoupon({ accessToken: token, code: offerCode, planSlug, interval: iv })
          .then((res) => [iv, res])
          .catch(() => [iv, { valid: false, reason: 'LOOKUP' }]),
      ),
    ).then((results) => {
      if (!alive) return;
      const byInterval = Object.fromEntries(results);
      setOfferCheck({ code: offerCode, byInterval });
      trackBilling('billing_offer_checked', { code: offerCode, valid: Object.values(byInterval).some((r) => r?.valid) });
    });
    return () => { alive = false; };
  }, [offerCode, intervalKey, token, planSlug]);
  const offerVerified = offerCode && offerCheck?.code === offerCode ? offerCheck.byInterval : null;
  /* Good for at least one plan: worth showing. Good for the selected plan:
     what the card describes. */
  const offerAvailable = Boolean(offerVerified && Object.values(offerVerified).some((v) => v?.valid));
  const offerUsable = offerVerified?.[cur.id]?.valid ? offerVerified[cur.id] : null;
  const applyOffer = (e) => {
    const r = e?.currentTarget?.getBoundingClientRect?.();
    if (r) setBurstAt({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    setOfferOn(true);
    setOfferRun((n) => n + 1);
    trackBilling('billing_offer_applied', { code: offerCode, plan: cur.id });
  };
  const removeOffer = () => {
    setOfferOn(false);
    trackBilling('billing_offer_removed', { code: offerCode });
  };

  /* The offer is sent where it covers the plan, unless the server has
     already said no for this interval — a refused code is not passed on. */
  const offerVerdict = offerVerified?.[cur.id];
  const offerRefused = Boolean(offerVerdict && !offerVerdict.valid && offerVerdict.reason !== 'LOOKUP' && offerVerdict.reason !== 'UNSUPPORTED');
  /*
   * ONLY WHAT IS ON SCREEN IS SENT (owner, 21 Nov 2026): the code in the box,
   * or the offer they pressed Apply on. A referral or promo-link code saved
   * in this browser used to ride along unseen; a dead one ("PRODUCTHUNT")
   * then failed checkout with an empty coupon box. Anyone with a code types
   * it and presses Apply. A typed code the server refused is not sent.
   */
  const autoCoupon = offerOn && !offerRefused && offer?.code && offerCoversInterval(offer, cur.id) ? offer.code : undefined;
  const typedVerdict = applied?.code === typed ? applied.byInterval?.[cur.id] : null;
  const typedRefused = Boolean(typedVerdict && !typedVerdict.valid && typedVerdict.reason !== 'LOOKUP' && typedVerdict.reason !== 'UNSUPPORTED');
  const effectiveCoupon = (typed && !typedRefused ? typed : undefined) || autoCoupon || undefined;
  /* Checkout applies a live offer by itself when no code is sent. Someone who
     left it off saw list price, so tell it not to (payments: skipOffer). */
  const skipOffer = !effectiveCoupon && !offerOn;

  /*
   * CHECKED AGAINST EVERY INTERVAL, NOT JUST THE SELECTED ONE.
   *
   * A Dodo discount carries `restricted_to`, so a code can be real for
   * monthly and meaningless for yearly. Checking only the selected plan meant
   * the other two rows showed full price with no way to tell whether that was
   * the truth or just something we had not asked about — and switching plan
   * silently dropped a discount that may well have applied.
   *
   * Three calls on one deliberate click is a fair price for every row on
   * screen being a number we have actually verified.
   */
  const verified = typed
    ? (applied && applied.code === typed ? applied.byInterval : null)
    : offerOn ? offerVerified : null;
  const priceOf = (option) => {
    const v = verified?.[option.id];
    return v?.valid ? offerPrice(option.price, v) ?? option.price : option.price;
  };

  /*
   * THE SAVING AND THE PER-MONTH FIGURE ARE DERIVED, SO THEY MOVE TOO.
   *
   * "SAVE 42%" is yearly's per-month price against monthly's. A coupon that
   * takes 10% off everything leaves that ratio untouched — but one that is
   * good for monthly only does not: yearly at ₹750/mo against a discounted
   * ₹1,169 is 36% cheaper, not 42%. Leaving the badge alone would advertise a
   * saving the customer cannot get, on the screen where they are choosing
   * between exactly these three numbers.
   */
  const perMonthOf = (option) => {
    const v = verified?.[option.id];
    const base = option.perMonth ?? option.price;
    if (!v?.valid) return base;
    /* A flat amount comes off each payment, so per month it is spread over
       the months that payment covers. */
    if (v.amountOff) return base - v.amountOff / (MONTHS[option.id] ?? 1);
    return base * (1 - v.percentOff / 100);
  };
  const monthlyBaseline = perMonthOf(options.find((o) => o.id === 'monthly') ?? options[0]);
  const savingOf = (option) => {
    if (option.id === 'monthly' || !monthlyBaseline) return 0;
    const pct = Math.round((1 - perMonthOf(option) / monthlyBaseline) * 100);
    /* A discount that makes a longer plan the worse deal shows no badge
       rather than a negative one. */
    return pct > 0 ? pct : 0;
  };

  const discount = verified?.[cur.id]?.valid ? verified[cur.id] : null;
  const payable = priceOf(cur);
  /* Whole rupees or dollars and cents; null when the plan's length is unknown. */
  const perDay = (() => {
    const days = { monthly: 30, quarterly: 91, yearly: 365 }[cur?.id];
    if (!days || !(payable > 0)) return null;
    const v = payable / days;
    return isInr ? Math.round(v) : Math.round(v * 100) / 100;
  })();
  /* Refused for this plan, but good for another — a different sentence from
     "we don't recognise that code", and the one that keeps someone looking at
     the other two rows instead of hunting for a typo. */
  const refusal = verified?.[cur.id] && !verified[cur.id].valid ? verified[cur.id].reason : null;
  /* The chip: the offer, verified for the selected plan, and nothing typed. */
  const offerApplied = !typed && offerOn && offerUsable ? offerUsable : null;

  /* A typed code the server accepted for at least one plan. Locked so the
     price on screen can't drift from the code it was checked for. */
  const codeLocked = typed && applied?.code === typed && Object.values(applied.byInterval).some((v) => v?.valid);
  const removeCode = () => {
    trackBilling('billing_coupon_removed', { code: typed });
    // Taking the friend's referral off means no referral discount at all:
    // checkout must not put it back on by itself (payments skipReferral).
    if (invited && typed === invited.code) setReferralRemoved(true);
    setCoupon('');
    setCodeOpen(true); // keep the box open for another code
    setApplied(null);
    requestAnimationFrame(() => document.getElementById('bs-coupon')?.focus());
  };

  const apply = async (preset) => {
    const code = (typeof preset === 'string' ? preset : coupon).trim().toUpperCase();
    if (!code || couponBusy) return;
    setCouponBusy(true);
    try {
      const results = await Promise.all(
        options.map((o) =>
          validateCoupon({ accessToken: session?.access_token, code, planSlug, interval: o.id })
            .then((res) => [o.id, res])
            /* One interval failing must not throw away the other two. */
            .catch(() => [o.id, { valid: false, reason: 'LOOKUP' }]),
        ),
      );
      const byInterval = Object.fromEntries(results);
      setApplied({ code, byInterval });
      trackBilling('billing_coupon_applied', { code, valid: Boolean(byInterval[cur.id]?.valid) });
    } finally {
      setCouponBusy(false);
    }
  };

  /*
   * A FRIEND'S REFERRAL, SHOWN (owner, 21 Nov 2026). Someone who signed up
   * through a friend's link is owed the referral discount, and checkout used
   * to add it unseen: ₹1,299 here, less on the payment page. Now the friend's
   * code goes into the box and is checked like any code, so the price here is
   * the price they pay, with "Referral from Rahul M." above it and Remove to
   * take it off. Only when the box is empty and they have not removed it.
   */
  const [invited, setInvited] = useState(null);
  const couponRef = useRef(coupon);
  useEffect(() => { couponRef.current = coupon; }, [coupon]);
  const [referralRemoved, setReferralRemoved] = useState(false);
  const invitedTried = useRef(false);
  useEffect(() => {
    const t = session?.access_token;
    if (!t || mt || invitedTried.current || options.length === 0) return;
    invitedTried.current = true;
    getInvitedBy({ accessToken: t })
      .then((inv) => {
        if (!inv?.code) return;
        setInvited(inv);
        // Something typed meanwhile wins; the friend's code waits behind it.
        if (couponRef.current.trim()) return;
        setCoupon(inv.code);
        apply(inv.code);
      })
      .catch(() => { /* no line shown; checkout still applies the referral */ });
    // apply reads options at call time; this runs once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.access_token, options.length]);
  const showInvited = Boolean(invited && typed === invited.code);

  /*
   * Dates from the real trial length, in the user's own zone (lib/userZone). "Today" is when the guard comes
   * on; the charge is TRIAL_DAYS later.
   *
   * THE REMINDER ROW IS DELIBERATELY ABSENT. trialEmail.ts selects on
   * `source = 'free'`, and a mandate-backed trial is `source = 'payment'` —
   * so no reminder is sent for the trial this screen starts. Promising one
   * here would be a lie told at the exact moment someone is deciding to trust
   * us with a recurring mandate.
   * TODO: add the row, and the "we email you two days before" sentence, once
   * the sweep covers payment-sourced trials.
   */
  const today = new Date();
  /* The free window this user actually gets. Unknown until the server
     answers; zero for a trial that has already run out. */
  /* Unknown (the call failed or has not answered) reads as NO free trial: the
     free trial ended on 9 Nov 2026 and production answers 0, so "free trial"
     on an unanswered call was a promise checkout would not keep — on what is
     now the first payment screen (30 Nov 2026). Legacy days still show once
     the answer arrives. */
  const freeDays = mt ? 0 : trialDays ?? 0;
  const charged = !isPass && freeDays === 0;
  const chargeOn = new Date(today.getTime() + (freeDays ?? TRIAL_DAYS) * 86400000);

  const pick = (id) => {
    pickedByHand.current = true;
    setPlan(id);
    trackBilling('billing_plan_selected', { plan: id });
  };

  /* Arrow keys move the selection, as a radio group must. */
  const onKey = (e, i) => {
    const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = (i + d + options.length) % options.length;
    pick(options[next].id);
    rowRefs.current[next]?.focus();
  };

  const afterCelebration = () => {
    setCelebrate(null);
    // Setup moves on to rules; on its own page, setup opens at the next step.
    if (onStarted) onStarted('free_trial');
    else navigate('/dashboard/setup');
  };

  const start = async () => {
    if (setupCta) { navigate(setupCta.to); return; }
    if (busy) return;
    setBusy(true);
    setError('');
    const chosen = isPass ? 'free_trial' : cur.id;
    trackBilling('billing_trial_start_clicked', { plan: chosen, coupon: isPass ? null : effectiveCoupon ?? null });
    if (isPass) {
      // No checkout: the day starts now, on our side (subscription-service).
      try {
        const started = await startFreeTrial({ accessToken: session?.access_token });
        // A MetaTrader account connected before the plan step switches on now.
        if (mt?.accountId) await activateMt({ accessToken: session?.access_token, accountId: mt.accountId }).catch(() => {});
        trackBilling('billing_trial_started', { plan: chosen });
        setCelebrate({ endsAt: started?.endsAt ?? null });
        // Read the plan behind the card, so whatever is next already knows.
        refetchSubscription?.();
      } catch (e) {
        const reason = e?.message || 'Could not start your free trial. Please try again.';
        trackBilling('billing_trial_failed', { reason });
        setError(reason);
        await refetchSubscription?.();
      } finally {
        setBusy(false);
      }
      return;
    }
    try {
      const res = await createCheckoutSession(mt
        ? { accessToken: session?.access_token, planSlug: 'mt', interval: cur.id, tradingAccountId: mt.accountId, couponCode: effectiveCoupon }
        : {
          accessToken: session?.access_token,
          planSlug: 'pro',
          // From setup: come back to setup (the key is next), not Plan & billing.
          returnTo,
          interval: cur.id,
          couponCode: effectiveCoupon,
          skipOffer,
          // They took the friend's referral off: checkout must not re-add it.
          skipReferral: referralRemoved && !effectiveCoupon,
        });
      if (!res?.checkoutUrl) throw new Error('Could not open checkout. Please try again.');
      trackBilling('billing_trial_started', { plan: chosen });
      onStarted?.(chosen);
      window.location.href = res.checkoutUrl;
    } catch (e) {
      const reason = e?.message || 'Could not open checkout. Please try again.';
      trackBilling('billing_trial_failed', { reason });
      setError(reason);
      setBusy(false);
    }
  };

  // Only once access is KNOWN (null until /me answers — AuthContext): an
  // unanswered or failed /me is not "guard off".
  const guardOff = !mt && user?.access != null && !(user?.isTrial || user?.access === 'active');

  return (
    <div style={{ color: 'var(--ink)', fontSize: 14 }}>
      <CelebrationOverlay
        open={Boolean(celebrate)}
        onClose={afterCelebration}
        kicker="Free trial started"
        headline="Your guard is on"
        sub={`Everything is switched on${celebrate?.endsAt ? ` until ${formatResumes(celebrate.endsAt)}` : ' for 24 hours'}. No card, nothing to cancel. Next: set your rules and alerts.`}
        cta="Set my rules"
        autoDismissMs={9000}
      />
      {/* ONE status band, and no button on it: the panel's button is the only
          action on this page. */}
      {passUntil && (
        <div style={{ maxWidth: 1220, margin: '0 auto', paddingTop: 22 }}>
          <NoticeCard
            title={`Your Trial Plan runs until ${fmtDay(new Date(passUntil))}.`}
            body="Nothing renews. Choose a plan below to keep your guard on after that."
          />
        </div>
      )}
      {confirming && (
        <div style={{ maxWidth: 1220, margin: '0 auto', paddingTop: 22 }}>
          <NoticeCard title="Confirming your payment…" body="This takes a few seconds. The next step opens by itself." />
        </div>
      )}
      {/* Not in setup's "guard is ready" view: the headline says it, and this
          band read as the opposite of the card beside it (27 Dec 2026). */}
      {/* Nor beside their own guard card once it says On or Off itself. A
          card that reads "Ready to turn on" (never paid) still needs it. */}
      {guardOff && !ready && (!mine || mine.status === 'ready') && (
        <div style={{ maxWidth: 1220, margin: '0 auto', paddingTop: 22 }}>
          <NoticeCard
            title="Your guard is off."
            body={keyConnected
              ? `${signIn ? 'Delta is' : 'Your key is'} connected, but nothing is enforced until you finish this step.`
              : stepsDone === 0
                ? 'You can choose your plan now. Your guard switches on once you add an account and connect its key.'
                : `You can choose your plan now. Your guard switches on once ${signIn ? 'Delta' : 'your key'} is connected.`}
          />
        </div>
      )}

      <div style={{ maxWidth: 1220, margin: '0 auto', padding: '26px 0 80px' }}>
        {/* Plan & billing shows the same picker without the setup rail
            (owner, 8 Dec 2026: "show the plan directly"). */}
        {rail && <StepsBar names={names} at={Math.min(stepsDone, last)} done={names.map((_, i) => i < Math.min(stepsDone, last))} style={{ margin: 0 }} />}
        {rail && <ol className="steps-lg bs-rail" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: 0, padding: 0, listStyle: 'none' }}>
          {names.map((name, i) => {
            const done = i < Math.min(stepsDone, last);
            const current = i === Math.min(stepsDone, last);
            return (
              <li key={name} className="bs-step" data-done={done ? '1' : '0'} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span
                  aria-current={current ? 'step' : undefined}
                  style={{ width: 26, height: 26, borderRadius: 8, display: 'grid', placeItems: 'center', background: done ? 'var(--mint-solid)' : current ? 'var(--ink)' : 'transparent', color: done ? 'var(--on-mint)' : current ? 'var(--bg)' : 'var(--ink-3)', font: "700 12px/1 'Space Grotesk',sans-serif", boxShadow: done ? 'none' : current ? '0 0 0 4px var(--line-strong)' : 'inset 0 0 0 1px var(--line-strong)' }}
                >
                  {done ? '✓' : i + 1}
                </span>
                <span className={`bs-step__label${current ? ' bs-step__label--here' : ''}`} style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap', color: current ? 'var(--ink)' : done ? 'var(--ink-2)' : 'var(--ink-3)' }}>{name}</span>
                {i < last && <span aria-hidden className="bs-step__bar" style={{ width: 14, height: 1, background: 'var(--line-strong)' }} />}
              </li>
            );
          })}
        </ol>}
        {/* Connect first (4 Dec 2026): the proof they just saw, as one quiet
            line under the steps (owner chose the slim strip, 5 Dec 2026). */}
        {mt?.preview && (
          <div style={{ marginTop: 16 }}>
            <MtConnectedProof preview={mt.preview} variant="strip" />
          </div>
        )}


        {/* The hero lives in the left column so the panel starts at the top
            of the row, level with the headline, instead of below it. The
            space to the right of a 720px headline was empty and the panel was
            230px further down the page than it needed to be. */}
        <div style={{ marginTop: 22, display: 'flex', gap: 26, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 460px', minWidth: 0 }}>
          {/*
            * Tightened from the reference's 40px and four lines of sub.
            * At real viewport widths the headline wrapped to two full lines and
            * the sub to three, so the first protection card started below the
            * fold — on the one screen whose whole job is to show what the money
            * buys. The sentence about running on our servers is not lost: card
            * one makes the same point where it is being demonstrated.
            */}
          <div style={{ marginTop: 0, marginBottom: 22, maxWidth: 720 }}>
            {onBack && (revenge && !ready ? <ScoreReminder report={revenge} onBack={onBack} /> : (
              <button type="button" onClick={onBack} className="bs-back" style={{ display: 'inline-flex', alignItems: 'center', gap: 7, margin: '0 0 16px', padding: '7px 12px 7px 10px', border: '1px solid var(--line-strong)', borderRadius: 999, background: 'var(--surface)', color: 'var(--ink-2)', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
                <span aria-hidden>←</span> Back
              </button>
            ))}
            {/* In setup the step bar above already says where they are. */}
            {!ready && <div className="steps-lg" style={{ font: '700 11.5px/1 Manrope,sans-serif', letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--mint)' }}>
              {rail ? `Step ${Math.min(stepsDone, last) + 1} of ${last + 1}${mt ? ' · MetaTrader' : stepsDone >= last ? ' · Last step' : ''}` : 'Plan & billing'}
            </div>}
            <h1 style={{ margin: '10px 0 0', font: "600 clamp(24px,2.4vw,28px)/1.14 'Space Grotesk',sans-serif", letterSpacing: '-.03em', textWrap: 'pretty' }}>
              {inFreeTrial && !freeTrialOn && charged
                ? (
                  /* Paying on the free day charges today (owner, 10 Dec 2026). */
                  <>
                    Go Pro and{' '}
                    <span style={{ color: 'var(--mint)' }}>keep your guard on</span>
                  </>
                )
                : inFreeTrial && !freeTrialOn
                ? (
                  <>
                    Keep your guard on{' '}
                    <span style={{ color: 'var(--mint)' }}>after your free trial</span>
                  </>
                )
                : ready && isPass
                ? (
                  /* Setup, free trial picked (owner, 27 Dec 2026): they built it, now they switch it on. */
                  <>
                    Your guard is ready.{' '}
                    <span style={{ color: 'var(--mint)' }}>Turn it on free for {freeTrialDays === 1 ? '24 hours' : `${freeTrialDays} days`}.</span>
                  </>
                )
                : ready && !trialEnded
                ? (
                  /* Setup, a paid plan picked: the button says "Pay … and turn on my guard". */
                  <>
                    Your guard is ready.{' '}
                    <span style={{ color: 'var(--mint)' }}>Turn it on today.</span>
                  </>
                )
                : freeTrialOn
                ? (
                  <>
                    Start your{' '}
                    <span style={{ color: 'var(--mint)' }}>{freeTrialDays === 1 ? 'free day' : `${freeTrialDays}-day free trial`}</span>
                  </>
                )
                : trialEnded
                ? (
                  /* Free trial used, never paid (owner, 26 Dec 2026): Plan &
                     billing shows the plans, not an empty plan card. */
                  <>
                    {user?.trialFirstLock ? 'Your guard held its first lock.' : 'Your free trial has ended.'}{' '}
                    <span style={{ color: 'var(--mint)' }}>Turn your guard back on</span>
                  </>
                )
                : charged
                ? 'Don’t buy this unless you’re a serious trader'
                : (
                  /* Lead with what they get, not the chore: a trial, not "billing". */
                  <>
                    Start your{' '}
                    <span style={{ color: 'var(--mint)' }}>
                      {freeDays == null ? 'free trial' : `${freeDays}-day free trial`}
                    </span>
                  </>
                )}
            </h1>
            {/* The price of today is the first thing people look for here, so
                it is said as a number. Sat outside the charged check, this line
                once told lapsed trialists "nothing is charged today" directly
                under a headline that was about to charge them. The date only
                appears once the server has said how many days are free. */}
            {!freeTrialOn && (
            <p style={{ margin: '10px 0 0', fontSize: 14, lineHeight: 1.55, color: 'var(--ink-2)', textWrap: 'pretty' }}>
              {charged && inFreeTrial && !mt ? (
                <>
                  {user?.trialEndsAt ? <>Your free trial ends {user?.trialEndsAtFirstLock ? 'the morning after your first lock, or ' : ''}{formatResumes(user.trialEndsAt)}. </> : null}
                  Pay now and your guard stays on with no break. Cancel any time.
                </>
              ) : trialEnded && !mt ? (
                <>{user?.trialFirstLock ? 'Your free trial has ended. ' : ''}Your rules and trades are saved. Pro switches your guard back on today. Cancel any time.</>
              ) : charged ? (
                <>
                  {mt ? (mt.preview ? 'Your MetaTrader account is already connected, so protection switches on as soon as you pay. ' : 'Each plan covers one MetaTrader account; you connect it right after paying. ') : 'Pro switches your guard on today. '}
                  Cancel any time.
                </>
              ) : (
                <>
                  {inFreeTrial && user?.trialEndsAt && (
                    <>Your free trial runs until {formatResumes(user.trialEndsAt)}. Choose a plan now and nothing changes when it ends. </>
                  )}
                  <b style={{ color: 'var(--mint)' }}>Pay {money(0)} today</b>
                  {freeDays == null
                    ? ' · cancel any time.'
                    : ` · ${money(payable)} on ${fmtDay(chargeOn)} · cancel any time before.`}
                </>
              )}
            </p>
            )}

          </div>
            {/* Hidden on a phone. On a laptop the list sits beside the plans
                and costs nothing; stacked, it is five accordions and a
                paragraph between the headline and the price, and the price is
                what someone opened this screen to see. The headline still
                makes the argument, and the protections are one tap away in
                the product they are about to have. */}
            {ready && (
              <GuardReady accessToken={session?.access_token} accountId={ready.accountId} accountName={ready.accountName} venueName={ready.venueName} currency={ready.currency} revenge={revenge} onEditRules={onEditRules ?? onBack} extras={!mt} />
            )}
            {/* Plan & billing, account connected (29 Dec 2026): the same card,
                THEIR guard and THEIR rules, in place of the general feature
                list. What they are paying to keep is on the page in their own
                numbers. `mine.status` says whether it is on or off right now. */}
            {!ready && mine && (
              <GuardReady accessToken={session?.access_token} accountId={mine.accountId} accountName={mine.accountName} venueName={mine.venueName} currency={mine.currency} revenge={null} status={mine.status} onEditRules={() => navigate('/dashboard/rules')} extras={!mt} />
            )}
            <div className="bs-protections" hidden={Boolean(ready || mine)}>
              {/*
                * Summary always, detail on demand. Someone who already knows
                * why they are here never opens a row; someone weighing it can
                * read the case for the one protection that worries them without
                * the other four arguing at the same time.
                *
                * Rows open independently rather than one-at-a-time: closing
                * something the user did not ask to close is the more annoying
                * of the two behaviours.
                */}
              {/*
                * NO CARD AROUND THE LIST.
                *
                * The plan panel is the taller column by some 400px. With a
                * bordered card here, the left side was a box that stopped dead
                * two-thirds of the way down beside a panel that carried on —
                * which reads as something failing to render rather than as a
                * column of content that is simply shorter.
                *
                * Stretching it instead would spread five rows across a
                * thousand pixels. Taking the box away removes the edge that was
                * drawing attention to the difference: text ending where it ends
                * needs no explanation.
                */}
              <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 0 }}>
                {(mt ? MT_PROTECTIONS : PROTECTIONS).map((p, i) => {
                  const open = openRows.includes(p.id);
                  return (
                    <li key={p.id} style={{ borderTop: i === 0 ? 0 : '1px solid var(--line)' }}>
                      <button
                        type="button"
                        onClick={() => toggleRow(p.id)}
                        aria-expanded={open}
                        aria-controls={`prot-${p.id}`}
                        style={{ width: '100%', display: 'flex', gap: 12, padding: '13px 6px', alignItems: 'flex-start', background: 'transparent', border: 0, color: 'var(--ink)', textAlign: 'left' }}
                      >
                        <span aria-hidden style={{ flex: 'none', width: 28, height: 28, borderRadius: 9, background: 'var(--mint-tint)', color: 'var(--mint)', boxShadow: 'inset 0 0 0 1px var(--mint-line)', display: 'grid', placeItems: 'center', marginTop: 1 }}>
                          <Glyph d={GLYPH[p.glyph]} />
                        </span>
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <span style={{ display: 'block', fontSize: 13.5, fontWeight: 700, letterSpacing: '-.005em' }}>{p.title}</span>
                          <span style={{ display: 'block', marginTop: 2, fontSize: 12.5, lineHeight: 1.5, color: 'var(--ink-2)' }}>{p.body}</span>
                        </span>
                        <span
                          aria-hidden
                          style={{ flex: 'none', marginTop: 6, color: 'var(--ink-3)', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .18s ease' }}
                        >
                          <Glyph d={['M6 9l6 6 6-6']} size={14} />
                        </span>
                      </button>

                      {open && (
                        <div id={`prot-${p.id}`} style={{ padding: '0 6px 14px 50px', display: 'grid', gap: 7 }}>
                          <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5, color: 'var(--ink-2)' }}>
                            <b style={{ color: 'var(--red)', fontWeight: 700 }}>Pain:</b> {p.pain}
                          </p>
                          {/* No "Fix:" label — the summary above already is
                              the fix. This line is what the summary cannot
                              carry: the caveat, or the specific. */}
                          <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5, color: 'var(--ink)' }}>{p.detail}</p>
                          {p.note && (
                            <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.45, color: 'var(--ink-3)' }}>{p.note}</p>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>

              <p style={{ margin: '12px 2px 0', fontSize: 12, lineHeight: 1.55, color: 'var(--ink-3)' }}>
                {mt ? 'All five come with every plan, for this MetaTrader account. Plans only change how often you pay.' : 'All five come with every plan. Plans only change how often you pay.'}
              </p>
            </div>
          </div>

          {/* Sticky belongs to the two-column arrangement only. Once the
              panel wraps below the list it is the last thing on the page, and
              pinning it there left a screen of empty space above it. The
              class drops `position: sticky` at the same width the columns
              stack — see index.css. */}
          <aside className="bs-panel" style={{ flex: '1 1 340px', maxWidth: 440, minWidth: 0 }}>
            <div style={{ position: 'relative', overflow: 'hidden', padding: 22, borderRadius: 24, color: 'var(--ink)', background: 'var(--surface)', boxShadow: 'inset 0 0 0 1px var(--mint-line),var(--glow-mint)' }}>
              <div aria-hidden style={{ position: 'absolute', width: 360, height: 360, left: -140, top: -200, borderRadius: '50%', background: 'radial-gradient(circle,color-mix(in srgb, var(--mint-solid) 18%, transparent),transparent 66%)', pointerEvents: 'none' }} />
              <div style={{ position: 'relative' }}>
                <h2 style={{ margin: 0, font: "600 20px/1.2 'Space Grotesk',sans-serif", letterSpacing: '-.02em' }}>Choose how you pay</h2>
                <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--ink-2)' }}>Same protection on every option.</p>

                <div role="radiogroup" aria-label="How you pay" style={{ marginTop: 16, display: 'grid', gap: 9 }}>
                  {freeTrialOn && (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isPass}
                    tabIndex={isPass ? 0 : -1}
                    onClick={() => pick('tester')}
                    data-free-trial-row
                    style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 13, minHeight: 68, padding: '13px 15px', border: 0, borderRadius: 15, background: isPass ? 'color-mix(in srgb, var(--mint-solid) 8%, transparent)' : 'var(--surface-2)', boxShadow: isPass ? 'inset 0 0 0 1.5px var(--mint-solid)' : 'inset 0 0 0 1px var(--line-strong)', color: 'var(--ink)', textAlign: 'left', transition: 'background .15s ease' }}
                  >
                    <span aria-hidden style={{ flex: 'none', width: 20, height: 20, borderRadius: '50%', boxShadow: isPass ? 'inset 0 0 0 2px var(--mint-solid)' : 'inset 0 0 0 2px var(--line-strong)', display: 'grid', placeItems: 'center' }}>
                      <span style={{ width: 10, height: 10, borderRadius: '50%', background: isPass ? 'var(--mint-solid)' : 'transparent' }} />
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 14, fontWeight: 700 }}>Free trial</span>
                        <span style={{ font: "700 9.5px/1 'JetBrains Mono',monospace", letterSpacing: '.06em', padding: '4px 6px', borderRadius: 5, background: 'var(--mint-tint)', color: 'var(--mint)' }}>{freeTrialDays === 1 ? '1 DAY' : `${freeTrialDays} DAYS`}</span>
                      </span>
                      <span style={{ display: 'block', marginTop: 3, fontSize: 12, color: 'var(--ink-faint)' }}>Everything on · no card needed</span>
                    </span>
                    <span style={{ flex: 'none', textAlign: 'right' }}>
                      <span style={{ display: 'block', font: "700 18px/1 'Space Grotesk',sans-serif", letterSpacing: '-.02em', color: 'var(--mint)' }}>Free</span>
                      <span style={{ display: 'block', marginTop: 4, fontSize: 11, color: 'var(--ink-faint)' }}>{freeTrialDays === 1 ? '24 hours' : `${freeTrialDays} days`}</span>
                    </span>
                  </button>
                  )}
                  {options.map((o, i) => {
                    const on = !isPass && cur.id === o.id;
                    return (
                      <button
                        key={o.id}
                        ref={(el) => { rowRefs.current[i] = el; }}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        tabIndex={on ? 0 : -1}
                        onClick={() => pick(o.id)}
                        onKeyDown={(e) => onKey(e, i)}
                        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 13, minHeight: 68, padding: '13px 15px', border: 0, borderRadius: 15, background: on ? 'color-mix(in srgb, var(--mint-solid) 8%, transparent)' : 'var(--surface-2)', boxShadow: on ? 'inset 0 0 0 1.5px var(--mint-solid)' : 'inset 0 0 0 1px var(--line-strong)', color: 'var(--ink)', textAlign: 'left', transition: 'background .15s ease' }}
                      >
                        <span aria-hidden style={{ flex: 'none', width: 20, height: 20, borderRadius: '50%', boxShadow: on ? 'inset 0 0 0 2px var(--mint-solid)' : 'inset 0 0 0 2px var(--line-strong)', display: 'grid', placeItems: 'center' }}>
                          <span style={{ width: 10, height: 10, borderRadius: '50%', background: on ? 'var(--mint-solid)' : 'transparent' }} />
                        </span>
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontSize: 14, fontWeight: 700 }}>{o.name}</span>
                            {savingOf(o) > 0 && (
                              <span style={{ font: "700 9.5px/1 'JetBrains Mono',monospace", letterSpacing: '.06em', padding: '4px 6px', borderRadius: 5, background: 'var(--mint-tint)', color: 'var(--mint)' }}>{`SAVE ${savingOf(o)}%`}</span>
                            )}
                          </span>
                          <span style={{ display: 'block', marginTop: 3, fontSize: 12, color: 'var(--ink-faint)' }}>
                            {o.id === 'monthly' ? o.sub : `${money(Math.round(perMonthOf(o)))}/mo · ${SUB[o.id]}`}
                          </span>
                        </span>
                        <span style={{ flex: 'none', textAlign: 'right' }}>
                          {/* Each row prices itself from its own verdict, so a
                              code that is real for monthly and not for yearly
                              shows exactly that. */}
                          {verified?.[o.id]?.valid ? (
                            <span key={`p${offerRun}`} className={!typed ? 'bs-price-drop' : undefined} style={{ display: 'block', font: "700 18px/1 'Space Grotesk',sans-serif", letterSpacing: '-.02em', fontVariantNumeric: 'tabular-nums' }}>
                              <span style={{ marginRight: 7, fontSize: 13, fontWeight: 600, color: 'var(--ink-faint)', textDecoration: 'line-through' }}>{money(o.price)}</span>
                              <span style={{ color: 'var(--mint)' }}>{money(priceOf(o))}</span>
                            </span>
                          ) : (
                            <span style={{ display: 'block', font: "700 18px/1 'Space Grotesk',sans-serif", letterSpacing: '-.02em', fontVariantNumeric: 'tabular-nums' }}>{money(o.price)}</span>
                          )}
                          <span style={{ display: 'block', marginTop: 4, fontSize: 11, color: 'var(--ink-faint)' }}>{o.per}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/*
                  * THE OFFER, TO APPLY (owner, 12 Nov 2026).
                  *
                  * Shown only once the server has confirmed it for at least
                  * one plan, and never on the Trial Plan. Before Apply the
                  * rows show list price and checkout is told to leave the
                  * offer off; after it, the rows reprice and the card turns
                  * into the applied chip, with a way back out.
                  */}
                {offerAvailable && !isPass && !typed && !offerApplied && (
                  <div
                    data-offer-card
                    style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 11, padding: '11px 12px', borderRadius: 14, background: 'color-mix(in srgb, var(--mint-solid) 6%, var(--surface-2))', boxShadow: 'inset 0 0 0 1px var(--mint-line)', border: '1px dashed var(--mint-line)' }}
                  >
                    <span aria-hidden className="bs-offer-tag" style={{ flex: 'none', width: 32, height: 32, borderRadius: 10, display: 'grid', placeItems: 'center', background: 'var(--mint-tint)', color: 'var(--mint)' }}>
                      <Glyph d={['M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L2 12V2h10l8.6 8.6a2 2 0 010 2.8z', 'M7 7h.01']} size={16} width={2.2} />
                    </span>
                    <span style={{ flex: '1 1 auto', minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>{`${offerLabel(offer)} available`}</span>
                      <span style={{ display: 'block', marginTop: 2, fontSize: 12, color: 'var(--ink-2)' }}>
                        {offerUsable ? discountWording(offerUsable) : 'Not on this plan — pick another to use it'}
                        {' · '}
                        <span style={{ font: "700 11px/1 'JetBrains Mono',monospace", letterSpacing: '.08em', color: 'var(--mint)' }}>{offerCode}</span>
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={applyOffer}
                      disabled={!offerUsable}
                      data-offer-apply
                      style={{ flex: 'none', minHeight: 38, padding: '0 14px', border: 0, borderRadius: 11, background: 'var(--mint-solid)', color: 'var(--on-mint)', fontSize: 13, fontWeight: 800, opacity: offerUsable ? 1 : 0.45 }}
                    >
                      Apply offer
                    </button>
                  </div>
                )}
                {burstAt && <ConfettiBurst key={`burst${offerRun}`} at={burstAt} onDone={() => setBurstAt(null)} />}
                {offerApplied && !isPass && (
                  <div
                    key={`chip${offerRun}`}
                    data-offer-chip
                    className="bs-offer-pop"
                    role="status"
                    style={{ position: 'relative', marginTop: 12, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '9px 12px', borderRadius: 12, background: 'var(--mint-tint)', boxShadow: 'inset 0 0 0 1px var(--mint-line)', color: 'var(--mint)', fontSize: 12.5, fontWeight: 700, lineHeight: 1.35 }}
                  >
                    {/* A short burst from the tick: decoration only. */}
                    <span aria-hidden className="bs-offer-burst">
                      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <i key={i} style={{ '--a': `${i * 45}deg` }} />)}
                    </span>
                    <span className="bs-offer-tick" style={{ display: 'grid', placeItems: 'center' }}>
                      <Glyph d={['M5 13l4 4L19 7']} size={14} width={2.6} />
                    </span>
                    <span style={{ flex: '1 1 auto', minWidth: 0 }}>
                      {`${offerLabel(offer)} applied · ${discountWording(offerApplied)}`}
                    </span>
                    <span style={{ font: "700 11px/1 'JetBrains Mono',monospace", letterSpacing: '.08em', padding: '4px 7px', borderRadius: 6, background: 'color-mix(in srgb, var(--mint-solid) 14%, transparent)' }}>{offerCode}</span>
                    <button
                      type="button"
                      onClick={removeOffer}
                      style={{ flex: 'none', padding: '2px 0', border: 0, background: 'none', color: 'var(--ink-3)', fontSize: 12, fontWeight: 600, textDecoration: 'underline' }}
                    >
                      Remove
                    </button>
                  </div>
                )}

                {/* No "what happens next" box on any option (owner, 9 Nov 2026):
                    the price, the note under the button and the coupon line
                    already say what is charged and when. */}

                {/*
                  * A coupon field, hidden until asked for.
                  *
                  * An empty box labelled "promo code" on a checkout is a
                  * standing hint that someone else is paying less, and people
                  * leave to go looking for one. Behind a link it is there for
                  * whoever has a code and invisible to everyone else.
                  *
                  * It does not claim the code is valid. Dodo accepts an
                  * unknown code silently, so the only honest moment to say it
                  * worked is the checkout page, where they will see the
                  * amount.
                  */}
                {/* Codes are offered on every option but only ever reach a paid
                    plan: a discount on the Trial Plan would be the free trial
                    again by another name (payments refuses them too). */}
                {/* Hidden while the free trial is picked; on a paid plan a small
                    "Have a code?" link (owner, 27 Dec 2026, reversing the
                    always-open box of 9 Nov): an empty box sends people off to
                    hunt for a code. Open by itself when a code is already in it. */}
                {!mt && !isPass && !(codeOpen || typed || showInvited) && (
                  <button type="button" onClick={() => { setCodeOpen(true); requestAnimationFrame(() => document.getElementById('bs-coupon')?.focus()); }}
                    style={{ marginTop: 12, padding: 0, border: 0, background: 'none', color: 'var(--ink-3)', fontSize: 12.5, fontWeight: 600, textDecoration: 'underline', cursor: 'pointer' }}>
                    Have a code?
                  </button>
                )}
                {!mt && !isPass && (codeOpen || typed || showInvited) && (
                <div style={{ marginTop: 14 }}>
                    <div>
                      <label htmlFor="bs-coupon" style={{ display: 'block', fontSize: 11.5, color: 'var(--ink-faint)', marginBottom: 6 }}>
                        {showInvited ? (
                          <span data-invited-by style={{ color: 'var(--mint)', fontWeight: 600 }}>Referral from {invited.name}</span>
                        ) : 'Coupon code'}
                      </label>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <input
                          id="bs-coupon"
                          value={coupon}
                          readOnly={Boolean(codeLocked)}
                          aria-describedby={codeLocked ? 'bs-coupon-status' : undefined}
                          onChange={(e) => { setCoupon(e.target.value); setApplied(null); }}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply(); } }}
                          placeholder="Enter code"
                          autoCapitalize="characters"
                          spellCheck={false}
                          style={{ flex: 1, minWidth: 0, minHeight: 44, padding: '11px 13px', border: 0, borderRadius: 12, background: 'var(--surface-2)', boxShadow: `inset 0 0 0 1px ${discount ? 'var(--mint-line)' : 'var(--line-input)'}`, color: 'var(--ink)', font: "600 13px/1 'JetBrains Mono',monospace", letterSpacing: '.06em', textTransform: 'uppercase' }}
                        />
                        {codeLocked ? (
                          /* Applied: the field locks and the one action left is
                             taking it off (owner, 16 Nov 2026). */
                          <button
                            type="button"
                            onClick={removeCode}
                            aria-label={`Remove code ${typed}`}
                            style={{ flex: 'none', minHeight: 44, padding: '0 14px', border: 0, borderRadius: 12, background: 'transparent', boxShadow: 'inset 0 0 0 1px var(--line-strong)', color: 'var(--ink-2)', fontSize: 13, fontWeight: 700 }}
                          >
                            Remove
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={apply}
                            disabled={!coupon.trim() || couponBusy}
                            style={{ flex: 'none', minHeight: 44, padding: '0 14px', border: 0, borderRadius: 12, background: 'var(--surface-3)', boxShadow: 'inset 0 0 0 1px var(--line-strong)', color: 'var(--ink)', fontSize: 13, fontWeight: 700, opacity: !coupon.trim() || couponBusy ? 0.5 : 1 }}
                          >
                            {couponBusy ? 'Checking…' : 'Apply'}
                          </button>
                        )}
                      </div>

                      {!typed ? (
                        <p style={{ margin: '7px 0 0', fontSize: 11.5, lineHeight: 1.45, color: 'var(--ink-faint)' }}>
                          {offerApplied
                            ? `A code you enter here replaces the ${offerLabel(offer).toLowerCase()}.`
                            : 'Have a code? Press Apply to see the new price.'}
                        </p>
                      ) : discount ? (
                        <p id="bs-coupon-status" style={{ margin: '7px 0 0', fontSize: 11.5, lineHeight: 1.45, color: 'var(--mint)' }}>
                          <span aria-hidden="true">✓ </span>{discount.amountOff ? `₹${discount.amountOff.toLocaleString('en-IN')} off` : `${discount.percentOff}% off`} applied.{' '}
                          {discount.cycles
                            ? `Covers your first ${discount.cycles === 1 ? 'payment' : `${discount.cycles} payments`}, then the full price.`
                            : 'Applies to every renewal.'}
                        </p>
                      ) : refusal ? (
                        <p role="alert" style={{ margin: '7px 0 0', fontSize: 11.5, lineHeight: 1.45, color: refusal === 'UNSUPPORTED' || refusal === 'LOOKUP' ? 'var(--ink-faint)' : 'var(--red)' }}>
                          {COUPON_REFUSAL[refusal] ?? COUPON_REFUSAL.UNKNOWN}
                        </p>
                      ) : (
                        <p style={{ margin: '7px 0 0', fontSize: 11.5, lineHeight: 1.45, color: 'var(--ink-faint)' }}>
                          Press Apply to see the new price. It is applied at checkout either way.
                        </p>
                      )}
                    </div>
                </div>
                )}

                <div style={{ marginTop: 18, display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
                  <span style={{ fontSize: 13, color: 'var(--ink-2)' }}>Due today</span>
                  {/* Not a constant: someone whose free week is used is charged
                      in full today, and this line said ₹0 to them too. */}
                  <span style={{ font: "700 30px/1 'Space Grotesk',sans-serif", letterSpacing: '-.03em', color: charged ? 'var(--ink)' : 'var(--mint)' }}>{isPass ? money(0) : charged ? money(payable) : money(0)}</span>
                </div>

                {/* The price as a day (29 Dec 2026): the number a trader weighs
                    against one bad trade. Only when something is charged. */}
                {!isPass && charged && perDay != null && (
                  <p data-per-day="1" style={{ margin: '6px 0 0', fontSize: 12.5, color: 'var(--ink-3)', textAlign: 'right' }}>
                    That is about <b style={{ color: 'var(--ink-2)' }}>{money(perDay)} a day</b>
                  </p>
                )}

                <button
                  type="button"
                  onClick={start}
                  disabled={busy}
                  className="bs-cta"
                  style={{ marginTop: 14, width: '100%', minHeight: 54, padding: 15, border: 0, borderRadius: 14, background: 'var(--mint-solid)', color: 'var(--on-mint)', fontSize: 15, fontWeight: 800, boxShadow: 'var(--glow-mint)', opacity: busy ? 0.75 : 1 }}
                >
                  {setupCta
                    ? setupCta.label
                    : busy
                    ? (isPass || !charged ? 'Starting your trial…' : 'Opening checkout…')
                    : isPass
                      ? 'Turn on my guard free'
                      : inFreeTrial && charged
                      ? `Pay ${money(payable)} and keep my guard on`
                      : charged
                      ? `Pay ${money(payable)} and turn on my guard`
                      : inFreeTrial
                      ? `Keep it on · ${cur.name}`
                      : `Start ${freeDays == null ? 'free trial' : `${freeDays} day${freeDays === 1 ? '' : 's'} free`} · ${cur.name}`}
                </button>

                {error && (
                  <p role="alert" style={{ margin: '10px 0 0', fontSize: 12.5, lineHeight: 1.5, color: 'var(--red)', textAlign: 'center' }}>{error}</p>
                )}

                {/* No promise of a reminder email: none is sent for a
                    payment-sourced trial. See the TODO above. */}
                {setupCta ? (
                  <p style={{ margin: '11px 0 0', fontSize: 12, lineHeight: 1.5, color: 'var(--ink-faint)', textAlign: 'center' }}>
                    Cancel any time in Plan &amp; billing.
                  </p>
                ) : isPass ? (
                  <p data-free-trial-note="1" style={{ margin: '12px 0 0', fontSize: 11.5, lineHeight: 1.55, color: 'var(--ink-2)', textAlign: 'left' }}>
                    No card, no AutoPay, nothing to cancel. Your free {freeTrialDays === 1 ? 'day' : `${freeTrialDays} days`} starts{' '}
                    {mt ? 'now and covers this MetaTrader account' : keyConnected ? `now, and ${signIn ? 'Delta' : 'your key'} is already connected, so the guard is on straight away` : 'now'}.
                    {' '}When it ends, your guard switches off until you choose a plan. Your rules stay saved. One free trial per person.
                    {/* As the engine does it (enforcementGuard.canEnforceLock, credentials.shouldLoad): rule locks
                        need a live plan, a kill switch the trader armed runs to its end. */}
                    {' '}If you are locked when it ends, a lock from your rules stops being enforced; a kill switch you turned on yourself keeps running until its timer ends.
                  </p>
                ) : (
                  /*
                   * WHAT THE BANK SCREEN WILL SAY, BEFORE IT SAYS IT.
                   *
                   * We say ₹0 today; the UPI app then shows a ₹1 check and
                   * "up to ₹15,000". Read cold, that is a bait-and-switch at
                   * the moment of trust. Card AutoPay is set to the plan's
                   * own price (payments: mandateFloor); UPI keeps its own
                   * ceiling, which we cannot change, so we name it. No
                   * promise the ₹1 is refunded until Dodo confirms it, and
                   * no "a day before": the bank decides the notice.
                   */
                  <p data-autopay-note="1" style={{ margin: '12px 0 0', fontSize: 11.5, lineHeight: 1.55, color: 'var(--ink-2)', textAlign: 'left' }}>
                    {isInr ? (
                      <>
                        Your bank or UPI app will ask you to approve AutoPay for {money(payable)} {cur.per}. UPI may also show a ₹1 check and a limit of
                        {' '}&ldquo;up to ₹15,000&rdquo; &mdash; that&rsquo;s UPI&rsquo;s standard ceiling, not what we charge.
                        {!charged && freeDays != null ? ` First charge ${fmtDay(chargeOn)}.` : ''} Your bank tells you before every debit.
                        {' '}Cancel any time in Plan &amp; billing or your UPI app.
                      </>
                    ) : (
                      <>
                        Charged in US dollars: {money(payable)} {cur.per}{mt ? ', plus any sales tax or VAT your country charges, shown at checkout' : ''}.
                        {!charged && freeDays != null ? ` First charge ${fmtDay(chargeOn)}.` : ''} Cancel any time in Plan &amp; billing.
                      </>
                    )}
                  </p>
                )}
                {/* Three short reassurances, last thing in the panel. */}
                {!setupCta && !isPass && charged && (
                  <ul data-trust-row="1" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', margin: '14px 0 0', padding: '12px 0 0', listStyle: 'none', borderTop: '1px solid var(--line)', fontSize: 12, fontWeight: 600, color: 'var(--ink-2)' }}>
                    {['Cancel any time', 'Secure checkout', isInr ? 'No extra charges' : null].filter(Boolean).map((t) => (
                      <li key={t} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <svg aria-hidden width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--mint)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7" /></svg>
                        {t}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </aside>
        </div>

      </div>
    </div>
  );
}

/* Setup's free-trial step: the score they just saw, small, as the way back.
   The whole card is the button — a 52px ring is an easy target on a phone. */
function ScoreReminder({ report, onBack }) {
  const grade = report.grade ? GRADE[report.grade] : null;
  const period = PERIODS.find((p) => p.months === report.months)?.label;
  return (
    <button
      type="button"
      onClick={onBack}
      aria-label={`Back to your revenge score: ${report.score} out of 100`}
      className="bs-back"
      style={{ display: 'flex', alignItems: 'center', gap: 14, width: '100%', maxWidth: 620, margin: '0 0 22px', padding: '12px 16px 12px 12px', border: '1px solid var(--line)', borderRadius: 16, background: 'var(--surface)', boxShadow: 'var(--shadow-card)', textAlign: 'left', cursor: 'pointer', color: 'var(--ink)' }}
    >
      <ScoreRing score={report.score} tone={grade?.tone ?? 'neutral'} size={52} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ font: "600 10.5px/1 'JetBrains Mono',monospace", letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--ink-faint)' }}>
            Your revenge score{period ? ` · ${period}` : ''}
          </span>
          {grade && <Chip tone={grade.tone}>{grade.label}</Chip>}
        </span>
        {report.verdict && (
          <span style={{ display: 'block', marginTop: 6, fontSize: 13.5, lineHeight: 1.4, fontWeight: 600, color: 'var(--ink-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {report.verdict}
          </span>
        )}
      </span>
      <span style={{ flex: 'none', fontSize: 12.5, fontWeight: 700, color: 'var(--mint)' }}>
        <span aria-hidden>←</span><span className="bs-back__cta"> See my report</span>
      </span>
    </button>
  );
}
