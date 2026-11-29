/* eslint-disable react-refresh/only-export-components --
   An article module exports its toc and faq next to the copy they describe, so
   the FAQ schema can never drift from the visible text. */
import { Link } from 'react-router-dom';
import { H2, H3, P, UL, LI, B, Callout, Table, Figure } from '../../../components/blog/Prose';
import BlogVideo from '../../../components/blog/BlogVideo';
import { lessonFor, videoObjectFor } from '../../tutorials';

/*
 * The founder's MetaTrader setup guide (blog-content/connect-metatrader,
 * 29 Nov 2026), published as written. Rules from the brief: never call a plan
 * "free"; never name the connection partner in the text (its logo is only in
 * screenshot 05); keep the investor-password warning, "can't stop an order
 * from reaching your broker" and the risk line. Screenshots live in the media
 * library (content_assets), 1600 px wide.
 */

const M = 'https://tradeguardx.com/media/2026/11/';
export const IMG = {
  chooseMt: `${M}01-choose-metatrader-cbc81624.jpg`,
  name: `${M}02-name-account-613451f4.jpg`,
  plan: `${M}03-choose-plan-330ad1e2.jpg`,
  server: `${M}04-platform-and-server-f952c1db.jpg`,
  login: `${M}05-secure-login-7dd612fe.jpg`,
  connecting: `${M}06-connecting-36d94e26.jpg`,
  connected: `${M}07-connected-a10d5a14.jpg`,
  rules: `${M}08-rules-d99e3bfd.jpg`,
  manual: `${M}09-manual-kill-switch-6eb339db.jpg`,
  before: `${M}10a-live-test-trade-open-9022320a.jpg`,
  after: `${M}10b-live-test-closed-and-locked-ecfe9b86.jpg`,
  guard: `${M}11-what-the-guard-did-3001c0cd.jpg`,
};

const LESSON = lessonFor('metatrader');
const VIDEO_LD = videoObjectFor('metatrader');
/** Extra schema for this post: the setup video it embeds. */
export const jsonLd = VIDEO_LD ? [VIDEO_LD] : [];

export const toc = [
  { id: 'at-a-glance', label: 'At a glance' },
  { id: 'before-you-start', label: 'Before you start' },
  { id: 'step-by-step', label: 'Connect MetaTrader, step by step' },
  { id: 'every-device', label: 'It works on every device' },
  { id: 'manual-kill-switch', label: 'The manual kill switch' },
  { id: 'live-test', label: 'Live test: MT5 on my phone' },
];

export const faq = [
  {
    q: 'Does TradeGuardX see my MetaTrader password?',
    a: 'No. You enter it on our connection partner’s secure page, and TradeGuardX only gets a connection token back.',
  },
  {
    q: 'I connected with my investor password. What now?',
    a: 'Reconnect with your trading (master) password. The investor password is read-only, so TradeGuardX can’t close trades with it.',
  },
  {
    q: 'Does it work with MT4 and MT5?',
    a: 'Yes, both. TradeGuardX works with MetaTrader 4 and MetaTrader 5, at any broker.',
  },
  {
    q: 'Can I use a demo account?',
    a: 'Yes. Live and demo personal brokerage accounts both work, on MT4 and MT5.',
  },
  {
    q: 'The connection is taking a while. Is something wrong?',
    a: 'Probably not. The first connection can take a few minutes while a MetaTrader terminal starts in the cloud. Keep the page open and it moves on by itself.',
  },
  {
    q: 'Does it work if I trade on my phone?',
    a: 'Yes. The kill switch runs on our server, so it works whether you trade on desktop, web or the MetaTrader app.',
  },
  {
    q: 'Can I cancel a manual lockout early?',
    a: 'No. Once it starts it holds for the time you chose. You can only extend it.',
  },
  {
    q: 'What currency are the limits in?',
    a: 'Your MetaTrader account’s own currency. Limits are set and checked in it, with no conversion.',
  },
];

const RULES = [
  ['Daily Loss Protection', 'Closes your positions and locks the account'],
  ['Max Trades Per Day', 'Closes your positions and locks the account'],
  ['Daily Profit Target', 'Locks the day once you’ve booked your target and are flat'],
  ['Close After N Losses', 'Locks the account after a losing streak (a soft lock first, a hard lock if it continues)'],
  ['Risk Per Trade', 'Closes only the position that risks too much'],
  ['Stop-Loss Protection', 'Alerts you about a position with no stop'],
  ['Max Drawdown Lock', 'Alerts you when the account drops past your threshold'],
];

