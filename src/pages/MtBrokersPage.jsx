import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSEO } from '../hooks/useSEO';
import { MT_BROKERS, brandOf, loadMtCatalogue } from '../lib/mtBrokers';

/**
 * /metatrader/brokers — every MT4/MT5 broker our MetaTrader connection
 * supports, on one page Google can read (owner, 3 Dec 2026, SEO "option B").
 *
 * ONE page, never one page per broker: 1,295 generated pages would be doorway
 * pages and hurt the whole site. Hand-written pages for the biggest brokers
 * come later, one at a time. Server names are on the page because traders
 * search them ("Exness-MT5Real8"), and the answer to "will this work with my
 * account?" is exactly that line.
 *
 * Data: src/content/mtCatalogue.json (scripts/mt-catalogue.mjs), prop firms
 * and funds removed. Loaded on mount; the prerenderer waits for it, so the
 * full list is in the HTML. Never names the catalogue's source in copy.
 */
const URL = 'https://tradeguardx.com/metatrader/brokers';

export default function MtBrokersPage() {
  const [catalogue, setCatalogue] = useState(null);
  const [q, setQ] = useState('');
  useEffect(() => {
    let live = true;
    loadMtCatalogue().then((c) => { if (live) setCatalogue(c); }).catch(() => {});
    return () => { live = false; };
  }, []);

  const count = catalogue?.brokers.length ?? null;
  useSEO({
    title: 'MT4 & MT5 Brokers That Work With TradeGuardX',
    rawTitle: true,
    description: `Every MT4 and MT5 broker the TradeGuardX kill switch connects to${count ? `: ${count.toLocaleString('en-US')} broker companies` : ''}, with their server names. XM, Exness, Vantage, IC Markets, Pepperstone, HFM and more.`,
    url: URL,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'MetaTrader', item: 'https://tradeguardx.com/metatrader' },
        { '@type': 'ListItem', position: 2, name: 'Brokers', item: URL },
      ],
    },
  });

  // Featured brands with their companies, then everything else A–Z.
  const { brands, rest } = useMemo(() => {
    if (!catalogue) return { brands: [], rest: [] };
    const byBrand = new Map();
    const others = [];
    for (const e of catalogue.brokers) {
      const b = brandOf(e);
      if (b) {
        if (!byBrand.has(b.name)) byBrand.set(b.name, []);
        byBrand.get(b.name).push(e);
      } else others.push(e);
    }
    return {
      brands: MT_BROKERS.filter((b) => byBrand.has(b.name)).map((b) => ({ name: b.name, entries: byBrand.get(b.name) })),
      rest: others,
    };
  }, [catalogue]);

  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  const nq = norm(q);
  const match = (e) => !nq || [e.company, ...e.mt4, ...e.mt5].some((n) => norm(n).includes(nq));
  const shownBrands = brands.filter((b) => !nq || norm(b.name).includes(nq) || b.entries.some(match));
  const shownRest = rest.filter(match);
  const letters = useMemo(() => {
    const m = new Map();
    for (const e of shownRest) {
      const L = /^[a-z]/i.test(e.company) ? e.company[0].toUpperCase() : '#';
      if (!m.has(L)) m.set(L, []);
      m.get(L).push(e);
    }
    return [...m.entries()];
  }, [shownRest]);

  const plat = (e) => [e.mt4.length ? 'MT4' : null, e.mt5.length ? 'MT5' : null].filter(Boolean).join(' · ');
  const servers = (e) => [...e.mt5, ...e.mt4].filter((s, i, a) => a.indexOf(s) === i);

  return (
    <div className="relative min-h-screen overflow-hidden" style={{ backgroundColor: '#07090f' }}>
      <div className="relative mx-auto max-w-4xl px-4 pb-24 pt-24 sm:px-6">
        <nav className="mb-6 text-[13px] text-slate-500" aria-label="Breadcrumb">
          <Link to="/metatrader" className="hover:text-slate-300">MetaTrader</Link> <span aria-hidden>›</span> Brokers
        </nav>
        <header className="mb-10">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent">MetaTrader 4 &amp; 5</p>
          <h1 className="mt-3 font-display text-3xl font-bold leading-tight text-white md:text-5xl">
            MT4 &amp; MT5 brokers that work with TradeGuardX
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-slate-400">
            If your broker gives you an MT4 or MT5 login, TradeGuardX can guard it: set a daily loss limit
            once, and when you cross it we close your positions and lock the account, on desktop, phone and web.
            {count ? ` This list has ${count.toLocaleString('en-US')} broker companies and their servers` : ' This list has every broker company we connect to and its servers'}
            {catalogue?.updated ? `, updated ${catalogue.updated}.` : '.'}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to="/signup" className="rounded-xl bg-accent px-6 py-3.5 text-[15px] font-bold text-surface-950">Get a 3-day pass</Link>
            <Link to="/metatrader" className="rounded-xl border border-white/10 px-6 py-3.5 text-[15px] font-semibold text-white">How it works</Link>
          </div>
        </header>

        <label htmlFor="broker-q" className="block text-[13px] font-semibold text-white">Find your broker or server</label>
        <input
          id="broker-q"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="e.g. XM, Exness-MT5Real8, Vantage"
          autoComplete="off"
          spellCheck={false}
          className="mt-2 w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-[15px] text-white outline-none focus:border-accent"
        />
        {q && catalogue && shownBrands.length === 0 && shownRest.length === 0 && (
          <p className="mt-4 text-[14px] text-slate-400">
            Not in this list. If your broker gives you an MT4 or MT5 login it most likely still works: the connect step
            searches every broker server live. <Link to="/exchanges/metatrader/connect" className="text-accent">How connecting works</Link>
          </p>
        )}

        {!catalogue && <p className="mt-8 text-slate-500">Loading the broker list…</p>}

        {shownBrands.length > 0 && (
          <section className="mt-10" aria-labelledby="popular">
            <h2 id="popular" className="font-display text-2xl font-bold text-white">Popular brokers</h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {shownBrands.map((b) => (
                <li key={b.name} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-[16px] font-bold text-white">{b.name}</h3>
                    <span className="shrink-0 font-mono text-[11px] text-slate-500">
                      {[b.entries.some((e) => e.mt4.length) ? 'MT4' : null, b.entries.some((e) => e.mt5.length) ? 'MT5' : null].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-slate-400">{b.entries.map((e) => e.company).join(' · ')}</p>
                  <p className="mt-1 break-words font-mono text-[11px] leading-relaxed text-slate-500">
                    {b.entries.flatMap(servers).slice(0, 12).join(', ')}{b.entries.flatMap(servers).length > 12 ? ' …' : ''}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {letters.length > 0 && (
          <section className="mt-12" aria-labelledby="all">
            <h2 id="all" className="font-display text-2xl font-bold text-white">All brokers, A–Z</h2>
            {letters.map(([L, list]) => (
              <div key={L} className="mt-6">
                <h3 className="font-mono text-[13px] font-bold text-accent">{L}</h3>
                <ul className="mt-2 divide-y divide-white/5">
                  {list.map((e) => (
                    <li key={e.company} className="py-2">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-[14px] text-white">{e.company}</span>
                        <span className="shrink-0 font-mono text-[11px] text-slate-500">{plat(e)}</span>
                      </div>
                      <p className="break-words font-mono text-[11px] text-slate-600">{servers(e).join(', ')}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}

        <section className="mt-14 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
          <h2 className="font-display text-xl font-bold text-white">My broker is not here</h2>
          <p className="mt-2 text-[14.5px] leading-relaxed text-slate-400">
            This list is what we hold today, and brokers add servers all the time. When you connect, we search every
            broker server live, so a broker that gives you an MT4 or MT5 login will most likely connect even if it is
            not listed. Personal brokerage accounts only.
          </p>
        </section>
      </div>
    </div>
  );
}
