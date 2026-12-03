import { useState } from 'react';
import { Link } from 'react-router-dom';
import VenueMark from './VenueMark';
import { venueFor } from '../../lib/venues';
import { trackCtaClick } from '../../lib/analytics';
import { connectTutorialFor, formatLength, lessonFor } from '../../content/tutorials';
import TutorialPlayer from '../tutorials/TutorialPlayer';
import { sx } from './shell/sx';
import { splitByRegion, useVisitorCountry, useVisitorRegion } from '../../lib/venueRegions';
import { heroBrokersFor, loadMtCatalogue, searchMtCatalogue, setMtBrokerHint } from '../../lib/mtBrokers';

/**
 * Choose the exchange. The first real decision in setup, and the only one in
 * it that is genuinely the user's — everything after is derived, pasted or
 * defaulted.
 *
 * Extracted because it is now rendered on the accounts page and as step one
 * of the setup flow. Two copies of the list of venues we support is two
 * places to forget a venue, and the one that gets forgotten is always the
 * newest — the one people are being told about.
 */
export default function VenuePicker({ venues, loading, onPick, columns }) {
  /* The visitor's region first; another region's exchanges collapse under
     "Other regions" rather than disappear, so a trader who is travelling or
     on a VPN can still pick their own (lib/venueRegions.js, 28 Nov 2026). */
  const region = useVisitorRegion();
  const country = useVisitorCountry();
  const [showOther, setShowOther] = useState(false);
  const [playing, setPlaying] = useState(null);
  if (loading && venues.length === 0) {
    return <p style={sx('margin:0;font-size:12.5px;color:var(--ink-3)')}>Loading exchanges…</p>;
  }
  const [here, elsewhere] = splitByRegion(venues, region, (v) => v.brokerId);
  const isMt = (v) => venueFor(v.brokerId)?.connectKind === 'mt';
  /* Card look (owner, 3 Dec 2026: "make this look beautiful like cards"):
     a brand tile, the name, one line saying what it is, and on hover a lift,
     an accent edge in the venue's colour and an arrow. The one-line
     description replaced the ⓘ tooltips. */
  const card = ({ key, attr, mark, title, pill, desc, accent, onClick, disabled }) => (
    <button
      key={key}
      type="button"
      className="vp-card"
      disabled={disabled}
      onClick={onClick}
      style={{ '--vp-accent': accent }}
      {...attr}
    >
      {mark}
      <span className="vp-text">
        <span className="vp-title">{title}{pill && <span className="vp-pill">{pill}</span>}</span>
        <span className="vp-desc">{desc}</span>
      </span>
      <svg className="vp-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
    </button>
  );
  const brokerCard = (b) => card({
    key: `mt-${b.name}`,
    attr: { 'data-mt-broker-card': b.name },
    mark: <VenueMark slug={b.name === 'Exness' ? 'exness' : `broker-${b.name}`} name={b.name} size={40} radius={11} accent={b.name === 'Exness' ? undefined : accentFor(b.name)} />,
    title: b.name,
    pill: b.name === 'Exness' ? 'MT5 & MT4' : null,
    desc: b.name === 'Exness' ? 'Login + server, no API key' : 'MT5 & MT4 · broker login',
    accent: b.name === 'Exness' ? '#E6B800' : accentFor(b.name),
    onClick: () => { try { trackCtaClick(`setup_picker_mt_card_${b.name}`); } catch { /* best-effort */ } setMtBrokerHint(b.q); onPick(mtId); },
  });
  const venueCard = (pf) => {
    /* `planned` venues are shown rather than hidden: "is my exchange
       coming" is a question people ask before they sign up, and an empty
       space does not answer it. */
    const planned = pf.status === 'planned';
    const sub = venueFor(pf.brokerId)?.pickerSub ?? null;
    return card({
      key: pf.brokerId,
      mark: <VenueMark slug={pf.brokerId} name={pf.name} size={40} radius={11} />,
      title: pf.name,
      pill: sub ? sub.replace(/[()]/g, '') : null,
      desc: planned ? 'Coming soon' : describe(pf),
      accent: venueAccent(pf.brokerId),
      disabled: planned,
      onClick: () => onPick(pf.brokerId),
    });
  };
  const grid = (list, brokers = [], tail = []) => (
    <div className="vp-grid" style={columns ? { gridTemplateColumns: columns } : undefined}>
      {list.map(venueCard)}
      {brokers.map(brokerCard)}
      {tail.map(venueCard)}
    </div>
  );

  const mt = [...here, ...elsewhere].find((v) => venueFor(v.brokerId)?.connectKind === 'mt' && v.status !== 'planned');
  const mtId = mt?.brokerId;
  /* MetaTrader brokers as cards beside the exchanges (owner, 3 Dec 2026):
     Exness on MT5/MT4 first (its own card is the web terminal), then the
     brokers most traders use in this country (lib/mtBrokers.js, the homepage
     list). Each opens MetaTrader connect with that broker typed in; the
     search below finds every other one. */
  const brokerCards = mt
    ? [{ name: 'Exness', q: 'Exness' }, ...heroBrokersFor(country, region).slice(0, 4).map((name) => ({ name, q: name }))]
    : [];
  /* Two groups (owner, 3 Dec 2026): crypto exchanges, then forex and
     MetaTrader — Exness's web terminal, the country's brokers, and "Other
     MT4/MT5 broker" last, with the search under it. No setup-video links on
     the cards; the tutorials link below keeps them one tap away. */
  const crypto = here.filter((v) => !isMt(v) && !String(v.brokerId).startsWith('exness'));
  const forex = here.filter((v) => String(v.brokerId).startsWith('exness'));
  const mtHere = here.filter(isMt);
  const groupHead = (t, note) => (
    <div className="vp-head">
      <span>{t}</span>
      {note && <span className="vp-head-note">{note}</span>}
    </div>
  );
  return (
    <>
    <style>{VP_CSS}</style>
    {/* The setup videos live below, under "How to set up" (owner, 3 Dec 2026). */}
    {crypto.length > 0 && (
      <div style={sx('margin-bottom:20px')}>
        {groupHead('Crypto exchanges', 'India')}
        {grid(crypto)}
      </div>
    )}
    {(forex.length > 0 || mtHere.length > 0) && groupHead('Forex & MetaTrader brokers', countryName(country) ? `Popular in ${countryName(country)}` : 'MT5 & MT4')}
    {/* Exness twice (web, MetaTrader) + the country's top four: always six,
        two even rows of three. "Another broker" is the search card below —
        one way to pick it, not a card and a search doing the same job. */}
    {grid(forex, brokerCards)}
    {mt && (
      <MtBrokerFinder onPick={(q) => { setMtBrokerHint(q); onPick(mt.brokerId); }} />
    )}
    {elsewhere.length > 0 && (
      <div style={sx('margin-top:12px')}>
        <button
          type="button"
          aria-expanded={showOther}
          data-other-regions
          onClick={() => setShowOther((v) => !v)}
          style={sx('display:inline-flex;align-items:center;gap:6px;padding:0;border:0;background:transparent;font-size:12.5px;font-weight:600;color:var(--ink-3);cursor:pointer')}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: showOther ? 'rotate(90deg)' : 'none', transition: 'transform .15s' }}>
            <path d="M9 6l6 6-6 6" />
          </svg>
          Other regions ({elsewhere.length})
        </button>
        {showOther && <div style={sx('margin-top:10px')}>{grid(elsewhere)}</div>}
      </div>
    )}
    {/* How to set up (owner, 3 Dec 2026): the per-exchange setup videos left
        the cards; here they are together, one tile each, in a pop-up player.
        Only the venues shown above (this region), video or written steps. */}
    <HowToSetUp venues={[...crypto, ...forex, ...mtHere]} onPlay={setPlaying} />
    {playing && <TutorialPlayer list={[playing]} index={0} setIndex={() => {}} onClose={() => setPlaying(null)} />}
    </>
  );
}

