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
 *   3. Your server?   That broker's REAL servers as chips (no demo servers —
 *                     owner, 5 Dec 2026; a demo account can still type it),
 *                     from MetaApi's live server search (the catalogue
 *                     misses some, e.g. Exness-MT5Real8) merged with the
 *                     catalogue. What they type is searched live as well
 *                     (MetaApi returns 10 servers per broker per search).
 *                     Typing stays as the fallback.
 *
 * The parent owns platform + server; this only helps pick them.
 */

const DEMO = /demo|trial|contest/i;
const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

function brandFor(name) {
  return MT_BROKERS.find((b) => norm(b.name) === norm(name)) ?? null;
}

/* Selection in the mint accent, on theme tokens, so it reads in light and
   dark (owner, 5 Dec 2026: the white-on-dark selection looked harsh). */
const MTP_CSS = `
.mtp-plat{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:12px;text-align:left;cursor:pointer;border:1px solid var(--line);background:var(--surface-2);transition:border-color .15s ease,background .15s ease}
.mtp-plat:hover{border-color:var(--line-strong)}
.mtp-plat-on,.mtp-plat-on:hover{border-color:var(--mint-solid);background:var(--mint-tint)}
.mtp-radio{flex:none;width:18px;height:18px;border-radius:50%;border:2px solid var(--line-strong);display:grid;place-items:center}
.mtp-plat-on .mtp-radio{border-color:var(--mint-solid)}
.mtp-plat-on .mtp-radio::after{content:'';width:8px;height:8px;border-radius:50%;background:var(--mint-solid)}
.mtp-chip{display:flex;align-items:center;justify-content:center;gap:6px;min-height:38px;padding:7px 10px;border-radius:10px;font:600 12.5px/1.2 'JetBrains Mono',monospace;cursor:pointer;text-align:center;border:1px solid var(--line);background:var(--surface-2);color:var(--ink);transition:border-color .15s ease,background .15s ease}
.mtp-chip:hover{border-color:var(--mint-solid)}
.mtp-chip-on,.mtp-chip-on:hover{border-color:var(--mint-solid);background:var(--mint-solid);color:var(--on-mint)}
.mtp-chip-on::before{content:'\\2713';font-weight:800}
.mtp-chip:focus-visible,.mtp-plat:focus-visible{outline:2px solid var(--mint-solid);outline-offset:2px}
`;

