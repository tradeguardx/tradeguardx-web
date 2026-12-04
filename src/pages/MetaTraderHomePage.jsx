import { MT_SOFTWARE_LD } from '../lib/mtSchema';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import HeroLiveDemo from '../components/landing/HeroLiveDemo';
import FeatureVideo from '../components/landing/FeatureVideo';
import { lessonFor, videoObjectFor } from '../content/tutorials';
import { useSEO } from '../hooks/useSEO';
import { ogImageFor } from '../lib/publicRoutes';
import { bandSync, detectBand } from '../lib/priceBands';
import { mtCurrency, mtMoney, mtPassPrice, mtPricesFor, mtTaxText, perMonth } from '../lib/mtPricing';
import { MT_FAQ } from '../lib/mtFaq';
import MtBrokerShowcase from '../components/landing/MtBrokerShowcase';
import { useVisitorRegion } from '../lib/venueRegions';
import { LandingDivider, RawHtml } from '../landing/LandingParts';
import { useLandingAnimations } from '../landing/useLandingAnimations';
import '../landing/tgx.scoped.css';
import rawBody from '../landing/tgx-mt-body.html?raw';

/**
 * /metatrader — the homepage for MetaTrader 4 & 5 traders (owner, 28 Nov 2026).
 *
 * Built from the same sections, classes and animations as the crypto
 * homepage, with its own body (landing/tgx-mt-body.html). Global only, like
 * every MetaTrader page. The head-term article at /metatrader-kill-switch
 * stays as it is; this page is where the homepage's MetaTrader card leads.
 */

const URL = 'https://tradeguardx.com/metatrader';
// "Kill switch" as two words: that is how people search it (SEO review, 28 Nov 2026).
const TITLE = 'Trading Kill Switch for MT5 & MT4 — TradeGuardX';
const DESCRIPTION =
  'A trading kill switch for MetaTrader 4 and 5 at any broker. Set a daily loss limit once; we close your positions and lock the account on desktop, phone and web.';

const FAQ_PAGE = {
  '@type': 'FAQPage',
  mainEntity: MT_FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
};
/* The MT5 setup video (29 Nov 2026), shown big right after the brokers. */
const MT_LESSON = lessonFor('metatrader');
const MT_VIDEO_LD = videoObjectFor('metatrader');
const FAQ_LD = {
  '@context': 'https://schema.org',
  '@graph': [MT_SOFTWARE_LD, FAQ_PAGE, ...(MT_VIDEO_LD ? [MT_VIDEO_LD] : [])],
};

/* The hero demo's money: US dollars, the crypto demo's rupee figures scaled to
   an MT account (25,000 -> $500 daily loss limit). */
const USD_DEMO = {
  symbol: '$',
  exampleValue: (n) => Math.round(n / 50),
  format: (n) => `$${Math.round(n).toLocaleString('en-US')}`,
};

const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const FAQ_HTML = `<div class="faq-list">${MT_FAQ.map((f) => (
  `<details class="faq-item"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`
)).join('')}</div>`;

const BODY = rawBody.replace('<!-- @faq -->', FAQ_HTML);
const PRICING_MARKER = '<!-- PRICING SPLIT -->';
const _split = BODY.indexOf(PRICING_MARKER);
const BODY_HEAD = _split >= 0 ? BODY.slice(0, _split) : BODY;   // hero → how it works
const BODY_TAIL = _split >= 0 ? BODY.slice(_split) : '';         // pricing + FAQ

/** The visitor's band: a guess now, the answer once /api/geo replies. */
function useBand() {
  const [band, setBand] = useState(() => bandSync());
  useEffect(() => {
    let on = true;
    detectBand().then((b) => { if (on) setBand(b); }).catch(() => {});
    return () => { on = false; };
  }, []);
  return band;
}

const MONTHS = { monthly: 1, quarterly: 3, yearly: 12 };