/**
 * "Using MetaTrader? Find your broker" (owner, 2 Dec 2026). A trader who
 * thinks "XM" rather than "MT5" sees their broker by name; picking it opens
 * the MetaTrader connect form with the broker already typed into the server
 * search. Any broker not listed still works through the MetaTrader card.
 */
function MtBrokerFinder({ onPick }) {
  const [q, setQ] = useState('');
  const [catalogue, setCatalogue] = useState(null);
  /* Typing searches MetaApi's whole catalogue (every broker we can connect,
     loaded on first focus). */
  const load = () => { if (!catalogue) loadMtCatalogue().then(setCatalogue).catch(() => {}); };
  // The country's brokers are cards above; this finds every other one.
  const shown = q.trim()
    ? searchMtCatalogue(catalogue, q, 8).map((h) => ({ name: h.brand?.name ?? h.company, q: h.q, sub: h.brand ? h.company : null }))
    : [];
  const typed = q.trim();
  return (
    <div data-mt-broker-finder className="vp-find">
      <div className="vp-find-head">
        <VenueMark slug="mt" name="MetaTrader" size={40} radius={11} />
        <div>
          <label htmlFor="mt-broker-find" className="vp-find-label">Another MT4 or MT5 broker?</label>
          <p className="vp-find-sub">Search 1,295 brokers, or continue and pick your server on the next step.</p>
        </div>
      </div>
      <div className="vp-find-box">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        <input
          id="mt-broker-find"
          value={q}
          onChange={(e) => { setQ(e.target.value); load(); }}
          onFocus={load}
          placeholder="e.g. Tradeview, Libertex, ICMarketsSC-MT5"
          autoComplete="off"
          spellCheck={false}
        />
      </div>
      {typed && (
        <div className="vp-find-hits">
          {shown.map((b) => (
            <button key={`${b.name}|${b.sub ?? ''}`} type="button" className="vp-chip" title={b.sub ?? undefined} onClick={() => { try { trackCtaClick(`setup_picker_mt_broker_${b.name}`); } catch { /* best-effort */ } onPick(b.q); }}>
              <span className="vp-chip-ok" aria-hidden="true">&#10003;</span>{b.name}
            </button>
          ))}
        </div>
      )}
      <div className="vp-find-foot">
        <span className="vp-find-note">Works with any broker that gives you an MT4 or MT5 login.</span>
        <button type="button" className="vp-continue" data-mt-other onClick={() => onPick(typed)}>
          {typed && shown.length === 0 ? <>Continue with &ldquo;{typed}&rdquo;</> : 'Continue with another broker'} <span aria-hidden="true">&rarr;</span>
        </button>
      </div>
    </div>
  );
}

