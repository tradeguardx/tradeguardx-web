/* eslint-disable react-refresh/only-export-components --
   An article module exports its toc and faq next to the copy they describe, so
   the FAQ schema can never drift from the visible text. */
import { Link } from 'react-router-dom';
import { H2, H3, P, UL, LI, B, Callout, Table, Figure } from '../../../components/blog/Prose';

/*
 * XM broker series (Video/Export/blog/brokers/xm, 8 Dec 2026), adapted: no
 * "loosening is delayed" (edits wait for the reset once the day has started),
 * no country-law line, hub links point at /metatrader/brokers.
 */

const A = ({ to, children }) => (
  <Link to={to} className="font-semibold text-[#00755f] hover:underline">
    {children}
  </Link>
);

const OL = ({ children }) => (
  <ol className="mb-5 list-decimal space-y-2.5 pl-6 text-[16px] leading-[1.75] text-slate-300 marker:font-semibold marker:text-[#00755f]">
    {children}
  </ol>
);

export const toc = [
  { id: 'at-a-glance', label: 'At a glance' },
  { id: 'pick-the-number', label: '1. Pick the number' },
  { id: 'convert', label: '2. Convert from your currency' },
  { id: 'reset-time', label: '3. Choose a reset time' },
  { id: 'enforce', label: '4. Make it enforce itself' },
  { id: 'next-rules', label: 'Add these two rules next' },
  { id: 'example', label: 'A worked example' },
];

export const faq = [
  {
    q: 'Does XM have a daily loss limit?',
    a: 'Not an account-wide one at the time of writing. XM offers stop-loss and take-profit on each position; a kill switch adds a limit for the whole day.',
  },
  {
    q: 'What currency is the limit in?',
    a: 'Your XM account’s own currency, the figure your MT5 balance and statement show. Convert from your local currency and round down.',
  },
  {
    q: 'What reset time should I use?',
    a: 'One outside your trading hours, so a single session never spans two days. Early morning in Asia and late evening in Latin America are good defaults.',
  },
  {
    q: 'Does a deposit reset my daily loss?',
    a: 'No. The rule measures your trading result, so a deposit after a loss doesn’t buy you more room for the day.',
  },
  {
    q: 'Can I raise the limit after a bad trade?',
    a: 'Not that day. Changes apply at once only before your first trade of the day; after it, your rules hold until the daily reset.',
  },
];

