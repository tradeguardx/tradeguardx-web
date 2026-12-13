import { motion } from 'framer-motion';
import HeroLiveDemo from '../landing/HeroLiveDemo';

/**
 * Two-column shell for /login and /signup: the product on the left, the form
 * on the right. No brand mark here — the navbar above already carries it.
 *
 * The left side used to be a dark screen recording (24 Nov 2026). On the white
 * site it read as a black box beside the form, so since 13 Dec 2026 it is the
 * homepage's own live demo card on a soft mint panel: same product, same look.
 *
 * The left panel is hidden below `lg` so a phone gets straight to the form;
 * the copy is the landing page's job there.
 */

// The demo's example amounts in plain US dollars: this page has no landing
// money provider, and the card says BTCUSD.
const USD_DEMO = {
  symbol: '$',
  exampleValue: (n) => Math.round(n / 50),
  format: (n) => `$${Math.round(n).toLocaleString('en-US')}`,
};

export default function AuthSplit({ children }) {
  return (
    <div className="relative mx-auto min-h-screen max-w-7xl lg:grid lg:grid-cols-2 lg:gap-12 lg:px-6">
      {/* ── Left: the product ───────────────────────────────────────── */}
      <aside className="relative hidden lg:flex lg:flex-col lg:justify-center lg:pb-10 lg:pt-28">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-[540px] overflow-hidden rounded-[28px] px-9 py-8"
          style={{
            background:
              'radial-gradient(90% 70% at 12% 0%, rgba(0,212,170,0.16), transparent 62%), radial-gradient(80% 70% at 100% 100%, rgba(56,132,255,0.10), transparent 60%), #f5f8f9',
            border: '1px solid rgba(10,17,32,0.07)',
          }}
        >
          {/* faint dot grid, fading out toward the bottom */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage: 'radial-gradient(rgba(10,17,32,0.10) 1px, transparent 1px)',
              backgroundSize: '22px 22px',
              maskImage: 'linear-gradient(to bottom, black, transparent 70%)',
              WebkitMaskImage: 'linear-gradient(to bottom, black, transparent 70%)',
            }}
          />

          <div className="relative">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em]" style={{ color: '#00755f' }}>
              The trading kill switch
            </p>
            <h2
              className="mt-2.5 text-[26px] font-extrabold leading-[1.14] xl:text-[28px]"
              style={{ color: '#0a1120', letterSpacing: '-0.03em', textWrap: 'balance' }}
            >
              One bad day should not end your account.
            </h2>

            <div className="auth-demo mt-6 w-full">
              <HeroLiveDemo money={USD_DEMO} />
            </div>
          </div>
        </motion.div>
      </aside>

      {/* ── Right: the form, exactly as before ──────────────────────── */}
      <div className="relative flex flex-col items-center justify-center px-4 pb-12 pt-24 lg:pb-10 lg:pt-28">
        {children}
      </div>
    </div>
  );
}
