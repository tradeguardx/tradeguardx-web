/* eslint-disable react-refresh/only-export-components --
   An article module exports its toc and faq next to the copy they describe, so
   the FAQ schema can never drift from the visible text. */
import { Link } from 'react-router-dom';
import { H2, P, UL, LI, B, KeyTakeaways, Figure } from '../../../components/blog/Prose';
import {
  PicksFigure,
  ComparisonFigure,
  WhereItRunsFigure,
  SevenChecksFigure,
  WhichOneFigure,
} from '../../../components/blog/visuals/MtKillSwitchFigures';
import { MT_SCREENS } from '../../mtScreens';

/*
 * The founder's brief (blog-content/best-mt5-kill-switch, 30 Nov 2026), with
 * three changes the owner approved or the code forced:
 *   - Prop firms are out (owner rule since 6 Nov 2026): the brief's fourth
 *     option, the "best for prop firm challenges" pick and its FAQ are gone,
 *     so the title says 3 options. The risk EA stays as the one-time-cost pick.
 *   - "Loosening a rule waits 24 hours" is not how it works any more
 *     (rulesService: no staging in either mode). Rules are fixed from the
 *     day's first trade until the reset, and Rule lock freezes them for
 *     3, 7 or 30 days.
 *   - The brief's chart JPGs are rebuilt as HTML figures; the two screenshots
 *     are the same recording as the MT setup guide, so they reuse its files.
 * Other tools are described by what their type of tool does, from public
 * information, as in the brief. No prices, and never "free".
 */

const LINK = 'font-semibold text-[#00755f] hover:underline';

export const toc = [
  { id: 'picks', label: 'Our 2027 picks' },
  { id: 'compared', label: 'The options, side by side' },
  { id: 'where-it-runs', label: 'Where each one runs' },
  { id: 'cloud-kill-switch', label: '1. Cloud kill switch' },
  { id: 'risk-ea', label: '2. Risk-manager EA' },
  { id: 'app-lock', label: '3. iPhone app lock' },
  { id: 'seven-checks', label: '7 checks before you pick' },
  { id: 'which-one', label: 'Which one is best for you?' },
  { id: 'how-we-compared', label: 'How we compared' },
];

export const faq = [
  {
    q: 'What is the best MT5 kill switch in 2027?',
    a: 'It depends on how you trade. For most traders, a cloud kill switch such as TradeGuardX, because it catches trades from your phone, the web and your PC even with the laptop shut. If you only trade at a desk and want a one-time cost, a risk-manager EA.',
  },
  {
    q: 'What is an MT5 kill switch?',
    a: 'A tool that enforces your daily loss limit or other rules on a MetaTrader 5 account: when a rule is hit, it closes your positions and stops you trading for the rest of the day. MT5 has no built-in one.',
  },
  {
    q: 'Can an MT5 kill switch catch trades I place on my phone?',
    a: 'A cloud kill switch can, because it watches the account from a server. A risk EA can only close them if its PC or VPS is online, and a phone app lock blocks the app rather than closing trades.',
  },
  {
    q: 'Does a cloud kill switch work at any broker?',
    a: 'TradeGuardX works with MetaTrader 5 and MetaTrader 4 at any broker, on personal accounts, live or demo. You connect with your account login, so nothing is installed in MetaTrader.',
  },
  {
    q: 'Why does a cloud kill switch need my trading password?',
    a: 'Because the read-only investor password can’t close a trade. With TradeGuardX you enter it on our connection partner’s secure page; TradeGuardX only gets a token and never sees the password.',
  },
  {
    q: 'Can I turn off a risk EA in the middle of a bad day?',
    a: 'Yes: switching off Algo Trading or removing the EA disables it in seconds. That’s its main weakness against revenge trading.',
  },
  {
    q: 'Does MetaTrader 5 have a built-in daily loss limit?',
    a: 'No. Stop-loss and take-profit work per trade. An account-wide daily limit has to come from your broker, an EA or an external tool.',
  },
];