function HowToSetUp({ venues, onPlay }) {
  const items = venues
    .filter((v) => v.status !== 'planned')
    .map((v) => {
      const video = connectTutorialFor(v.brokerId);
      const lesson = video ? null : lessonFor(v.brokerId);
      const mtv = venueFor(v.brokerId)?.connectKind === 'mt';
      const name = mtv ? 'MetaTrader' : v.name;
      const short = mtv ? 'MetaTrader · any broker' : SHORT_NAMES[String(v.brokerId).split(/[-_]/)[0]] ?? v.name;
      return video || lesson ? { id: v.brokerId, name, short, video, lesson } : null;
    })
    .filter(Boolean);
  if (items.length === 0) return null;
  return (
    <div className="vp-howto">
      <div className="vp-howto-head">
        <span className="vp-howto-icon" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z" /></svg>
        </span>
        <div>
          <p className="vp-howto-title">How to set up</p>
          <p className="vp-howto-sub">A short video for each exchange: create the key or log in, connect, done. <Link to="/dashboard/tutorials" className="vp-howto-all">All tutorials →</Link></p>
        </div>
      </div>
      {/* One pill per PLATFORM, not per broker: every MT4/MT5 broker shares
          the MetaTrader video, so this stays at ~5 however many brokers there
          are. Short names, no truncation; pills wrap. */}
      <div className="vp-howto-list">
        {items.map((it) => (it.video ? (
          <button
            key={it.id}
            type="button"
            className="vp-howto-item"
            onClick={() => { try { trackCtaClick(`setup_picker_video_${it.id}`); } catch { /* best-effort */ } onPlay(it.video); }}
            aria-label={`Watch how to set up ${it.name}`}
          >
            <span className="vp-howto-play" aria-hidden="true">&#9654;</span>
            <span>{`${it.short} · ${formatLength(it.video.seconds)}`}</span>
          </button>
        ) : (
          <Link key={it.id} to={`/dashboard/tutorials#${it.lesson.key}`} className="vp-howto-item" aria-label={`Read how to set up ${it.name}`}>
            <span className="vp-howto-play vp-howto-read" aria-hidden="true">&#9776;</span>
            <span>{`${it.short} · ${it.lesson.steps?.length ?? ''} steps`}</span>
          </Link>
        )))}
      </div>
    </div>
  );
}