export default function MtBrokerServerPicker({ accessToken, accountId, platform, setPlatform, server, setServer, brokerHint, mt4Enabled = true, disabled = false }) {
  const country = useVisitorCountry();
  const region = useVisitorRegion();
  const [broker, setBroker] = useState(() => (brokerHint ? { name: brandFor(brokerHint)?.name ?? brokerHint, q: brokerHint } : null));
  const [catalogue, setCatalogue] = useState(null);
  const [find, setFind] = useState('');
  const [live, setLive] = useState({ key: '', list: null });
  /* What the user typed, searched live too (owner, 5 Dec 2026: a user on
     XMGlobal-MT5 20 could not find it). MetaApi caps each search at 10
     servers per broker, so searching "XM" never returns MT5 20 — searching
     what they typed does. */
  const [typedLive, setTypedLive] = useState({ key: '', list: [] });
  const [openGroups, setOpenGroups] = useState([]);
  const [allGroups, setAllGroups] = useState(false);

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

  const typedQ = server.trim();
  useEffect(() => {
    if (!broker || !accessToken || !accountId || typedQ.length < 4) return undefined;
    let alive = true;
    const t = setTimeout(() => {
      searchMtServers({ accessToken, accountId, platform, q: typedQ })
        .catch(() => [])
        .then((list) => { if (alive) setTypedLive({ key, list: list ?? [] }); });
    }, 350);
    return () => { alive = false; clearTimeout(t); };
  }, [key, typedQ, broker, accessToken, accountId, platform]);

  const servers = useMemo(() => {
    if (!broker) return { real: [], demo: [] };
    const brand = brandFor(broker.name);
    const fromLive = [
      ...(live.key === key ? (live.list ?? []) : []),
      ...(typedLive.key === key ? typedLive.list : []),
    ].map((x) => x.server);
    const fromCatalogue = (catalogue?.brokers ?? [])
      .filter((e) => (brand ? [e.company, ...e.mt4, ...e.mt5].some((h) => brand.m.test(h)) : norm(e.company).includes(norm(broker.q))))
      .flatMap((e) => (platform === 'mt4' ? e.mt4 : e.mt5));
    // A known brand keeps only its own servers: MetaApi's search for "XM"
    // also returns CXMDirect and BCMMarkets (5 Dec 2026).
    const keep = (s) => (brand ? brand.m.test(s) : true);
    const all = [...new Set([...fromLive, ...fromCatalogue])].filter(keep);
    // Plain names first ("Exness-MT5Real8" before "ExnessVG-MT5Real8"), then by number.
    all.sort((a, b) => (a.split('-')[0].length - b.split('-')[0].length) || a.localeCompare(b, undefined, { numeric: true }));
    return { real: all.filter((s) => !DEMO.test(s)), demo: all.filter((s) => DEMO.test(s)) };
  }, [broker, live, typedLive, key, catalogue, platform]);
  const loadingServers = Boolean(broker) && live.key !== key;

  const pickBroker = (b) => {
    try { trackCtaClick(`mt_connect_broker_${b.name}`); } catch { /* best-effort */ }
    setBroker(b);
    setServer('');
    setOpenGroups([]);
    setAllGroups(false);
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
  /*
   * One box for the server (owner, 5 Dec 2026: "make it look good" — 50
   * Vantage chips were a wall). What they type IS the server, and it narrows
   * the chips; tapping a chip fills it. Chips are grouped by the broker's
   * entity ("VantageInternational") and show only the part after the dash
   * ("Live 3"), in number order; each group shows six until opened.
   */
  const typed = server.trim();
  const exact = servers.real.includes(typed);
  const q = exact ? '' : norm(typed);
  const visible = q ? servers.real.filter((x) => norm(x).includes(q)) : servers.real;
  const groups = [];
  for (const x of visible) {
    const dash = x.indexOf('-');
    const key = dash > 0 ? x.slice(0, dash) : broker.name;
    let g = groups.find((y) => y.key === key);
    // Spelled exactly as MetaTrader shows it ("XMGlobal-"), so it matches by eye.
    if (!g) groups.push((g = { key, title: `${key}-`, items: [] }));
    g.items.push({ server: x, label: dash > 0 ? x.slice(dash + 1) : x });
  }
  // The broker's own plain name first ("Exness-" before "ExnessVG-"): it is
  // the one most of its traders are on (24 Dec 2026, an Exness-MT5Real9 trader).
  const plain = (g) => (norm(g.key) === norm(broker.name) ? 0 : 1);
  groups.sort((a, b) => plain(a) - plain(b) || b.items.length - a.items.length || a.key.length - b.key.length || a.key.localeCompare(b.key));
  const PER_GROUP = 6;
  /* The three biggest groups first; the rest fold away (search finds them). */
  const GROUPS_SHOWN = 3;
  const groupsShown = q || allGroups ? groups : groups.slice(0, GROUPS_SHOWN);
  const groupsHidden = groups.length - groupsShown.length;
  const none = !loadingServers && servers.real.length === 0;
  const chip = ({ server: x, label }) => {
    const on = x === typed;
    return (
      <button key={x} type="button" disabled={disabled} data-mt-server-chip={x} aria-pressed={on} title={x} aria-label={x} onClick={() => setServer(x)}
        className={on ? 'mtp-chip mtp-chip-on' : 'mtp-chip'}>
        {label}
      </button>
    );
  };

  return (
    <div data-mt-server-step>
      <style>{VP_CSS}{MTP_CSS}</style>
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
                <button key={p} type="button" role="radio" aria-checked={on} disabled={disabled} onClick={() => { setPlatform(p); setServer(''); setOpenGroups([]); setAllGroups(false); }}
                  className={on ? 'mtp-plat mtp-plat-on' : 'mtp-plat'}>
                  <span className="mtp-radio" aria-hidden="true" />
                  <span style={sx('display:flex;flex-direction:column;gap:2px;min-width:0')}>
                    <span style={sx("font:700 14.5px 'Space Grotesk',sans-serif;color:var(--ink)")}>{p.toUpperCase()}</span>
                    <span style={sx('font-size:12px;color:var(--ink-3)')}>{title} · {desc}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <p style={sx('margin:7px 0 0;font-size:12px;color:var(--ink-3)')}>Not sure? Your MetaTrader app icon shows a 4 or a 5.</p>
        </>
      )}

      <label htmlFor="mt-server" style={sx('display:block;margin:18px 0 8px;font-size:12.5px;font-weight:700;color:var(--ink-2)')}>{`Your ${broker.name} ${platform.toUpperCase()} server`}</label>
      <div style={sx('position:relative')}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" style={sx('position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--ink-3)')}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        <input id="mt-server" value={server} onChange={(e) => setServer(e.target.value)} disabled={disabled} autoComplete="off" spellCheck={false}
          placeholder={none ? `Exactly as ${platform === 'mt4' ? 'MetaTrader 4' : 'MetaTrader 5'} shows it` : 'Tap yours below, or type to find it'}
          className="mt-server-input"
          style={sx("width:100%;padding:11px 13px 11px 36px;border-radius:11px;background:var(--surface-2);color:var(--ink);border:1px solid var(--line-strong);font:500 13px/1.3 'JetBrains Mono',monospace")} />
      </div>

      {loadingServers && <p style={sx('margin:12px 0 0;font-size:12.5px;color:var(--ink-3)')}>Finding {broker.name}&rsquo;s servers…</p>}
      {!loadingServers && groups.length > 0 && (
        <div data-mt-servers-real style={sx('display:flex;flex-direction:column;gap:14px;margin-top:14px')}>
          {groupsShown.map((g, gi) => {
            // The chosen server is never folded away (typed "XMGlobal-MT5 20" sat past the sixth chip).
            // The first group shows twice as many: Exness-MT5Real9 sat behind "+11 more" (24 Dec 2026).
            const per = gi === 0 ? PER_GROUP * 2 : PER_GROUP;
            const open = Boolean(q) || openGroups.includes(g.key) || g.items.length <= per + 1 || g.items.some((i) => i.server === typed);
            const shown = open ? g.items : g.items.slice(0, per);
            return (
              <div key={g.key}>
                {groups.length > 1 && (
                  <span style={sx("display:block;margin-bottom:7px;font:600 12px 'JetBrains Mono',monospace;color:var(--ink-3)")}>{g.title}</span>
                )}
                <div style={sx('display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:6px')}>
                  {shown.map(chip)}
                  {!open && (
                    <button type="button" onClick={() => setOpenGroups((o) => [...o, g.key])}
                      style={sx('min-height:38px;padding:7px 10px;border-radius:10px;border:1px dashed var(--line-strong);background:transparent;color:var(--ink-2);font-size:12.5px;font-weight:700;cursor:pointer')}>
                      +{g.items.length - shown.length} more
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {!loadingServers && groupsHidden > 0 && (
        <button type="button" onClick={() => setAllGroups(true)} style={sx('margin-top:12px;padding:0;border:0;background:none;color:var(--ink-2);font-size:12.5px;font-weight:700;text-decoration:underline;cursor:pointer')}>
          Show {groupsHidden} more {broker.name} server group{groupsHidden === 1 ? '' : 's'}
        </button>
      )}
      {!loadingServers && typed && !exact && visible.length === 0 && !none && (
        <p style={sx('margin:12px 0 0;font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>
          None of {broker.name}&rsquo;s servers match. We&rsquo;ll use <strong style={sx("font-family:'JetBrains Mono',monospace;color:var(--ink)")}>{typed}</strong> — check it matches MetaTrader exactly.
        </p>
      )}
      <p style={sx('margin:8px 0 0;font-size:12px;line-height:1.55;color:var(--ink-3)')}>
        Your server is on the MetaTrader login screen, or under File → Login to Trade Account (phone: Settings → your account).
      </p>
    </div>
  );
}
