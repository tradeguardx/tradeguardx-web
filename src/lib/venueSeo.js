import { DELTA_EGRESS_IP } from '../api/config';
import { SITE } from './publicRoutes';

/**
 * The venue pages: /exchanges, /exchanges/<venue>, /exchanges/<venue>/<guide>.
 *
 * WHY THIS EXISTS. The help centre picked its venue with React state
 * (`useState(DOC_BROKERS[0].id)`), not a route param. So /help/getting-started
 * served Delta's article to every crawler, CoinDCX's version had no URL at all,
 * and Shark — live and connectable — was not in the toggle, so it was
 * unreachable even by clicking. Three venues, one crawlable venue page. Routing
 * on state is invisible to search, and a venue nobody can link to is a venue
 * nobody finds.
 *
 * THE HUB IS THE KILL-SWITCH PAGE. There is deliberately no
 * /exchanges/delta/kill-switch: it would target the same query as its own
 * parent, and the parent would lose, because an internal link graph pointing at
 * two pages for one intent splits the signal rather than doubling it. For the
 * same reason the slug does not repeat the venue (/exchanges/delta, never
 * /exchanges/delta-kill-switch) and nesting stops at two levels.
 *
 * WHAT MAY NOT BE INVENTED HERE. Every factual claim below is carried from
 * somewhere else in this repo — exchangeDocs.js, venues.js, or the engine's own
 * rule files — and nowhere does this file state a latency figure, a rule, or a
 * permission that is not already established there. A page that oversells what
 * the guard does costs a refund and a chargeback, so where per-venue behaviour
 * is genuinely unknown it is left as a TODO rather than written as support.
 */

/**
 * The rules the risk engine actually implements, one per row.
 *
 * Verified against tradeguardx-risk-engine/src/rules/: closeAfterLosses,
 * dailyLoss, dailyTarget, maxTotalLoss, maxTradesDay, riskPerTrade,
 * stopLossAlert. Seven files, seven rows.
 *
 * `fires` is the honest column and the reason the table is here rather than a
 * list of seven flattering names. Three of these seven never close anything,
 * and a trader who believes Max Drawdown is a floor has bought a floor that
 * does not exist.
 *
 * SUPPORT IS NOT PER-VENUE. There is no exchange or venue conditional anywhere
 * in the engine's rule files — the rules read positions, orders and equity
 * through the adapter and behave identically wherever the key points. So this
 * one table is correct for all three live venues, and the genuine per-venue
 * differences (what is readable at all, what settles in which currency) are
 * stated on each venue instead.
 *
 * TODO: rule_templates also carries `hedging`, `minimum-hold` and `stacking`.
 * They have no implementation in the risk engine — they were enforced by the
 * frozen browser extension. They are NOT listed as supported on any venue until
 * an engine rule exists, because listing them would be a claim we cannot keep.
 */
export const ENFORCED_RULES = [
  {
    name: 'Daily Loss Protection',
    does: 'Cancels every open order, market-closes every position, and locks the account until your next daily reset.',
    fires: 'full',
    detail: 'Measures trading result, so a deposit does not move it.',
  },
  {
    name: 'Max Trades Per Day',
    does: 'Locks the account for the rest of the day once you hit your trade count.',
    fires: 'full',
    detail: 'Trades blocked by a lock are free — they do not count toward the limit.',
  },
  {
    name: 'Daily Profit Target',
    does: 'Locks the day once you have BOOKED your target and are flat, so the win survives the afternoon.',
    fires: 'full',
    detail: 'It never force-closes an open winner.',
  },
  {
    name: 'Close After N Losses',
    does: 'Pauses trading after a losing streak. Two tiers, each firing once per streak: a soft lock at your chosen count (3 losses → 3h by default) and a hard lock if it continues (5 → 12h).',
    fires: 'full',
    detail: 'A win resets the streak before either tier.',
  },
  {
    name: 'Risk Per Trade',
    does: 'Closes the single position whose stop-loss implies more risk than your limit, and leaves the rest of the account alone.',
    fires: 'one position',
    detail: 'It does not cancel your other orders and does not lock the account.',
  },
  {
    name: 'Stop-Loss Protection',
    does: 'Tells you a position is sitting open with no stop attached.',
    fires: 'alert only',
    detail: 'It never closes it. Force-closing you for not having set a stop yet would be worse than the problem.',
  },
  {
    name: 'Max Drawdown Lock',
    does: 'Notifies when the account is down past your threshold from its starting balance.',
    fires: 'alert only',
    detail: 'Alert only today, despite the name — it does not close or lock. Do not rely on it as a floor.',
  },
];

/** Shared closing section: the same engine sits behind every venue. */
const sharedBreachSection = (venue) => ({
  h: `What happens when you breach your limit on ${venue}`,
  p: [
    'Three steps, in this order, every time. Your open orders are cancelled. Every open position is market-closed — then verified, and retried if the exchange says otherwise, because assuming an instruction landed is how a guard quietly fails. Then the account is locked for a cooldown.',
    'The lock is written to the database before any closing starts, so a crash mid-close cannot leave you unlocked. It survives an engine restart and is lifted by the clock alone, never by an error. Anything you open during that window is closed on sight and does not count as a trade.',
    `We cannot stop an order from reaching ${venue}. No exchange hands a third party that switch, and anyone who says otherwise is selling something. What we do is close the position immediately after it opens and then confirm you are flat.`,
  ],
});

