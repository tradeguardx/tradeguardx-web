import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useSEO } from '../hooks/useSEO';

/**
 * A real date, not new Date(). This rendered "Last updated: <today>" on every
 * page load, so the document claimed to have been revised daily and a reader
 * could never tell when the terms actually changed. Bump this by hand, only
 * when the text above it changes.
 */
const LAST_UPDATED = 'December 29, 2026';

const sections = [
  {
    title: '1. Agreement to Terms',
    content: 'By accessing or using TradeGuardX ("Service"), including our website, dashboard and server-side risk engine, you agree to be bound by these Terms and Conditions. If you do not agree, do not use the Service.',
  },
  {
    title: '2. Description of Service',
    content: 'TradeGuardX is risk-management software for traders on supported exchanges and brokers: a kill switch, an account lock, and a journal that analyses your past trading. You define risk rules — such as a daily loss limit, a maximum number of trades, or a cooldown after consecutive losses — and our server-side risk engine monitors your connected trading account and acts on those rules for you. TradeGuardX does not trade for you.',
    list: [
      'We never open a position, never add to one, and never change the size, price, stop-loss, take-profit or leverage of an order.',
      'When a rule you set is breached, or you start or schedule a lock yourself, we lock your trading account for the set period. Rules that apply to a single trade close that trade instead. How a lock works depends on what your exchange or broker offers. None of our supported venues currently offers a lock of its own, so today a lock cancels your open orders, including stop-loss and take-profit orders, closes your open positions at market, and closes any position opened while it runs. If a venue offers its own lock, we may use that instead. A close may be sent to the exchange as a reduce-only order, which can only reduce a position.',
      'Until a venue offers its own lock, an order can still reach the exchange during a lock, and we close the resulting position after it opens.',
      'The Service also records your trades and analyses them, including a journal, an AI trade analyser that reviews your past trades and your habits, a revenge-trading report and tax estimates. This analysis looks at what has already happened on your account. It never recommends a new trade, and it is not financial advice.',
      'We do not offer copy trading, signals or analysis of future trades, and we do not provide trading, investment, tax or financial advice. Nothing in the Service is a recommendation to enter or exit any position.',
    ],
    afterList: 'The Service is provided "as is" for risk-management assistance only.',
  },
  {
    title: '3. Eligibility',
    content: 'You must be at least 18 years old and capable of forming a binding contract to use the Service. By using the Service, you represent that you meet these requirements and that you will use the Service in compliance with all applicable laws and regulations.',
  },
  {
    title: '4. Account and Security',
    content: 'You are responsible for maintaining the confidentiality of your account credentials and for all activity under your account. You must notify us promptly of any unauthorized use. We are not liable for losses arising from unauthorized access due to your failure to secure your account.',
  },
  {
    title: '5. Acceptable Use',
    content: 'You agree not to:',
    list: [
      'Use the Service for any illegal purpose or in violation of any laws',
      'Reverse engineer, decompile, or attempt to extract source code of our systems',
      'Resell, sublicense, or commercially exploit the Service without our written permission',
      'Interfere with or disrupt the Service or servers/networks connected to the Service',
      'Use the Service in any way that could harm us, other users, or third parties',
    ],
  },
  {
    title: '6. Exchange and Broker Connections and Automated Action',
    content: 'To enforce your rules we require an API key for your exchange or broker account. By connecting one you authorise us to enforce your rules and locks on that account automatically and without asking you first, including by cancelling orders and closing positions, whenever the engine determines a rule you configured has been breached. You are responsible for the rules you set and for any trading outcome that follows from them, including any loss realised by a forced close.',
    list: [
      'We require keys scoped to trading only. We never request withdrawal or transfer permission, and we reject a key that carries it. We cannot move funds out of your exchange account.',
      'Your keys are encrypted at rest and used only to operate the Service for your account.',
      'You may disconnect a key from the Service at any time, except while a lock is running on that account. That restriction is the feature working as described, not a denial of access to your funds, which remain under your control on the exchange at all times.',
      'Your exchange or broker account remains yours, and you can revoke or delete the API key on the exchange or broker at any time, including while a lock is running. Once the key is revoked we can no longer act on that account, so any rule or lock that depends on the key stops being enforced. This is your choice and outside our control, and we are not responsible for trading that follows it.',
      'None of our supported venues currently offers an account lock of its own, so every lock we set today is enforced through your API key. If a venue offers its own lock and we use it, that lock is held by the venue: revoking the key ends our access but does not lift a lock already placed there, which ends only when its period runs out. We will state this on that venue\'s page before we use such a lock.',
      'We cannot prevent an order from reaching your exchange. Enforcement is corrective: we act after a position opens, not before. No exchange grants a third party the ability to block an order at source.',
      'We depend on exchange APIs and market conditions outside our control. Outages, rate limits, latency, illiquidity, gaps and liquidations may delay or prevent enforcement.',
    ],
  },
  {
    title: '7. Free Trial, Subscription and Payment',
    content: 'You can try the Service with a free trial: full Pro access with no card and nothing to pay, once per person. It starts when you connect a crypto exchange or another account that uses an API key or sign-in, and runs for 3 days, or until the first daily reset after one of your rules first locks your account, whichever comes first; if that lock runs longer, the trial covers it until it ends. A lock you start yourself with the kill switch does not end the trial. On MetaTrader you start the trial yourself during setup, and it covers your first MetaTrader account for 1 day (24 hours). When it ends, enforcement on your accounts stops and access to paid features ends until you choose a paid plan; your rules stay saved. A Pro subscription is charged in full when you start it, at the price displayed when you confirm, and you authorise a recurring mandate (AutoPay) for renewals. Paid plans renew for successive periods until cancelled; you can cancel at any time and retain access through the end of the current billing period. Free trials started before November 9, 2026 continue to their end date under the terms that applied when they began. The paid Trial Plan and the MetaTrader 3-day pass are no longer sold. A Trial Plan bought before December 8, 2026 is refunded in full if you ask within its 3 days, once per person; this never applied to the MetaTrader 3-day pass. Fees are otherwise non-refundable except as stated in our Refund Policy. We may change pricing with reasonable notice; continued use after a price change constitutes acceptance.',
  },
  {
    title: '8. Referral Programme',
    content: 'Every signed-up user can refer friends with their own referral link. In plain terms:',
    list: [
      'Your friend gets 10% off their first Pro payment, or the current site offer if that saves them more. Using a referral link never costs more than arriving without one.',
      'You get an Amazon gift card (voucher) sized by the Pro plan your friend picks. Referrers in India get an Amazon India gift card: ₹200 for monthly, ₹400 for quarterly and ₹1,000 for yearly. Referrers outside India get an Amazon gift card in US dollars for their country’s Amazon store: $3, $5 and $12. We set the currency from your account’s timezone; you can change it on the referral page until your first reward.',
      'A voucher is earned when your friend pays for Pro and qualifies 3 days after that payment. Vouchers are sent once a month, on the 2nd: a voucher that qualifies in a month is sent on the 2nd of the following month.',
      'The free trial does not earn a reward, nor does a Trial Plan or MetaTrader pass bought before December 8, 2026, and renewals do not earn a reward. One reward per friend, ever.',
      'Rewards are capped at ₹15,000 (or $180 for US-dollar vouchers) per referrer per Indian financial year (April to March). A voucher that would take you over the cap is not paid, and it is not part-paid.',
      'Referring yourself does not count. A friend who already had a Pro subscription before does not qualify.',
      'A friend is tied to the first referral link they sign up with; that cannot be changed later.',
      'We may withhold or cancel rewards where we see abuse, such as fake or duplicate accounts.',
    ],
    afterList: 'We may change or end the referral programme with notice on this page.',
  },
  {
    title: '9. Disclaimer of Warranties',
    content: 'THE SERVICE IS PROVIDED "AS IS" AND "AS AVAILABLE" WITHOUT WARRANTIES OF ANY KIND, EXPRESS OR IMPLIED. WE DO NOT GUARANTEE THAT THE SERVICE WILL BE UNINTERRUPTED, ERROR-FREE, OR THAT IT WILL CORRECTLY DETECT OR ENFORCE ALL TRADING RULES. YOU USE THE SERVICE AT YOUR OWN RISK.',
    highlight: true,
  },
  {
    title: '10. Limitation of Liability',
    content: 'TO THE MAXIMUM EXTENT PERMITTED BY LAW, TRADEGUARDX AND ITS AFFILIATES SHALL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR ANY LOSS OF PROFITS, DATA, OR TRADING LOSSES, ARISING FROM YOUR USE OF THE SERVICE. OUR TOTAL LIABILITY SHALL NOT EXCEED THE AMOUNT YOU PAID US IN THE TWELVE (12) MONTHS PRECEDING THE CLAIM.',
    highlight: true,
  },
  {
    title: '11. Termination',
    content: 'We may suspend or terminate your access to the Service at any time for violation of these Terms or for any other reason. You may stop using the Service at any time. Upon termination, your right to use the Service ceases immediately.',
  },
  {
    title: '12. Changes',
    content: 'We may modify these Terms from time to time. We will post the updated Terms on this page and update the "Last updated" date. Material changes may be communicated via email or in-product notice. Your continued use of the Service after changes constitutes acceptance of the revised Terms.',
  },
  {
    title: '13. Who We Are and Governing Law',
    content: 'TradeGuardX is a registered Micro Enterprise in India (Udyam Registration No. UDYAM-TS-02-0390946), based in Hyderabad, Telangana. These Terms, and your use of the Service, are governed by the laws of India.',
  },
  {
    title: '14. Contact',
    content: 'For questions about these Terms, contact us at:',
    email: 'support@tradeguardx.com',
  },
];

