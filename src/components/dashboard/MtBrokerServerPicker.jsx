import { useEffect, useMemo, useState } from 'react';
import VenueMark from './VenueMark';
import { VP_CSS, accentFor } from './venueCards';
import { sx } from './shell/sx';
import { searchMtServers } from '../../api/exchangeCredentialsApi';
import { MT_BROKERS, heroBrokersFor, loadMtCatalogue, searchMtCatalogue } from '../../lib/mtBrokers';
import { useVisitorCountry, useVisitorRegion } from '../../lib/venueRegions';
import { trackCtaClick } from '../../lib/analytics';

/**
 * MetaTrader connect, step 1, as cards (owner, 4 Dec 2026: "the card changes
 * we did for venue … people like it"):
 *
 *   1. Which broker?  The country's popular brokers as cards (same cards as
 *      the venue picker) + a search over every MetaApi broker.
 *   2. MT5 or MT4?    Two cards; MT5 pre-selected.
 *   3. Your server?   That broker's real servers as chips, Real and Demo,
 *                     from MetaApi's live server search (the catalogue
 *                     misses some, e.g. Exness-MT5Real8) merged with the
 *                     catalogue. Typing stays as the fallback.
 *
 * The parent owns platform + server; this only helps pick them.
 */

const DEMO = /demo|trial|contest/i;
const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

function brandFor(name) {
  return MT_BROKERS.find((b) => norm(b.name) === norm(name)) ?? null;
}