export default function ConnectMetaTraderTradeGuardX() {
  return (
    <>
      <P>
        TradeGuardX is a kill switch for your MetaTrader account. You set your limits once, while you’re calm. If you
        break them, TradeGuardX closes your positions and locks the account, so one bad decision doesn’t turn into a
        blown account.
      </P>
      <P>
        This guide walks you through the full setup, from creating your account to setting your first rule. At the
        end, there’s a live test: a trade opened on the MT5 phone app, closed by the kill switch within seconds.
      </P>

      {LESSON?.video && (
        <BlogVideo id={LESSON.video.id} seconds={LESSON.video.seconds} lead="Prefer video?" title="Watch the full setup and live test." />
      )}

      <H2 id="at-a-glance">At a glance</H2>
      <Table
        caption="What you need to connect MetaTrader"
        compact
        head={null}
        rows={[
          ['Time needed', 'About 5 minutes, plus a few minutes for the first connection'],
          ['Platforms', 'MetaTrader 4 and MetaTrader 5'],
          ['Accounts', 'Personal brokerage accounts, live or demo, at any broker'],
          ['What you need', 'Account number, trading (master) password, broker server name'],
          ['Your password', 'Entered on a secure page. TradeGuardX never sees it.'],
        ]}
      />

      <H2 id="before-you-start">Before you start</H2>
      <P>Have these three things ready.</P>
      <ol className="mb-5 list-decimal space-y-2.5 pl-6 text-[16px] leading-[1.75] text-slate-300 marker:font-semibold marker:text-accent">
        <li>
          <B>Your account number and trading password.</B> These are the details you use to log in to MetaTrader.
        </li>
        <li>
          <B>Your broker’s server name.</B> It’s shown on the MetaTrader login screen. You can also type your broker’s
          name during setup and pick the server from the list.
        </li>
        <li>
          <B>A personal brokerage account.</B> MT4 or MT5, live or demo, at any broker.
        </li>
      </ol>
      <Callout tone="warn" title="Use your trading (master) password, not the investor password">
        The investor password can only <em>read</em> your account. With it, TradeGuardX could see your trades but could
        never close one, so the kill switch wouldn’t work.
      </Callout>

      <H2 id="step-by-step">Connect MetaTrader, step by step</H2>
      <P>Everything happens inside TradeGuardX. You don’t need to install anything in MetaTrader.</P>

      <H3>Step 1: Create your TradeGuardX account</H3>
      <P>
        Sign up at{' '}
        <Link to="/signup" className="font-semibold text-accent hover:underline">
          tradeguardx.com/signup
        </Link>{' '}
        with your email or Google account.
      </P>

      <H3>Step 2: Add a MetaTrader account and choose a plan</H3>
      <P>
        In setup, choose <B>MetaTrader (MT4/MT5)</B> from the list.
      </P>
      <Figure
        eager
        src={IMG.chooseMt}
        height={899}
        alt="The “Which exchange do you trade on?” screen in TradeGuardX, with MetaTrader (MT4/MT5) next to Delta Exchange, CoinDCX, Shark Exchange and Exness"
      />
      <P>
        Give the account a name you’ll recognise, then click <B>Continue</B>.
      </P>
      <Figure src={IMG.name} height={899} alt="The “Name the account” step, with the display name field and the daily reset time" />
      <P>
        Then pick a plan for this account: monthly, quarterly, yearly, or a one-time 3-day pass that starts when the
        account connects. Each plan covers one MetaTrader account.
      </P>
      <Figure
        src={IMG.plan}
        height={899}
        alt="The plan screen listing the plan options and what’s included: rule-based kill switch, manual kill switch, every device and terminal, and “we never see your password”"
      />

      <H3>Step 3: Pick MT4 or MT5 and your server</H3>
      <P>
        Choose your platform, <B>MT5</B> or <B>MT4</B>. Then start typing your broker’s name in <B>Broker server</B> and
        pick your server from the list. You can also copy it exactly as MetaTrader shows it on the login screen.
      </P>
      <P>
        Click <B>Connect with MetaTrader</B>.
      </P>
      <Figure src={IMG.server} height={899} alt="The “Connect MetaTrader” step, with MT5 selected and the broker server filled in" />
      <Callout tone="tip" title="Can’t find your server?">
        Open MetaTrader’s login screen, or your broker’s account settings. The server name is usually your broker’s
        name followed by “Live”, “Real” or “Demo” and a number.
      </Callout>

      <H3>Step 4: Log in on the secure page</H3>
      <P>
        Our connection partner’s secure page opens inside TradeGuardX. Enter your <B>account number</B> and{' '}
        <B>trading password</B> there, then click <B>Submit</B>.
      </P>
      <Figure
        src={IMG.login}
        height={899}
        alt="The secure “Configure trading account” page that opens inside TradeGuardX, with fields for the trading account login and password"
      />
      <Callout tone="note" title="Your password stays private">
        You’re not sharing your password with TradeGuardX. You log in to your MetaTrader account on our connection
        partner’s secure page, and TradeGuardX only gets a connection token back. We never see or store your password.
      </Callout>
      <P>
        The first connection can take a few minutes, while a MetaTrader terminal starts in the cloud and logs in to your
        broker. Keep the page open. It moves on by itself when it’s done.
      </P>
      <Figure src={IMG.connecting} height={899} alt="The “Connecting to your broker” step with a countdown timer" />

      <H3>Step 5: Set your guardrails</H3>
      <P>When the connection is done, TradeGuardX shows that your account is connected.</P>
      <Figure src={IMG.connected} height={899} alt="The “Set your rules” step, with the message that Meta is connected" />
      <P>
        Open <B>Rules</B> and switch on the protections you want. Limits are in your account’s own currency.
      </P>
      <Figure src={IMG.rules} height={899} alt="The Rules page listing the seven rules, each with an on/off switch" />
      <P>There are seven rules. Each one is labelled with exactly what it does:</P>
      <Table compact caption="The seven rules and what each one does" head={['Rule', 'What happens when you break it']} rows={RULES} />
      <P>That’s it. Your MetaTrader account is now protected.</P>

      <H2 id="every-device">It works on every device</H2>
      <P>
        The kill switch runs on our server, not on your computer. So it doesn’t matter where you trade from: the MT4 or
        MT5 desktop terminal, the web terminal, or the MetaTrader app on your phone. Your laptop can even be off.
      </P>

      <H2 id="manual-kill-switch">The manual kill switch</H2>
      <P>
        Sometimes you know you need to stop before a rule kicks in. Click <B>Kill switch</B>, choose how long you want
        to be locked out, and confirm.
      </P>
      <P>You can also choose what happens to an open trade: lock when it closes, or close everything now.</P>
      <Figure src={IMG.manual} height={899} alt="The Manual kill switch window, with lock durations and the option to close everything now" />
      <Callout tone="warn" title="Once it starts, you can’t cancel it or shorten it">
        That’s the point: the decision you made while calm holds when you’re not.
      </Callout>

      <H2 id="live-test">Live test: MT5 on my phone</H2>
      <P>
        To show how it works, I opened a buy trade on ETH from the <B>MT5 app on my phone</B>. TradeGuardX picked it up
        straight away on my laptop.
      </P>
      <Figure
        src={IMG.before}
        alt="Before: TradeGuardX on a laptop showing the open trade, next to the MT5 app on a phone with the buy position open"
      />
      <P>
        Then I hit <B>Kill switch</B> on TradeGuardX, chose three hours, and confirmed.
      </P>
      <P>
        <B>Within seconds, the position on my phone was closed and the account was locked.</B>
      </P>
      <Figure
        src={IMG.after}
        alt="After the kill switch: TradeGuardX shows a lockout countdown, and the MT5 app on the phone shows no open positions"
      />
      <P>
        Next I tried to trade anyway: a sell, then a buy. <B>Both were closed automatically.</B> Every action shows up
        in <B>What the guard did</B>:
      </P>
      <Figure src={IMG.guard} height={899} alt="The “What the guard did” panel, listing the closed ETHUSDm trades and the account lock" />
      <Callout tone="note" title="Good to know">
        TradeGuardX can’t stop an order from reaching your broker. It closes the position right after, within seconds.
      </Callout>

      <UL>
        <LI>
          Want the short version? The{' '}
          <Link to="/exchanges/metatrader/connect" className="font-semibold text-accent hover:underline">
            MetaTrader connect guide
          </Link>{' '}
          has the same steps on one page, and{' '}
          <Link to="/metatrader" className="font-semibold text-accent hover:underline">
            TradeGuardX for MetaTrader
          </Link>{' '}
          has the plans.
        </LI>
      </UL>
    </>
  );
}
