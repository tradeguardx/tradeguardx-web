import { MT_SOFTWARE_LD } from '../lib/mtSchema';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useSEO } from '../hooks/useSEO';
import { ogImageFor } from '../lib/publicRoutes';
import { RulesTable } from './CryptoKillSwitchPage';
import { bandSync, detectBand } from '../lib/priceBands';
import { mtCurrency, mtMoney, mtPassPrice, mtPricesFor, perMonth } from '../lib/mtPricing';

/**
 * Head-term page for MetaTrader: "MT5 kill switch", "MT4 daily loss limit",
 * "stop trading after daily loss MT5" (owner, 28 Nov 2026).
 *
 * Global only: linked from the "/" homepage and footer, never from an India
 * page. It explains the category for MT4/MT5 traders and hands the setup
 * detail to /exchanges/metatrader, so the two do not compete for one query.
 *
 * Every claim is one we have verified (MT_SPEC.md, the 28 Nov 2026 demo test).
 * No prop-firm talk anywhere: personal brokerage accounts only.
 */

const URL = 'https://tradeguardx.com/metatrader-kill-switch';

const FAQ = [
  {
    q: 'What is an MT5 kill switch?',
    a: 'A rule that stops you trading once you cross a limit you set in advance — a daily loss cap, a number of trades, a losing streak. When the limit is hit, your open positions are closed and the account is locked until a cooldown ends. MetaTrader itself has stop-losses for each trade, but nothing that ends the day.',
  },
  {
    q: 'Can MT4 or MT5 stop me trading after a daily loss on its own?',
    a: 'No. MetaTrader protects one position at a time with stop-loss and take-profit. There is no built-in daily loss limit that closes everything and keeps you out for the rest of the day. That gap is what TradeGuardX fills.',
  },
  {
    q: 'How is this different from a daily-loss Expert Advisor?',
    a: 'An Expert Advisor only runs while that one terminal is open, and only sees what happens in it. Close the laptop or trade from your phone and it sees nothing. TradeGuardX watches the account at your broker from our servers, so a trade from the desktop terminal, the phone app or the web terminal is caught the same way, with nothing installed on your computer.',
  },
  {
    q: 'Does it work with my broker?',
    a: 'If your broker offers MetaTrader 4 or MetaTrader 5, yes. It works with any broker\'s MT4 or MT5 server for a personal brokerage account, live or demo. You pick the server from a list when you connect.',
  },
  {
    q: 'Can it stop an order from being placed?',
    a: 'No, and no outside tool can: brokers do not hand anyone a switch that turns trading off on your account. What we do is close a position the moment it opens during a lock, then confirm you are flat. In our own tests on an MT5 account, those positions were closed within about a second.',
  },
  {
    q: 'Is my password safe?',
    a: 'You type it on our connection partner\'s secure page, shown inside TradeGuardX, so it never passes through us. A MetaTrader trading password can open and close trades but cannot withdraw money; withdrawals happen in your broker\'s client area behind a different login. And you can end the connection at any time by changing your trading password.',
  },
];

const SECTIONS = [
  {
    h: 'Why MetaTrader traders need one',
    p: [
      'Most blown accounts do not die from one bad trade. They die from the one after it: a normal loss, a re-entry ninety seconds later to win it back, then a third at double size. MetaTrader will happily take every one of those orders.',
      'A kill switch breaks that chain mechanically. You set your limits on a calm morning. When you cross one, nothing is negotiated: positions close and new entries are closed as they open until the clock says otherwise.',
    ],
  },
  {
    h: 'How it works on MT4 and MT5',
    p: [
      'You connect your account once. A MetaTrader terminal runs for you in the cloud, logged in to your broker, and our engine watches it around the clock. Your own terminal can be closed and your laptop off.',
      'When a rule fires, every open position is closed, checked and retried if the broker refuses, then the account is locked. Anything you open during the lock, from the desktop terminal, the phone app or the web terminal, is closed as soon as it appears.',
      'Forex and CFD markets close. If a rule fires while an instrument\'s market is shut, the close is held and retried the moment it reopens, and the lock stays on meanwhile.',
    ],
  },
  {
    h: 'The rules you can set',
    p: [
      'Seven of them, the same on MetaTrader as on every venue we support. The last column is the honest one: some rules close and lock, some only alert.',
    ],
    rulesTable: true,
  },
  {
    h: 'The lockout you pull yourself',
    p: [
      'Some days you can feel it coming before any rule fires. Pick three, six or twelve hours, confirm, and the account is shut to you for that long. There is no cancel button. You can extend it, never shorten it.',
    ],
  },
  {
    h: 'What it cannot do, plainly',
    p: [
      'We cannot stop an order reaching your broker. We close it the moment it opens and confirm you are flat. A forced close can cost a little spread, and that is the price of the guard acting.',
      'And it is a tool you choose, not a cage: you can always end the connection by changing your trading password. It is built for the trader who wants protection from themselves.',
    ],
  },
];

