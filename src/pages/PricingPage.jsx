import { useEffect, useRef, useState } from 'react';
import { useSEO } from '../hooks/useSEO';
import { motion, AnimatePresence } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import FAQ from '../components/landing/FAQ';
import { cachedPricingPlans, getPricingPlans } from '../api/pricingApi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/common/ToastProvider';
import { createCheckoutSession } from '../api/paymentsApi';
import { trialDaysOnOffer, trialOfferLine, firstChargeDate } from '../lib/trialOffer';
import { getPendingCheckoutPlan, clearPendingCheckoutPlan, normalizePlanSlugForMatch, getPendingCheckoutInterval, normalizeInterval, BILLING_INTERVALS } from '../lib/checkoutIntent';
import { trackCheckoutStarted } from '../lib/analytics';
import { checkoutCouponCode } from '../lib/checkoutCoupon';
import { useActiveOffer } from '../hooks/useActiveOffer';
import { offerCoversInterval, offerLabel, offerPrice, firstPeriodLabel, discountWording } from '../lib/siteOffer';
import { bandSync, currencyForBand, formatMoney, testerPriceFor, TESTER_DAYS } from '../lib/priceBands';
import { paidCheckoutEligibility, isPaidPlan } from '../lib/planLimits';
import { MtPricingCards, MtTrialStrip } from '../components/pricing/MtPricing';
import { MT_INCLUDED } from '../lib/mtPricingContent';
import { mtMoney, mtPassPrice } from '../lib/mtPricing';

/**
 * The code to send to checkout.
 *
 * An influencer referral WINS over a platform promo: the referral both discounts
 * the customer and attributes commission, so preferring the promo would silently
 * cost an influencer their payout.
 *
 * The platform promo is applied automatically rather than left for the customer
 * to paste on Dodo's page. Dodo SILENTLY IGNORES an unrecognised or missing
 * code — no warning, no error — so a customer who saw "10% off" in the banner
 * and forgot to type it is simply charged full price and has no idea. Sending
 * it ourselves is what makes the banner's promise true.
 */
/* Lives in lib/checkoutCoupon.js so the setup flow's billing step can send
   the same code. Imported AND re-exported: this page calls it, and its test
   has always imported it from this module. */
export { checkoutCouponCode };

// ─── Per-plan visual theming ─────────────────────────────────────────────────
const PLAN_THEME = {
  free: {
    border: 'from-slate-700/35 via-slate-700/15 to-slate-800/10',
    glow: null,
    iconBg: 'rgba(100,116,139,0.12)',
    iconColor: '#94a3b8',
    badgeBg: 'rgba(100,116,139,0.10)',
    badgeBorder: 'rgba(100,116,139,0.22)',
    badgeText: '#94a3b8',
    tagline: 'Start with a 3-day Trial Plan, then choose a plan.',
    ctaBg: 'rgba(255,255,255,0.06)',
    ctaBorder: 'rgba(255,255,255,0.08)',
    ctaText: '#e2e8f0',
    ctaHoverBg: 'rgba(255,255,255,0.10)',
    checkColor: '#94a3b8',
  },
  pro: {
    border: 'from-accent/55 via-accent/22 to-accent/06',
    glow: 'rgba(0,212,170,0.16)',
    iconBg: 'rgba(0,212,170,0.14)',
    iconColor: '#00d4aa',
    badgeBg: 'rgba(0,212,170,0.14)',
    badgeBorder: 'rgba(0,212,170,0.30)',
    badgeText: '#00d4aa',
    tagline: 'For traders who can\'t afford another bad day.',
    ctaGradient: 'linear-gradient(135deg, #00d4aa 0%, #10b981 100%)',
    ctaText: '#07090f',
    ctaShadow: '0 4px 20px rgba(0,212,170,0.30)',
    checkColor: '#00d4aa',
  },
  proplus: {
    border: 'from-violet-500/55 via-violet-500/22 to-violet-500/06',
    glow: 'rgba(139,92,246,0.14)',
    iconBg: 'rgba(139,92,246,0.14)',
    iconColor: '#a78bfa',
    badgeBg: 'rgba(139,92,246,0.14)',
    badgeBorder: 'rgba(139,92,246,0.30)',
    badgeText: '#c4b5fd',
    tagline: 'When discipline isn\'t optional anymore.',
    ctaGradient: 'linear-gradient(135deg, #8b5cf6 0%, #d946ef 100%)',
    ctaText: '#ffffff',
    ctaShadow: '0 4px 20px rgba(139,92,246,0.28)',
    checkColor: '#a78bfa',
  },
};

const PLAN_ICONS = {
  free: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
    </svg>
  ),
  pro: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
    </svg>
  ),
  proplus: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M13 10V3L4 14h7v7l9-11h-7z" />
    </svg>
  ),
};

function planKey(name = '') {
  return name.toLowerCase().replace(/\s|\+/g, '');
}

function planKeyFromApi(raw, name, index) {
  const slug = raw?.slug;
  if (slug != null && String(slug).trim() !== '') return normalizePlanSlugForMatch(slug);
  return planKey(name || `Plan ${index + 1}`);
}

function normalizePlan(raw, index) {
  const name = raw.name || `Plan ${index + 1}`;
  const key = planKeyFromApi(raw, name, index);
  const featureList = Array.isArray(raw.features)
    ? raw.features
    : Array.isArray(raw.features?.cardFeatures)
      ? raw.features.cardFeatures
      : [];
  const normalizedFeatures = featureList
    .map((f) =>
      typeof f === 'string'
        ? { text: f, included: true }
        : {
            text: f?.text || '',
            included: f?.included !== false,
            lockedTier: f?.lockedTier || null,
            comingSoon: Boolean(f?.comingSoon),
            highlight: Boolean(f?.highlight),
          },
    )
    .filter((f) => f.text);
  const monthlyPrice = Number(raw.priceMonthly ?? raw.monthlyPrice ?? 0);
  const ctaLink = raw.features?.ctaLink || (key === 'free' ? '/signup' : `/signup?plan=${key}`);
  // Billing intervals from the API; a plan without them (or Free) is monthly only.
  const intervals = Array.isArray(raw.intervals) && raw.intervals.length
    ? raw.intervals.map((iv) => ({ interval: normalizeInterval(iv.interval), price: Number(iv.price) || 0, perMonth: Number(iv.perMonth) || 0, savingsPct: Number(iv.savingsPct) || 0 }))
    : [{ interval: 'monthly', price: monthlyPrice, perMonth: monthlyPrice, savingsPct: 0 }];

  return {
    id: raw.id || key || `${index}`,
    key,
    name,
    monthlyPrice,
    intervals,
    // INR in India, USD elsewhere — set by pricingApi for the visitor's band.
    currency: raw.currency || 'INR',
    band: raw.band || (raw.currency && raw.currency !== 'INR' ? null : 'in'),
    refundDays: Number(raw.features?.refundDays) || 7,
    cta: raw.features?.cta || (key === 'free' ? 'Get Started Free' : `Start ${name} Plan`),
    ctaLink,
    primary: Boolean(raw.features?.primary ?? (key === 'pro')),
    badge: raw.features?.badge || null,
    limitations: Array.isArray(raw.features?.limitations) ? raw.features.limitations : [],
    features: normalizedFeatures,
  };
}

