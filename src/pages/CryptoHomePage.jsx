import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSEO } from '../hooks/useSEO';
import { useAuth } from '../context/AuthContext';
import { LandingMoneyProvider, useLandingMoney } from '../context/LandingMoneyContext';
import TradingInAction from '../components/landing/TradingInAction';
import MtSetupVideoSection from '../components/landing/MtSetupVideoSection';
import HeroLiveDemo from '../components/landing/HeroLiveDemo';
import ReviewsShowcase, { HeroRating } from '../components/landing/ReviewsShowcase';
import { usePublicReviews } from '../hooks/usePublicReviews';
import StickyTrialBar from '../components/landing/StickyTrialBar';
import { LandingDivider, RawHtml } from '../landing/LandingParts';
import { useLandingAnimations } from '../landing/useLandingAnimations';
import { isPrerender, regionMarkup } from '../lib/venueRegions';
import { MT_BROKERS_HEADLINE, exnessAndHtml, exnessCardHtml, exnessChipHtml, heroBrokerChipsHtml, heroBrokersFor, heroMoreHtml } from '../lib/mtBrokers';
import { placeArcTiles } from '../lib/heroArc';
import MtBrokerShowcase from '../components/landing/MtBrokerShowcase';
import { VideoLightbox } from '../components/common/WatchDemoCard';
import { ownVideoFor } from '../lib/demoVideo';
import { trackCtaClick } from '../lib/analytics';
import '../landing/tgx.scoped.css';
import rawBodyA from '../landing/tgx-body-a.html?raw';
import rawBodyB from '../landing/tgx-body-b.html?raw';

// Split the landing body right after the hero (before the trust strip) so the
// Talk-to-founder banner sits between the hero and the "7 rules / pricing /
// <120ms" strip. The two halves each get their own ref, both registered with the
// reveal/animation effect below.
const SPLIT_MARKER = '<!-- POST HERO';
const _splitIdx = rawBodyA.indexOf(SPLIT_MARKER);
const rawBodyAHero = _splitIdx >= 0 ? rawBodyA.slice(0, _splitIdx) : rawBodyA;
// After the hero: "A day in the life" + rules — further split so Trading in
// Action can land between them (right above "Seven rules. Pick yours.").
const rawBodyARest = _splitIdx >= 0 ? rawBodyA.slice(_splitIdx) : '';
const ACTION_MARKER = '<!-- TRADING IN ACTION SPLIT -->';
const _actionIdx = rawBodyARest.indexOf(ACTION_MARKER);
const rawBodyADayInLife = _actionIdx >= 0 ? rawBodyARest.slice(0, _actionIdx) : rawBodyARest;
const rawBodyARules = _actionIdx >= 0 ? rawBodyARest.slice(_actionIdx) : '';

// Split body-b at pricing so the how-to-setup demo lands as the last proof
// before we show the price.
const PRICING_MARKER = '<!-- PRICING SPLIT -->';
const _bIdx = rawBodyB.indexOf(PRICING_MARKER);
const rawBodyBHead = _bIdx >= 0 ? rawBodyB.slice(0, _bIdx) : rawBodyB;   // Available on
const rawBodyBTail = _bIdx >= 0 ? rawBodyB.slice(_bIdx) : '';            // Pricing + FAQ

/*
 * Global-only parts of the shared body, marked in the HTML as
 * <!-- global-only --> … <!-- /global-only -->. On /india they are cut out of
 * the markup itself, not hidden with CSS: BloFin is not offered to Indian
 * traders (FIU-IND), so it must not be in /india's page source at all.
 */
const GLOBAL_ONLY_RE = /<!-- global-only -->[\s\S]*?<!-- \/global-only -->/g;
function bodyForVariant(html, variant) {
  // Venue mentions carry data-venue; regionMarkup adds data-geo from
  // lib/venueRegions.js so each visitor sees only their region's exchanges.
  const named = html.replace('<!-- @mt-brokers -->', MT_BROKERS_HEADLINE.join(', '));
  return regionMarkup(variant === 'india' ? named.replace(GLOBAL_ONLY_RE, '') : named);
}
const BODIES = Object.fromEntries(
  ['global', 'india'].map((variant) => [
    variant,
    {
      aHero: bodyForVariant(rawBodyAHero, variant),
      aDayInLife: bodyForVariant(rawBodyADayInLife, variant),
      aRules: bodyForVariant(rawBodyARules, variant),
      bHead: bodyForVariant(rawBodyBHead, variant),
      bTail: bodyForVariant(rawBodyBTail, variant),
    },
  ]),
);


/* The FAQ answers, as the page shows them. "Which exchanges" differs by page:
   Bybit is listed on "/" only (see bodyForVariant). */
