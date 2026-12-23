import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useSEO } from '../../hooks/useSEO';
import { SITE, ogImageFor } from '../../lib/publicRoutes';
import { VENUE_PAGE_LIST } from '../../lib/venueSeo';
import { guidesFor } from '../../lib/venueGuides';
import { splitByRegion, useVisitorRegion, venueRegion } from '../../lib/venueRegions';

/**
 * /exchanges — the venue index.
 *
 * Its job is to be the one page that links to every venue, so the venue pages
 * are not orphans depending on the sitemap to be discovered. It is also
 * where /help/getting-started now lands: that URL is indexed, and the honest
 * replacement for "the setup guide" once there is one per venue is the list of
 * them, not an arbitrary one of the three.
 */

const STATUS = {
  live: { label: 'Live', color: '#00755f', bg: 'rgba(0,212,170,0.12)', border: 'rgba(0,160,128,0.36)' },
};

/* The intro by region (lib/venueRegions.js). Unknown region: everything. */
const INTRO = {
  in: 'crypto futures on Delta Exchange, CoinDCX and Shark, forex and CFDs on Exness, and MetaTrader 4 and 5 at any broker.',
  global: 'forex and CFDs on Exness, and MetaTrader 4 and 5 at any broker.',
};
const INTRO_ALL =
  'crypto futures on Delta Exchange, CoinDCX and Shark for traders in India, forex and CFDs on Exness, and MetaTrader 4 and 5 at any broker.';
const OTHER_REGION_LABEL = { in: 'For traders outside India', global: 'For traders in India' };