export default function TermsPage() {
  useSEO({
    title: 'Terms & Conditions',
    description: 'The terms you agree to when you use TradeGuardX — what the service does, what it does not promise, and where our responsibility begins and ends.',
    url: 'https://tradeguardx.com/terms',
  });

  return (
    <div className="min-h-screen pt-28 pb-24 px-6 relative overflow-x-clip">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-purple-500/5 blur-[120px] rounded-full pointer-events-none" />

      <div className="max-w-3xl mx-auto relative">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-4">
          <Link to="/" className="inline-flex items-center gap-2 text-slate-500 hover:text-slate-300 transition-colors text-sm group">
            <svg className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to home
          </Link>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="mb-12">
          <span className="inline-block text-[#00755f] text-sm font-semibold tracking-wider uppercase mb-4">Legal</span>
          <h1 className="font-display text-3xl md:text-4xl font-bold text-white mb-3">Terms and Conditions</h1>
          <p className="text-slate-500 text-sm">Last updated: {LAST_UPDATED}</p>
        </motion.div>

        <div className="space-y-6">
          {sections.map((section, i) => (
            <motion.div
              key={section.title}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 + i * 0.03 }}
              className={`rounded-2xl p-6 md:p-8 ${section.highlight ? 'glass border-amber-500/10' : 'glass'}`}
            >
              <h2 className="font-display text-lg font-semibold text-white mb-3">{section.title}</h2>
              <p className={`text-sm leading-relaxed ${section.highlight ? 'text-slate-300' : 'text-slate-400'}`}>{section.content}</p>
              {section.list && (
                <ul className="mt-4 space-y-2.5">
                  {section.list.map((item, j) => (
                    <li key={j} className="flex items-start gap-2.5 text-slate-400 text-sm">
                      <span className="w-1.5 h-1.5 rounded-full bg-accent/50 mt-2 flex-shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
              )}
              {section.afterList && (
                <p className="mt-4 text-sm leading-relaxed text-slate-400">{section.afterList}</p>
              )}
              {section.email && (
                <a href={`mailto:${section.email}`} className="inline-flex items-center gap-2 text-[#00755f] hover:text-[#005e4c] transition-colors text-sm font-medium mt-3">
                  {section.email}
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                  </svg>
                </a>
              )}
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}