export default function MtBrokerServerPicker({ accessToken, accountId, platform, setPlatform, server, setServer, brokerHint, mt4Enabled = true, disabled = false }) {
  const country = useVisitorCountry();
  const region = useVisitorRegion();
  const [broker, setBroker] = useState(() => (brokerHint ? { name: brandFor(brokerHint)?.name ?? brokerHint, q: brokerHint } : null));
  const [catalogue, setCatalogue] = useState(null);
  const [find, setFind] = useState('');
  const [typing, setTyping] = useState(false);
  const [live, setLive] = useState({ key: '', list: null });
  const [showAll, setShowAll] = useState(false);

  useEffect(() => { loadMtCatalogue().then(setCatalogue).catch(() => {}); }, []);

  const cards = useMemo(
    () => ['Exness', ...heroBrokersFor(country, region).filter((n) => n !== 'Exness').slice(0, 5)],
    [country, region],
  );

  /* The broker's servers for this platform: MetaApi's live search, by the
     broker's name and its compact form ("IC Markets" → "ICMarkets"). */
  const key = broker ? `${broker.q}|${platform}` : '';
  useEffect(() => {
    if (!broker || !accessToken || !accountId) return undefined;
    let alive = true;
    const queries = [...new Set([broker.q, broker.q.replace(/\s+/g, '')])].filter((q) => q.length >= 2);
    Promise.all(queries.map((q) => searchMtServers({ accessToken, accountId, platform, q }).catch(() => [])))
      .then((lists) => { if (alive) setLive({ key, list: lists.flat() }); });
    return () => { alive = false; };
  }, [key, broker, accessToken, accountId, platform]);

  const servers = useMemo(() => {
    if (!broker) return { real: [], demo: [] };
    const brand = brandFor(broker.name);
    const fromLive = live.key === key ? (live.list ?? []).map((x) => x.server) : [];
    const fromCatalogue = (catalogue?.brokers ?? [])
      .filter((e) => (brand ? [e.company, ...e.mt4, ...e.mt5].some((h) => brand.m.test(h)) : norm(e.company).includes(norm(broker.q))))
      .flatMap((e) => (platform === 'mt4' ? e.mt4 : e.mt5));
    const keep = (s) => (brand ? brand.m.test(s) || fromLive.includes(s) : true);
    const all = [...new Set([...fromLive, ...fromCatalogue])].filter(keep);
    // Plain names first ("Exness-MT5Real8" before "ExnessVG-MT5Real8"), then by number.
    all.sort((a, b) => (a.split('-')[0].length - b.split('-')[0].length) || a.localeCompare(b, undefined, { numeric: true }));
    return { real: all.filter((s) => !DEMO.test(s)), demo: all.filter((s) => DEMO.test(s)) };
  }, [broker, live, key, catalogue, platform]);
  const loadingServers = Boolean(broker) && live.key !== key;

  const pickBroker = (b) => {
    try { trackCtaClick(`mt_connect_broker_${b.name}`); } catch { /* best-effort */ }
    setBroker(b);
    setServer('');
    setTyping(false);
    setShowAll(false);
    setFind('');
  };

  const hits = find.trim() ? searchMtCatalogue(catalogue, find, 8) : [];

  /* ── 1. Which broker? ─────────────────────────────────────────────── */
  if (!broker) {
    return (
      <div data-mt-broker-step>
        <style>{VP_CSS}</style>
        <p style={sx('margin:12px 0 10px;font-size:13.5px;font-weight:600;color:var(--ink)')}>Which broker is your MetaTrader account with?</p>
        <div className="vp-grid">
          {cards.map((name) => {
            const accent = name === 'Exness' ? '#E6B800' : accentFor(name);
            return (
              <button key={name} type="button" className="vp-card" disabled={disabled} data-mt-broker-card={name} style={{ '--vp-accent': accent }} onClick={() => pickBroker({ name, q: name })}>
                <VenueMark slug={name === 'Exness' ? 'exness' : `broker-${name}`} name={name} size={40} radius={11} accent={name === 'Exness' ? undefined : accent} />
                <span className="vp-text">
                  <span className="vp-title">{name}</span>
                  <span className="vp-desc">MT5 &amp; MT4</span>
                </span>
                <svg className="vp-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </button>
            );
          })}
          {/* Even rows: the last card is "another broker", which opens the search. */}
          <button type="button" className="vp-card" disabled={disabled} data-mt-broker-other style={{ '--vp-accent': '#64748b' }} onClick={() => document.getElementById('mt-broker-search')?.focus()}>
            <VenueMark slug="mt" name="MetaTrader" size={40} radius={11} />
            <span className="vp-text">
              <span className="vp-title">Other broker</span>
              <span className="vp-desc">Search 1,000+ brokers</span>
            </span>
            <svg className="vp-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </button>
        </div>
        <div className="vp-find" style={{ marginTop: 12 }}>
          <div className="vp-find-box">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <input id="mt-broker-search" aria-label="Search your broker" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Another broker? Search 1,000+ (e.g. Tradeview, Libertex)" autoComplete="off" spellCheck={false} disabled={disabled} />
          </div>
          {find.trim() && (
            <div className="vp-find-hits">
              {hits.map((h) => {
                const name = h.brand?.name ?? h.company;
                return (
                  <button key={`${name}|${h.company}`} type="button" className="vp-chip" title={h.brand ? h.company : undefined} onClick={() => pickBroker({ name, q: h.q })}>
                    <span className="vp-chip-ok" aria-hidden="true">&#10003;</span>{name}
                  </button>
                );
              })}
              {hits.length === 0 && (
                <button type="button" className="vp-chip vp-chip-ghost" onClick={() => pickBroker({ name: find.trim(), q: find.trim() })}>Continue with &ldquo;{find.trim()}&rdquo;</button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ── 2 + 3. Platform and server ───────────────────────────────────── */
  const accent = broker.name === 'Exness' ? '#E6B800' : accentFor(broker.name);
  const chip = (s) => {
    const on = s === server;
    return (
      <button key={s} type="button" disabled={disabled} data-mt-server-chip={s} aria-pressed={on} onClick={() => { setServer(s); setTyping(false); }}
        style={sx("padding:7px 11px;border-radius:9px;font:600 12.5px/1.2 'JetBrains Mono',monospace;cursor:pointer;transition:border-color .15s ease", on
          ? { border: '1.5px solid var(--ink)', background: 'var(--ink)', color: 'var(--surface)' }
          : { border: '1px solid var(--line-strong)', background: 'var(--surface)', color: 'var(--ink)' })}>
        {on ? '✓ ' : ''}{s}
      </button>
    );
  };
  const LIMIT = 8;
  const realShown = showAll ? servers.real : servers.real.slice(0, LIMIT);
  const demoShown = showAll ? servers.demo : servers.demo.slice(0, 4);
  const more = servers.real.length - realShown.length + servers.demo.length - demoShown.length;
  const none = !loadingServers && servers.real.length + servers.demo.length === 0;

  return (
    <div data-mt-server-step>
      <style>{VP_CSS}</style>
      <div style={sx('display:flex;align-items:center;gap:12px;margin:12px 0 14px')}>
        <VenueMark slug={broker.name === 'Exness' ? 'exness' : `broker-${broker.name}`} name={broker.name} size={36} radius={10} accent={broker.name === 'Exness' ? undefined : accent} />
        <strong style={sx('font-size:15px;color:var(--ink)')}>{broker.name}</strong>
        <button type="button" onClick={() => { setBroker(null); setServer(''); }} disabled={disabled} style={sx('margin-left:auto;padding:6px 10px;border:1px solid var(--line-strong);border-radius:8px;background:var(--surface-2);color:var(--ink-2);font-size:12px;font-weight:700;cursor:pointer')}>Change broker</button>
      </div>

      {mt4Enabled && (
        <>
          <div role="radiogroup" aria-label="Platform" style={sx('display:grid;grid-template-columns:1fr 1fr;gap:8px')}>
            {[['mt5', 'MetaTrader 5', 'Most accounts today'], ['mt4', 'MetaTrader 4', 'Older accounts']].map(([p, title, desc]) => {
              const on = platform === p;
              return (
                <button key={p} type="button" role="radio" aria-checked={on} disabled={disabled} onClick={() => { setPlatform(p); setServer(''); setShowAll(false); }}
                  style={sx('display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:12px 14px;border-radius:12px;text-align:left;cursor:pointer', on
                    ? { border: '1.5px solid var(--ink)', background: 'var(--surface)', boxShadow: '0 0 0 3px var(--mint-tint)' }
                    : { border: '1px solid var(--line)', background: 'var(--surface-2)' })}>
                  <span style={sx("font:700 14px 'Space Grotesk',sans-serif;color:var(--ink)")}>{on ? '● ' : '○ '}{p.toUpperCase()}</span>
                  <span style={sx('font-size:12px;color:var(--ink-3)')}>{title} · {desc}</span>
                </button>
              );
            })}
          </div>
          <p style={sx('margin:7px 0 0;font-size:12px;color:var(--ink-3)')}>Not sure? Your MetaTrader app icon shows a 4 or a 5.</p>
        </>
      )}

      <p style={sx('margin:16px 0 8px;font-size:12.5px;font-weight:700;color:var(--ink-2)')}>{`Your ${broker.name} ${platform.toUpperCase()} server`}</p>
      {loadingServers && <p style={sx('margin:0;font-size:12.5px;color:var(--ink-3)')}>Finding {broker.name}&rsquo;s servers…</p>}
      {!loadingServers && servers.real.length > 0 && (
        <div data-mt-servers-real>
          <span style={sx("display:block;margin-bottom:6px;font:600 10.5px 'JetBrains Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)")}>Real</span>
          <div style={sx('display:flex;flex-wrap:wrap;gap:6px')}>{realShown.map(chip)}</div>
        </div>
      )}
      {!loadingServers && servers.demo.length > 0 && (
        <div data-mt-servers-demo style={sx('margin-top:10px')}>
          <span style={sx("display:block;margin-bottom:6px;font:600 10.5px 'JetBrains Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)")}>Demo</span>
          <div style={sx('display:flex;flex-wrap:wrap;gap:6px')}>{demoShown.map(chip)}</div>
        </div>
      )}
      <div style={sx('display:flex;flex-wrap:wrap;align-items:center;gap:8px 18px;margin-top:10px')}>
        {!loadingServers && more > 0 && (
          <button type="button" onClick={() => setShowAll(true)} style={sx('padding:0;border:0;background:none;color:var(--ink-2);font-size:12.5px;font-weight:700;text-decoration:underline;cursor:pointer')}>Show all {servers.real.length + servers.demo.length} servers</button>
        )}
        {!(typing || none) && (
          <button type="button" onClick={() => setTyping(true)} style={sx('padding:0;border:0;background:none;color:var(--ink-3);font-size:12.5px;font-weight:600;text-decoration:underline;cursor:pointer')}>Don&rsquo;t see yours? Type it</button>
        )}
      </div>

      {(typing || none) && (
        <div style={sx('margin-top:12px')}>
          <label htmlFor="mt-server" style={sx('display:block;font-size:11.5px;font-weight:600;color:var(--ink-2);margin-bottom:6px')}>{`${broker.name} ${platform.toUpperCase()} server`}</label>
          <input id="mt-server" value={server} onChange={(e) => setServer(e.target.value)} disabled={disabled} autoComplete="off" spellCheck={false} autoFocus={typing}
            placeholder={`Exactly as ${platform === 'mt4' ? 'MetaTrader 4' : 'MetaTrader 5'} shows it`}
            style={sx("width:100%;padding:11px 13px;border-radius:10px;background:var(--surface-2);color:var(--ink);border:1px solid var(--line-strong);font:400 13px/1.3 'JetBrains Mono',monospace")} />
        </div>
      )}
      <p style={sx('margin:8px 0 0;font-size:12px;line-height:1.55;color:var(--ink-3)')}>
        Your server is on the MetaTrader login screen, or under File → Login to Trade Account (phone: Settings → your account).
      </p>
    </div>
  );
}
