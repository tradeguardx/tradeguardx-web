import { Link, useLocation } from 'react-router-dom';
import BrandMark from '../common/BrandMark';
import { motion } from 'framer-motion';

const links = {
  product: [
    { label: 'For crypto traders', to: '/' },
    { label: 'How it Works', to: { pathname: '/', hash: 'scenarios' } },
    { label: 'Pricing', to: '/pricing' },
    { label: 'Roadmap', to: '/roadmap' },
    { label: 'Reviews', to: '/reviews' },
    { label: 'FAQ', to: { pathname: '/', hash: 'faq' } },
  ],
  // Site-wide links to the venue pages, so they are not orphans depending on
  // the sitemap to be discovered. The labels drop "kill switch" because the
  // heading above them already says it — three near-identical link texts in a
  // row read as one repeated item rather than three destinations.
  exchanges: [
    { label: 'All supported exchanges', to: '/exchanges' },
    { label: 'Delta Exchange', to: '/exchanges/delta' },
    { label: 'Exness', to: '/exchanges/exness' },
    { label: 'CoinDCX', to: '/exchanges/coindcx' },
    { label: 'Shark Exchange', to: '/exchanges/shark' },
    // MetaTrader: offered in India too, priced in US dollars (owner, 28 Nov 2026).
    { label: 'MetaTrader 4 & 5', to: '/exchanges/metatrader' },
  ],
  resources: [
    // "Install for Chrome" removed — the crypto/Delta product enforces
    // server-side via the exchange API key; the browser extension is the
    // prop-firm path, which isn't part of this launch.
    { label: 'What is a crypto kill switch?', to: '/crypto-kill-switch' },
    { label: 'MetaTrader kill switch', to: '/metatrader-kill-switch' },
    { label: 'Revenge trading report', to: '/revenge-report' },
    { label: 'Guides', to: '/help' },
    { label: 'Video tutorials', to: '/tutorials' },
    { label: 'Blog', to: '/blog' },
    { label: 'Crypto tax India', to: '/crypto-tax-india' },
    { label: 'Security', to: '/security' },
  ],
  company: [
    { label: 'About us', to: '/about' },
    { label: 'Support', to: '/support' },
    { label: 'Email Us', to: 'mailto:support@tradeguardx.com' },
    { label: 'Partner program', to: '/partner-with-us' },
  ],
};

/* Legal sits in the bottom bar beside the copyright (24 Nov 2026). As a fifth
   column it wrapped onto its own row under the brand block and left the right
   side of the footer empty. */
const legal = {
  items: [
    { label: 'Privacy Policy', to: '/privacy' },
    { label: 'Terms & Conditions', to: '/terms' },
    { label: 'Refund Policy', to: '/refund' },
    { label: 'Data Deletion', to: '/data-deletion' },
    { label: 'Risk Disclosure', to: '/risk-disclosure' },
  ],
};

const socials = [
  {
    label: 'X (Twitter)',
    href: 'https://x.com/TradeguardX',
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    ),
  },
  {
    label: 'Instagram',
    href: 'https://www.instagram.com/tradeguardx/',
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
        <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
      </svg>
    ),
  },
  {
    label: 'YouTube',
    href: 'https://www.youtube.com/@TradeGuardX',
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
      </svg>
    ),
  },
];

