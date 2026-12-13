/* eslint-disable react-refresh/only-export-components --
   An article module exports its toc and faq next to the copy they describe, so
   the FAQ schema can never drift from the visible text. */
import { Link } from 'react-router-dom';
import { H2, H3, P, B, Callout, Table, Figure } from '../../../components/blog/Prose';

/*
 * XM broker series (Video/Export/blog/brokers/xm, 8 Dec 2026), adapted:
 * setup goes MetaTrader → XM (no broker is a top-level choice), servers are
 * the ones in our catalogue, no "loosening is delayed", hub links point at
 * /metatrader/brokers until per-broker pages exist.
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
  { id: 'find-server', label: 'Step 1: Find your login and server' },
  { id: 'add-account', label: 'Step 2: Add the account' },
  { id: 'pick-server', label: 'Step 3: Pick MT5 and your XM server' },
  { id: 'log-in', label: 'Step 4: Log in on the secure page' },
  { id: 'rules', label: 'Step 5: Switch on three rules' },
  { id: 'test', label: 'Step 6: Test it with a tiny trade' },
  { id: 'breach', label: 'What happens on a breach' },
];

export const faq = [
  {
    q: 'Does TradeGuardX work with XM MT5?',
    a: 'Yes. XM MT4 and MT5 accounts connect through the MetaTrader connection, live or demo, at any XM entity.',
  },
  {
    q: 'Which XM server should I choose?',
    a: 'The exact one shown next to your account in the XM Members Area or in your welcome email. XM runs servers for several entities, so match it letter for letter.',
  },
  {
    q: 'Do I need to keep MT5 open?',
    a: 'No. A terminal runs for you in the cloud and our engine watches it, so your own MT5 can be closed and your laptop can be off.',
  },
  {
    q: 'Can TradeGuardX withdraw from my XM account?',
    a: 'No. The trading password can open and close trades only. Withdrawals happen in the XM Members Area, behind a login we never ask for.',
  },
  {
    q: 'Is TradeGuardX part of XM?',
    a: 'No. TradeGuardX is an independent risk tool and is not affiliated with XM or any other broker.',
  },
];

export default function ConnectXmMt5KillSwitch() {
  return (
    <>
      <P>
        XM gives you a stop-loss on every trade in MT5. It doesn’t give you anything that ends the trading day after a
        bad run. TradeGuardX adds that: you set a daily loss limit once, and when you cross it, your positions are
        closed and your XM account is locked until the next day, whether you trade on the desktop, the web terminal or
        your phone.
      </P>
      <P>
        This guide covers the XM-specific part, finding your login and the exact server, and then the full connection.
        It takes about five minutes.
      </P>

      <H2 id="at-a-glance">At a glance</H2>
      <Table
        caption="What you need to connect XM MT5"
        compact
        head={null}
        rows={[
          ['Time needed', 'About 5 minutes, plus a few minutes for the first connection'],
          ['Platforms', 'XM MT5 and MT4 accounts'],
          ['Accounts', 'Personal accounts, live or demo'],
          ['What you need', 'MT login number, trading (master) password, exact server name'],
          ['Installs', 'None. No EA, no plugin.'],
        ]}
      />
      <Callout tone="note" title="Platform note">
        TradeGuardX connects to XM <B>MetaTrader</B> accounts. If your XM account has an MT4 or MT5 login and a server
        name, it’s covered. Trades you place on that account from XM’s own app are seen too, as long as the app is
        trading the same MT account.
      </Callout>

      <H2 id="find-server">Step 1: Find your login and the exact server</H2>
      <Figure
        src="https://tradeguardx.com/media/2026/12/connect-xm-mt5-kill-switch-servers-bd2891e4.jpg"
        alt="Two XM MT5 servers side by side, XMGlobalKE-MT5 2 and XMGlobalKE-MT5 4: the right login and password only connect on the server your account lives on"
      />
      <P>
        XM runs MetaTrader servers for several of its companies, so the server name depends on which XM entity your
        account is with. Names look like <B>XMGlobal-MT5 20</B>, <B>XMGlobalSC-MT5 6</B>, <B>XMGlobalBVI-MT5 9</B>,{' '}
        <B>XMZA-MT5 4</B> or <B>XMGlobalKE-MT5 16</B>: a prefix, then a number.
      </P>
      <P>Your account’s details are in three places:</P>
      <OL>
        <li>
          <B>The XM Members Area</B> (the client area on XM’s site), on your account list, next to each account.
        </li>
        <li>
          <B>The email</B> XM sent when you opened the account.
        </li>
        <li>
          <B>MT5 itself</B>, under <em>File → Login to Trade Account</em>, where the server field is pre-filled.
        </li>
      </OL>
      <Callout tone="warn" title="Match the server letter for letter">
        XMGlobal-MT5 2 and XMGlobal-MT5 20 are different servers. The wrong one won’t connect, even with the right login
        and password.
      </Callout>

      <H2 id="add-account">Step 2: Add the account in TradeGuardX</H2>
      <OL>
        <li>
          Sign up at <A to="/signup">tradeguardx.com/signup</A> with email or Google.
        </li>
        <li>
          In setup, choose <B>MetaTrader (MT4/MT5)</B>, then pick <B>XM</B> from the brokers.
        </li>
        <li>
          Name it, for example “XM gold”, and set your <B>daily reset time</B> in your own timezone.
        </li>
      </OL>
      <P>Each MetaTrader account has its own plan.</P>

      <H2 id="pick-server">Step 3: Pick MT5 and your XM server</H2>
      <P>
        Choose <B>MT5</B> (or MT4). XM’s servers are listed by prefix. Tap yours, or type it, for example “XMGlobal-MT5
        20”, and pick the one that matches Step 1 exactly. Then click <B>Connect with MetaTrader</B>.
      </P>

      <H2 id="log-in">Step 4: Log in on the secure page</H2>
      <P>
        Our connection partner’s secure page opens inside TradeGuardX. Enter your <B>MT login number</B> and{' '}
        <B>trading password</B>, then submit.
      </P>
      <Callout tone="warn" title="Trading password, not the investor password">
        The investor password is read-only. TradeGuardX detects it and refuses it, because with it the kill switch could
        never close a trade.
      </Callout>
      <Callout tone="note" title="We never see your password">
        You type it on our partner’s secure page and TradeGuardX gets a token back. To cut the connection any time,
        change your trading password in the XM Members Area.
      </Callout>
      <P>
        The first connection can take a few minutes while a MetaTrader terminal starts in the cloud and logs in to XM.
        Keep the page open; it moves on by itself.
      </P>

      <H2 id="rules">Step 5: Switch on three rules</H2>
      <P>
        When the account shows as connected, open <B>Rules</B>. Limits are in your XM account’s own currency.
      </P>
      <Figure
        src="https://tradeguardx.com/media/2026/12/connect-xm-mt5-kill-switch-starter-rules-35e7c93d.jpg"
        alt="Three starter rules for an XM MT5 account: Daily Loss Protection at 2–3× your risk per trade, Max Trades Per Day at your normal day plus one, and Close After N Losses at 3 soft and 5 hard"
      />
      <Table
        caption="Three rules to start with on XM"
        compact
        head={['Rule', 'What it does', 'A starting point']}
        rows={[
          ['Daily Loss Protection', 'Closes your positions and locks the account', '2–3× your risk on one trade'],
          ['Max Trades Per Day', 'Locks the account after your trade count', 'Your normal day + 1'],
          ['Close After N Losses', 'Soft lock after 3 losses (3 h), hard lock after 5 (12 h)', 'Keep the defaults'],
        ]}
      />
      <P>
        Not sure what number to use? The <A to="/blog/xm-daily-loss-limit">XM daily loss limit guide</A> works it out
        with examples in rupees, rupiah, pesos and reais.
      </P>

      <H2 id="test">Step 6: Test it with a tiny trade</H2>
      <Figure
        src="https://tradeguardx.com/media/2026/12/connect-xm-mt5-kill-switch-phone-test-8e1adcdc.jpg"
        alt="Timeline of a test on XM MT5: a small trade from the phone app shows in TradeGuardX, the kill switch closes it and locks the account, and a new trade is closed within seconds"
      />
      <P>
        Trust it once you’ve watched it fire. On a demo account, or on a{' '}
        <A to="/blog/xm-micro-account-rules">Micro account</A> with the smallest size:
      </P>
      <OL>
        <li>
          Open a small trade from the <B>MT5 app on your phone</B>. It shows up in TradeGuardX within seconds.
        </li>
        <li>
          In TradeGuardX, click <B>Kill switch</B>, choose 3 hours, choose <B>Close everything and lock now</B> and
          confirm.
        </li>
        <li>The position on your phone closes and the account locks.</li>
        <li>
          Try another trade. It’s closed as soon as it appears, and listed in <B>What the guard did</B>.
        </li>
      </OL>
      <Callout tone="note" title="Good to know">
        TradeGuardX can’t stop an order reaching XM. It closes the position right after, within seconds, and a forced
        close can cost a little spread. If a rule fires while the market is closed, the close is held and retried when
        it reopens, and the lock stays on meanwhile.
      </Callout>

      <H2 id="breach">What happens on a breach</H2>
      <OL>
        <li>Every open position is closed, checked, and retried if XM says otherwise.</li>
        <li>The account is locked until your next daily reset (or for the cooldown you chose).</li>
        <li>
          Anything you open during the lock, from any device, is closed as soon as it appears and doesn’t count as a
          trade.
        </li>
        <li>You get an alert.</li>
      </OL>

      <H3>More for XM traders</H3>
      <ul className="mb-5 list-disc space-y-2 pl-6 text-[16px] leading-[1.75] text-slate-300">
        <li>
          <A to="/blog/xm-daily-loss-limit">XM daily loss limit: a guide for India, South-East Asia and Latin America</A>
        </li>
        <li>
          <A to="/blog/xm-micro-account-rules">XM Micro account: rehearse your rules with real money before you scale</A>
        </li>
        <li>
          <A to="/metatrader/brokers">Every MT4 and MT5 broker we support</A>
        </li>
        <li>
          <A to="/blog/connect-metatrader-tradeguardx">The full MetaTrader setup, with screenshots</A>
        </li>
      </ul>
    </>
  );
}