export default function ExchangeIndexPage() {
  const url = `${SITE}/exchanges`;
  const region = useVisitorRegion();
  /* This region's venues as cards; the other region's as plain links below,
     so their pages are still reachable (and crawlable) but not offered. */
  // Venues offered in no region (Bybit for now) are not listed at all.
  const [here, elsewhere] = splitByRegion(VENUE_PAGE_LIST.filter((v) => venueRegion(v.slug) !== 'none'), region);
  const live = here.filter((v) => v.status === 'live');

  useSEO({
    title: 'Supported Exchanges & Brokers — TradeGuardX Kill Switch',
    rawTitle: true,
    description:
      'Daily loss limits enforced on Delta Exchange, Exness, CoinDCX, Shark and MetaTrader 4 & 5. Pick your venue for setup steps and the rules it enforces.',
    url,
    image: ogImageFor('/exchanges'),
    imageAlt: 'Exchanges supported by TradeGuardX',
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: SITE },
            { '@type': 'ListItem', position: 2, name: 'Exchanges', item: url },
          ],
        },
        {
          '@type': 'ItemList',
          name: 'Exchanges supported by TradeGuardX',
          itemListElement: VENUE_PAGE_LIST.map((v, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: v.longName,
            url: `${SITE}/exchanges/${v.slug}`,
          })),
        },
      ],
    },
  });

  return (
    <div className="relative min-h-screen overflow-hidden" style={{ backgroundColor: '#ffffff' }}>
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <div
          className="absolute left-1/2 top-0 h-[500px] w-[900px] -translate-x-1/2 rounded-full blur-[160px]"
          style={{ background: 'radial-gradient(ellipse, rgba(0,212,170,0.06), transparent 65%)' }}
        />
      </div>

      <div className="relative mx-auto max-w-3xl px-6 pb-24 pt-24">
        <header className="mb-12">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#00755f]">Exchanges</p>
          <h1 className="mt-3 font-display text-4xl font-bold leading-tight text-white md:text-5xl">
            Which exchanges TradeGuardX protects
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-slate-400">
            {live.length} venues are live today: {INTRO[region] ?? INTRO_ALL} Enforcement runs from our servers, so it applies
            whether the order came from the website, the phone app, or a script you wrote.
          </p>
          <p className="mt-4 text-[15px] leading-relaxed text-slate-500">
            Delta India connects with a Delta sign-in, no API key. Other exchanges and Exness connect with an API key
            scoped to trade, never to withdraw. MetaTrader connects with one
            login on a secure page; TradeGuardX never sees your password.
          </p>
          <p className="mt-3 text-[15px] leading-relaxed text-slate-500">
            One Pro plan covers every exchange and Exness account you connect. MetaTrader has its own plan, one per
            MetaTrader account, priced in US dollars. Spot crypto is not covered.
          </p>
        </header>

        <div className="space-y-4">
          {here.map((v, i) => {
            const st = STATUS[v.status];
            const guides = guidesFor(v.slug);
            return (
              <motion.div
                key={v.slug}
                initial={{ opacity: 0, y: 8 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.04, duration: 0.3 }}
              >
                <div
                  className="rounded-2xl border px-6 py-5 transition-colors hover:border-white/20"
                  style={{ borderColor: 'rgba(10,17,32,0.09)', backgroundColor: 'rgba(10,17,32,0.025)' }}
                >
                  <Link to={`/exchanges/${v.slug}`} className="block">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-display text-xl font-bold text-white">{v.longName}</h2>
                    <span
                      className="rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                      style={{ color: st.color, backgroundColor: st.bg, borderColor: st.border }}
                    >
                      {st.label}
                    </span>
                    {v.beta && (
                      <span
                        className="rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                        style={{ color: '#a15600', borderColor: 'rgba(183,110,0,0.3)', backgroundColor: 'rgba(183,110,0,0.1)' }}
                      >
                        Beta
                      </span>
                    )}
                  </div>
                  <p className="mt-2.5 text-[15px] leading-relaxed text-slate-400">{v.card ?? v.description}</p>
                  </Link>
                  {guides.length > 0 && (
                    <ul className="mt-3 space-y-1.5 text-[14px]">
                      {guides.map((g) => (
                        <li key={g.slug}>
                          <Link to={`/exchanges/${v.slug}/${g.slug}`} className="text-[#00755f] hover:underline">
                            {g.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>

        {elsewhere.length > 0 && region && (
          <p data-other-region className="mt-8 text-[14px] leading-relaxed text-slate-500">
            {OTHER_REGION_LABEL[region]}:{' '}
            {elsewhere.map((v, i) => (
              <span key={v.slug}>
                {i > 0 && ' · '}
                <Link to={`/exchanges/${v.slug}`} className="text-slate-400 hover:text-white hover:underline">{v.longName}</Link>
              </span>
            ))}
          </p>
        )}

        <section className="mt-16 border-t pt-10" style={{ borderColor: 'rgba(10,17,32,0.09)' }}>
          <h2 className="mb-4 font-display text-lg font-bold text-white">Read next</h2>
          <ul className="space-y-2.5 text-[15px]">
            <li>
              <Link to="/crypto-kill-switch" className="text-[#00755f] hover:underline">
                What a crypto kill switch is, and how to judge one
              </Link>
            </li>
            <li>
              <Link to="/metatrader-kill-switch" className="text-[#00755f] hover:underline">
                What an MT5 kill switch is, and how a daily loss limit works on MetaTrader
              </Link>
            </li>
            <li>
              <Link to="/blog/connect-metatrader-tradeguardx" className="text-[#00755f] hover:underline">
                How to connect MetaTrader 4 or 5, with screenshots and a live test
              </Link>
            </li>
            <li>
              <Link to="/help/kill-switch" className="text-[#00755f] hover:underline">
                How the kill switch works, step by step
              </Link>
            </li>
            <li>
              <Link to="/help/rules" className="text-[#00755f] hover:underline">
                Every rule you can set, and what each one prevents
              </Link>
            </li>
            {region !== 'global' && (
              <li>
                <Link to="/crypto-tax-india" className="text-[#00755f] hover:underline">
                  Crypto tax in India: F&amp;O vs VDA, and why they stay separate
                </Link>
              </li>
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