export default function BestMt5KillSwitch() {
  return (
    <>
      <P>
        Looking for the best MT5 kill switch for 2027? MetaTrader 5 gives you a stop-loss for each trade, but nothing
        that stops <em>you</em> after a bad morning: no built-in daily loss limit, no “lock me out until tomorrow”
        button. So traders add one, and there are three kinds to choose from.
      </P>
      <P>
        There’s no single best one. The right MT5 kill switch depends on where you trade (phone or PC) and how you tend
        to lose money. Below are our picks for each case, a side-by-side comparison, and seven checks to run on any
        tool before you trust it with your account.
      </P>

      <KeyTakeaways
        items={[
          'Best for most traders: a cloud kill switch (like TradeGuardX). It watches the account from a server, so it catches trades from your phone, the web or your PC, even with the laptop shut, and it’s hard to switch off mid-tilt.',
          'Best one-time cost: a risk-manager EA from the MQL5 Market, if you trade at a desk and your PC or VPS is always on.',
          'Best if you won’t share your trading password: an iPhone Screen Time app lock. It locks the MT5 app, but not the laptop or the web.',
        ]}
      />

      <H2 id="picks">Our 2027 picks</H2>
      <PicksFigure />
      <P>
        We make TradeGuardX, one of the tools below. We’ve tried to write the guide we’d want to read if we didn’t,
        including where ours is the wrong pick.
      </P>

      <H2 id="compared">The best MT5 kill switch options, compared side by side</H2>
      <ComparisonFigure />

      <H2 id="where-it-runs">Where each one runs, and why it matters</H2>
      <WhereItRunsFigure />
      <P>
        A kill switch is only as strong as the place it lives. The further it sits from your trigger finger, the harder
        it is to argue with on a bad day.
      </P>

      <H2 id="cloud-kill-switch">1. Cloud kill switch: best for most traders</H2>
      <P>
        <B>Our pick: TradeGuardX.</B> A MetaTrader terminal runs in the cloud, logged in to your account, and watches
        every fill: from the MT5 phone app, the web terminal, your PC or a bot. When a rule is hit (daily loss limit,
        max trades per day, a losing streak), it closes your positions, cancels pending orders and locks the account.
        Your rules are fixed from your first trade of the day until your reset, and Rule lock can freeze them for 3, 7
        or 30 days. It works the same way on MT4.
      </P>
      <P>
        <B>Why it’s our pick:</B> most blown days don’t happen at the desk. They happen on the phone, ten minutes after a
        loss. A cloud kill switch is the only type here that can close those trades and keep closing new ones while your
        laptop is shut.
      </P>
      <P>
        <B>Trade-offs:</B>
      </P>
      <UL>
        <LI>
          It needs your <B>trading (master) password</B>, because a read-only investor password can’t close a trade.
          With TradeGuardX you enter it on our connection partner’s secure page; TradeGuardX itself only gets a token
          and never sees the password.
        </LI>
        <LI>
          It’s a <B>paid plan for each MT5 account</B>.
        </LI>
        <LI>It can’t stop an order reaching the broker. It closes the position right after.</LI>
      </UL>
      <P>
        Here’s a real test: a trade opened on the MT5 phone app, closed within seconds when the kill switch fired on the
        laptop.
      </P>
      <Figure
        src={MT_SCREENS.after.src}
        height={MT_SCREENS.after.h}
        alt="TradeGuardX on a laptop showing a lockout countdown after the kill switch fired, next to the MT5 phone app with no open positions"
      />
      <P>
        And a trade opened <em>during</em> the lock is closed straight away, and doesn’t even count as a trade:
      </P>
      <Figure
        src={MT_SCREENS.guard.src}
        height={MT_SCREENS.guard.h}
        alt="TradeGuardX What the guard did panel listing trades that were closed automatically during a lockout"
      />

      <H2 id="risk-ea">2. Risk-manager EA: best one-time cost</H2>
      <P>
        An Expert Advisor on one chart of your own MT5 watches the whole account and closes everything at your daily
        limit. The MQL5 Market has many of these “equity protector” and “daily loss guard” tools, usually sold as a
        one-time purchase.
      </P>
      <P>
        <B>Why it’s a pick:</B> it runs inside your own terminal, so there’s nothing to connect and no password to share,
        and you pay once. Many add on-chart extras like break-even and trailing stops.
      </P>
      <P>
        <B>Trade-offs:</B>
      </P>
      <UL>
        <LI>
          It only works while <B>that terminal is running</B>: your PC on, or a VPS (often a monthly cost of its own).
        </LI>
        <LI>
          It can close a phone trade only if the PC or VPS is online, and it can’t stop you opening new ones on the
          phone.
        </LI>
        <LI>
          It’s <B>easy to switch off</B>: turn off Algo Trading or remove the EA, and it’s gone. On a tilted afternoon,
          that’s one click.
        </LI>
        <LI>
          Check that it also deletes <B>pending orders</B>, or one can fill after the close-all.
        </LI>
      </UL>

      <H2 id="app-lock">3. iPhone Screen Time app lock: best if you won’t share a password</H2>
      <P>
        Some newer iPhone apps connect to MT5 read-only, count your trades or losses, and use iOS Screen Time to lock the
        MT5 app when you hit your limit.
      </P>
      <P>
        <B>Why it’s a pick:</B> it needs only read-only access, so your trading password stays with you.
      </P>
      <P>
        <B>Trade-offs:</B>
      </P>
      <UL>
        <LI>
          It locks the <B>app on that phone</B>. The MT5 desktop terminal, the web terminal or another phone stay open.
        </LI>
        <LI>
          It <B>can’t close a trade</B>, because a read-only connection can’t trade.
        </LI>
        <LI>Screen Time is harder to skip than a reminder, but how hard depends on the app and on who holds the passcode.</LI>
      </UL>

      <H2 id="seven-checks">7 checks before you pick any MT5 kill switch</H2>
      <SevenChecksFigure />
      <P>Whatever you choose, ask these seven questions about it:</P>
      <ol className="mb-5 list-decimal space-y-2.5 pl-6 text-[16px] leading-[1.75] text-slate-300 marker:font-semibold marker:text-[#00755f]">
        <li>
          <B>Does it see trades from every device?</B> The phone app, the web terminal and your PC. If it only sees one,
          that’s where you’ll stop trading and the others are where you’ll lose.
        </li>
        <li>
          <B>Does it keep running with your laptop shut?</B> If it needs your PC on, a VPS is part of the price.
        </li>
        <li>
          <B>Does it close positions and cancel pending orders?</B> An alert is not a kill switch.
        </li>
        <li>
          <B>Does it lock new trades until a reset time you chose?</B> Closing once isn’t enough if you can reopen a
          minute later.
        </li>
        <li>
          <B>How hard is it to switch off on a bad day?</B> Harder is better. The moment you most want to turn it off is
          the moment it matters.
        </li>
        <li>
          <B>What does it need from your account, and who sees your password?</B> Read-only can’t close trades; full
          access should go through a secure login, not a form that stores your password.
        </li>
        <li>
          <B>Does it show you what it did?</B> A record of every close and every lock lets you check it worked, and see
          your own pattern afterwards.
        </li>
      </ol>

      <H2 id="which-one">Which MT5 kill switch is best for you?</H2>
      <WhichOneFigure />
      <UL>
        <LI>
          <B>The damage happens on your phone, after a loss:</B> a cloud kill switch. This is the case TradeGuardX is
          built for.{' '}
          <Link to="/blog/connect-metatrader-tradeguardx" className={LINK}>
            Here’s how to connect MT5 in a few minutes
          </Link>
          .
        </LI>
        <LI>
          <B>iPhone only, and you won’t share your trading password:</B> a Screen Time app lock.
        </LI>
        <LI>
          <B>You trade at a desk and want a one-time cost and on-chart tools:</B> a risk EA.
        </LI>
        <LI>
          <B>You’ve never broken your own loss rule:</B> you probably don’t need any of these. A stop-loss on every
          trade and a written daily limit may be enough.
        </LI>
      </UL>

      <H2 id="how-we-compared">How we compared</H2>
      <P>
        We compared how each <B>type</B> of tool is built to work, not star ratings, because products within a type
        vary and change. The picks are for the way each type works, checked against the seven questions above. Check
        the specific tool you choose: whether it runs while your PC is off, whether it closes pending orders, and what
        it needs from your account.
      </P>
      <P>
        The screenshots are from a real TradeGuardX test on a live MT5 account. We’ll update this guide as tools change;
        if something here is out of date, tell us at{' '}
        <a href="mailto:support@tradeguardx.com" className={LINK}>
          support@tradeguardx.com
        </a>
        .
      </P>

      <P>
        <B>More on MT5 and kill switches:</B>
      </P>
      <UL>
        <LI>
          <Link to="/blog/connect-metatrader-tradeguardx" className={LINK}>
            How to connect MetaTrader 4 or 5 to TradeGuardX
          </Link>
        </LI>
        <LI>
          <Link to="/metatrader-kill-switch" className={LINK}>
            MetaTrader kill switch: how it works
          </Link>
        </LI>
        <LI>
          <Link to="/help/kill-switch" className={LINK}>
            How the kill switch works
          </Link>
        </LI>
      </UL>
    </>
  );
}