export default function XmDailyLossLimit() {
  return (
    <>
      <P>
        XM doesn’t end your trading day. Like every MetaTrader broker, it gives you a stop-loss and take-profit on each
        position, and those protect one trade at a time. After a bad run, MT5 will happily take the next order, and the
        one after that.
      </P>
      <P>
        A <B>daily loss limit</B> is the line that ends the day. This guide shows how to pick it, how to set it in your
        XM account’s currency when you think in rupees, rupiah, pesos or reais, which reset time to use where you live,
        and how to make it hold.
      </P>

      <H2 id="at-a-glance">At a glance</H2>
      <Table
        caption="An XM daily loss limit in five lines"
        compact
        head={null}
        rows={[
          ['The rule', 'Daily loss limit = 2 to 3 times your risk on one trade'],
          ['Currency', 'Your XM account’s own currency (often USD)'],
          ['Reset time', 'Once a day, outside your trading hours'],
          ['What enforces it', 'A kill switch that closes positions and locks the account'],
          ['Time to set up', 'About 10 minutes'],
        ]}
      />

      <H2 id="pick-the-number">1. Pick the number</H2>
      <P>Three inputs:</P>
      <OL>
        <li>
          <B>Capital</B>: the money in your XM account, not your savings.
        </li>
        <li>
          <B>Risk per trade (1R)</B>: many traders use 0.5% to 2% of capital.
        </li>
        <li>
          <B>Daily limit</B>: 2 to 3R. Two or three full losses is a normal bad day. A fourth is usually revenge.
        </li>
      </OL>
      <Table
        caption="Daily limits at 1% risk and 3R"
        compact
        head={['Capital', '1R (1%)', 'Daily limit (3R)']}
        rows={[
          ['$300', '$3', '$9'],
          ['$1,000', '$10', '$30'],
          ['$5,000', '$50', '$150'],
        ]}
      />
      <P>
        The full method, including why a −50% day needs +100% to recover, is in our{' '}
        <A to="/blog/daily-loss-limit-crypto-futures">daily loss limit guide</A>. It’s written for crypto futures, but
        the method is the same for forex.
      </P>

      <H2 id="convert">2. Convert from your currency, then round down</H2>
      <P>
        The limit is checked in your account’s own currency, the figure your XM statement shows. Think in the money you
        feel, convert at today’s rate and round <B>down</B>.
      </P>
      <Figure
        src="https://tradeguardx.com/media/2026/12/xm-daily-loss-limit-convert-c247cf53.jpg"
        alt="Converting a daily loss limit into US dollars from rupees, rupiah, pesos and reais at illustrative rates, rounded down"
      />
      <Table
        caption="Example conversions to a USD account (rounded example rates; use today’s rate)"
        compact
        head={['You’re willing to lose', 'Example rate', 'In USD', 'Set']}
        rows={[
          ['₹2,500 (India)', '₹85 per $1', '$29.40', '$29'],
          ['Rp500,000 (Indonesia)', 'Rp16,000 per $1', '$31.25', '$31'],
          ['₱1,500 (Philippines)', '₱58 per $1', '$25.86', '$25'],
          ['MX$500 (Mexico)', 'MX$18 per $1', '$27.78', '$27'],
          ['R$150 (Brazil)', 'R$5.50 per $1', '$27.27', '$27'],
        ]}
      />
      <P>
        If your XM account is in another currency, set the limit in that currency. Deposits don’t move the figure: the
        rule measures your trading result, so topping up after a loss doesn’t buy more room.
      </P>

      <H2 id="reset-time">3. Choose a reset time outside your session</H2>
      <P>
        The reset is when one trading day ends and a fresh limit begins. If it lands in the middle of a session, you get
        two limits in one sitting, and a bad evening gets a second chance it shouldn’t have.
      </P>
      <Figure
        src="https://tradeguardx.com/media/2026/12/xm-daily-loss-limit-reset-times-c776fdfa.jpg"
        alt="Suggested daily reset times for XM traders in India, Indonesia, the Philippines and Malaysia, Mexico and Brazil, set after New York closes"
      />
      <P>The forex day rolls over when New York closes. Where that falls for you decides the best reset:</P>
      <Table
        caption="Suggested reset times (the exact New York close shifts with US daylight saving)"
        compact
        head={['Where you trade from', 'New York close for you (roughly)', 'Suggested reset']}
        rows={[
          ['India (IST)', '2:30–3:30 a.m.', '5:30–6:00 a.m.'],
          ['Indonesia (WIB)', '4:00–5:00 a.m.', '6:00 a.m.'],
          ['Philippines, Malaysia (UTC+8)', '5:00–6:00 a.m.', '6:30–7:00 a.m.'],
          ['Mexico City (CST)', '3:00–4:00 p.m.', 'Late evening, e.g. 11:00 p.m.'],
          ['Brazil (BRT)', '6:00–7:00 p.m.', 'Late evening, e.g. 11:00 p.m.'],
        ]}
      />
      <P>
        In Asia, the late US session runs into your night, so an early-morning reset keeps it in the same day. In Latin
        America, the main sessions fall in your daytime, so a late-evening reset works. TradeGuardX asks for the reset
        time when you add the account and uses your own timezone, not the MetaTrader server clock.
      </P>

      <H2 id="enforce">4. Make it enforce itself</H2>
      <P>
        The limit you pick on a calm morning has to survive the trader you are after the third loss. That’s why it
        shouldn’t depend on willpower.
      </P>
      <P>
        With TradeGuardX connected to your XM MT5 account (<A to="/blog/connect-xm-mt5-kill-switch">setup guide</A>):
      </P>
      <UL>
        <LI>
          <B>Daily Loss Protection</B> closes every position and locks the account as soon as the day’s loss crosses
          your limit. It counts open losses too, not just booked ones.
        </LI>
        <LI>
          A <B>warning</B> comes first, before you reach the limit.
        </LI>
        <LI>
          During the lock, a trade from the MT5 phone app, the web terminal or the desktop is{' '}
          <B>closed as soon as it appears</B>.
        </LI>
        <LI>The lock lifts at your reset time, by the clock alone.</LI>
      </UL>
      <Callout tone="note" title="Honest limits">
        TradeGuardX can’t stop an order reaching XM. It closes it right after, within seconds, and a forced close can
        cost a little spread. If a rule fires at the weekend, the close waits for the market to reopen and the lock
        stays on meanwhile.
      </Callout>

      <H2 id="next-rules">Add these two rules next</H2>
      <Table
        caption="Two rules that back up the daily limit"
        compact
        head={['Rule', 'What it adds']}
        rows={[
          [
            'Close After N Losses',
            'A soft lock after 3 losses in a row (3 hours), a hard lock after 5 (12 hours). A win resets the streak.',
          ],
          [
            'Daily Profit Target',
            'Locks the day once you’ve booked your target and are flat, so a good morning survives the evening. It never closes an open winner.',
          ],
        ]}
      />
      <P>
        On big news days (US CPI, FOMC, payrolls), the <B>manual kill switch</B> locks you out for 3, 6 or 12 hours
        before the release. It can’t be cancelled or shortened.
      </P>

      <H2 id="example">A worked example</H2>
      <P>Budi trades EURUSD and gold on a $1,000 XM MT5 account from Jakarta, risking $10 a trade.</P>
      <UL>
        <LI>
          Daily Loss Protection: <B>$30</B>
        </LI>
        <LI>
          Max Trades Per Day: <B>4</B>
        </LI>
        <LI>
          Close After N Losses: <B>3 / 5</B> (defaults)
        </LI>
        <LI>
          Reset: <B>6:00 a.m. WIB</B>
        </LI>
      </UL>
      <P>
        At 9:15 p.m., in the New York session, he’s down $22 after two losses and opens a bigger third trade. At −$30 on
        the day it’s closed and the account locks. A trade from his phone ten minutes later is closed within seconds. At
        6:00 a.m. the lock lifts, and the bad night cost $30, not the week.
      </P>
      <P>
        <em>An illustration, not a real account.</em>
      </P>

      <H3>More for XM traders</H3>
      <ul className="mb-5 list-disc space-y-2 pl-6 text-[16px] leading-[1.75] text-slate-300">
        <li>
          <A to="/blog/connect-xm-mt5-kill-switch">How to connect your XM MT5 account to a kill switch</A>
        </li>
        <li>
          <A to="/blog/xm-micro-account-rules">XM Micro account: rehearse your rules with real money before you scale</A>
        </li>
        <li>
          <A to="/metatrader/brokers">Every MT4 and MT5 broker we support</A>
        </li>
      </ul>
    </>
  );
}