// ─── What one plan includes ──────────────────────────────────────────────────
// Written here rather than read from the plan's API feature list: that list is
// eight flat bullets and left out half the product (the manual kill switch,
// the warning before the limit, the events calendar). Every line below is
// checked against what the engine and dashboard actually do — the stop-loss
// and drawdown rules alert rather than close, so they're listed as alerts.
const INCLUDED = [
  {
    group: 'Protection',
    items: [
      ['Automatic kill switch', 'Break a rule and our servers close your positions and block new orders, whether you trade on the web, the app or a bot.'],
      ['Manual kill switch', 'Feel the tilt coming? Lock yourself out for 3, 6 or 12 hours. There is no cancel button.'],
      ['Every rule', 'Daily loss limit, daily profit target, max trades per day, cooldown after losses in a row, risk per trade.'],
      ['A warning before the limit', 'A heads-up as you near your daily loss limit, before anything is closed.'],
      ['Rules that hold', 'Your rules lock at your first trade of the day and stay locked until the reset.'],
      ['Alerts on Telegram and email', 'Every breach and lock, plus stop-loss and drawdown alerts.'],
    ],
  },
  {
    group: 'Insight',
    items: [
      ['Trade journal', 'Every trade recorded on its own, with performance analytics and a P&L calendar.'],
      ['Behaviour ledger', 'Revenge trades, overtrading and broken rules, and what they cost you.'],
      ['Economic calendar', 'High-impact events like CPI, FOMC and payrolls, in your own timezone.'],
    ],
  },
  {
    group: 'Tax & accounts',
    items: [
      ['Indian tax centre', 'Your financial year rebuilt from exchange fills, with the F&O and VDA readings side by side.'],
      ['Unlimited trading accounts', 'Delta Exchange, CoinDCX, Shark and Exness. One subscription covers them all.'],
      ['3 financial years of history', 'The current year and the two before, for your journal and your tax.'],
      ['Priority support', 'Replies from the people who build it.'],
    ],
  },
];

/* The venues line by region (lib/venueRegions.js): CoinDCX and Shark are India only; no crypto outside India for now (owner, 3 Dec 2026). */
const ACCOUNTS_BY_REGION = {
  in: 'Delta Exchange, CoinDCX, Shark and Exness. One subscription covers them all.',
  global: 'Exness. One subscription covers every Exness account you connect.',
};

