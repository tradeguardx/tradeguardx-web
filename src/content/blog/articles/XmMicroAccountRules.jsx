/* eslint-disable react-refresh/only-export-components --
   An article module exports its toc and faq next to the copy they describe, so
   the FAQ schema can never drift from the visible text. */
import { Link } from 'react-router-dom';
import { H2, H3, P, UL, LI, B, Callout, Table, Figure } from '../../../components/blog/Prose';

/*
 * XM broker series (Video/Export/blog/brokers/xm, 8 Dec 2026), adapted: no
 * "loosening is delayed" (edits apply before the day's first trade, otherwise
 * at the reset), hub links point at /metatrader/brokers.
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
  { id: 'demo', label: 'Why demo isn’t enough' },
  { id: 'step-1', label: 'Step 1: Connect and set your rules' },
  { id: 'step-2', label: 'Step 2: Fire the kill switch once' },
  { id: 'step-3', label: 'Step 3: Hit your trade cap once' },
  { id: 'step-4', label: 'Step 4: Keep a 20-day record' },
  { id: 'step-5', label: 'Step 5: Move to Standard' },
];

export const faq = [
  {
    q: 'What is an XM Micro account?',
    a: 'At the time of writing, it’s an XM account type with smaller contract sizes than Standard, so positions are smaller. Check XM’s site for the details in your region.',
  },
  {
    q: 'Does TradeGuardX work on an XM Micro account?',
    a: 'Yes, as long as it’s an MT4 or MT5 account. It connects like any other XM MetaTrader account, with the same rules and kill switch.',
  },
  {
    q: 'What units do I set limits in on a Micro account?',
    a: 'The account’s own currency, as your MT5 balance shows it. If the balance is shown in cents, set the limits in cents.',
  },
  {
    q: 'How long should I stay on Micro?',
    a: 'There’s no fixed rule. Twenty trading days with the rules switched on usually gives you enough bad days to see whether they held.',
  },
  {
    q: 'Can I connect both Micro and Standard?',
    a: 'Yes. Each MetaTrader account is connected separately, with its own rules, its own lock and its own plan.',
  },
];

export default function XmMicroAccountRules() {
  return (
    <>
      <P>
        Most traders use a small account to test a strategy. Very few use it to test the thing that actually blows
        accounts: <B>whether they follow their own rules on a bad day.</B>
      </P>
      <P>
        An XM Micro account is a good place to do that. The money is real, so the emotions are real, but the positions
        are small. This guide shows how to use it as a rehearsal: set your rules, watch the kill switch fire on purpose,
        keep a 20-day record, and only then move to a Standard account.
      </P>

      <H2 id="at-a-glance">At a glance</H2>
      <Table
        caption="The Micro rehearsal in five lines"
        compact
        head={null}
        rows={[
          ['The idea', 'Rehearse your rules, not just your strategy, with real but tiny money'],
          ['What you test', 'Daily loss limit, trade cap, loss-streak lock, manual lock'],
          ['How long', '20 trading days'],
          ['Move up when', 'The rules held on the bad days, not just the good ones'],
          ['Works on', 'XM MT4 and MT5 accounts, from desktop, web and phone'],
        ]}
      />
      <Callout tone="note" title="About XM account types">
        At the time of writing XM offers several account types, including <B>Micro</B>, <B>Standard</B> and{' '}
        <B>Ultra Low</B>, with contract sizes that depend on the type and the XM entity. On a Micro account, one lot is
        smaller than a standard lot. Check the current details for your region on XM’s site.
      </Callout>

      <H2 id="demo">Why demo isn’t enough</H2>
      <P>
        A demo account tests your entries. It doesn’t test you. Nobody revenge-trades a demo account at 11 p.m., because
        nothing was lost.
      </P>
      <P>
        A Micro account changes that. A $15 loss still stings, still makes you want it back, and still tempts you into
        the fourth trade. That’s exactly the moment you want to rehearse, while the damage is small.
      </P>

      <H2 id="step-1">Step 1: Connect the Micro account and set your rules</H2>
      <Figure
        src="https://tradeguardx.com/media/2026/12/xm-micro-account-rules-micro-rules-11240a44.jpg"
        alt="Four rules to rehearse on an XM Micro account: Daily Loss Protection, Max Trades Per Day, Close After N Losses and Risk Per Trade"
      />
      <P>
        Connect your XM Micro account like any other XM MT4 or MT5 account (
        <A to="/blog/connect-xm-mt5-kill-switch">setup guide</A>). Then switch on the same rules you plan to use on
        Standard, scaled to the Micro balance:
      </P>
      <Table
        caption="The rules to rehearse on Micro"
        compact
        head={['Rule', 'On the Micro account', 'What it rehearses']}
        rows={[
          ['Daily Loss Protection', '2–3× your risk on one trade', 'Stopping when the day is done'],
          ['Max Trades Per Day', 'Your planned number, e.g. 3', 'Not chasing setups that aren’t there'],
          ['Close After N Losses', '3 soft / 5 hard (defaults)', 'Taking a break after a streak'],
          ['Risk Per Trade', '1% of the account', 'Not doubling size to win it back'],
        ]}
      />
      <Callout tone="tip" title="Units: check what your balance shows">
        TradeGuardX sets and checks limits in the account’s own currency, the figure your MT5 balance shows. On most XM
        Micro accounts that’s dollars with smaller lots, but if your balance is shown in another unit (such as cents),
        enter the limits in that unit.
      </Callout>
      <P>
        How to pick the daily number, with examples in rupees, rupiah, pesos and reais, is in the{' '}
        <A to="/blog/xm-daily-loss-limit">XM daily loss limit guide</A>.
      </P>

      <H2 id="step-2">Step 2: Fire the kill switch on purpose, once</H2>
      <P>Before you rely on it, watch it work. In the first week, pick a quiet moment:</P>
      <OL>
        <li>
          Open the smallest trade you can, from the <B>MT5 app on your phone</B>.
        </li>
        <li>
          In TradeGuardX, click <B>Kill switch</B>, choose <B>3 hours</B>, choose <B>Close everything and lock now</B>{' '}
          and confirm.
        </li>
        <li>Watch the position close and the account lock.</li>
        <li>
          Try to trade again. The new trade is closed as soon as it appears, and it shows in <B>What the guard did</B>.
        </li>
      </OL>
      <P>
        Now you know what a lock feels like, how fast it is, and that the phone app is covered too. On a bad day later,
        that knowledge matters: you won’t waste energy trying to get around it.
      </P>
      <Callout tone="note" title="Good to know">
        TradeGuardX can’t stop an order reaching XM. It closes the position right after, within seconds, and a forced
        close can cost a little spread.
      </Callout>

      <H2 id="step-3">Step 3: Hit your trade cap on purpose, once</H2>
      <P>
        Do the same with <B>Max Trades Per Day</B>. Before your first trade of the day, set it to 2, take two small
        trades, and see the account lock for the rest of the day. Trades closed by the lock don’t count toward the
        limit.
      </P>
      <P>
        Then set it back to your real number. Once the day’s first trade is in, your rules hold until the daily reset,
        so make the change after the reset, before you trade.
      </P>

      <H2 id="step-4">Step 4: Keep a 20-day record</H2>
      <P>
        For 20 trading days, write down one line per day. TradeGuardX’s journal and P&amp;L calendar do most of it for
        you.
      </P>
      <Table
        caption="A 20-day record (illustration only)"
        compact
        head={['Day', 'Trades', 'Result', 'Rule that fired', 'Did I try to get around it?']}
        rows={[
          ['1', '3', '−$6', '–', '–'],
          ['2', '2', '+$11', '–', '–'],
          ['3', '3', '−$15', 'Daily Loss Protection', 'Yes, one phone trade (closed)'],
        ]}
      />
      <P>
        The last column is the honest one. Every blocked trade is logged with the rule it broke, so you’ll see your own
        pattern: the time of day, the trade number, the size.
      </P>

      <H2 id="step-5">Step 5: Move to Standard when the rules held</H2>
      <Figure
        src="https://tradeguardx.com/media/2026/12/xm-micro-account-rules-scale-checklist-aec1c70d.jpg"
        alt="Checklist before moving from an XM Micro account to Standard: 20 trading days with rules on, no day past the daily limit, and the same rules scaled to the new balance"
      />
      <P>Move up when the record says so, not when a good week says so. A simple checklist:</P>
      <UL>
        <LI>20 trading days on the Micro account with the rules switched on.</LI>
        <LI>No day lost more than the daily limit (the guard made sure of that).</LI>
        <LI>Attempts to trade during a lock are falling, ideally to zero.</LI>
        <LI>You know your real trade count on good days, and the cap matches it.</LI>
        <LI>
          The Standard account is <B>connected before its first trade</B>, with the same rules scaled to its balance.
        </LI>
      </UL>
      <P>
        Copy the ratios, not the numbers. If your Micro daily limit was 3R, it’s 3R on Standard too. Each MetaTrader
        account is connected separately with its own plan, so you can keep the Micro account running alongside if you
        want to keep practising.
      </P>

      <H3>More for XM traders</H3>
      <ul className="mb-5 list-disc space-y-2 pl-6 text-[16px] leading-[1.75] text-slate-300">
        <li>
          <A to="/blog/connect-xm-mt5-kill-switch">How to connect your XM MT5 account to a kill switch</A>
        </li>
        <li>
          <A to="/blog/xm-daily-loss-limit">XM daily loss limit: a guide for India, South-East Asia and Latin America</A>
        </li>
        <li>
          <A to="/metatrader/brokers">Every MT4 and MT5 broker we support</A>
        </li>
      </ul>
    </>
  );
}