export default function MetaTraderHomePage() {
  const headRef = useRef(null);
  const tailRef = useRef(null);
  const band = useBand();
  const region = useVisitorRegion();

  useSEO({
    title: TITLE,
    rawTitle: true,
    description: DESCRIPTION,
    url: URL,
    image: ogImageFor('/metatrader'),
    imageAlt: 'The trading kill switch for MT5 & MT4 — TradeGuardX',
    jsonLd: FAQ_LD,
  });
  useLandingAnimations([headRef, tailRef]);

  // Portal the live demo into the hero placeholder (as CryptoHomePage does).
  const [heroDemoNode, setHeroDemoNode] = useState(null);
  // …and the MT5 setup video into its placeholder under the 4 steps.
  const [tutorialNode, setTutorialNode] = useState(null);
  const [brokersNode, setBrokersNode] = useState(null);
  useEffect(() => {
    const root = headRef.current;
    if (!root) return undefined;
    const acquire = () => {
      const next = root.querySelector('#tgx-hero-demo') ?? null;
      setHeroDemoNode((prev) => (prev && prev.isConnected && prev === next ? prev : next));
      const tut = root.querySelector('#tgx-mt-tutorial') ?? null;
      setTutorialNode((prev) => (prev && prev.isConnected && prev === tut ? prev : tut));
      const br = root.querySelector('#tgx-mt-brokers') ?? null;
      setBrokersNode((prev) => (prev && prev.isConnected && prev === br ? prev : br));
    };
    acquire();
    const mo = new MutationObserver(acquire);
    mo.observe(root, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);

  // The markup holds band A (list price); rewrite it for the visitor's band.
  useEffect(() => {
    const roots = [headRef.current, tailRef.current].filter(Boolean);
    const all = (sel) => roots.flatMap((r) => Array.from(r.querySelectorAll(sel)));
    const p = mtPricesFor(band);
    all('[data-mt-plan]').forEach((el) => {
      const plan = el.dataset.mtPlan;
      const total = p[plan];
      if (!Number.isFinite(total)) return;
      el.textContent = el.dataset.field === 'perMonth' ? perMonth(total, MONTHS[plan], band) : mtMoney(total, band);
    });
    all('[data-mt-save]').forEach((el) => {
      const plan = el.dataset.mtSave;
      el.textContent = String(Math.max(0, Math.round((1 - p[plan] / (p.monthly * MONTHS[plan])) * 100)));
    });
    all('[data-mt-pass]').forEach((el) => { el.textContent = mtMoney(mtPassPrice(band), band); });
    all('[data-mt-currency]').forEach((el) => { el.textContent = mtCurrency(band) === 'INR' ? 'rupees' : 'US dollars'; });
    all('[data-mt-tax]').forEach((el) => { el.textContent = mtTaxText(band); });
  }, [band]);

  return (
    <>
      <div className="landing-bg" aria-hidden />
      {heroDemoNode && createPortal(
        <HeroLiveDemo instrument="EURUSD · MT5" instrumentShort="EURUSD" logo="/brokers/metatrader.png" enforceLine="Positions closed · new trades closed as they open." money={USD_DEMO} />,
        heroDemoNode,
      )}
      {brokersNode && createPortal(<MtBrokerShowcase region={region ?? 'global'} />, brokersNode)}
      {tutorialNode && MT_LESSON?.video && createPortal(
        <FeatureVideo
          id={MT_LESSON.video.id}
          seconds={MT_LESSON.video.seconds}
          title={MT_LESSON.title}
          chip="MT5"
          caption="The full setup and a live test on the phone, in under three minutes."
          steps="Setup · Connect · Live test"
        />,
        tutorialNode,
      )}
      <RawHtml className="tgx-home" innerRef={headRef} html={BODY_HEAD} region={region ?? 'global'} variant="metatrader" />
      <LandingDivider />
      <RawHtml className="tgx-home" innerRef={tailRef} html={BODY_TAIL} region={region ?? 'global'} variant="metatrader" />
    </>
  );
}