function IncludedPanel({ checkColor, groups = INCLUDED, region }) {
  return (
    <div className="rounded-[1.5rem] border px-6 py-7 md:px-8" style={{ borderColor: 'rgba(255,255,255,0.07)', backgroundColor: 'rgba(255,255,255,0.02)' }}>
      <p className="text-[11px] font-bold uppercase tracking-[0.16em] mb-6" style={{ color: 'rgba(0,212,170,0.75)' }}>Everything is included, on every interval</p>
      <div className="grid gap-8 md:grid-cols-3 md:gap-10">
        {groups.map((g) => (
          <div key={g.group}>
            <h3 className="text-[13px] font-semibold text-white mb-4">{g.group}</h3>
            <ul className="space-y-4">
              {g.items.map(([title, rawBody]) => {
                const body = title === 'Unlimited trading accounts' ? ACCOUNTS_BY_REGION[region] ?? rawBody : rawBody;
                return (
                <li key={title} className="flex items-start gap-2.5">
                  <span className="mt-0.5 inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: `${checkColor}1a` }}>
                    <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 20 20" style={{ color: checkColor }} aria-hidden>
                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-medium leading-snug" style={{ color: '#e2e8f0' }}>{title}</span>
                    <span className="block text-[12.5px] leading-relaxed mt-0.5" style={{ color: '#7a8aa1' }}>{body}</span>
                  </span>
                </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

/** "₹0 today · ₹1,299 on 18 Oct" over "Cancel any time before" — two lines on purpose, so it never breaks mid-phrase. */
function OfferLine({ text, color }) {
  const [now, rest] = text.split(' · cancel');
  return (
    <p className="mt-2 text-center text-[11.5px] leading-relaxed" style={{ color }}>
      {now}
      {rest != null && <><br />Cancel{rest}</>}
    </p>
  );
}

// ─── Trust badge strip ───────────────────────────────────────────────────────
const TRUST_BADGES = [
  {
    icon: (
      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
      </svg>
    ),
    label: ({ money }) => `${money(testerPriceFor(bandSync()).price)} for a 3-day pass`,
  },
  {
    icon: (
      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    label: 'Cancel any time',
  },
  {
    icon: (
      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
      </svg>
    ),
    label: ({ isInr }) => (isInr ? 'Incl. 18% GST' : 'Price includes tax'),
  },
];

const MT_BADGES = [
  { icon: TRUST_BADGES[0].icon, label: ({ isInr }) => `${mtMoney(mtPassPrice(isInr ? 'in' : 'a'), isInr ? 'in' : 'a')} for a 3-day pass` },
  { icon: TRUST_BADGES[1].icon, label: 'Cancel any time' },
  { icon: TRUST_BADGES[2].icon, label: 'Per MetaTrader account' },
];

/**
 * Plans as the page lists them. Force canonical Free → Pro → Pro+ order
 * regardless of API/DB sortOrder; anything unknown lands at the end. There is
 * one plan: the API still returns the legacy Free row for old accounts, but
 * showing it here contradicted every other page ("One plan") and promised a
 * card-free tier that no longer exists.
 */
function listedPlans(apiPlans) {
  const ORDER = { free: 0, pro: 1, proplus: 2 };
  const normalized = apiPlans.map(normalizePlan).filter((p) => p.key !== 'free');
  normalized.sort((a, b) => (ORDER[a.key] ?? 99) - (ORDER[b.key] ?? 99));
  return normalized;
}

export default function PricingPage() {
  useSEO({
    title: 'Pricing: Crypto, Exness & MetaTrader Plans',
    description: 'One plan with every rule for your crypto and Exness accounts; MetaTrader is per account. Monthly, quarterly or yearly, in your local price.',
    url: 'https://tradeguardx.com/pricing',
  });
  /* The list this browser saw last, at once (4 Dec 2026): starting from []
     made the first render drop every card, pull the FAQ up into view and
     push it back down when the API answered (PageSpeed CLS 0.3 on pricing).
     The fresh list from the API still replaces it. */
  const [plans, setPlans] = useState(() => listedPlans(cachedPricingPlans() ?? []));
  /* Rupees in India, US dollars elsewhere (lib/priceBands). Until the plans
     load, the best guess from this device, so a ₹/$ flip never shows. */
  const currency = plans[0]?.currency ?? currencyForBand(bandSync());
  const money = (n) => formatMoney(n, currency);
  const isInr = currency === 'INR';
  const taxNote = isInr ? 'incl. 18% GST' : 'incl. tax';
  /* The Trial Plan price for this visitor's band (lib/priceBands). */
  const passBand = isInr ? 'in' : plans[0]?.band ?? (bandSync() === 'in' ? 'a' : bandSync());
  const testerPrice = testerPriceFor(passBand).price;
  const [isLoading, setIsLoading] = useState(() => plans.length === 0);
  const [loadError, setLoadError] = useState('');
  const [checkoutKey, setCheckoutKey] = useState(null);
  /**
   * The site offer from the admin panel (useActiveOffer): null until the API
   * and the visitor's band have answered, outside its audience, and after it
   * ends — so the cards show list price until an offer is known to apply.
   *
   * A referral or `?promo=` code takes precedence at checkout, so offer
   * prices are hidden when one is present rather than promising a discount
   * that loses.
   */
  const { offer } = useActiveOffer();
  /* An India-only offer is restricted in Dodo to the INR products — never
     shown against a dollar price it would not apply to. */
  const activePromo = offer && (offer.audience === 'all' || currency === 'INR') ? offer : null;
  /** The offer price for one interval, or null when the offer does not cover it. */
  const offerPriceFor = (iv, price) =>
    activePromo && offerCoversInterval(activePromo, iv) && price > 0 ? offerPrice(price, activePromo) : null;
  const { session, user, subscription, subscriptionLoading } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [interval, setInterval_] = useState(() => {
    try {
      const fromUrl = new URLSearchParams(window.location.search).get('interval');
      // Yearly is the default view: the first price a visitor sees is ₹750/mo.
      if (fromUrl) return normalizeInterval(fromUrl);
      try { if (sessionStorage.getItem('tgx_pending_checkout_plan')) return getPendingCheckoutInterval(); } catch { /* ignore */ }
      return 'yearly';
    } catch { return 'yearly'; }
  });
  /* Crypto exchanges or MetaTrader (owner, 28 Nov 2026). `?platform=mt` opens
     on MetaTrader, so the /metatrader page can link straight here. */
  const [platform, setPlatform] = useState(() => {
    try { return new URLSearchParams(window.location.search).get('platform') === 'mt' ? 'mt' : 'crypto'; } catch { return 'crypto'; }
  });
  const isMt = platform === 'mt';
  const choosePlatform = (next) => {
    setPlatform(next);
    try {
      const u = new URL(window.location.href);
      if (next === 'mt') u.searchParams.set('platform', 'mt');
      else u.searchParams.delete('platform');
      window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash);
    } catch { /* ignore */ }
  };
  /** Price line for a card on the selected interval; monthly-only plans ignore the toggle. */
  const priceFor = (plan, iv = interval) => plan.intervals.find((x) => x.interval === iv) || plan.intervals[0];
  /*
   * One plan sold on several intervals: on a wide screen the intervals ARE
   * the choice, so they sit side by side as three cards and the toggle goes
   * away. Phones keep the toggle and one card — three stacked cards there
   * push "what's included" a long way down.
   */
  const intervalView = plans.length === 1 && plans[0].intervals.length > 1;

  /** `iv` is the interval of the card that was clicked; the toggle's when omitted. */
  async function handlePaidPlanCta(plan, iv = interval) {
    if (plan.key === 'free') { navigate(plan.ctaLink); return; }
    if (!session?.access_token) { navigate(signupLink(plan, iv)); return; }
    const elig = paidCheckoutEligibility(user?.billingPlan, plan.key);
    const compOnSameTier = elig.reason === 'current' && user?.subscriptionSource !== 'payment';
    if (!elig.allowed && !compOnSameTier) {
      if (elig.reason === 'current') toast.error('Already on this plan', 'You are already subscribed to this tier.');
      else if (elig.reason === 'downgrade') toast.info('Change plan in Billing', 'To switch to a lower tier, use Billing → manage subscription.');
      return;
    }
    setCheckoutKey(plan.key);
    try {
      const res = await createCheckoutSession({
        accessToken: session.access_token,
        planSlug: plan.key,
        interval: plan.intervals.length > 1 ? iv : 'monthly',
        couponCode: checkoutCouponCode({ interval: iv, multiInterval: plan.intervals.length > 1, offer }),
      });
      const url = res?.checkoutUrl;
      if (url) { trackCheckoutStarted(plan.key); window.location.href = url; return; }
      throw new Error('No checkout URL returned');
    } catch (err) {
      toast.error('Checkout failed', err?.message || 'Please try again.');
    } finally {
      setCheckoutKey(null);
    }
  }

  /* The Trial Plan: one payment, 3 days, nothing renews. No codes apply. */
  async function handleTesterCta() {
    if (!session?.access_token) { navigate('/signup?plan=tester'); return; }
    setCheckoutKey('tester');
    try {
      const res = await createCheckoutSession({ accessToken: session.access_token, planSlug: 'tester' });
      const url = res?.checkoutUrl;
      if (url) { trackCheckoutStarted('tester'); window.location.href = url; return; }
      throw new Error('No checkout URL returned');
    } catch (err) {
      toast.error('Checkout failed', err?.message || 'Please try again.');
    } finally {
      setCheckoutKey(null);
    }
  }

  const resumeCheckoutRef = useRef(false);
  /* Read through a ref: the offer usually lands while this resume is in
     flight, and as an effect dependency it would cancel the redirect. If it
     has not loaded yet no code is sent, and the server applies the offer. */
  const offerRef = useRef(offer);
  useEffect(() => { offerRef.current = offer; }, [offer]);

  useEffect(() => {
    if (isLoading || loadError || plans.length === 0 || !session?.access_token) return;
    if (subscriptionLoading) return;
    const pending = getPendingCheckoutPlan();
    if (!pending || pending === 'free') return;
    if (pending === 'tester') {
      if (resumeCheckoutRef.current) return;
      resumeCheckoutRef.current = true;
      clearPendingCheckoutPlan();
      void handleTesterCta();
      return;
    }
    const pendingN = normalizePlanSlugForMatch(pending);
    const plan = plans.find((p) => normalizePlanSlugForMatch(p.key) === pendingN);
    if (!plan) { clearPendingCheckoutPlan(); return; }
    if (plan.key === 'free') return;
    const resumeElig = paidCheckoutEligibility(user?.billingPlan, plan.key);
    if (!resumeElig.allowed && !(resumeElig.reason === 'current' && user?.subscriptionSource !== 'payment')) { clearPendingCheckoutPlan(); return; }
    if (resumeCheckoutRef.current) return;
    resumeCheckoutRef.current = true;
    let cancelled = false;
    setCheckoutKey(plan.key);
    (async () => {
      try {
        const res = await createCheckoutSession({
          accessToken: session.access_token,
          planSlug: plan.key,
          interval: plan.intervals.length > 1 ? interval : 'monthly',
          couponCode: checkoutCouponCode({ interval, multiInterval: plan.intervals.length > 1, offer: offerRef.current }),
        });
        if (cancelled) return;
        const url = res?.checkoutUrl;
        if (url) { clearPendingCheckoutPlan(); trackCheckoutStarted(plan.key); window.location.href = url; return; }
        throw new Error('No checkout URL returned');
      } catch (err) {
        if (!cancelled) { resumeCheckoutRef.current = false; toast.error('Checkout failed', err?.message || 'Please try again.'); }
      } finally {
        if (!cancelled) setCheckoutKey(null);
      }
    })();
    return () => { cancelled = true; };
  }, [isLoading, loadError, plans, session?.access_token, subscriptionLoading, user?.billingPlan, user?.subscriptionSource, toast, interval]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    async function loadPlans() {
      setLoadError('');
      try {
        const apiPlans = await getPricingPlans({ signal: controller.signal });
        if (apiPlans.length === 0) throw new Error('Pricing API returned invalid plan data');
        if (!cancelled) setPlans(listedPlans(apiPlans));
      } catch (error) {
        if (!cancelled) { setLoadError('Pricing is temporarily unavailable. Please try again shortly.'); setPlans([]); }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    loadPlans();
    return () => { cancelled = true; controller.abort(); };
  }, []);


  // ─── CTA renderer (keeps all business logic) ──────────────────────────────
  /** Signup link that carries the interval, so checkout after signup opens on the card they picked. */
  function signupLink(plan, iv) {
    if (plan.intervals.length <= 1 || !plan.ctaLink.includes('?')) return plan.ctaLink;
    return `${plan.ctaLink}&interval=${iv}`;
  }

  function renderCta(plan, iv = interval) {
    const t = PLAN_THEME[plan.key] || PLAN_THEME.free;
    const isPrimary = plan.primary;

    const baseClass = 'relative w-full rounded-xl py-3.5 text-sm font-semibold transition-all duration-200 overflow-hidden';

    const primaryStyle = t.ctaGradient
      ? { background: t.ctaGradient, color: t.ctaText, boxShadow: t.ctaShadow }
      : { backgroundColor: t.ctaBg, color: t.ctaText, border: `1px solid ${t.ctaBorder}` };

    // Themes with only a gradient (Pro) have no secondary colours of their own;
    // the interval cards need one for the two cards that aren't "Best value".
    const secondaryStyle = t.ctaBg
      ? { backgroundColor: t.ctaBg, color: t.ctaText, border: `1px solid ${t.ctaBorder}` }
      : { backgroundColor: 'rgba(255,255,255,0.06)', color: '#e2e8f0', border: '1px solid rgba(255,255,255,0.10)' };

    if (plan.key === 'free' && session?.access_token) {
      if (subscriptionLoading) return <button disabled className={`${baseClass} opacity-60 cursor-wait`} style={secondaryStyle}>Loading plan…</button>;
      if (isPaidPlan(user?.billingPlan)) return <Link to="/dashboard/account/billing" className={`block text-center ${baseClass}`} style={secondaryStyle}>Manage subscription</Link>;
      return <Link to={plan.ctaLink} className={`block text-center ${baseClass}`} style={isPrimary ? primaryStyle : secondaryStyle}>{plan.cta}</Link>;
    }

    if (plan.key !== 'free' && session?.access_token) {
      const paidElig = paidCheckoutEligibility(user?.billingPlan, plan.key);
      if (subscriptionLoading) return <button disabled className={`${baseClass} opacity-60 cursor-wait`} style={isPrimary ? primaryStyle : secondaryStyle}>Loading plan…</button>;
      if (paidElig && !paidElig.allowed && paidElig.reason === 'current') {
        // Same tier. A comp has nothing to buy; a paid subscriber can still
        // move between intervals (Dodo prorates via the customer portal).
        const currentStyle = { backgroundColor: 'rgba(0,212,170,0.10)', color: '#00d4aa', border: '1px solid rgba(0,212,170,0.35)' };
        const source = user?.subscriptionSource;
        if (source !== 'payment') {
          // Comped on this tier: monthly is what they effectively hold, so it
          // reads as their plan; a longer interval is a genuine upgrade.
          const line0 = priceFor(plan, iv);
          if (line0.interval === 'monthly') return <div className={`${baseClass} text-center`} style={currentStyle}>Your plan — complimentary ✓</div>;
          return (
            <button type="button" onClick={() => handlePaidPlanCta(plan, iv)} disabled={checkoutKey === plan.key} className={`${baseClass} disabled:opacity-60`} style={isPrimary ? primaryStyle : secondaryStyle}>
              {checkoutKey === plan.key ? 'Opening checkout…' : `Start Pro — ${line0.interval}`}
            </button>
          );
        }
        const currentInterval = subscription?.subscription?.billingInterval || 'monthly';
        const line = priceFor(plan, iv);
        if (plan.intervals.length > 1 && line.interval !== currentInterval) {
          return <Link to="/dashboard/account/billing" className={`block text-center ${baseClass}`} style={isPrimary ? primaryStyle : secondaryStyle}>Switch to {line.interval} billing</Link>;
        }
        return <div className={`${baseClass} text-center`} style={currentStyle}>Current plan · billed {currentInterval} ✓</div>;
      }
      if (paidElig && !paidElig.allowed && paidElig.reason === 'downgrade') return <Link to="/dashboard/account/billing" className={`block text-center ${baseClass}`} style={isPrimary ? primaryStyle : secondaryStyle}>Manage subscription</Link>;

      /*
       * SAY THE PRICE AND THE DATE BEFORE THE CLICK, NOT AFTER.
       *
       * This button now sets up an autopay mandate: nothing is charged today,
       * and a real debit lands on a real date. Someone who meets that fact for
       * the first time on Dodo's checkout page — or worse, on their bank
       * statement — is entitled to feel misled, and will say so in a
       * chargeback rather than an email. So the offer is stated here, in the
       * order people actually ask it: what now, what later, when, and how to
       * stop.
       */
      const freeDays = trialDaysOnOffer(user);
      const line = priceFor(plan, iv);
      /* The first charge is the offer price where the offer covers it — the
         card above already says so, and this line must not contradict it. */
      const amount = typeof line?.price === 'number' ? money(offerPriceFor(line.interval, line.price) ?? line.price) : null;
      const startsOn = firstChargeDate(freeDays)?.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }).replace(' ', '\u00a0') ?? null;
      const offer = trialOfferLine(freeDays, amount, startsOn, money(0));

      return (
        <>
          <button type="button" onClick={() => handlePaidPlanCta(plan, iv)} disabled={checkoutKey === plan.key} className={`${baseClass} disabled:opacity-60`} style={isPrimary ? primaryStyle : secondaryStyle}>
            {checkoutKey === plan.key
              ? 'Redirecting…'
              : freeDays > 0
                ? `Start ${freeDays} day${freeDays === 1 ? '' : 's'} free`
                : plan.cta}
          </button>
          {offer ? <OfferLine text={offer} color={t.subtleText || 'rgba(226,232,240,0.6)'} /> : null}
        </>
      );
    }

    // Signed out: everyone new gets the full trial, so say it the same way
    // the signed-in branch does — the price and date before the click.
    const line = priceFor(plan, iv);
    const amount = typeof line?.price === 'number' && line.price > 0 ? money(offerPriceFor(line.interval, line.price) ?? line.price) : null;
    return (
      <>
        <Link to={signupLink(plan, iv)} className={`block text-center ${baseClass}`} style={isPrimary ? primaryStyle : secondaryStyle}>
          {plan.cta}
        </Link>
        {amount ? <OfferLine text={`${amount} today · renews until you cancel`} color="rgba(226,232,240,0.6)" /> : null}
      </>
    );
  }

  return (
    <div className="relative min-h-screen overflow-hidden" style={{ backgroundColor: '#07090f' }}>

      {/* ── Ambient background ──────────────────────────────────────────────── */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <div className="absolute left-1/2 top-0 -translate-x-1/2 h-[700px] w-[1100px] rounded-full blur-[160px]" style={{ background: 'radial-gradient(ellipse, rgba(0,212,170,0.055), transparent 65%)' }} />
        <div className="absolute right-[-10%] top-[40%] h-[500px] w-[600px] rounded-full blur-[130px]" style={{ background: 'radial-gradient(ellipse, rgba(139,92,246,0.04), transparent 70%)' }} />
        <div className="absolute left-[-5%] bottom-[10%] h-[400px] w-[500px] rounded-full blur-[120px]" style={{ background: 'radial-gradient(ellipse, rgba(0,212,170,0.03), transparent 70%)' }} />
        {/* Subtle dot-grid overlay */}
        <div className="absolute inset-0 opacity-[0.025]" style={{ backgroundImage: 'radial-gradient(circle, #ffffff 1px, transparent 1px)', backgroundSize: '32px 32px' }} />
      </div>

      <div className="relative mx-auto max-w-7xl px-6 pt-24 pb-16">

        {/* ── Concise pricing hero ─────────────────────────────────────────── */}
        <motion.header
          className="max-w-3xl mx-auto text-center mb-10"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        >
          <div
            className="inline-flex items-center gap-2 rounded-full border px-4 py-1.5 mb-5"
            style={{ borderColor: 'rgba(0,212,170,0.22)', backgroundColor: 'rgba(0,212,170,0.07)' }}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-accent" style={{ boxShadow: '0 0 6px rgba(0,212,170,0.8)' }} />
            <span className="text-[11px] font-bold tracking-[0.18em] uppercase" style={{ color: '#00d4aa' }}>
              Pricing
            </span>
          </div>

          <div className="mb-6 flex justify-center">
            <div role="tablist" aria-label="What you trade on" className="inline-flex items-center gap-1 rounded-full border p-1" style={{ borderColor: 'rgba(255,255,255,0.10)', backgroundColor: 'rgba(255,255,255,0.04)' }}>
              {[['crypto', 'Crypto exchanges', null], ['mt', 'MetaTrader 4 & 5', '/brokers/metatrader.png']].map(([key, label, logo]) => {
                const on = platform === key;
                return (
                  <button key={key} type="button" role="tab" aria-selected={on} data-platform-tab={key} onClick={() => choosePlatform(key)} className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors" style={{ backgroundColor: on ? '#00d4aa' : 'transparent', color: on ? '#05221c' : '#94a3b8' }}>
                    {logo && <img src={logo} alt="" width="16" height="16" className="h-4 w-4" />}
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <h1 className="font-display text-4xl md:text-5xl font-bold tracking-tight text-white mb-4 leading-[1.1]" style={isMt ? { textWrap: 'balance' } : undefined}>
            {isMt ? 'One plan per account.' : 'One plan.'}{' '}
            <span className="text-transparent bg-clip-text" style={{ backgroundImage: 'linear-gradient(135deg, #00d4aa 0%, #10b981 100%)' }}>
              Pick how you pay.
            </span>
          </h1>

          <p className="text-slate-400 text-base md:text-lg max-w-xl mx-auto leading-relaxed mb-7">
            {isMt
              ? 'For MetaTrader 4 and 5, at any broker. Each MT account has its own plan, separate from the crypto plan, because each one runs its own secure terminal in the cloud. Every rule and the manual kill switch come with every plan. Prices are in US dollars.'
              : isInr
              ? `Everything is included: the kill switch, every rule, every exchange we support, unlimited accounts and the tax centre. Not sure yet? Try it all for ${TESTER_DAYS} days for ${money(testerPrice)}.`
              : `Everything is included: the kill switch, every rule, every exchange we support and unlimited accounts. Not sure yet? Try it all for ${TESTER_DAYS} days for ${money(testerPrice)}. Prices are in US dollars, tax included.`}
          </p>


          <div className="flex items-center justify-center gap-2 flex-wrap">
            {(isMt ? MT_BADGES : TRUST_BADGES).map((b, i) => (
              <span
                key={i}
                className="flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium"
                style={{ borderColor: 'rgba(255,255,255,0.07)', color: '#7a8aa1', backgroundColor: 'rgba(255,255,255,0.025)' }}
              >
                <span style={{ color: 'rgba(0,212,170,0.65)' }}>{b.icon}</span>
                {typeof b.label === 'function' ? b.label({ money, isInr }) : b.label}
              </span>
            ))}
          </div>

          {!isMt && loadError && <p className="mt-6 text-amber-400 text-sm">{loadError}</p>}
          {!isMt && isLoading && (
            <div className="mt-7 flex items-center justify-center gap-2 text-slate-600 text-sm">
              <div className="h-3.5 w-3.5 rounded-full border-2 border-t-accent/80 border-accent/20 animate-spin" />
              Loading plans…
            </div>
          )}
        </motion.header>

        {/* First visit, plans still loading: hold more than a screen of space
            where the cards go, so the FAQ below is never pulled up into view
            and pushed back down (layout shift). Below the fold, the exact
            height does not matter. */}
        {!isMt && isLoading && plans.length === 0 && <div aria-hidden style={{ minHeight: 1300 }} />}

        {/* ── Billing interval ─────────────────────────────────────────────── */}
        {isMt && <MtPricingCards band={isInr ? 'in' : plans[0]?.band ?? bandSync()} signedIn={Boolean(session?.access_token)} />}
        {isMt && (
          <>
            <div className="max-w-5xl mx-auto mt-6">
              <IncludedPanel checkColor="#00d4aa" groups={MT_INCLUDED} />
            </div>
            <MtTrialStrip band={isInr ? 'in' : plans[0]?.band ?? bandSync()} signedIn={Boolean(session?.access_token)} />
          </>
        )}

        {!isMt && plans.some((p) => p.intervals.length > 1) && (
          <div className={`${intervalView ? 'md:hidden ' : ''}mb-8 flex justify-center`}>
            <div role="tablist" aria-label="Billing interval" className="inline-flex items-center gap-1 rounded-full border p-1" style={{ borderColor: 'rgba(255,255,255,0.10)', backgroundColor: 'rgba(255,255,255,0.04)' }}>
              {BILLING_INTERVALS.map((iv) => {
                const on = iv === interval;
                const best = plans.flatMap((p) => p.intervals).filter((x) => x.interval === iv).reduce((m, x) => Math.max(m, x.savingsPct), 0);
                return (
                  <button key={iv} type="button" role="tab" aria-selected={on} onClick={() => setInterval_(iv)} className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors" style={{ backgroundColor: on ? '#00d4aa' : 'transparent', color: on ? '#05221c' : '#94a3b8' }}>
                    {iv === 'monthly' ? 'Monthly' : iv === 'quarterly' ? 'Quarterly' : 'Yearly'}
                    {best > 0 && <span className="rounded-full px-1.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: on ? 'rgba(5,34,28,0.18)' : 'rgba(0,212,170,0.12)', color: on ? '#05221c' : '#00d4aa' }}>−{best}%</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Wide screens: one card per billing interval ──────────────────── */}
        {!isMt && intervalView && (() => {
          const plan = plans[0];
          const t = PLAN_THEME[plan.key] || PLAN_THEME.pro;
          const order = BILLING_INTERVALS.filter((iv) => plan.intervals.some((x) => x.interval === iv));
          const best = order.reduce((b, iv) => (priceFor(plan, iv).savingsPct > priceFor(plan, b).savingsPct ? iv : b), order[0]);
          const NAME = { monthly: 'Monthly', quarterly: 'Quarterly', yearly: 'Yearly' };
          const PER = { monthly: '/mo', quarterly: '/qtr', yearly: '/yr' };
          return (
            <div className="hidden md:block max-w-5xl mx-auto mb-6">
              <div className="grid grid-cols-3 gap-5 items-stretch">
                {order.map((iv) => {
                  const line = priceFor(plan, iv);
                  const isBest = iv === best && line.savingsPct > 0;
                  const promoPrice = offerPriceFor(iv, line.price);
                  const firstLabel = promoPrice != null ? firstPeriodLabel(activePromo, iv) : null;
                  return (
                    <div key={iv} className={`relative flex rounded-[1.5rem] p-[1.5px] bg-gradient-to-b ${isBest ? t.border : 'from-slate-700/35 via-slate-700/15 to-slate-800/10'}`}>
                      <div className="flex flex-col flex-1 rounded-[1.4rem] p-7" style={{ backgroundColor: isBest ? '#0d1627' : '#0b1020' }}>
                        <div className="flex items-center justify-between gap-2 mb-5 min-h-[26px]">
                          <h2 className="font-display text-xl font-bold text-white tracking-tight">{NAME[iv]}</h2>
                          {isBest ? (
                            <span className="rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide" style={{ backgroundColor: t.badgeBg, borderColor: t.badgeBorder, color: t.badgeText }}>Best value</span>
                          ) : line.savingsPct > 0 ? (
                            <span className="rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ backgroundColor: 'rgba(0,212,170,0.12)', color: '#00d4aa' }}>save {line.savingsPct}%</span>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 mb-1.5">
                          <span className="font-display text-[44px] leading-none font-black text-white tracking-tight">{money(promoPrice ?? line.price)}</span>
                          <span className="text-sm font-medium" style={{ color: '#7a8aa1' }}>{firstLabel ?? PER[iv]}</span>
                          {promoPrice != null && <span className="text-base font-semibold line-through" style={{ color: '#7a8aa1' }}>{money(line.price)}</span>}
                        </div>
                        {promoPrice != null && (
                          <p data-offer-note className="text-[12px] font-semibold leading-relaxed" style={{ color: '#fbbf24' }}>
                            {offerLabel(activePromo)}: {discountWording(activePromo)}. {activePromo.code} applied at checkout.
                          </p>
                        )}
                        <p className="text-[12.5px] leading-relaxed min-h-[20px]" style={{ color: '#94a3b8' }}>
                          {promoPrice != null && activePromo.cycles === 1
                            ? `Then ${money(line.price)}${PER[iv]}.`
                            : iv === 'monthly'
                              ? 'Most flexible. Cancel any month.'
                              : `That's ${money(line.perMonth)}/mo, ${line.savingsPct}% less than monthly.`}
                        </p>
                        <p className="text-[11px] font-medium mt-1" style={{ color: '#7a8aa1' }}>Billed {iv} · {taxNote}</p>
                        <div className="mt-auto pt-7">{renderCta({ ...plan, primary: isBest }, iv)}</div>
                      </div>
                    </div>
                  );
                })}
              </div>

            </div>
          );
        })()}

        {/* ── Plan cards ───────────────────────────────────────────────────── */}
        {!isMt && plans.length > 0 && (
          <div className={`${intervalView ? 'md:hidden ' : ''}grid ${plans.length >= 3 ? 'md:grid-cols-3 max-w-5xl' : plans.length === 2 ? 'md:grid-cols-2 max-w-3xl' : 'max-w-md'} gap-5 lg:gap-6 mx-auto mb-6 items-stretch`}>
            {plans.map((plan, i) => {
              const t = PLAN_THEME[plan.key] || PLAN_THEME.free;
              const isPrimary = plan.primary;
              const line = priceFor(plan);
              const price = line.price;
              const multi = plan.intervals.length > 1;
              const perLabel = line.interval === 'yearly' ? '/yr' : line.interval === 'quarterly' ? '/qtr' : '/mo';
              const billedLabel = line.interval === 'yearly' ? 'Billed yearly' : line.interval === 'quarterly' ? 'Billed quarterly' : 'Billed monthly';
              // Offer price for this card's interval — only where the offer's
              // `intervals` (its Dodo restriction) say it applies.
              const promoPrice = offerPriceFor(multi ? line.interval : 'monthly', price);
              const firstLabel = promoPrice != null ? firstPeriodLabel(activePromo, multi ? line.interval : 'monthly') : null;

              return (
                <motion.div
                  key={plan.id}
                  initial={{ opacity: 0, y: 32 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.12 + i * 0.1, duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
                  whileHover={{ y: -4, transition: { duration: 0.2 } }}
                  className={`relative flex ${isPrimary ? 'md:-my-6 md:scale-[1.04] z-10' : 'z-0'}`}
                >
                  {/* Outer ambient glow for primary/proplus */}
                  {t.glow && (
                    <div
                      className="pointer-events-none absolute -inset-8 rounded-[3rem] blur-3xl"
                      style={{ background: `radial-gradient(ellipse at 50% 30%, ${isPrimary ? t.glow.replace(/0\.\d+/, '0.28') : t.glow}, transparent 65%)` }}
                      aria-hidden
                    />
                  )}

                  {/* Gradient border shell */}
                  <div className={`relative flex flex-col w-full rounded-[1.6rem] p-[1.5px] bg-gradient-to-b ${t.border}`}>
                    {/* Card inner */}
                    <div
                      className="relative flex flex-col flex-1 overflow-hidden rounded-[1.5rem]"
                      style={{ backgroundColor: isPrimary ? '#0d1627' : '#0b1020' }}
                    >
                      {/* Per-plan inner top glow */}
                      {t.glow && (
                        <div
                          className="pointer-events-none absolute inset-x-0 top-0 h-40 rounded-t-[1.5rem]"
                          style={{ background: `linear-gradient(to bottom, ${t.glow.replace(/0\.\d+/, isPrimary ? '0.10' : '0.06')}, transparent)` }}
                          aria-hidden
                        />
                      )}

                      <div className="relative flex flex-col flex-1 p-7">
                        {/* Top row: icon + badge */}
                        <div className="flex items-start justify-between mb-5 min-h-[44px]">
                          <div
                            className="flex h-11 w-11 items-center justify-center rounded-xl"
                            style={{ backgroundColor: t.iconBg, color: t.iconColor }}
                          >
                            {PLAN_ICONS[plan.key] || PLAN_ICONS.free}
                          </div>
                          {/* "Most popular" means nothing when it is the only card. */}
                          {plan.badge && plans.length > 1 && (
                            <span
                              className="rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wide"
                              style={{ backgroundColor: t.badgeBg, borderColor: t.badgeBorder, color: t.badgeText }}
                            >
                              {plan.badge}
                            </span>
                          )}
                        </div>

                        {/* Plan name + tagline */}
                        <h2 className="font-display text-2xl font-bold text-white mb-1.5 tracking-tight">{plan.name}</h2>
                        <p className="text-[12px] leading-relaxed mb-6 min-h-[32px]" style={{ color: '#7a8aa1' }}>{t.tagline}</p>

                        {/* Price.
                            When a first-month promo is running, the DISCOUNTED
                            figure is the headline and the list price is struck
                            through beside it. Showing full price as the hero
                            with the offer relegated to a footnote buries the
                            number that decides the sale.

                            The "from month two" framing is gated on cycles === 1
                            so it cannot describe a coupon that actually recurs —
                            copy and coupon are read from the same config. */}
                        {promoPrice != null ? (
                          <>
                            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 mb-1.5">
                              <AnimatePresence mode="wait">
                                <motion.span
                                  key={promoPrice}
                                  initial={{ opacity: 0, y: -6 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={{ opacity: 0, y: 6 }}
                                  className="font-display text-5xl font-black text-white tracking-tight"
                                >
                                  {money(promoPrice)}
                                </motion.span>
                              </AnimatePresence>
                              {firstLabel && (
                                <span className="text-sm font-medium" style={{ color: '#94a3b8' }}>
                                  {firstLabel}
                                </span>
                              )}
                              <span className="text-lg font-semibold line-through" style={{ color: '#7a8aa1' }}>
                                {money(price)}
                              </span>
                            </div>

                            {activePromo.cycles === 1 && (
                              <p className="text-[12px] leading-relaxed mb-1" style={{ color: '#94a3b8' }}>
                                Then {money(price)}{perLabel} after that. Cancel before it renews
                                and you pay nothing more.
                              </p>
                            )}
                            <p className="text-[11px] mb-3 font-medium" style={{ color: '#7a8aa1' }}>
                              {isInr ? 'Incl. 18% GST' : 'Incl. tax'} · {billedLabel.toLowerCase()}
                            </p>

                            {/* States plainly that nothing is required of the
                                customer. The code is sent as `discount_code` on
                                the Dodo checkout session, so it is already on the
                                page when they arrive. Telling them to "enter
                                LAUNCH10" would invite them to retype a code that
                                is applied — and Dodo ignores a bad one in
                                silence, at full price. */}
                            <div
                              className="mb-6 flex items-start gap-2 rounded-xl border px-3 py-2.5"
                              style={{
                                borderColor: 'rgba(0,212,170,0.28)',
                                backgroundColor: 'rgba(0,212,170,0.07)',
                              }}
                            >
                              <svg className="mt-0.5 h-4 w-4 flex-shrink-0" fill="none" stroke="#00d4aa" strokeWidth={2.4} viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                              </svg>
                              <p className="text-[12px] leading-snug" style={{ color: '#00d4aa' }}>
                                {offerLabel(activePromo)}:{' '}
                                <span className="font-mono font-bold tracking-wider">{activePromo.code}</span>{' '}
                                is applied automatically at checkout — nothing to enter.
                              </p>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="flex items-baseline gap-1.5 mb-1">
                              <AnimatePresence mode="wait">
                                <motion.span
                                  key={price}
                                  initial={{ opacity: 0, y: -6 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={{ opacity: 0, y: 6 }}
                                  className="font-display text-5xl font-black text-white tracking-tight"
                                >
                                  {money(price)}
                                </motion.span>
                              </AnimatePresence>
                              {price > 0 && <span className="text-sm font-medium" style={{ color: '#7a8aa1' }}>{perLabel}</span>}
                              {price > 0 && line.interval !== 'monthly' && (
                                <span className="ml-1 rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ backgroundColor: 'rgba(0,212,170,0.12)', color: '#00d4aa' }}>save {line.savingsPct}%</span>
                              )}
                            </div>
                            {price > 0 && line.interval !== 'monthly' && (
                              <p className="text-[12px] leading-relaxed mb-1" style={{ color: '#94a3b8' }}>
                                That&rsquo;s {money(line.perMonth)}/mo — against {money(plan.monthlyPrice)} billed monthly.
                              </p>
                            )}
                            <p className="text-[11px] mb-6 font-medium" style={{ color: '#7a8aa1' }}>
                              {`${billedLabel} · ${taxNote}`}
                            </p>
                          </>
                        )}

                        {/* CTA — moved above the feature list for stronger conversion focus */}
                        <motion.div whileHover={{ scale: 1.015 }} whileTap={{ scale: 0.985 }} className="mb-7">
                          {renderCta(plan)}
                        </motion.div>

                        {/* Divider */}
                        <div className={`mb-5 h-px ${plans.length === 1 ? 'hidden' : ''}`} style={{ background: 'linear-gradient(to right, transparent, rgba(255,255,255,0.08), transparent)' }} />

                        {/* Feature list — a single plan uses the grouped panel below instead. */}
                        <ul className={`space-y-3 flex-1 ${plans.length === 1 ? 'hidden' : ''}`}>
                          {plan.features.map((f) => (
                            <li key={f.text} className="flex items-start gap-2.5">
                              {f.included ? (
                                <span
                                  className="mt-0.5 inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full"
                                  style={{ backgroundColor: `${t.checkColor}1a` }}
                                >
                                  <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 20 20" style={{ color: t.checkColor }}>
                                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                  </svg>
                                </span>
                              ) : (
                                <span
                                  className="mt-0.5 inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full"
                                  style={{ backgroundColor: 'rgba(255,255,255,0.04)' }}
                                >
                                  <svg className="h-2.5 w-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: '#7a8aa1' }}>
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 15v2m0-12a4 4 0 014 4v3H8V9a4 4 0 014-4z" />
                                  </svg>
                                </span>
                              )}
                              <span
                                className={`flex-1 text-sm leading-snug ${f.included ? '' : 'line-through'}`}
                                style={{
                                  color: f.included ? (f.highlight ? '#ffffff' : '#cbd5e1') : '#7a8aa1',
                                  fontWeight: f.highlight ? 600 : 400,
                                }}
                              >
                                {f.text}
                              </span>
                              {/* "Coming soon" pill for included-but-not-shipped */}
                              {f.included && f.comingSoon && (
                                <span
                                  className="shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider"
                                  style={{ backgroundColor: 'rgba(251,191,36,0.10)', color: '#fbbf24', border: '1px solid rgba(251,191,36,0.20)' }}
                                >
                                  Soon
                                </span>
                              )}
                              {/* Tier-unlock pill for locked features */}
                              {!f.included && f.lockedTier && (
                                <span
                                  className="shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider"
                                  style={{
                                    backgroundColor:
                                      f.lockedTier === 'Pro+'
                                        ? 'rgba(139,92,246,0.10)'
                                        : 'rgba(0,212,170,0.10)',
                                    color: f.lockedTier === 'Pro+' ? '#a78bfa' : '#00d4aa',
                                    border:
                                      f.lockedTier === 'Pro+'
                                        ? '1px solid rgba(139,92,246,0.22)'
                                        : '1px solid rgba(0,212,170,0.22)',
                                  }}
                                >
                                  {f.lockedTier}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>

                        {/* Limitations */}
                        {plan.limitations.length > 0 && (
                          <ul className="mt-5 pt-4 space-y-1.5" style={{ borderTop: '1px solid rgba(255,255,255,0.04)' }}>
                            {plan.limitations.map((l) => (
                              <li key={l} className="flex items-start gap-2 text-[11px]" style={{ color: '#7a8aa1' }}>
                                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full" style={{ backgroundColor: '#334155' }} />
                                {l}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        {!isMt && plans.length === 1 && (
          <div className="max-w-5xl mx-auto mt-6">
            <IncludedPanel checkColor={(PLAN_THEME[plans[0].key] || PLAN_THEME.pro).checkColor} region={isInr ? 'in' : 'global'} />
          </div>
        )}

        {!isMt && plans.length > 0 && (
          <div data-tester-strip className="max-w-5xl mx-auto mt-8 rounded-2xl px-5 py-5 md:px-7 flex flex-col md:flex-row md:items-center gap-4" style={{ border: '1px solid rgba(0,212,170,0.22)', backgroundColor: 'rgba(0,212,170,0.05)' }}>
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-bold tracking-[0.18em] uppercase" style={{ color: '#00d4aa' }}>Trial Plan</p>
              <p className="mt-1.5 font-display text-xl font-bold text-white tracking-tight">
                {money(testerPrice)} for {TESTER_DAYS} days of everything
              </p>
              <p className="mt-1 text-[13px] leading-relaxed" style={{ color: '#94a3b8' }}>
                One payment, no AutoPay, nothing renews. When it ends, choose a plan — your rules carry over.
              </p>
            </div>
            <button
              type="button"
              onClick={handleTesterCta}
              disabled={checkoutKey === 'tester'}
              className="shrink-0 rounded-xl px-6 py-3 text-sm font-bold disabled:opacity-60"
              style={{ backgroundColor: 'rgba(255,255,255,0.06)', color: '#e2e8f0', border: '1px solid rgba(255,255,255,0.12)' }}
            >
              {checkoutKey === 'tester' ? 'Redirecting…' : `Try ${TESTER_DAYS} days · ${money(testerPrice)}`}
            </button>
          </div>
        )}

        {!isMt && plans.length > 0 && (
          <p className="mx-auto mb-12 mt-8 max-w-xl text-center text-[12.5px] leading-relaxed" style={{ color: '#7a8aa1' }}>
            Not sure? Try {TESTER_DAYS} days with a Trial Plan: if it’s not for you, ask within the {TESTER_DAYS} days and we refund it in full. Pro payments are final.{' '}
            <Link to="/refund" className="underline underline-offset-2 hover:text-slate-300">Refund policy</Link>
          </p>
        )}

        {/* Empty state */}
        {!isMt && !isLoading && plans.length === 0 && (
          <div className="max-w-3xl mx-auto mb-12 rounded-2xl px-6 py-10 text-center" style={{ border: '1px solid rgba(255,255,255,0.07)', backgroundColor: 'rgba(255,255,255,0.02)' }}>
            <p className="text-slate-300 text-base">Unable to load pricing plans right now.</p>
            <p className="text-slate-500 text-sm mt-2">Please refresh the page or try again in a few minutes.</p>
          </div>
        )}

        {/* ── FAQ ──────────────────────────────────────────────────────────── */}
        <FAQ />

        {/* ── Bottom CTA ───────────────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="relative mt-20 mb-8 overflow-hidden rounded-3xl p-[1px]"
          style={{ background: 'linear-gradient(135deg, rgba(0,212,170,0.30) 0%, rgba(0,212,170,0.06) 50%, rgba(139,92,246,0.20) 100%)' }}
        >
          <div className="relative overflow-hidden rounded-[1.4rem] px-8 py-16 text-center" style={{ backgroundColor: '#0d1425' }}>
            {/* Ambient blobs */}
            <div className="pointer-events-none absolute left-1/4 top-0 h-48 w-48 rounded-full blur-3xl" style={{ background: 'rgba(0,212,170,0.07)' }} aria-hidden />
            <div className="pointer-events-none absolute right-1/4 bottom-0 h-40 w-40 rounded-full blur-3xl" style={{ background: 'rgba(139,92,246,0.06)' }} aria-hidden />

            <div className="relative">
              <p className="text-xs font-bold uppercase tracking-[0.2em] mb-4" style={{ color: 'rgba(0,212,170,0.75)' }}>
                Get started today
              </p>
              <h2 className="font-display text-3xl md:text-4xl font-bold text-white mb-4">
                Ready to protect your trades?
              </h2>
              <p className="text-base mb-10 max-w-md mx-auto" style={{ color: '#7a8aa1' }}>
                {session?.access_token && !subscriptionLoading && isPaidPlan(user?.billingPlan)
                  ? 'You are on a paid plan. Manage billing anytime from your account.'
                  : `Try everything for ${TESTER_DAYS} days for ${money(testerPrice)} — one payment, nothing renews.`}
              </p>
              <motion.div
                className="inline-block"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
              >
                <Link
                  to={session?.access_token ? '/dashboard' : '/signup'}
                  className="inline-flex items-center gap-2.5 rounded-2xl px-8 py-4 text-base font-bold text-[#07090f] transition-all duration-200"
                  style={{
                    background: 'linear-gradient(135deg, #00d4aa 0%, #10b981 100%)',
                    boxShadow: '0 4px 24px rgba(0,212,170,0.30)',
                  }}
                >
                  {session?.access_token ? 'Open dashboard' : 'Get started'}
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                  </svg>
                </Link>
              </motion.div>
            </div>
          </div>
        </motion.div>

      </div>
    </div>
  );
}