export default function Footer() {
  const onIndiaPage = /india/i.test(useLocation().pathname);
  return (
    <footer className="relative">
      {/* Top callout band — small CTA strip above the link grid. */}
      {/* The closing ask: one lit panel, the last thing on every public page. */}
      <div className="px-6 pb-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          data-final-cta
          className="relative mx-auto flex max-w-7xl flex-col items-center gap-7 overflow-hidden rounded-[28px] border border-[rgba(0,160,128,0.22)] px-6 py-14 text-center md:py-16"
          style={{ background: 'radial-gradient(60% 120% at 50% 0%, rgba(0,184,148,0.16), transparent 70%), radial-gradient(40% 90% at 92% 100%, rgba(79,110,247,0.10), transparent 70%), #ffffff', boxShadow: '0 1px 2px rgba(10,17,32,.05), 0 30px 60px -36px rgba(10,17,32,.22)' }}
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-accent">
              Ready when you are
            </p>
            <h3 className="mx-auto mt-3 max-w-2xl font-display text-3xl font-extrabold text-white md:text-[44px] md:leading-[1.08]" style={{ textWrap: 'balance' }}>
              Stop the next mistake before it happens.
            </h3>
          </div>
          <div className="flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:items-center">
            <Link
              to="/signup"
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-6 py-3.5 text-[15px] font-semibold text-[#052418] transition hover:-translate-y-0.5 active:translate-y-0"
              style={{ background: 'linear-gradient(180deg,#14e0b6,#00c9a2)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.45), 0 0 0 1px rgba(0,140,112,.55), 0 10px 22px -10px rgba(0,150,120,.65)' }}
            >
              Start free trial
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
              </svg>
            </Link>
            <Link
              to="/support"
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/[0.12] bg-surface-950 px-6 py-3.5 text-[15px] font-semibold text-slate-300 transition hover:border-white/[0.2] hover:text-white"
            >
              Talk to us
            </Link>
          </div>
        </motion.div>
      </div>

      {/* Main link grid */}
      <div className="mx-auto max-w-7xl px-6 py-16 md:py-20">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-[minmax(0,1.5fr)_repeat(4,minmax(0,1fr))] md:gap-8">
          {/* Brand column */}
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="col-span-2 md:col-span-1"
          >
            <Link to="/" className="mb-5 inline-flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-[7px] bg-[#0f2f30]">
                <BrandMark />
              </div>
              <span className="font-display text-base font-bold text-white">TradeGuard<span className="tgx-x">X</span></span>
            </Link>
            {/* No exchange list here: the Exchanges column has it, and a list in
                prose goes stale (it said Delta, CoinDCX and Shark long after
                Exness and Bybit went live). The "All systems operational" pill
                was fixed text, not a status check, so it went (24 Nov 2026). */}
            <p className="max-w-xs text-sm leading-relaxed text-slate-400">
              A server-side kill switch for your exchange account. It enforces your daily loss limit and
              trading rules in real time, and closes positions when a rule is broken.
            </p>
            {/*
              * Product Hunt (owner, 13 Nov 2026). Social proof for visitors,
              * and a link from our own site to the listing helps it rank for
              * our brand name — one more result we own on "TradeGuardX"
              * searches. The same URL is in the Organization sameAs (index.html).
              */}
            <a
              href="https://www.producthunt.com/products/tradeguardx"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="TradeGuardX on Product Hunt"
              className="mt-6 flex w-fit items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.03] py-2 pl-2 pr-3.5 transition hover:border-[#FF6154]/40 hover:bg-[#FF6154]/[0.06]"
            >
              <svg viewBox="0 0 40 40" className="h-7 w-7 flex-none" aria-hidden="true">
                <circle cx="20" cy="20" r="20" fill="#FF6154" />
                <path fill="#fff" d="M22.67 20H17v-6h5.67a3 3 0 0 1 0 6Zm0-10H13v20h4v-6h5.67a7 7 0 0 0 0-14Z" />
              </svg>
              <span className="leading-tight">
                <span className="block text-[9px] font-bold uppercase tracking-[0.16em] text-slate-400">Find us on</span>
                <span className="block text-sm font-bold text-white">Product Hunt</span>
              </span>
            </a>
          </motion.div>

          {/* Link columns */}
          {Object.entries(links).map(([title, items]) => (
            <div key={title}>
              <h4 className="mb-5 text-[11px] font-bold uppercase tracking-[0.2em] text-accent">
                {title}
              </h4>
              <ul className="space-y-3.5">
                {items.filter((link) => !(link.globalOnly && onIndiaPage)).map((link) => {
                  const isExternal =
                    typeof link.to === 'string' &&
                    (link.to.startsWith('http') || link.to.startsWith('mailto:'));
                  return (
                    <li key={link.label}>
                      {isExternal ? (
                        <a
                          href={link.to}
                          target={link.to.startsWith('http') ? '_blank' : undefined}
                          rel={link.to.startsWith('http') ? 'noopener noreferrer' : undefined}
                          className="text-sm text-slate-400 transition-colors hover:text-white"
                        >
                          {link.label}
                        </a>
                      ) : (
                        <Link
                          to={link.to}
                          className="text-sm text-slate-400 transition-colors hover:text-white"
                        >
                          {link.label}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom bar — copy left, social right */}
        <div className="mt-16 flex flex-col items-start gap-6 border-t border-white/[0.05] pt-8 md:flex-row md:items-center md:justify-between md:gap-4">
          <div>
            <p className="font-mono text-xs text-slate-400">
              &copy; {new Date().getFullYear()} TradeGuardX. All rights reserved.
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              TradeGuardX is not affiliated with any exchange or broker. Trading
              involves risk — use at your own discretion.
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              TradeGuardX is a registered Micro Enterprise in India · Udyam Registration No.{' '}
              <span className="whitespace-nowrap">UDYAM-TS-02-0390946</span> · Hyderabad, Telangana · Governed by the
              laws of India ·{' '}
              <a href="mailto:support@tradeguardx.com" className="transition-colors hover:text-white">support@tradeguardx.com</a>
            </p>
            <nav aria-label="Legal" className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
              {legal.items.map((l) => (
                <Link key={l.label} to={l.to} className="text-xs text-slate-400 transition-colors hover:text-white">
                  {l.label}
                </Link>
              ))}
            </nav>
          </div>

          {/* Socials */}
          <div className="flex items-center gap-2">
            {socials.map((s) => (
              <a
                key={s.label}
                href={s.href}
                aria-label={s.label}
                target={s.href.startsWith('http') ? '_blank' : undefined}
                rel={s.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.02] text-slate-400 transition hover:border-accent/30 hover:bg-accent/10 hover:text-accent"
              >
                {s.icon}
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