function useBand() {
  const [band, setBand] = useState(() => bandSync());
  useEffect(() => {
    let on = true;
    detectBand().then((b) => on && setBand(b)).catch(() => {});
    return () => { on = false; };
  }, []);
  return band;
}

function Prices({ band }) {
  const p = mtPricesFor(band);
  const rows = [
    { name: 'Monthly', price: mtMoney(p.monthly, band), sub: 'per month' },
    { name: 'Quarterly', price: mtMoney(p.quarterly, band), sub: `${perMonth(p.quarterly, 3, band)}/mo, billed every 3 months` },
    { name: 'Yearly', price: mtMoney(p.yearly, band), sub: `${perMonth(p.yearly, 12, band)}/mo, billed once a year` },
  ];
  return (
    <div className="mt-6">
      <div className="grid gap-3 sm:grid-cols-3">
        {rows.map((r) => (
          <div key={r.name} className="rounded-xl border px-4 py-4" style={{ borderColor: 'rgba(255,255,255,0.08)', backgroundColor: 'rgba(255,255,255,0.02)' }}>
            <p className="text-[13px] font-semibold text-slate-400">{r.name}</p>
            <p className="mt-1 font-display text-2xl font-bold text-white">{r.price}</p>
            <p className="mt-1 text-[12.5px] text-slate-500">{r.sub}</p>
          </div>
        ))}
      </div>
      <p className="mt-4 text-[14px] leading-relaxed text-slate-300">
        Or try it first: a one-time <b className="text-white">{mtMoney(mtPassPrice(band), band)} pass for 3 days</b>, which starts when your account connects. Nothing renews.
      </p>
      <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
        Prices are per MetaTrader account, in {mtCurrency(band) === 'INR' ? 'rupees' : 'US dollars'}, and depend on your country.{mtCurrency(band) === 'INR' ? ' 18% GST is added at checkout.' : ' Any sales tax or VAT your country charges is added at checkout.'} Every protection comes with every plan.
      </p>
    </div>
  );
}