const SHORT_NAMES = { delta: 'Delta', coindcx: 'CoinDCX', shark: 'Shark', exness: 'Exness Web', bybit: 'Bybit' };

/** One line under each venue's name: what it is and how it connects. */
const DESCRIPTIONS = {
  delta: 'Crypto futures · API key',
  coindcx: 'Futures · API key',
  shark: 'INR futures · API key',
  exness: 'Exness platform · API key',
  bybit: 'USDT perpetuals · API key',
  mt: 'Any of 1,295 MT4 & MT5 brokers',
};
function describe(pf) {
  const id = String(pf.brokerId);
  const key = Object.keys(DESCRIPTIONS).find((k) => id === k || id.startsWith(`${k}_`) || id.startsWith(`${k}-`));
  return key ? DESCRIPTIONS[key] : venueFor(pf.brokerId)?.pickerNote ?? '';
}
const VENUE_ACCENTS = { delta: '#FD7D02', coindcx: '#EF7A18', shark: '#4DB8E8', exness: '#E6B800', bybit: '#F7A600', mt: '#2E7BEB' };
function venueAccent(brokerId) {
  const id = String(brokerId);
  const key = Object.keys(VENUE_ACCENTS).find((k) => id === k || id.startsWith(k));
  return key ? VENUE_ACCENTS[key] : '#00D4AA';
}
/** "India", "United Arab Emirates" … from an ISO code; null when unknown. */
function countryName(code) {
  if (!code) return null;
  try {
    const n = new Intl.DisplayNames(['en'], { type: 'region' }).of(String(code).toUpperCase());
    return n && n !== code ? n.replace('United Arab Emirates', 'the UAE').replace('United States', 'the US').replace('United Kingdom', 'the UK') : null;
  } catch {
    return null;
  }
}

/** A steady colour per broker name, so each monogram reads as its own tile. */
const BROKER_PALETTE = ['#2E7BEB', '#8B5CF6', '#0EA5A4', '#E4572E', '#D97706', '#DB2777', '#16A34A', '#0891B2'];
function accentFor(name) {
  let h = 0;
  for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return BROKER_PALETTE[h % BROKER_PALETTE.length];
}

