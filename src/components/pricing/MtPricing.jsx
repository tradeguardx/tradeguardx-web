import { Link } from 'react-router-dom';
import { mtCurrency, mtMoney, mtTaxText } from '../../lib/mtPricing';
import { mtLines } from '../../lib/mtPricingContent';

/**
 * /pricing with the MetaTrader toggle on (owner, 28 Nov 2026).
 *
 * Same card look as the crypto interval cards. An MT plan is a seat on ONE
 * MetaTrader account, billed at the visitor's band (rupees in India), separate
 * from the crypto plan. Checkout needs that account, so every CTA starts the
 * setup flow with MetaTrader picked (Choose plan comes before Connect there).
 */

const NAME = { monthly: 'Monthly', quarterly: 'Quarterly', yearly: 'Yearly' };
const PER = { monthly: '/mo', quarterly: '/qtr', yearly: '/yr' };

export function MtPricingCards({ band, signedIn }) {
  const lines = mtLines(band);
  const best = lines.reduce((b, l) => (l.savingsPct > b.savingsPct ? l : b), lines[0]).interval;
  const cta = signedIn ? '/dashboard/setup?new=1&venue=mt' : '/signup';
  return (
    <div className="max-w-5xl mx-auto mb-6">
      <div className="grid gap-5 md:grid-cols-3 items-stretch">
        {lines.map((l) => {
          const isBest = l.interval === best;
          return (
            <div key={l.interval} data-mt-card={l.interval} className={`relative flex rounded-[1.5rem] p-[1.5px] bg-gradient-to-b ${isBest ? 'from-accent/70 via-accent/25 to-accent/10' : 'from-slate-700/35 via-slate-700/15 to-slate-800/10'}`}>
              <div className="flex flex-col flex-1 rounded-[1.4rem] p-7" style={{ backgroundColor: '#ffffff', boxShadow: '0 1px 2px rgba(10,17,32,.04), 0 12px 32px -18px rgba(10,17,32,.14)' }}>
                <div className="flex items-center justify-between gap-2 mb-5 min-h-[26px]">
                  <h3 className="font-display text-xl font-bold text-white tracking-tight">{NAME[l.interval]}</h3>
                  {isBest ? (
                    <span className="rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide" style={{ backgroundColor: 'rgba(0,184,148,0.10)', borderColor: 'rgba(0,160,128,0.36)', color: '#00755f' }}>Best value</span>
                  ) : l.savingsPct > 0 ? (
                    <span className="rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ backgroundColor: 'rgba(0,184,148,0.10)', color: '#00755f' }}>save {l.savingsPct}%</span>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 mb-1.5">
                  <span className="font-display text-[44px] leading-none font-black text-white tracking-tight">{mtMoney(l.price, band)}</span>
                  <span className="text-sm font-medium" style={{ color: '#5b6a80' }}>{PER[l.interval]}</span>
                </div>
                <p className="text-[12.5px] leading-relaxed min-h-[20px]" style={{ color: '#47566c' }}>
                  {l.interval === 'monthly' ? 'Most flexible. Cancel any month.' : `That's ${l.perMonth}/mo, ${l.savingsPct}% less than monthly.`}
                </p>
                <p className="text-[11px] font-medium mt-1" style={{ color: '#5b6a80' }}>Per MT account · billed {l.interval} in {mtCurrency(band)} · {mtTaxText(band)}</p>
                <div className="mt-auto pt-7">
                  <Link
                    to={cta}
                    className="block text-center w-full rounded-xl py-3.5 text-sm font-semibold transition-all"
                    style={isBest
                      ? { background: 'linear-gradient(135deg,#00d4aa,#10b981)', color: '#04110d', boxShadow: '0 1px 2px rgba(10,17,32,0.10)' }
                      : { backgroundColor: '#ffffff', color: '#0a1120', border: '1px solid rgba(10,17,32,0.17)' }}
                  >
                    Protect my MT account
                  </Link>
                  <p className="mt-2 text-center text-[11.5px] leading-relaxed" style={{ color: '#5b6a80' }}>
                    {mtMoney(l.price, band)} today · renews until you cancel
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The free day for MetaTrader (owner, 8 Dec 2026): it covers a trader's first
 * MetaTrader account, 1 day, everything on, no card. It replaced the paid
 * 3-day pass, in the same strip look as the crypto free-day strip.
 */
export function MtTrialStrip({ signedIn }) {
  const cta = signedIn ? '/dashboard/setup?new=1&venue=mt' : '/signup';
  return (
    <>
      <div data-mt-trial-strip className="max-w-5xl mx-auto mt-8 rounded-2xl px-5 py-5 md:px-7 flex flex-col md:flex-row md:items-center gap-4" style={{ border: '1px solid rgba(0,160,128,0.36)', backgroundColor: 'rgba(0,184,148,0.10)' }}>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-bold tracking-[0.18em] uppercase" style={{ color: '#00755f' }}>Free trial</p>
          <p className="mt-1.5 font-display text-xl font-bold text-white tracking-tight">
            1 day of everything, free
          </p>
          <p className="mt-1 text-[13px] leading-relaxed" style={{ color: '#47566c' }}>
            For your first MetaTrader account. No card, nothing to pay, one per person. When it ends, protection switches off until you choose a plan — your rules stay saved.
          </p>
        </div>
        <Link
          to={cta}
          className="shrink-0 rounded-xl px-6 py-3 text-center text-sm font-bold"
          style={{ backgroundColor: '#ffffff', color: '#0a1120', border: '1px solid rgba(10,17,32,0.17)' }}
        >
          Start free trial
        </Link>
      </div>
      <p className="mx-auto mb-12 mt-8 max-w-xl text-center text-[12.5px] leading-relaxed" style={{ color: '#5b6a80' }}>
        Payments are non-refundable, so try it free for a day first if you are unsure.{' '}
        <Link to="/refund" className="underline underline-offset-2 hover:text-slate-300">Refund policy</Link>
      </p>
    </>
  );
}
