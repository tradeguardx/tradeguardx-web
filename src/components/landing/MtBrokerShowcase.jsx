import { useEffect, useMemo, useState } from 'react';
import { brandOf, loadMtCatalogue, mtBrokersFor, searchMtCatalogue } from '../../lib/mtBrokers';

/**
 * "Works with your broker" (owner, 2 Dec 2026): the MetaTrader brokers we
 * can connect, on the homepage and /metatrader.
 *
 *  - Two rows of the brands people know (lib/mtBrokers.js FEATURED), moving
 *    in opposite directions; paused on hover, static with reduced motion.
 *  - "+ N more MT4 & MT5 brokers" and a search over MetaApi's whole
 *    catalogue (src/content/mtCatalogue.json, loaded on first focus), so
 *    every broker can be found but only well-known ones are advertised.
 *
 * Rendered inside a .tgx-home container (it reuses the landing bm-* styles).
 * Not shown in India: lib/mtBrokers.js says why. Renders nothing there.
 */
export default function MtBrokerShowcase({ region }) {
  const brands = mtBrokersFor(region);
  const [catalogue, setCatalogue] = useState(null);
  const [q, setQ] = useState('');

  // The count needs the catalogue too; fetch it once the page is idle.
  useEffect(() => {
    if (brands.length === 0) return undefined;
    let live = true;
    const go = () => loadMtCatalogue().then((c) => { if (live) setCatalogue(c); }).catch(() => {});
    const id = typeof window !== 'undefined' && 'requestIdleCallback' in window ? window.requestIdleCallback(go, { timeout: 2500 }) : setTimeout(go, 1200);
    return () => {
      live = false;
      if (typeof window !== 'undefined' && 'cancelIdleCallback' in window) window.cancelIdleCallback(id);
      else clearTimeout(id);
    };
  }, [brands.length]);

  const hits = useMemo(() => searchMtCatalogue(catalogue, q, 6), [catalogue, q]);
  // Companies that are not one of the named brands (XM alone is six companies).
  const more = useMemo(() => (catalogue ? catalogue.brokers.filter((e) => !brandOf(e)).length : null), [catalogue]);
  if (brands.length === 0) return null;

  const half = Math.ceil(brands.length / 2);
  const rows = [brands.slice(0, half), brands.slice(half)];
  const typed = q.trim().length >= 2;

  return (
    <div className="mtb">
      <p className="bm-eyebrow"><span className="bm-dot" />Works with your broker</p>
      {rows.map((row, i) => (
        <div className="bm-viewport mtb-row" key={i}>
          {[0, 1].map((copy) => (
            <ul className={`bm-track${i === 1 ? ' mtb-reverse' : ''}`} aria-hidden={copy === 1 ? 'true' : undefined} key={copy}>
              {row.map((b) => <li className="bm-pill" key={b.name}>{b.name}</li>)}
            </ul>
          ))}
        </div>
      ))}
      <p className="mtb-more">
        {more ? <>+ {more.toLocaleString('en-US')} more MT4 &amp; MT5 brokers</> : <>+ hundreds more MT4 &amp; MT5 brokers</>}
        {' · '}<a href="/metatrader/brokers" className="mtb-all">See the full list</a>
      </p>
      <div className="mtb-search">
        <label htmlFor="mtb-q" className="mtb-label">Check your broker</label>
        <input
          id="mtb-q"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => { if (!catalogue) loadMtCatalogue().then(setCatalogue).catch(() => {}); }}
          placeholder="Type your broker or server name"
          autoComplete="off"
          spellCheck={false}
        />
        {typed && (
          <ul className="mtb-hits" aria-live="polite">
            {!catalogue && <li className="mtb-hit mtb-muted">Searching…</li>}
            {catalogue && hits.length === 0 && (
              <li className="mtb-hit mtb-muted">
                Not in the list we hold. If your broker gives you an MT4 or MT5 login, it most likely still works: the connect step searches every broker server live.
              </li>
            )}
            {hits.map((h) => (
              <li className="mtb-hit" key={h.brand?.name ?? h.company}>
                <span className="mtb-ok" aria-hidden="true">&#10003;</span>
                <span className="mtb-name">
                  {h.brand ? <b>{h.brand.name}</b> : null}
                  <span className={h.brand ? 'mtb-co' : 'mtb-co mtb-co-main'}>{h.company}{h.companies > 1 ? ` and ${h.companies - 1} more` : ''}</span>
                </span>
                <span className="mtb-plat">{[h.mt4.length ? 'MT4' : null, h.mt5.length ? 'MT5' : null].filter(Boolean).join(' · ')}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
