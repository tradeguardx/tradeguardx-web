import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useVisitorRegion } from '../../lib/venueRegions';

export const faqs = [
  {
    q: 'How does it actually work?',
    a: 'You connect your exchange account once: on Delta India you just sign in with Delta, elsewhere with a read-and-trade API key. Our servers then watch your account in real time and, the moment you breach a rule you set, take action — close trades, lock the account, or just alert you, depending on the rule. Setup takes about a minute.',
  },
  {
    q: 'Can you withdraw my money or trade for me?',
    a: 'No. Your Delta sign-in and your API keys are scoped to reading data and managing your own positions — never withdrawals. Your funds never leave your own exchange wallet; during a lockout we don’t move money, we just close your positions and block new trades until the cooldown ends. Keys are encrypted at rest.',
  },
  {
    q: 'What exactly happens when I breach a rule?',
    a: 'It depends on the rule. Daily-loss and consecutive-loss limits trigger a kill switch — we cancel your orders, close your positions, and lock the account until your cooldown ends (any new trade you open is closed on sight). Once you hit your daily trade count, any extra trade is closed straight away, the trades you have open stay open, and the account locks once you’re flat. A stop set too wide for your risk-per-trade limit closes just that trade. A missing stop-loss only alerts you. You configure which rules are on.',
  },
  {
    q: 'Where do I get notified?',
    a: 'On the channels you choose — Telegram and email. You control which rules notify you and the minimum severity worth a ping, so you get the alerts that matter without the noise. Because alerts are server-side, you’re notified even when you’re trading from your phone.',
  },
  {
    q: 'Does it work when my computer is off?',
    a: 'Yes. Enforcement runs on our always-on servers, connected to your exchange by API — so your rules hold even when your browser is closed and your laptop is off. Nothing to keep running.',
  },
  {
    q: 'What rules can I enforce?',
    a: 'Six rules. Five act on your account: daily loss limit, max trades per day, daily profit target, a pause after losses in a row, and risk per trade. One alerts you: a position with no stop-loss. Turn on whichever fit your style.',
  },
  {
    q: 'Can I get around a lock by deleting my API key?',
    a: 'On TradeGuardX, no: while a lock is running you can’t disconnect or replace the key here. On the exchange, yes. It’s your account, and you can revoke or delete the API key there at any time. Once you do, we can no longer close anything on that account, and we’ll tell you the key stopped working. None of the exchanges we support has an account lock of its own today, so every lock we set runs through your key. If an exchange adds one and we use it, that lock is held by the exchange itself: deleting the key won’t lift it, and it ends only when its time runs out. We’ll say so on that exchange’s page before we use it.',
  },
  {
    q: 'Which exchanges are supported?',
    a: 'Delta Exchange, CoinDCX futures, Shark Exchange and Exness are live today, and MetaTrader 4 and 5 at any broker. One plan covers every exchange you connect.',
  },
  {
    q: 'Is there a free plan?',
    a: 'No — there is one plan, Pro, with everything included, priced for your country. To try it first, there is a free trial with everything Pro has: no card, nothing to pay, one per person. It starts when you connect your exchange and runs for 3 days, or until the morning after a rule first locks your account, whichever comes first. On MetaTrader it is 1 day. When it ends, protection switches off until you choose a plan, and your rules stay saved.',
  },
  {
    q: 'Is TradeGuardX the same as TradeGuard?',
    a: 'No. TradeGuardX, with an X, is a separate company: a server-side kill switch for crypto and forex trading accounts. It is not connected to Nasdaq TradeGuard, TradeGuard (tradeguard.co) or TradeGuardHQ.',
  },
];

function FAQItem({ faq, isOpen, onToggle }) {
  return (
    <div className="border-b border-white/[0.06] last:border-0">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between py-5 text-left group"
      >
        <span className={`font-medium transition-colors duration-200 pr-4 ${isOpen ? 'text-white' : 'text-slate-300 group-hover:text-white'}`}>
          {faq.q}
        </span>
        <motion.span
          animate={{ rotate: isOpen ? 45 : 0 }}
          transition={{ duration: 0.2 }}
          className={`flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center transition-colors ${isOpen ? 'bg-accent/15 text-[#00755f]' : 'bg-white/[0.04] text-slate-500'}`}
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m6-6H6" />
          </svg>
        </motion.span>
      </button>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            <p className="text-slate-400 text-sm leading-relaxed pb-5">
              {faq.a}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* "Which exchanges" by the visitor's region (lib/venueRegions.js). Unknown
   region: the full list, as before. */
const EXCHANGES_BY_REGION = {
  in: 'Delta Exchange (India and Global), CoinDCX futures, Shark Exchange and Exness are live today. One plan covers every exchange you connect.',
  global: 'Exness is live today, and MetaTrader 4 and 5 at any broker, with its own plan for each MetaTrader account.',
};

export default function FAQ() {
  const [openIndex, setOpenIndex] = useState(0);
  const region = useVisitorRegion();
  const shown = faqs.map((f) => (f.q === 'Which exchanges are supported?' && EXCHANGES_BY_REGION[region] ? { ...f, a: EXCHANGES_BY_REGION[region] } : f));

  return (
    <section id="faq" className="section-padding relative">
      <div className="max-w-3xl mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-16"
        >
          <span className="inline-block text-[#00755f] text-sm font-semibold tracking-wider uppercase mb-4">
            FAQ
          </span>
          <h2 className="font-display text-3xl md:text-4xl lg:text-5xl font-bold text-white mb-5">
            Got questions?
          </h2>
          <p className="text-slate-400 text-lg">
            Here are answers to the most common ones.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="gradient-card p-6 md:p-8"
        >
          {shown.map((faq, i) => (
            <FAQItem
              key={i}
              faq={faq}
              isOpen={openIndex === i}
              onToggle={() => setOpenIndex(openIndex === i ? -1 : i)}
            />
          ))}
        </motion.div>
      </div>
    </section>
  );
}