export default function MetaTraderKillSwitchPage() {
  /*
   * The explainer of the three MetaTrader pages (SEO review, 28 Nov 2026):
   * "what is an MT5 kill switch", "MT5 daily loss limit", "vs an Expert
   * Advisor". /metatrader owns the product search, /exchanges/metatrader the
   * rules-and-brokers one, so the three do not compete for one query.
   */
  useSEO({
    title: 'What Is an MT5 Kill Switch? Daily Loss Limit Guide',
    // 64 characters with " — TradeGuardX"; Google cuts at ~60.
    rawTitle: true,
    description:
      'What an MT5 kill switch does, why MetaTrader has no daily loss limit of its own, and how it differs from an Expert Advisor. For MT4 and MT5 at any broker.',
    url: URL,
    image: ogImageFor('/metatrader-kill-switch'),
    imageAlt: 'The trading kill switch for MT5 & MT4 — TradeGuardX',
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        MT_SOFTWARE_LD,
        { '@type': 'FAQPage', mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
      ],
    },
  });

  const band = useBand();

  return (
    <div className="relative min-h-screen overflow-hidden" style={{ backgroundColor: '#07090f' }}>
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <div
          className="absolute left-1/2 top-0 h-[500px] w-[900px] -translate-x-1/2 rounded-full blur-[160px]"
          style={{ background: 'radial-gradient(ellipse, rgba(0,212,170,0.06), transparent 65%)' }}
        />
      </div>

      <div className="relative mx-auto max-w-3xl px-6 pb-24 pt-24">
        <header className="mb-14">
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-accent">
            <img src="/brokers/metatrader.png" alt="" width={18} height={18} /> MetaTrader 4 &amp; 5
          </p>
          <h1 className="mt-3 font-display text-4xl font-bold leading-tight text-white md:text-5xl">
            What an MT5 kill switch is, and why MetaTrader needs one
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-slate-400">
            MetaTrader stops one bad trade. It does nothing about the next five. Set your daily loss limit once —
            TradeGuardX closes your positions and locks the account the moment you cross it, at any broker,
            on desktop, phone and web, whether your terminal is open or not.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/signup" className="rounded-xl bg-accent px-6 py-3.5 text-[15px] font-bold text-surface-950 transition-transform hover:scale-[1.02]">
              Get a 3-day pass · {mtMoney(mtPassPrice(band), band)}
            </Link>
            <Link to="/exchanges/metatrader/connect" className="rounded-xl border border-white/10 px-6 py-3.5 text-[15px] font-semibold text-slate-200 transition-colors hover:border-white/20">
              How connecting works
            </Link>
          </div>
        </header>

        <div className="space-y-12">
          {SECTIONS.map((s, i) => (
            <motion.section
              key={s.h}
              initial={{ opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.04, duration: 0.35 }}
            >
              <h2 className="mb-3 font-display text-2xl font-bold text-white">{s.h}</h2>
              {s.p.map((para) => (
                <p key={para.slice(0, 24)} className="mb-3 text-[15px] leading-relaxed text-slate-300">{para}</p>
              ))}
              {s.rulesTable && <RulesTable />}
            </motion.section>
          ))}

          <section>
            <h2 className="mb-3 font-display text-2xl font-bold text-white">What it costs</h2>
            <p className="text-[15px] leading-relaxed text-slate-300">
              Each MetaTrader account has its own plan, because each one runs its own secure terminal in the cloud.
            </p>
            <Prices band={band} />
          </section>
        </div>

        <section className="mt-16">
          <h2 className="mb-6 font-display text-2xl font-bold text-white">Common questions</h2>
          <div className="space-y-3">
            {FAQ.map((f) => (
              <details key={f.q} className="group rounded-xl border px-5 py-4" style={{ borderColor: 'rgba(255,255,255,0.07)', backgroundColor: 'rgba(255,255,255,0.02)' }}>
                <summary className="cursor-pointer list-none text-[15px] font-semibold text-slate-100 marker:hidden">{f.q}</summary>
                <p className="mt-3 text-sm leading-relaxed text-slate-400">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mt-16 border-t pt-10" style={{ borderColor: 'rgba(255,255,255,0.07)' }}>
          <h2 className="mb-4 font-display text-lg font-bold text-white">Read next</h2>
          <ul className="space-y-2.5 text-[15px]">
            <li><Link to="/exchanges/metatrader" className="text-accent hover:underline">MetaTrader 4 &amp; 5: what TradeGuardX enforces, and how</Link></li>
            <li><Link to="/exchanges/metatrader/connect" className="text-accent hover:underline">How to connect MT4 or MT5, step by step</Link></li>
            <li><Link to="/blog/connect-metatrader-tradeguardx" className="text-accent hover:underline">The full MetaTrader walkthrough, with screenshots and a live test on a phone</Link></li>
            <li><Link to="/blog/best-mt5-kill-switch" className="text-accent hover:underline">Best MT5 kill switch in 2027: the options compared</Link></li>
            <li><Link to="/help/kill-switch" className="text-accent hover:underline">How the kill switch works, step by step</Link></li>
            <li><Link to="/help/rules" className="text-accent hover:underline">Every rule you can set, and what each one prevents</Link></li>
            <li><Link to="/security" className="text-accent hover:underline">Security: how your account is protected</Link></li>
          </ul>
        </section>
      </div>
    </div>
  );
}