const faqLd = (variant) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    ['Will TradeGuardX have access to my funds?', 'No. On Delta India you sign in with Delta and grant read and trade only; elsewhere we ask for an API key that can read your account and place trades. Never anything that can withdraw, and your funds never leave your own exchange account. During a cooldown we cancel orders, close positions, and block new trades until the lock lifts.'],
    ['Does this work if I trade from the exchange’s mobile app?', 'Yes, and it is the reason we run on our own servers instead of in your browser. We hold a live connection to the account itself, so it makes no difference whether the order came from the exchange website, its phone app, or a script you wrote. A breach is checked and acted on within seconds. Alerts go to Telegram or email.'],
    ['Can I disable the rules when I want to trade more?', 'Before your first trade of the day, yes — changes apply straight away. From your first trade until the daily reset your rules are locked, so you cannot loosen one or switch it off in the heat of a bad session. You can still switch on a rule that is off.'],
    ['Can I get around a lock by deleting my API key?', 'On TradeGuardX, no: while a lock is running you can’t disconnect or replace the key here. On the exchange, yes. It’s your account, and you can revoke or delete the API key there at any time. Once you do, we can no longer close anything on that account, and we’ll tell you the key stopped working. None of the exchanges we support has an account lock of its own today, so every lock we set runs through your key. If an exchange adds one and we use it, that lock is held by the exchange itself: deleting the key won’t lift it, and it ends only when its time runs out. We’ll say so on that exchange’s page before we use it.'],
    ['Which exchanges can I connect?', variant === 'india'
      ? 'Delta Exchange (India and Global), CoinDCX futures, Shark Exchange and Exness are live. One subscription covers every one — connect any or all. MetaTrader 4 and 5 accounts, at any broker, are live too, with their own plan for each MetaTrader account, billed in US dollars.'
      /* "/" as a crawler sees it (region global): CoinDCX and Shark are India
         only (lib/venueRegions.js), so they are not in this answer. */
      : 'Exness is live, and MetaTrader 4 and 5 accounts at any broker, with their own plan for each MetaTrader account, billed in US dollars.'],
    ['Is TradeGuardX the same as TradeGuard?', 'No. TradeGuardX, with an X, is a separate company: a server-side kill switch for crypto and forex trading accounts. It is not connected to Nasdaq TradeGuard, TradeGuard (tradeguard.co) or TradeGuardHQ, which are different products.'],
  ].map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
});
const FAQ_LD = { global: faqLd('global'), india: faqLd('india') };

/**
 * Two pages from one body. "/" is the global homepage: copy for anyone,
 * prices in the visitor's currency, and India-only parts (the tax centre, IST)
 * shown only to visitors in India. "/india" is the Indian page exactly as the
 * homepage used to be: rupees and Indian copy for everyone.
 */
export default function CryptoHomePage({ variant = 'global' }) {
  return (
    <LandingMoneyProvider forceIndia={variant === 'india'}>
      <CryptoHomeBody variant={variant} />
    </LandingMoneyProvider>
  );
}

const SEO_BY_VARIANT = {
  // One homepage for every visitor (owner, 3 Dec 2026, "option B"): a neutral
  // title for both audiences. Crypto ranks through /crypto-kill-switch and the
  // exchange pages, MetaTrader through /metatrader and /metatrader/brokers.
  global: { title: 'Trading Kill Switch for Crypto & MT5', url: 'https://tradeguardx.com', venues: 'Delta, CoinDCX, Shark, Exness and MT5 or MT4 at any broker.' },
  india: { title: "India's First Crypto Trading Kill Switch", url: 'https://tradeguardx.com/india', venues: 'Delta, Exness, CoinDCX, Shark and MetaTrader.' },
};