const sharedWithdrawSection = (venue, sentence) => ({
  h: 'Can TradeGuardX withdraw my funds?',
  p: [
    'No, and you should refuse any risk tool that asks. Your funds never leave your own exchange wallet — we never hold them.',
    sentence,
    `The key is also pinned to a single IP address (${DELTA_EGRESS_IP}), so it only works from our engine and nowhere else. Your secret is encrypted with KMS before storage and is never shown again, not even to you.`,
  ],
});

/**
 * Venue pages, in the order they appear on /exchanges.
 *
 * `title` is used verbatim (rawTitle in useSEO) rather than having
 * " — TradeGuardX" appended, because the suffix pushes every one of these past
 * the ~60 characters Google renders. Where "<Venue> Kill Switch — Auto-Close
 * Positions | TradeGuardX" fits, it is used as-is; where the venue's full name
 * makes it overflow, the middle clause is shortened rather than the venue name,
 * because the venue name is the part carrying the query. venueSeo.test.js
 * enforces the 60-char ceiling and that no two pages share a title or an H1.
 */
const VENUE_PAGES = {
  // ── Exness: forex and CFDs on the Exness platform (not MT4/MT5). Live since
  // 25 Oct 2026; the first venue outside crypto, and the first with a market
  // that closes, which is why it has its own market-hours section.
  exness: {
    slug: 'exness',
    name: 'Exness',
    longName: 'Exness',
    status: 'live',
    beta: false,
    title: 'Exness Daily Loss Limit & Kill Switch — TradeGuardX',
    description:
      'Set a daily loss limit on your Exness account and have it enforced: TradeGuardX cancels orders, closes positions and locks the account from our servers.',
    h1: 'Daily loss limit and kill switch for Exness',
    lede:
      'Exness gives you stop-losses for each trade, but nothing that stops the trading day. Connect an Exness API key, set your daily loss limit once, and our engine enforces it: orders cancelled, positions closed, account locked until your next daily reset.',
    sections: [
      sharedBreachSection('Exness'),
      {
        h: 'Which Exness accounts work: Exness platform, not MT4 or MT5',
        p: [
          'TradeGuardX works with accounts on the Exness platform itself, the Exness Terminal and web terminal. Exness only issues API keys for those accounts; on the key form, MT4 and MT5 accounts show greyed out, and a key cannot be made for them.',
          'So an Exness API key cannot see MT4 or MT5 trades. If that is where you trade, connect the account as MetaTrader instead: it works with MT4 and MT5 accounts at any broker, Exness included, and has its own page.',
          'Exness is also still opening its API country by country, and it asks for a fully verified account. If you do not see API management in your Personal Area, it is not available to you yet, and there is no workaround on our side.',
        ],
      },
      {
        h: 'What is different about Exness',
        p: [
          'Exness has no single "close everything" call, so the kill switch works through your account one position and one pending order at a time, and confirms each close before it moves on. A rule firing on a busy account takes a few extra seconds; it does not skip anything.',
          'Forex and CFD markets close. If a rule fires while an instrument\'s market is shut, that close is held and retried the moment the market reopens, and the account stays locked in the meantime. Crypto venues never close, so this is the one place it matters.',
          'Indices are the exception. Exness refuses to close an index position (US Tech, S&P 500, Dow, DAX and the rest) through its API, so a lock or kill switch cannot stop an index trade. We still see the trade and count it toward your limits, and if one opens while you are locked we alert you to close it yourself. Forex, metals and crypto close normally.',
          'Your limits are in your Exness account\'s own currency, the figure your Exness statement shows. The daily reset happens early in the morning in your own timezone, so a session never straddles two days.',
        ],
      },
      {
        h: 'Which Exness rules can TradeGuardX enforce?',
        rulesTable: true,
        p: [
          'All seven, with the same behaviour as on every other venue. It is one engine behind all of them, so a daily loss limit means the same thing on Exness as it does on a crypto exchange.',
        ],
      },
      {
        h: 'How do I connect my Exness account?',
        p: [
          'One key on Exness, one paste into TradeGuardX. On Exness you open API management, tick Trading with Full access, set the expiry to Never and add our IP. Then you paste the API Key, the Secret Key and the account number. About five minutes, on a phone or a computer.',
        ],
        guideLink: 'api-key',
      },
      sharedWithdrawSection(
        'Exness',
        'We only ask for Trading with Full access, which lets us close a position and cancel an order and nothing else. Exness\'s key form also lists Partnership and Transfers; both stay switched off, and a Trading key cannot withdraw or move money.',
      ),
    ],
    faq: [
      {
        q: 'Does Exness have a daily loss limit?',
        a: 'Not an account-wide one. Exness gives you stop-loss and take-profit on each position, and those protect one trade at a time. Nothing stops you opening the next trade after a bad run. TradeGuardX adds that: a daily loss limit across the whole account that closes positions and locks trading when it is hit.',
      },
      {
        q: 'Does TradeGuardX work with Exness MT4 or MT5?',
        a: 'Yes, through our MetaTrader connection rather than an Exness API key. Exness only issues API keys for Exness-platform accounts, so an MT4 or MT5 account is connected as MetaTrader instead: you log in once on our connection partner\'s secure page, and it has its own plan for each MetaTrader account.',
      },
      {
        q: 'Can TradeGuardX close Exness index trades like US Tech or S&P 500?',
        a: 'No. Exness refuses to close index positions through its API, so a lock or kill switch cannot stop an index trade. We still see it and count it toward your limits, and if one opens while you are locked we alert you to close it yourself. Forex, metals and crypto close normally.',
      },
      {
        q: 'Why can\'t I find API management in my Exness Personal Area?',
        a: 'Exness has not opened its API in every country yet, and it asks for a fully verified account first. If API management is missing from the side menu, it is not available on your account today. That is Exness\'s rollout, not a setting we can change.',
      },
      {
        q: 'What happens if my loss limit is hit when the forex market is closed?',
        a: 'The account locks straight away, and any close the market refuses is held and retried as soon as that market reopens. Positions in instruments that are still open are closed immediately. Nothing waits on you to come back.',
      },
      {
        q: 'Which permission does the Exness API key need?',
        a: `Trading, set to Full access. Read-only can never close a position, so the kill switch would do nothing; we check for it and refuse a read-only key when you connect. Set Expiry to Never, because a key that expires switches your protection off, and add our IP (${DELTA_EGRESS_IP}) to Allowed IPs, because Exness refuses calls from any other address.`,
      },
      {
        q: 'Does the kill switch still work if I trade from the Exness app?',
        a: 'Yes. We hold a live connection to the account itself from our servers, so it makes no difference whether a trade came from the Exness app, the web terminal or anywhere else. If it reaches your account, we see it and act if it breaks a rule.',
      },
      {
        q: 'Can I lock my own Exness account before a bad session starts?',
        a: 'Yes. Pick three, six or twelve hours and confirm, and the account is locked for that long. There is no cancel button. Anything you open during the lock is closed as soon as it appears.',
      },
    ],
  },


  // ── MetaTrader 4 and 5, at any broker, through MetaApi (owner, 28 Nov 2026).
  // Global only: never linked from an India page. One plan per MT account.
  // Facts here are the verified ones (MT_SPEC.md and the 28 Nov demo test).
  metatrader: {
    slug: 'metatrader',
    name: 'MetaTrader',
    longName: 'MetaTrader 4 & 5',
    status: 'live',
    beta: false,
    /* The venue page of the three MetaTrader pages (SEO review, 28 Nov 2026):
       which rules apply, which brokers, how to connect. /metatrader owns the
       product search, /metatrader-kill-switch the "what is" one. */
    title: 'MetaTrader 4 & 5: Rules, Brokers & Setup — TradeGuardX',
    description:
      'Which rules MetaTrader 4 and 5 enforce, which brokers work and how to connect: pick your server and log in securely. No Expert Advisor, nothing to install.',
    /* The /exchanges card. `description` above is this page's search snippet. */
    card:
      'Set a daily loss limit on MT4 or MT5 at any broker and have it enforced. TradeGuardX closes your positions and locks the account from our servers. No Expert Advisor, nothing to install.',
    h1: 'MetaTrader 4 and 5: rules, brokers and setup',
    lede:
      'MetaTrader gives you a stop-loss for each trade, but nothing that ends the trading day. Connect your MT4 or MT5 account once, set your daily loss limit, and our engine enforces it at your broker: positions closed, account locked until your next daily reset, whether you trade from the desktop terminal, your phone or the web.',
    sections: [
      {
        h: 'What happens when you breach your limit on MetaTrader',
        p: [
          'Every open position on the account is closed, then checked, and retried if the broker says otherwise, because assuming an instruction landed is how a guard quietly fails. Then the account is locked for a cooldown.',
          'The lock is written to the database before any closing starts, so a crash mid-close cannot leave you unlocked, and it is lifted by the clock alone. Anything you open during the lock, from any terminal, is closed as soon as it appears and does not count as a trade.',
          'We cannot stop an order from reaching your broker. No broker hands an outside tool a switch that turns trading off on your account, and anyone who says otherwise is selling something. What we do is close the position immediately after it opens and then confirm you are flat.',
        ],
      },
      {
        h: 'Which MetaTrader accounts work',
        p: [
          'MT4 and MT5, at any broker that runs MetaTrader: your personal brokerage account, live or demo. You choose your broker\'s server from a list as you type, so there is nothing to look up.',
          'You connect with the trading password, sometimes called the master password. The investor password can only read, so a kill switch on it could never close anything; we detect it and refuse it.',
          'Each MetaTrader account has its own plan, separate from any crypto plan, because each one runs its own secure terminal in the cloud.',
        ],
      },
      {
        h: 'What is different about MetaTrader',
        p: [
          'The connection runs a MetaTrader terminal for you in the cloud, logged in to your account, and we watch that. It sees the account at the broker, not one app, so a trade placed from the desktop terminal, the phone app or the web terminal is seen the same way.',
          'The first connection can take a few minutes while that terminal starts and logs in to your broker. After that it stays connected; reconnecting later is quicker.',
          'Forex and CFD markets close. If a rule fires while an instrument\'s market is shut, that close is held and retried the moment the market reopens, and the account stays locked in the meantime.',
          'Your limits are set and checked in your account\'s own currency.',
        ],
      },
      {
        h: 'Which MetaTrader rules can TradeGuardX enforce?',
        rulesTable: true,
        p: [
          'All seven, with the same behaviour as on every other venue. It is one engine behind all of them, so a daily loss limit means the same thing on MT5 as it does anywhere else.',
        ],
      },
      {
        h: 'How do I connect my MetaTrader account?',
        p: [
          'Choose a plan, pick MT4 or MT5 and your broker\'s server, then enter your account number and trading password on our connection partner\'s secure page, shown right inside TradeGuardX. We never see the password. A few minutes later the account is connected and your rules are live.',
        ],
        guideLink: 'connect',
      },
      {
        h: 'Can TradeGuardX withdraw my funds?',
        p: [
          'No. Your money stays with your broker, and we never hold it.',
          'A MetaTrader trading password can open and close trades, and nothing else: withdrawals and transfers happen in your broker\'s own client area, behind a different login we never ask for.',
          'You type the password on our connection partner\'s secure page, not ours, so it never passes through TradeGuardX. And you can always cut the connection by changing your trading password in MetaTrader.',
        ],
      },
    ],
    faq: [
      {
        q: 'Does MetaTrader have a daily loss limit?',
        a: 'Not one that stops the day. MT4 and MT5 give you a stop-loss and take-profit on each position, and those protect one trade at a time. Nothing stops you opening the next trade after a bad run. TradeGuardX adds that: a daily loss limit across the whole account that closes positions and locks trading when it is hit.',
      },
      {
        q: 'Which brokers does it work with?',
        a: 'Any broker that offers MetaTrader 4 or MetaTrader 5, for a personal brokerage account. You pick your broker\'s server from a list when you connect.',
      },
      {
        q: 'Do I need to install an Expert Advisor or keep MetaTrader open?',
        a: 'No. Nothing is installed on your computer and your terminal can be closed. The connection runs its own MetaTrader terminal in the cloud, logged in to your account, and our engine watches that.',
      },
      {
        q: 'Does the kill switch work if I trade from the MT5 phone app?',
        a: 'Yes. We watch the account at your broker, not a single app, so a trade from the phone app, the desktop terminal or the web terminal is seen the same way and closed if it breaks a rule or opens during a lock.',
      },
      {
        q: 'Why do you need my trading password and not the investor password?',
        a: 'The investor password is read-only. With it we could see your trades but never close one, so the kill switch would do nothing. We detect an investor login and refuse it rather than let you think you are protected.',
      },
      {
        q: 'How much does it cost?',
        a: 'Each MetaTrader account has its own plan: from $29 a month plus tax, or less on a quarterly or yearly plan, and the price and currency at checkout depend on your country. There is also a one-time pass for 3 days ($5 in US dollars), which starts when your account connects.',
      },
      {
        q: 'Can I lock my own MetaTrader account before a bad session starts?',
        a: 'Yes. Pick three, six or twelve hours and confirm, and the account is locked for that long. There is no cancel button. Anything you open during the lock is closed as soon as it appears.',
      },
    ],
  },

  // ── BloFin: USDT-margined perpetual futures, for traders outside India.
  // Live for global users from the BloFin go-live (Nov 2026). Not linked from
  // any India page: BloFin is on FIU-IND's non-compliance list.
  blofin: {
    slug: 'blofin',
    name: 'BloFin',
    longName: 'BloFin',
    status: 'live',
    beta: false,
    title: 'BloFin Daily Loss Limit & Kill Switch — TradeGuardX',
    description:
      'Set a daily loss limit on your BloFin futures account and have it enforced: TradeGuardX cancels orders, closes positions and locks the account from our servers.',
    h1: 'Daily loss limit and kill switch for BloFin',
    lede:
      'BloFin gives you a stop-loss on each position, but nothing that ends the trading day. Connect a BloFin API key, set your daily loss limit once, and our engine enforces it: orders cancelled, positions closed, account locked until your next daily reset.',
    sections: [
      sharedBreachSection('BloFin'),
      {
        h: 'What is different about BloFin',
        p: [
          'We cover BloFin\'s USDT-margined perpetual futures. Your limits are in USDT, the figure BloFin shows you, and the daily reset happens early in the morning in your own timezone.',
          'BloFin has no single "cancel everything" or "close everything" call. So the kill switch cancels your open orders, including take-profit, stop-loss and trigger orders, in batches, then closes each position on its own and confirms it. It works in one-way and hedge mode alike.',
          'A BloFin key has three parts: the API key, the Secret Key and a passphrase you choose when you make it. You paste all three into TradeGuardX. If you lose the passphrase, make a new key; BloFin cannot show it again.',
          'BloFin expires a key that has no IP address after 90 days. Add our IP when you make the key, and it keeps working until you delete it.',
        ],
      },
      {
        h: 'Which BloFin rules can TradeGuardX enforce?',
        rulesTable: true,
        p: [
          'All seven, with the same behaviour as on every other venue. It is one engine behind all of them, so a daily loss limit means the same thing on BloFin as it does anywhere else.',
        ],
      },
      {
        h: 'How do I connect my BloFin account?',
        p: [
          'One key on BloFin, one paste into TradeGuardX. On BloFin you open API from the profile menu, create a key with Read and Trade, set a passphrase and add our IP. Then you paste the API Key, the Secret Key and the passphrase. About five minutes.',
        ],
        guideLink: 'api-key',
      },
      sharedWithdrawSection(
        'BloFin',
        'We only ask for Read and Trade, which let us see the account, cancel an order and close a position. BloFin\'s key form also offers Withdraw and Transfer; both stay off, so the key cannot move money.',
      ),
    ],
    faq: [
      {
        q: 'Does BloFin have a daily loss limit?',
        a: 'Not an account-wide one. BloFin gives you stop-loss and take-profit on each position, and those protect one trade at a time. Nothing stops you opening the next trade after a bad run. TradeGuardX adds that: a daily loss limit across the whole account that closes positions and locks trading when it is hit.',
      },
      {
        q: 'Which permissions does the BloFin API key need?',
        a: `Read and Trade, on an "API Transaction" key. Leave Withdraw and Transfer off. A Read-only key can never close a position, so the kill switch would do nothing; we check for it and refuse it when you connect. Add our IP (${DELTA_EGRESS_IP}) to the key, because BloFin expires keys with no IP after 90 days.`,
      },
      {
        q: 'Why does TradeGuardX ask for my BloFin passphrase?',
        a: 'BloFin signs every API request with three things: the key, the secret and the passphrase you chose. Without the passphrase the key cannot be used at all. It is encrypted with the secret before storage and never shown again.',
      },
      {
        q: 'Can I connect a BloFin demo trading key?',
        a: 'No. Demo trading keys only work on BloFin\'s demo servers, and we watch real accounts. Make the key on your real BloFin account.',
      },
      {
        q: 'Is the BloFin kill switch for traders in India?',
        a: 'No. We list BloFin for traders outside India. If you trade crypto futures from India, connect Delta Exchange, CoinDCX or Shark Exchange instead; all three are live.',
      },
      {
        q: 'Does the kill switch still work if I trade from the BloFin app?',
        a: 'Yes. We hold a live connection to the account itself from our servers, so it makes no difference whether a trade came from the BloFin app, the website or a bot. If it reaches your account, we see it and act if it breaks a rule.',
      },
    ],
  },

  // ── Bybit: USDT and USDC perpetuals (no inverse), for traders outside India.
  // Not linked from any India page; Delta, CoinDCX and Shark serve India.
  bybit: {
    slug: 'bybit',
    name: 'Bybit',
    longName: 'Bybit',
    status: 'live',
    beta: false,
    title: 'Bybit Daily Loss Limit & Kill Switch — TradeGuardX',
    description:
      'Set a daily loss limit on your Bybit futures account and have it enforced: TradeGuardX cancels orders, closes positions and locks the account from our servers.',
    h1: 'Daily loss limit and kill switch for Bybit',
    lede:
      'Bybit gives you a stop-loss on each position, but nothing that ends the trading day. Connect a Bybit API key, set your daily loss limit once, and our engine enforces it: orders cancelled, positions closed, account locked until your next daily reset.',
    sections: [
      sharedBreachSection('Bybit'),
      {
        h: 'What is different about Bybit',
        p: [
          'We cover Bybit\'s USDT and USDC perpetuals. Inverse contracts, spot and options are not covered. Limits are in USDT, and the daily reset happens early in the morning in your own timezone.',
          'The kill switch cancels your open orders, including take-profit, stop-loss and conditional orders, then closes each position at market and confirms it.',
          'Bybit deletes an API key that has no IP address after 90 days. So we only accept a key with our IP on it: a key that quietly expires would switch your protection off without warning.',
        ],
      },
      {
        h: 'Which Bybit rules can TradeGuardX enforce?',
        rulesTable: true,
        p: [
          'All seven, with the same behaviour as on every other venue. It is one engine behind all of them, so a daily loss limit means the same thing on Bybit as it does anywhere else.',
        ],
      },
      {
        h: 'How do I connect my Bybit account?',
        p: [
          'One key on Bybit, one paste into TradeGuardX. On the Bybit website you open API from the profile menu, create a Read-Write key with Contract Orders and Positions, and add our IP. Then you paste the API Key and the Secret Key. About five minutes.',
        ],
        guideLink: 'api-key',
      },
      sharedWithdrawSection(
        'Bybit',
        'We ask for Read-Write with Contract Orders and Positions, which let us see the account, cancel an order and close a position. Bybit\'s form also offers Withdrawal; it stays off, and we refuse a key that has it.',
      ),
    ],
    faq: [
      {
        q: 'Does Bybit have a daily loss limit?',
        a: 'Not an account-wide one that locks you out. Bybit gives you stop-loss and take-profit on each position, and those protect one trade at a time. Nothing stops you opening the next trade after a bad run. TradeGuardX adds that: a daily loss limit across the whole account that closes positions and locks trading when it is hit.',
      },
      {
        q: 'Which permissions does the Bybit API key need?',
        a: `Read-Write, with Contract → Orders and Positions ticked (the section is called Unified Trading on a Unified Trading Account). Leave Withdrawal off. Add our IP (${DELTA_EGRESS_IP}) under IP restriction. We check all three when you connect and refuse a key that is Read-Only, has no IP or can withdraw.`,
      },
      {
        q: 'Why does TradeGuardX insist on an IP restriction?',
        a: 'Bybit deletes keys with no IP after 90 days. If that happened to the key we hold, your daily loss limit would stop working on that day with no warning. With our IP on it, the key works until you delete it, and only from our servers.',
      },
      {
        q: 'Can I connect a Bybit Testnet or demo trading key?',
        a: 'No. We watch real accounts, and Testnet and demo keys only work on Bybit\'s test servers. Make the key on your real Bybit account.',
      },
      {
        q: 'Is the Bybit kill switch for traders in India?',
        a: 'No. We list Bybit for traders outside India. If you trade crypto futures from India, connect Delta Exchange, CoinDCX or Shark Exchange instead; all three are live.',
      },
      {
        q: 'Does the kill switch still work if I trade from the Bybit app?',
        a: 'Yes. We hold a live connection to the account itself from our servers, so it makes no difference whether a trade came from the Bybit app, the website or a bot. If it reaches your account, we see it and act if it breaks a rule.',
      },
    ],
  },

  // ── Shark: live and connectable, and until now with no documentation at all.
  shark: {
    slug: 'shark',
    name: 'Shark',
    longName: 'Shark Exchange',
    status: 'live',
    beta: false,
    title: 'Shark Exchange Daily Loss Limit & Kill Switch — TradeGuardX',
    description:
      'Set a daily loss limit on Shark Exchange, in rupees, and have it enforced: TradeGuardX cancels orders, closes positions and locks the account.',
    h1: 'Daily loss limit and kill switch for Shark Exchange',
    lede:
      'Connect a Shark Exchange API key with Trade Futures enabled, set your daily loss limit once, and our engine enforces it — cancelling orders, closing positions and locking the account without you having to be at the screen.',
    sections: [
      sharedBreachSection('Shark Exchange'),
      {
        h: 'What is different about Shark Exchange',
        p: [
          'Shark settles in INR. Your equity, your P&L and every limit you set are rupee figures that reconcile to the paisa against Shark\'s own statement — there is no USD conversion sitting between your loss limit and what the exchange says you lost.',
          'Shark issues every API key as Read only. The permission that lets anything be closed is called Trade Futures, and it is edited after the key already exists — which is the moment people think they are finished and navigate away. Without it we can watch the account and send you alerts, and the kill switch will do nothing at all.',
          'Shark does not publish an exit price on a closed position, so a closed trade\'s realised result is reconstructed rather than read off the exchange. It does not affect enforcement — the guard acts on live positions and marks — but it is why a Shark journal entry shows less fill detail than a Delta one.',
        ],
      },
      {
        h: 'Which Shark Exchange rules can TradeGuardX enforce?',
        rulesTable: true,
        p: [
          'All seven on Shark Exchange, with the same behaviour as every other exchange — it is one engine behind all of them. Shark came out of beta once a real key had run through it end to end and the daily-loss rule had fired on a live account.',
        ],
      },
      {
        h: 'How do I connect my Shark Exchange account?',
        p: [
          'Six screens on Shark, then one paste into TradeGuardX. The whole thing takes about five minutes, and the two places people get stuck are both worth knowing before you start: it has to be a laptop or desktop, because Shark\'s mobile app has no create-key screen at all; and Trade Futures is unticked by default.',
        ],
        guideLink: 'api-key',
      },
      sharedWithdrawSection(
        'Shark Exchange',
        'The only permission we ask for is Trade Futures, which is enough to cancel an order and close a position and nowhere near enough to move a rupee. Shark\'s API key form offers no withdrawal permission at all, so the key could not move funds even if someone took it.',
      ),
    ],
    faq: [
      {
        q: 'Does TradeGuardX work with Shark Exchange?',
        a: 'Yes, fully. Shark runs on the Pi42 API stack and we hold a live connection to your account: positions, orders, balances and the public mark-price feed. The connection, the feed and the close path have each been verified against a live account, and the daily-loss rule has fired on one.',
      },
      {
        q: 'Can I create a Shark Exchange API key on my phone?',
        a: 'No. Shark\'s mobile app has no create-key screen at all, so the key has to be made on a laptop or desktop browser. That is Shark\'s limit, not ours. Once the key is connected you can trade from the phone app as normal — enforcement runs on our servers, so it does not care where the order came from.',
      },
      {
        q: 'What is the Trade Futures permission on Shark Exchange?',
        a: 'It is the scope that lets an API key place and close futures orders, and Shark issues every key without it — Read only by default. You enable it under Edit API Restrictions after the key has been created. A Read-only key connects to TradeGuardX perfectly well and can send you alerts, but it can never close a position, so the kill switch would do nothing.',
      },
      {
        q: 'Why does Shark Exchange need an IP whitelist?',
        a: `Because it makes a stolen key useless. Paste our address (${DELTA_EGRESS_IP}) into the IP field when you create the key and it will only work from our engine — Shark answers every request from anywhere else with "IP address not whitelisted". That address is an Elastic IP pinned to our network, so it stays correct rather than changing on our next deploy.`,
      },
      {
        q: 'Are my Shark Exchange rules in rupees?',
        a: 'Yes. Shark settles in INR, so your daily loss limit, your risk per trade and your drawdown threshold are all rupee amounts, and your equity is reported in rupees. Nothing is converted on the way in or out, which means the figure your rule is measured against matches Shark\'s own statement exactly.',
      },
      {
        q: 'Does the kill switch still work if I trade from the Shark app?',
        a: 'Yes, and that is the reason it runs on our servers rather than in your browser. We hold a live connection to the account itself, so it makes no difference whether the order came from Shark\'s website, its mobile app, or a script you wrote. If the trade reaches your account, we see it and act if it breaks a rule.',
      },
    ],
  },

  // ── CoinDCX: proven with a real key, 23 Sep 2026.
  coindcx: {
    slug: 'coindcx',
    name: 'CoinDCX',
    longName: 'CoinDCX Futures',
    status: 'live',
    beta: false,
    title: 'CoinDCX Daily Loss Limit & Kill Switch — TradeGuardX',
    description:
      'Set a daily loss limit on CoinDCX futures and have it enforced. TradeGuardX cancels your orders, closes your positions and locks the account from our servers.',
    h1: 'Daily loss limit and kill switch for CoinDCX',
    lede:
      'Connect a CoinDCX API key bound to our IP, set your daily loss limit once, and our engine enforces it — cancelling orders, closing positions and locking the account whether your screen is on or not. Futures only.',
    sections: [
      sharedBreachSection('CoinDCX'),
      {
        h: 'What is different about CoinDCX',
        p: [
          'Futures only. CoinDCX spot is not enforced, does not appear in your journal, and is not carried into the tax centre. If you want spot protected, that is not something we can do today — and it is better said here than discovered after a bad day.',
          'CoinDCX\'s INR and USDT margin modes are one venue, not two exchanges. They list the same perpetuals, priced in USDT either way; only the wallet posting margin differs. One key covers both, your rules apply across the pair, and your equity is reported as a single USDT figure with the INR wallet converted at CoinDCX\'s own spot rate.',
          'There is no permission checkbox on CoinDCX\'s create-key form, so there is nothing to tick for trading and no point hunting for it. We verify the key can actually act the moment you connect it, and say so plainly if it cannot.',
        ],
        guideLink: 'margin',
      },
      {
        h: 'Which CoinDCX rules can TradeGuardX enforce?',
        rulesTable: true,
        p: [
          'All seven on CoinDCX futures, with the same behaviour as every other venue — it is one engine behind all of them. CoinDCX\'s first live key went through this end to end in September 2026 and surfaced three request-shape bugs, including one where a position with a stop attached read as unprotected. Those are fixed; the venue is proven rather than assumed.',
        ],
      },
      {
        h: 'How do I connect my CoinDCX account?',
        p: [
          'Six screens on CoinDCX, then one paste into TradeGuardX — about five minutes. Two things to know before you start: it has to be a desktop browser, because CoinDCX has no create-key screen in their mobile app; and the secret is shown exactly once, on the screen that creates it.',
        ],
        guideLink: 'api-key',
      },
      sharedWithdrawSection(
        'CoinDCX',
        'CoinDCX\'s API key form offers no withdrawal permission at all — there is no box to tick and none to leave unticked. The key can cancel an order and close a position, and it cannot move a rupee out of your account.',
      ),
    ],
    faq: [
      {
        q: 'Does TradeGuardX work with CoinDCX?',
        a: 'Yes, on CoinDCX futures, live since September 2026. You create an API key on CoinDCX, bind it to our IP, and paste it in. We hold a live connection to the account — positions, orders, balances and the public mark-price feed — and enforce your rules from our servers. CoinDCX spot is not covered.',
      },
      {
        q: 'Can I create a CoinDCX API key on the mobile app?',
        a: 'No. CoinDCX has no create-key screen in their mobile app, so the key has to be made in a desktop browser. Once it is connected you can trade from the phone app as normal — enforcement runs server-side and does not care where the order came from.',
      },
      {
        q: 'Do INR and USDT margin need two separate keys on CoinDCX?',
        a: 'No, one key covers both. CoinDCX\'s INR and USDT margin modes are a wallet toggle, not two exchanges: the instruments are identical and prices, fees and P&L are quoted in USDT either way. Your rules apply across both, and your equity is reported as a single USDT figure with the INR wallet converted at CoinDCX\'s own spot rate.',
      },
      {
        q: 'Why does my CoinDCX key keep getting rejected?',
        a: 'Almost always the IP binding. The key must be bound to our IP exactly, or bound to nothing at all — a key bound to some other address will fail every request. Our address is shown with a copy button on the connection panel. There is no trading permission to enable on CoinDCX, so that is never the cause.',
      },
      {
        q: 'Why are my CoinDCX spot trades missing?',
        a: 'Expected — we read futures only. Spot trades are not enforced, do not appear in the journal, and are not carried into the tax centre. We would rather state that than let you assume a position is being watched when it is not.',
      },
      {
        q: 'Does the kill switch still work if I trade from the CoinDCX app?',
        a: 'Yes. It runs on our servers and holds a live connection to the account, so a position opened from the CoinDCX app, the website or a third-party client is seen the same way.',
      },
    ],
  },

  // ── Delta: the original venue, most granular API of the three.
  delta: {
    slug: 'delta',
    name: 'Delta',
    longName: 'Delta Exchange',
    status: 'live',
    beta: false,
    title: 'Delta Exchange Daily Loss Limit & Kill Switch — TradeGuardX',
    description:
      'Set a daily loss limit on Delta Exchange and have it enforced: TradeGuardX cancels orders, closes positions and locks the account from our servers.',
    h1: 'Daily loss limit and kill switch for Delta Exchange',
    lede:
      'Sign in with Delta — no API key to make, no IP to whitelist — set your daily loss limit once, and our engine enforces it: cancelling orders, closing positions and locking the account whether your screen is on or not.',
    sections: [
      sharedBreachSection('Delta Exchange'),
      {
        h: 'What is different about Delta Exchange',
        p: [
          'Delta has the most granular and stable perpetuals API of the three exchanges we support, which matters more than it sounds: your protection is only ever as fast as the data feed behind it.',
          'Delta India is the one exchange you connect without an API key. TradeGuardX is a Delta sign-in partner: you press Connect, sign in on Delta\'s own page and confirm, and you are back in about half a minute. Your Delta password goes to Delta, never to us.',
          'Delta Global still connects with a Trading API key, and so can Delta India if you prefer one. India and Global are separate accounts, so pick the region you actually hold when you add it. Futures only: Delta spot is not enforced.',
        ],
      },
      {
        h: 'Which Delta Exchange rules can TradeGuardX enforce?',
        rulesTable: true,
        p: [
          'All seven on Delta Exchange. This is the exchange we built the engine against, and the behaviour of every rule below is the behaviour on Delta — the other venues match it rather than the reverse.',
        ],
      },
      {
        h: 'How do I connect my Delta Exchange account?',
        p: [
          'On Delta India: in TradeGuardX setup, press Connect to Delta Exchange. Delta\'s sign-in page opens; sign in (if you are not already) and press Confirm. You land back on TradeGuardX, connected. Nothing to create, copy or paste.',
          'On Delta Global, or if you would rather use a key: create a Trading API key on Delta with our IP whitelisted, then paste the key and secret into TradeGuardX. About five minutes. A brand-new Delta key can take about five minutes to start working, so an immediate rejection is often just timing.',
        ],
        guideLink: 'api-key',
      },
      {
        h: 'Can TradeGuardX withdraw my funds?',
        p: [
          'No, and you should refuse any risk tool that asks. Your funds never leave your own Delta wallet — we never hold them.',
          'When you sign in with Delta, the access Delta grants us is read and trade only. That is enough to cancel an order and close a position, and it cannot move funds — not to another exchange, not to a wallet, not anywhere. The same is true of a Trading API key: Delta\'s key form has no withdrawal option at all.',
          'What Delta gives us is encrypted with KMS before it is stored and is never shown again, not even to you. A Trading API key is also pinned to our engine\'s IP address (' + DELTA_EGRESS_IP + '), so it works from nowhere else.',
        ],
      },
    ],
    faq: [
      {
        q: 'Does TradeGuardX work with Delta Exchange?',
        a: 'Yes, on both Delta India and Delta Global, and it is the exchange we built the engine against. On Delta India you sign in with Delta — no API key. On Delta Global you connect a Trading API key with our IP whitelisted. Either way we hold a live connection to the account and enforce your rules from our servers.',
      },
      {
        q: 'Do I need an API key to connect Delta Exchange India?',
        a: 'No. Press Connect to Delta Exchange in TradeGuardX setup, sign in on Delta\'s page and confirm. It takes about half a minute and there is nothing to copy or paste. If you would still rather use a Trading API key, the option is right under the button.',
      },
      {
        q: 'Which Delta Exchange API permissions does a kill switch need?',
        a: 'If you connect with a key: Trading, and nothing else. Read Data is always enabled and can be left as it is. Trading is what lets us cancel a resting order and close an open position. A key with Trading unticked will connect and can send you alerts, but it cannot run the kill switch — there is no way to close a position with a read-only key.',
      },
      {
        q: 'Why is Delta Exchange rejecting my API key?',
        a: 'Three usual causes, in order of likelihood. A region mismatch — an India key on a Global account or the reverse. A brand-new key, which Delta takes about five minutes to activate. Or the Trading permission was not ticked, or our IP was not whitelisted. Delta requires the whitelist for Trading keys.',
      },
      {
        q: 'Can I create a Delta Exchange API key from the mobile app?',
        a: 'Yes, and on Delta India you do not need one: sign in with Delta instead. If you want a key, Delta is the one exchange of the three where you can make it in the app. The path in the app is Algo Hub → APIs. Name the key, paste our IP and tap + to add it (typing the IP without adding it will not save), tick Trading, then create. On a desktop browser the same form is on Delta\'s API keys page.',
      },
      {
        q: 'Does the kill switch still work if I trade from the Delta app?',
        a: 'Yes. Enforcement runs on our servers against the account itself, not in a browser tab, so it makes no difference whether the order came from Delta\'s website, the mobile app, or a bot you wrote. If a trade reaches your account and breaks a rule, the guard acts.',
      },
      {
        q: 'Is a kill switch the same as Delta Exchange\'s stop loss?',
        a: 'No, and the difference is the point. A stop loss protects one trade; a kill switch protects the account. A stop does nothing about the behaviour that actually empties accounts — re-entering ninety seconds after a loss, doubling size to win it back, taking twelve trades on a day you planned three. A kill switch caps the day, not the trade.',
      },
    ],
  },
};