const VP_CSS = `
.vp-howto{margin-top:18px;padding:16px;border:1px solid var(--line);border-radius:15px;background:var(--surface)}
.vp-howto-head{display:flex;align-items:center;gap:13px}
.vp-howto-icon{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:color-mix(in srgb,#E11D2E 12%,transparent);color:#E11D2E;flex:none}
.vp-howto-all{color:var(--mint);font-weight:600;text-decoration:none;white-space:nowrap}
.vp-howto-title{margin:0;font-size:14.5px;font-weight:650}
.vp-howto-sub{margin:3px 0 0;font-size:12px;color:var(--ink-3)}
.vp-howto-list{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.vp-howto-item{display:inline-flex;align-items:center;gap:8px;padding:8px 13px 8px 9px;border:1px solid var(--line);border-radius:999px;background:var(--surface-2);color:var(--ink);text-decoration:none;cursor:pointer;font:inherit;font-size:13px;font-weight:600;white-space:nowrap;transition:border-color .15s ease,transform .15s ease}
.vp-howto-item:hover{border-color:#E11D2E;transform:translateY(-1px)}
.vp-howto-play{display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:color-mix(in srgb,#E11D2E 14%,transparent);color:#E11D2E;font-size:9px}
.vp-howto-read{background:color-mix(in srgb,var(--ink-3) 14%,transparent);color:var(--ink-2);font-size:11px}
@media (prefers-reduced-motion:reduce){.vp-howto-item{transition:none}.vp-howto-item:hover{transform:none}}
.vp-find{margin-top:14px;padding:16px;border:1px solid var(--line);border-radius:15px;background:var(--surface)}
.vp-find-label{display:block;font-size:14.5px;font-weight:650}
.vp-find-box{display:flex;align-items:center;gap:9px;margin-top:10px;padding:0 13px;border:1px solid var(--line-strong);border-radius:11px;background:var(--surface-2);color:var(--ink-3);transition:border-color .15s ease}
.vp-find-box:focus-within{border-color:#2E7BEB}
.vp-find-box input{flex:1;min-width:0;padding:11px 0;border:0;outline:0;background:transparent;color:var(--ink);font-size:14.5px}
.vp-find-hits{display:flex;flex-wrap:wrap;gap:8px;margin-top:11px}
.vp-chip{display:inline-flex;align-items:center;gap:7px;padding:7px 12px;border:1px solid var(--line-strong);border-radius:999px;background:var(--surface-2);font-size:13px;font-weight:600;color:var(--ink);cursor:pointer;transition:border-color .15s ease}
.vp-chip:hover{border-color:#2E7BEB}
.vp-chip-ok{display:grid;place-items:center;width:16px;height:16px;border-radius:50%;background:rgba(0,212,170,.15);color:var(--mint);font-size:10px}
.vp-chip-ghost{font-weight:500;color:var(--ink-2)}
.vp-find-note{font-size:11.5px;color:var(--ink-3)}
.vp-grid{display:grid;gap:12px;grid-template-columns:repeat(3,minmax(0,1fr))}
@media (max-width:980px){.vp-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:560px){.vp-grid{grid-template-columns:1fr}}
.vp-pill{display:inline-block;margin-left:8px;padding:2px 7px;border-radius:999px;border:1px solid color-mix(in srgb,var(--vp-accent) 40%,var(--line));background:color-mix(in srgb,var(--vp-accent) 10%,transparent);font:700 9.5px/1.4 'JetBrains Mono',monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-2);vertical-align:2px;white-space:nowrap}
.vp-find-head{display:flex;align-items:center;gap:13px}
.vp-find-sub{margin:3px 0 0;font-size:12px;color:var(--ink-3)}
.vp-find-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-top:12px}
.vp-continue{display:inline-flex;align-items:center;gap:6px;padding:9px 14px;border:1px solid #2E7BEB;border-radius:10px;background:color-mix(in srgb,#2E7BEB 10%,transparent);font-size:13px;font-weight:650;color:var(--ink);cursor:pointer}
.vp-continue:hover{background:color-mix(in srgb,#2E7BEB 18%,transparent)}
.vp-head{display:flex;align-items:baseline;gap:8px;margin:0 0 10px;font:700 10.5px/1.2 'JetBrains Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-2)}
.vp-head-note{padding:2px 7px;border-radius:999px;border:1px solid var(--line);color:var(--ink-3);font-size:9.5px;letter-spacing:.1em}
.vp-card{position:relative;display:flex;align-items:center;gap:13px;width:100%;min-height:78px;padding:14px 16px;border:1px solid var(--line);border-radius:15px;background:var(--surface);color:var(--ink);text-align:left;cursor:pointer;overflow:hidden;transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease}
.vp-card::before{content:'';position:absolute;left:0;top:12px;bottom:12px;width:3px;border-radius:0 3px 3px 0;background:var(--vp-accent);opacity:0;transition:opacity .16s ease}
.vp-card:hover:not(:disabled){transform:translateY(-2px);border-color:color-mix(in srgb,var(--vp-accent) 45%,var(--line));box-shadow:0 14px 28px -18px color-mix(in srgb,var(--vp-accent) 70%,transparent)}
.vp-card:hover:not(:disabled)::before{opacity:1}
.vp-card:focus-visible{outline:2px solid var(--vp-accent);outline-offset:2px}
.vp-card:disabled{opacity:.5;cursor:not-allowed}
.vp-text{flex:1;min-width:0}
.vp-title{display:block;font-size:14.5px;font-weight:650;line-height:1.25;letter-spacing:-.005em}
.vp-desc{display:block;margin-top:4px;font-size:12px;line-height:1.35;color:var(--ink-3)}
.vp-arrow{flex:none;color:var(--ink-3);opacity:0;transform:translateX(-4px);transition:opacity .16s ease,transform .16s ease,color .16s ease}
.vp-card:hover:not(:disabled) .vp-arrow{opacity:1;transform:none;color:var(--vp-accent)}
@media (hover:none){.vp-arrow{opacity:.55;transform:none}}
@media (prefers-reduced-motion:reduce){.vp-card,.vp-card::before,.vp-arrow{transition:none}.vp-card:hover:not(:disabled){transform:none}}
`;