function CryptoHomeBody({ variant }) {
  const money = useLandingMoney();
  const region = money.region;
  // "Now live on": the visitor's country's main MetaTrader brokers after the
  // MetaTrader chip (lib/mtBrokers.js heroBrokersFor; none in India).
  const heroHtml = useMemo(() => {
    const where = variant === 'india' ? 'in' : region;
    const html = BODIES[variant].aHero
      .replace('<!-- @hero-brokers -->', heroBrokerChipsHtml(money.country, where))
      .replace('<!-- @exness -->', exnessChipHtml(variant === 'india' ? 'IN' : money.country))
      .replace('<!-- @hero-more -->', heroMoreHtml());
    return placeArcTiles(html, heroBrokersFor(money.country, where), where);
  }, [variant, money.country, region]);
  const aRef = useRef(null);
  const a2Ref = useRef(null);
  const a3Ref = useRef(null);
  const bRef = useRef(null);
  const bTailRef = useRef(null);
  const [heroDemoNode, setHeroDemoNode] = useState(null);
  const [heroRatingNode, setHeroRatingNode] = useState(null);
  const reviews = usePublicReviews();
  const { user } = useAuth();

  useSEO({
    title: SEO_BY_VARIANT[variant].title,
    description:
      `Set a daily loss limit once. Break it and TradeGuardX closes your positions and locks the account. ${SEO_BY_VARIANT[variant].venues}`,
    url: SEO_BY_VARIANT[variant].url,
    jsonLd: FAQ_LD[variant],
  });

  // "Available on": no Exness where Exness takes no retail clients (EU/EEA,
  // UK, US, Canada), matching the hero row.
  const exCountry = variant === 'india' ? 'IN' : money.country;
  const bHeadHtml = useMemo(
    () => BODIES[variant].bHead
      .replace('<!-- @exness-card -->', exnessCardHtml(exCountry))
      .replace('<!-- @exness-and -->', exnessAndHtml(exCountry)),
    [variant, exCountry],
  );

  // "Works with your broker" under the MetaTrader card (2 Dec 2026), portalled
  // into its placeholder the same way as the hero demo below.
  const [brokersNode, setBrokersNode] = useState(null);
  useEffect(() => {
    const root = a2Ref.current;
    if (!root) return undefined;
    const acquire = () => {
      const next = root.querySelector('#tgx-mt-brokers') ?? null;
      setBrokersNode((prev) => (prev && prev.isConnected && prev === next ? prev : next));
    };
    acquire();
    const mo = new MutationObserver(acquire);
    mo.observe(root, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [variant]);

  // The hero is injected as raw HTML, so the animated device is portalled into a
  // placeholder inside it rather than rewriting the whole hero as JSX.
  useEffect(() => {
    const root = aRef.current;
    if (!root) return undefined;

    const acquire = () => {
      const next = root.querySelector('#tgx-hero-demo') ?? null;
      // Re-point only when the node we hold is gone or replaced. Anything that
      // re-sets this subtree's innerHTML (an HMR update, a future re-render of
      // the raw HTML) detaches the placeholder, and a portal into a detached
      // node renders nothing — the demo silently disappears until reload.
      setHeroDemoNode((prev) => (prev && prev.isConnected && prev === next ? prev : next));
      const rating = root.querySelector('#tgx-hero-rating') ?? null;
      setHeroRatingNode((prev) => (prev && prev.isConnected && prev === rating ? prev : rating));
    };

    acquire();
    const mo = new MutationObserver(acquire);
    mo.observe(root, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);

  // Both primary signup CTAs (hero and pricing "Start free trial"; was "Try it
  // free for a day") are baked into the raw HTML pointing at /signup — correct for the
  // prerendered/anonymous default, which is who Google and most visitors are.
  // Swap each for a returning, already-logged-in visitor so they're never told
  // to create an account they already have — mirrors what the navbar's own
  // Dashboard/Sign-in swap already does one level up. Only ever upgrades
  // anonymous → logged-in copy, never the reverse, so a slow auth check can't
  // flash "Dashboard" at a visitor who isn't signed in.
  useEffect(() => {
    if (!user) return;
    const swap = (cta) => {
      if (!cta || cta.dataset.authSwapped) return;
      cta.dataset.authSwapped = '1';
      cta.setAttribute('href', '/dashboard');
      const svg = cta.querySelector('svg');
      cta.textContent = 'Dashboard ';
      if (svg) cta.appendChild(svg);
    };
    swap(aRef.current?.querySelector('.hero-ctas a.btn-primary'));
    swap(bTailRef.current?.querySelector('a.btn-primary'));
  }, [user]);

  /*
   * Exchange chips on a phone: fixed, wrapped rows like every other width
   * (owner, 3 Dec 2026). The two moving rows of 28 Nov are gone: with the
   * country's brokers in the row, a moving strip read as "floating".
   */

  /*
   * India hero "See how it works" (owner, 27 Dec 2026): plays the Delta setup
   * video in the popup instead of scrolling. Elsewhere the link keeps jumping
   * to the MetaTrader video under the hero.
   */
  const [heroVideoOpen, setHeroVideoOpen] = useState(false);
  useEffect(() => {
    const link = aRef.current?.querySelector('.hero-watch');
    if (!link || region !== 'in') return undefined;
    const onClick = (e) => {
      e.preventDefault();
      try { trackCtaClick('home_hero_see_how_it_works'); } catch { /* best-effort */ }
      setHeroVideoOpen(true);
    };
    // Capture: runs before the landing smooth-scroll handler, which skips a handled click.
    link.addEventListener('click', onClick, true);
    return () => link.removeEventListener('click', onClick, true);
  }, [region, heroHtml]);

  // The exchange arc fans out the first time it is seen, then waves softly;
  // the wave stops while the row is off screen (tgx.scoped.css, 1b-iii).
  // Without JS, or with reduced motion, the tiles are simply there.
  const arcSeen = useRef(false);
  useEffect(() => {
    const row = aRef.current?.querySelector('.xbanner-lockup');
    if (!row || typeof IntersectionObserver === 'undefined' || isPrerender()) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    // The row is rebuilt when the country answer arrives: don't fan out twice.
    row.classList.add(arcSeen.current ? 'arc-wave' : 'arc-wait');
    let timer;
    const io = new IntersectionObserver(([e]) => {
      row.classList.toggle('arc-paused', !e.isIntersecting);
      clearTimeout(timer);
      if (!e.isIntersecting || arcSeen.current) return;
      // Look again before playing: for one frame while the page loads, the
      // hero demo is missing and the row sits 500px higher, so on a phone it
      // counts as seen before anyone has scrolled to it.
      const start = () => {
        const { top, height } = row.getBoundingClientRect();
        if (top + height / 2 > window.innerHeight || top + height / 2 < 0) {
          io.unobserve(row); // asks for a fresh answer
          io.observe(row);
          return;
        }
        arcSeen.current = true;
        row.classList.replace('arc-wait', 'arc-in');
      };
      timer = setTimeout(start, 350);
    }, { threshold: 0.5 });
    io.observe(row);
    return () => { clearTimeout(timer); io.disconnect(); };
  }, [heroHtml]);

  useLandingAnimations([aRef, a2Ref, a3Ref, bRef, bTailRef]);

  // The raw HTML is written in rupees; rewrite it for the visitor's band.
  //   data-plan="yearly" [data-field="perMonth"] → that band's exact price
  //   data-save="yearly"                          → its saving vs monthly (%)
  //   data-inr="25000"                            → a story figure, as a round
  //                                                 amount in the money they pay
  useEffect(() => {
    const roots = [aRef.current, a2Ref.current, a3Ref.current, bRef.current, bTailRef.current].filter(Boolean);
    const all = (sel) => roots.flatMap((r) => Array.from(r.querySelectorAll(sel)));
    all('[data-plan]').forEach((el) => { el.textContent = money.plan(el.dataset.plan, el.dataset.field || 'price'); });
    all('[data-save]').forEach((el) => { el.textContent = String(money.pricing[el.dataset.save]?.savingsPct ?? ''); });
    all('[data-inr]').forEach((el) => {
      const inr = Number(el.dataset.inr);
      if (Number.isFinite(inr)) el.textContent = money.example(inr);
    });
  }, [money]);

  return (
    <>
      {heroDemoNode && createPortal(<HeroLiveDemo />, heroDemoNode)}
      {heroRatingNode && createPortal(<HeroRating stats={reviews?.stats} />, heroRatingNode)}
      {heroVideoOpen && <VideoLightbox video={ownVideoFor('delta')} onClose={() => setHeroVideoOpen(false)} />}
      {/* Flat background: base colour and depth glows, no stars. */}
      <div className="landing-bg" aria-hidden />

      <RawHtml className="tgx-home" innerRef={aRef} html={heroHtml} region={region} variant={variant} />
      {/* Trading in Action — straight after the hero: see it work before reading how.
          The reels are Indian crypto sessions, so visitors outside India get
          the MT5 setup video in their place (owner, 30 Nov 2026). */}
      {region === 'in' ? <TradingInAction /> : <MtSetupVideoSection />}
      {/* Reviews: straight after the video (30 Dec 2026); they sat near the end of the page, where few people got to. */}
      <ReviewsShowcase live={reviews} />
      {/* A day in the life. */}
      <RawHtml className="tgx-home" innerRef={a2Ref} html={BODIES[variant].aDayInLife} region={region} variant={variant} />
      {brokersNode && createPortal(<MtBrokerShowcase region={variant === 'india' ? 'in' : region} />, brokersNode)}
      {/* Rules. */}
      <RawHtml className="tgx-home" innerRef={a3Ref} html={BODIES[variant].aRules} region={region} variant={variant} />
      {/* AI Journal section removed from the homepage (owner, 26 Dec 2026). */}
      {/* Available on. */}
      <RawHtml className="tgx-home" innerRef={bRef} html={bHeadHtml} region={region} variant={variant} />
      <LandingDivider />
      {/* Pricing + FAQ. */}
      <RawHtml className="tgx-home" innerRef={bTailRef} html={BODIES[variant].bTail} region={region} variant={variant} />
      {/* Phone: Start free trial fixed to the bottom (owner, 26 Dec 2026). */}
      <StickyTrialBar />
    </>
  );
}