/**
 * Display order on /exchanges and in the cross-links.
 *
 * Bybit is back as a live venue (go-live, Nov 2026). Before that, Bybit and
 * Bitget had pages here saying the integration was built but not deployed. They are gone: a page whose whole content is "not yet" competes
 * for the venue's name while having nothing to say to whoever arrives, and it
 * put two of the five entries on the index in the position of advertising
 * something nobody can buy. They were live for less than a day, so vercel.json
 * 301s both to /exchanges — the honest answer to "does this work on Bybit" is
 * the list of venues where it does.
 *
 * Re-adding one is a revert of this commit plus its route in publicRoutes.js.
 */
export const VENUE_ORDER = ['delta', 'exness', 'coindcx', 'shark', 'bybit', 'metatrader'];

export const VENUE_PAGE_LIST = VENUE_ORDER.map((slug) => VENUE_PAGES[slug]);

/**
 * Only a venue in VENUE_ORDER has a page. VENUE_PAGES can hold a venue that is
 * built but not public (Bybit before its go-live, BloFin while paused); inside
 * the app its URL must 404 the same way vercel.json makes it 301 outside it.
 */
export function venuePageFor(slug) {
  return VENUE_ORDER.includes(slug) ? VENUE_PAGES[slug] ?? null : null;
}

export function venueUrl(slug) {
  return `${SITE}/exchanges/${slug}`;
}

export { VENUE_PAGES };
