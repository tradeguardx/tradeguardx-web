import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import HeroLiveDemo from '../components/landing/HeroLiveDemo';
import { useSEO } from '../hooks/useSEO';
import { ENFORCED_RULES } from '../lib/venueSeo';
import { bandSync, detectBand } from '../lib/priceBands';
import { MT_PASS_PRICE, mtPricesFor, perMonth } from '../lib/mtPricing';
import { MT_FAQ } from '../lib/mtFaq';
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
const TITLE = 'Trading Killswitch for MT5 & MT4 | TradeGuardX';
const DESCRIPTION =
  'A trading kill switch for MetaTrader 4 and 5 at any broker. Set a daily loss limit once; we close your positions and lock the account on desktop, phone and web.';

const FAQ_LD = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: MT_FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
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

/* What each rule does when it fires: the honest column, as on the venue pages. */
const FIRES = {
  full: { label: 'Closes & locks', color: '#00d4aa', bg: 'rgba(0,212,170,0.12)', border: 'rgba(0,212,170,0.3)' },
  'one position': { label: 'Closes one trade', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)', border: 'rgba(245,158,11,0.28)' },
  'alert only': { label: 'Alert only', color: '#94a3b8', bg: 'rgba(148,163,184,0.1)', border: 'rgba(148,163,184,0.25)' },
};

const RULES_HTML = `<div class="rules-simple">${ENFORCED_RULES.map((r) => {
  const f = FIRES[r.fires];
  return `<div class="rs-item"><b>${esc(r.name)}</b>`
    + `<span style="align-self:flex-start;margin:2px 0 4px;padding:3px 8px;border-radius:6px;border:1px solid ${f.border};background:${f.bg};color:${f.color};font-family:var(--mono);font-size:10.5px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;">${esc(f.label)}</span>`
    + `<span>${esc(r.does)}</span></div>`;
}).join('')}</div>`;

const FAQ_HTML = `<div class="faq-list">${MT_FAQ.map((f) => (
  `<details class="faq-item"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`
)).join('')}</div>`;

const BODY = rawBody.replace('<!-- @rules -->', RULES_HTML).replace('<!-- @faq -->', FAQ_HTML);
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

  useSEO({ title: TITLE, rawTitle: true, description: DESCRIPTION, url: URL, jsonLd: FAQ_LD });
  useLandingAnimations([headRef, tailRef]);

  // Portal the live demo into the hero placeholder (as CryptoHomePage does).
  const [heroDemoNode, setHeroDemoNode] = useState(null);
  useEffect(() => {
    const root = headRef.current;
    if (!root) return undefined;
    const acquire = () => {
      const next = root.querySelector('#tgx-hero-demo') ?? null;
      setHeroDemoNode((prev) => (prev && prev.isConnected && prev === next ? prev : next));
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
      el.textContent = el.dataset.field === 'perMonth' ? perMonth(total, MONTHS[plan]) : `$${total}`;
    });
    all('[data-mt-save]').forEach((el) => {
      const plan = el.dataset.mtSave;
      el.textContent = String(Math.max(0, Math.round((1 - p[plan] / (p.monthly * MONTHS[plan])) * 100)));
    });
    all('[data-mt-pass]').forEach((el) => { el.textContent = String(MT_PASS_PRICE); });
  }, [band]);

  return (
    <>
      <div className="landing-bg" aria-hidden />
      {heroDemoNode && createPortal(
        <HeroLiveDemo instrument="EURUSD · MT5" instrumentShort="EURUSD" logo="/brokers/metatrader.png" enforceLine="Positions closed · new trades closed as they open." money={USD_DEMO} />,
        heroDemoNode,
      )}
      <RawHtml className="tgx-home" innerRef={headRef} html={BODY_HEAD} region="global" variant="metatrader" />
      <LandingDivider />
      <RawHtml className="tgx-home" innerRef={tailRef} html={BODY_TAIL} region="global" variant="metatrader" />
    </>
  );
}
