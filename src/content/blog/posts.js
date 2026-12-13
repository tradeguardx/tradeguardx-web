/**
 * The blog: categories, published posts, and the planned backlog.
 *
 * Plain ESM with no JSX — publicRoutes.js reads this to prerender and submit
 * every post, and that file is loaded by a bare `node scripts/...` as well as
 * by Vite. The article bodies live in ./articles and are mapped to slugs in
 * src/pages/blog/articles.js.
 *
 * The category set started from what the Indian F&O risk-tool sites rank for
 * (overtrading, daily loss limit, revenge trading, risk management) and was
 * re-cut for crypto futures, which has two problems F&O does not: leverage
 * that turns a 1% move into a margin call, and a market with no closing bell.
 *
 * A category page is NOINDEX until it holds MIN_POSTS_TO_INDEX posts. A
 * category with one article is a thin page that duplicates that article's
 * listing, and Google judges the whole /blog section by its weakest pages.
 */

export const MIN_POSTS_TO_INDEX = 3;

export const CATEGORIES = [
  {
    slug: 'tools-and-comparisons',
    name: 'Tools & Comparisons',
    blurb: 'Honest comparisons of the tools crypto traders use to control risk, including when you don’t need ours.',
    intro: [
      "Most traders already own the tools that are supposed to keep them safe: a stop loss, a price alert, a trading journal, maybe a screen-time limit on the phone. The trouble is that almost all of them can be switched off by the same person they are meant to stop, usually in the worst five minutes of the day.",
      "These articles compare the options side by side: what an exchange gives you for free, what an add-on running inside your own terminal can and cannot do, and where a kill switch that runs on a server fits. Each comparison says plainly who does not need a paid tool at all, including ours.",
      "If you are choosing between two tools, ask one question of each: what happens when you try to turn it off in the middle of a loss?",
    ],
  },
  {
    slug: 'daily-loss-limits',
    name: 'Daily Loss Limits',
    blurb: 'How much you can lose in a day, how to calculate it, and how to make it actually stop you.',
    intro: [
      "A daily loss limit is one number: the most you are willing to lose in a single trading day. When you reach it, you stop. It is the simplest risk rule there is, and the one most often broken, because the moment you hit it is the moment you most want one more trade.",
      "The guides here cover both halves of the problem. First, choosing the number: how it relates to your account size, your usual risk per trade and how many losing trades in a row you should expect. Second, making it hold: why a limit written in a notebook rarely survives a bad afternoon, and what changes when positions are closed and the account is locked for you.",
      "Start with the main guide if you have never set a limit. The broker-specific articles show the same idea on the account you actually trade.",
    ],
  },
  {
    slug: 'overtrading',
    name: 'Overtrading',
    blurb: 'Why a market that never closes makes it so easy to take one trade too many, and how to cap it.',
    intro: [
      "Overtrading rarely feels like a mistake while it is happening. Each trade looks reasonable on its own. It is only at the end of the day, counting fifteen trades where the plan said three, that the pattern shows.",
      "Crypto makes it easier than any other market, because there is no closing bell to end the session for you. Forex is not far behind. Without a natural stop, the session ends when your patience or your balance does.",
      "This topic is about why traders take more trades after both wins and losses, how to pick a sensible daily trade count for the way you trade, and how a hard cap on trades per day changes behaviour once you can no longer talk yourself past it.",
    ],
  },
  {
    slug: 'trading-psychology',
    name: 'Trading Psychology',
    blurb: 'Revenge trading, tilt, and the late-night session — the behaviour that blows accounts, not the setups.',
    intro: [
      "Most blown accounts are not the result of a bad strategy. They come from a short stretch of bad behaviour: a loss, a bigger trade to win it back, a second loss, and then an hour that undoes a month. Traders call it revenge trading or tilt, and almost everyone who trades has been there.",
      "This topic is about that stretch of time. What sets it off, how to notice it early, why promising yourself you will stop does not work when you are in it, and what does work: rules decided in advance, while you are calm, that you cannot undo in the moment.",
      "Nothing here is a trading signal or advice on what to buy or sell. It is about the person placing the trades.",
    ],
  },
  {
    slug: 'risk-management',
    name: 'Risk Management',
    blurb: 'Position sizing in rupees, risk per trade, and the rules that keep a bad week from becoming a bad year.',
    intro: [
      "Risk management is the part of trading you fully control. You cannot choose whether the next trade wins, but you can choose how much it costs if it loses, how many times you are allowed to be wrong in a day, and when the day is over.",
      "This topic works through those choices in plain numbers: sizing a position from the amount you are prepared to lose rather than from the leverage on offer, setting a risk-per-trade figure, and stacking daily and weekly limits so that one bad day stays one bad day.",
      "The aim of every article is the same: you should be able to lose several trades in a row and still have an account, and a clear head, tomorrow.",
    ],
  },
  {
    slug: 'leverage-and-liquidation',
    name: 'Leverage & Liquidation',
    blurb: 'What leverage really multiplies, why a liquidation price is not a stop loss, and how margin modes change the maths.',
    intro: [
      "Leverage does one thing: it makes the same price move matter more. A move that would cost a small part of an unleveraged position can take all of the margin behind a leveraged one. Liquidation is the exchange closing your position when that margin runs out.",
      "Many traders treat the liquidation price as a safety net, as if it were a stop loss the exchange places for them. It is the opposite. It is the point where the loss is already as large as it can be for that position.",
      "This topic is about how leverage, margin and liquidation fit together, how isolated and cross margin change what is at risk, and why your own stop and your own daily limit should always sit well before the exchange's.",
    ],
  },
  {
    slug: 'setup-guides',
    name: 'Setup Guides',
    blurb: 'Step-by-step guides to connecting your account and switching on your rules, with screenshots.',
    intro: [
      "These are the step-by-step guides: how to connect a trading account to TradeGuardX and switch on your first rules, one broker or exchange at a time, with screenshots of the real screens.",
      "Every exchange names its settings a little differently. On crypto exchanges you create an API key that is allowed to trade but never to withdraw. On MetaTrader 4 and 5 you connect with your account number, server and password, with nothing to install. Each guide covers the exact clicks for that platform and the errors people most often run into.",
      "If your broker has no guide here yet, the exchanges page lists every platform we support and links to its setup page.",
    ],
  },
  {
    slug: 'crypto-tax-india',
    name: 'Crypto Tax India',
    blurb: 'How Indian rules treat crypto futures and VDA trades, written to be checked with your CA, not instead of one.',
    intro: [
      "Tax on crypto trading in India confuses even careful traders, because spot trades and futures trades are not treated the same way, and the paperwork from each exchange looks different.",
      "This topic is about those rules in plain language: what counts as a virtual digital asset, how futures profits and losses are usually reported, what tax deducted at source means for you, and which records to keep through the year so that filing is not a scramble.",
      "Everything here is written to be read alongside your chartered accountant, not instead of one. Rules and interpretations change, and your own situation decides how they apply. The aim is that you arrive at that conversation with the right numbers and the right questions.",
    ],
  },
];

/**
 * Published posts, newest first. `seoTitle` is the <title> verbatim (no brand
 * suffix) and must fit in 60 characters; `title` is the H1 and can run longer.
 */
export const POSTS = [
  {
    slug: 'connect-xm-mt5-kill-switch',
    category: 'setup-guides',
    seoTitle: 'XM MT5 Kill Switch: Step-by-Step Setup Guide',
    title: 'How to connect your XM MT5 account to a kill switch',
    dek: 'Find your XM login and exact server, connect in about five minutes, switch on three rules and watch the kill switch fire on a tiny trade.',
    description:
      'Put a kill switch on your XM MT5 account: find your login and exact server in the XM Members Area, connect in minutes, and set your first three rules.',
    published: '2026-12-08',
    updated: '2026-12-08',
    readMins: 6,
    image: 'https://tradeguardx.com/media/2026/12/connect-xm-mt5-kill-switch-cover-297e72f4.jpg',
    imageAlt: 'Cover: How to connect your XM MT5 account to a kill switch',
    lang: 'en',
    cta: {
      eyebrow: 'Ready to set it up?',
      heading: 'Set your limits once, while you’re calm.',
      body: 'Let TradeGuardX hold the line on the days you can’t. XM MT4 and MT5, from desktop, web and phone.',
      primary: { to: '/signup', label: 'Start your setup' },
      secondary: { to: '/metatrader/brokers', label: 'Every MT4 and MT5 broker' },
    },
    disclaimer:
      'XM is a trademark of its owner. TradeGuardX is not affiliated with any exchange or broker. Trading involves risk. TradeGuardX is not a financial advisor, and nothing here is financial or legal advice.',
  },
  {
    slug: 'xm-daily-loss-limit',
    category: 'daily-loss-limits',
    seoTitle: 'XM Daily Loss Limit: India, Asia and LatAm Guide',
    title: 'XM daily loss limit: a guide for India, South-East Asia and Latin America',
    dek: 'Pick the number, convert it from rupees, rupiah, pesos or reais, choose a reset time that fits your session, and make the limit hold on a bad night.',
    description:
      'Set a daily loss limit on your XM MT5 account: pick the number, convert it from rupees, rupiah, pesos or reais, choose a reset time and make it hold.',
    published: '2026-12-08',
    updated: '2026-12-08',
    readMins: 7,
    image: 'https://tradeguardx.com/media/2026/12/xm-daily-loss-limit-cover-ead6879a.jpg',
    imageAlt: 'Cover: XM daily loss limit: a guide for India, South-East Asia and Latin America',
    lang: 'en',
    cta: {
      eyebrow: 'Ready to set it up?',
      heading: 'Set your limits once, while you’re calm.',
      body: 'Let TradeGuardX hold the line on the days you can’t. XM MT4 and MT5, from desktop, web and phone.',
      primary: { to: '/signup', label: 'Start your setup' },
      secondary: { to: '/metatrader/brokers', label: 'Every MT4 and MT5 broker' },
    },
    disclaimer:
      'XM is a trademark of its owner. TradeGuardX is not affiliated with any exchange or broker. Trading involves risk. TradeGuardX is not a financial advisor, and nothing here is financial or legal advice.',
  },
  {
    slug: 'xm-micro-account-rules',
    category: 'risk-management',
    seoTitle: 'XM Micro Account: Rehearse Your Risk Rules First',
    title: 'XM Micro account: rehearse your rules with real money before you scale',
    dek: 'Use a Micro account to test whether you follow your own rules on a bad day: fire the kill switch on purpose, keep a 20-day record, then scale up.',
    description:
      'Use an XM Micro account to test your rules, not just your strategy: run the kill switch live, build a 20-day record, then move up to a Standard account.',
    published: '2026-12-08',
    updated: '2026-12-08',
    readMins: 7,
    image: 'https://tradeguardx.com/media/2026/12/xm-micro-account-rules-cover-57924652.jpg',
    imageAlt: 'Cover: XM Micro account: rehearse your rules with real money before you scale',
    lang: 'en',
    cta: {
      eyebrow: 'Ready to set it up?',
      heading: 'Set your limits once, while you’re calm.',
      body: 'Let TradeGuardX hold the line on the days you can’t. XM MT4 and MT5, from desktop, web and phone.',
      primary: { to: '/signup', label: 'Start your setup' },
      secondary: { to: '/metatrader/brokers', label: 'Every MT4 and MT5 broker' },
    },
    disclaimer:
      'XM is a trademark of its owner. TradeGuardX is not affiliated with any exchange or broker. Trading involves risk. TradeGuardX is not a financial advisor, and nothing here is financial or legal advice.',
  },
  {
    slug: 'best-mt5-kill-switch',
    category: 'tools-and-comparisons',
    seoTitle: 'Best MT5 Kill Switch 2027: 3 Options Compared',
    title: 'Best MT5 kill switch in 2027: 3 options compared and ranked',
    dek: 'A cloud guard, a risk-manager EA or an iPhone app lock: which one catches phone trades, which one you can switch off mid-tilt, and seven checks before you trust any of them.',
    description:
      'The best MT5 kill switch for 2027, by how you trade: a cloud guard, a risk EA or an iPhone app lock, compared on phone trades, bypass and safety.',
    published: '2026-11-30',
    updated: '2026-11-30',
    readMins: 8,
    image: 'https://tradeguardx.com/media/2026/11/best-mt5-kill-switch-cover-fb6ab0a7.jpg',
    imageAlt: 'Cover: Best MT5 kill switch in 2027: 3 options compared and ranked',
    lang: 'en',
    disclaimer:
      'General education about trading risk. Not trading or investment advice, and not a suggestion to make any trade. Trading forex, CFDs and crypto involves risk of loss.',
  },
  {
    slug: 'connect-metatrader-tradeguardx',
    category: 'setup-guides',
    seoTitle: 'How to Connect MetaTrader 4 or 5 to TradeGuardX',
    title: 'How to connect MetaTrader 4 or 5 to TradeGuardX',
    dek: 'What to have ready, each setup step with screenshots, how your password stays private, and a live kill switch test on the MT5 phone app.',
    description:
      'Connect MT4 or MT5 to TradeGuardX in minutes: what to have ready, each step with screenshots, how your password stays private, and a live test on a phone.',
    published: '2026-11-29',
    updated: '2026-11-29',
    readMins: 6,
    // Optional per-post fields (see BlogPostPage): a byline, the share image,
    // the closing call to action and the risk line, for a post that is not
    // about Indian crypto.
    author: { name: 'Prashant Pathak', role: 'Founder' },
    image: 'https://tradeguardx.com/media/2026/11/10b-live-test-closed-and-locked-ecfe9b86.jpg',
    imageAlt: 'After the kill switch: TradeGuardX shows a lockout countdown, and the MT5 app on the phone shows no open positions',
    lang: 'en',
    cta: {
      eyebrow: 'Ready to set it up?',
      heading: 'Set your limits once, while you’re calm.',
      body: 'Let TradeGuardX hold the line on the days you can’t. MetaTrader 4 and 5, at any broker.',
      primary: { to: '/signup', label: 'Connect your MetaTrader account' },
      secondary: { to: '/metatrader', label: 'TradeGuardX for MetaTrader' },
    },
    disclaimer: 'Trading involves risk. TradeGuardX is not a financial advisor, and nothing here is financial advice.',
  },
  {
    slug: 'best-crypto-risk-management-tools-india',
    category: 'tools-and-comparisons',
    seoTitle: 'Best Crypto Risk Management Tools in India (2026)',
    title: 'The best crypto risk management tools in India, explained simply',
    dek: 'Stop-losses, isolated margin, screen-time limits, algo platforms and kill switches, tested against the four moments where traders actually lose money. We make one of them, so we say where it’s the wrong pick.',
    description:
      'Crypto risk tools for Indian traders, compared in plain English: stop-loss, isolated margin, screen time, Tradetron and kill switches, tested on bad days.',
    published: '2026-10-13',
    updated: '2026-10-13',
    readMins: 9,
  },
  {
    slug: 'daily-loss-limit-crypto-futures',
    category: 'daily-loss-limits',
    seoTitle: 'Daily Loss Limit for Crypto Futures: How to Calculate Yours',
    title: 'How to set a daily loss limit for crypto futures (with a calculator)',
    dek: 'A four-step method to pick the number, the crypto-specific settings that F&O guides skip, and why a limit you enforce yourself fails on exactly the day you need it.',
    description:
      'Calculate your daily loss limit for crypto futures in rupees: risk per trade, the 2–3R rule, a 24/7 reset hour, fees, and a free calculator for Indian traders.',
    published: '2026-10-13',
    updated: '2026-10-13',
    readMins: 11,
  },
];

/**
 * The editorial backlog, by category. Shown on category pages as "next up" so
 * a new category reads as a plan rather than an empty room, and kept here so
 * the content plan lives next to the content. Each one gets its own research
 * pass when it is written — these are working titles, not promises of copy.
 */
export const PLANNED = [
  { category: 'tools-and-comparisons', title: 'Trading discipline apps for crypto traders in India, compared' },
  { category: 'tools-and-comparisons', title: 'Do phone screen-time limits stop overtrading? We tested them' },
  { category: 'tools-and-comparisons', title: 'Stop-loss vs kill switch: do you need both?' },
  { category: 'overtrading', title: 'Overtrading in crypto futures: why it happens and how to stop' },
  { category: 'overtrading', title: 'How many trades a day should a crypto futures trader take?' },
  { category: 'daily-loss-limits', title: 'You hit your daily loss limit. What to do with the rest of the day' },
  { category: 'trading-psychology', title: 'Revenge trading in crypto: the forty-minute spiral' },
  { category: 'trading-psychology', title: 'Why crypto traders blow their accounts: the real reasons' },
  { category: 'trading-psychology', title: 'Trading at 2am: the problem with a market that never closes' },
  { category: 'risk-management', title: 'Position sizing for crypto futures, in rupees' },
  { category: 'risk-management', title: 'How to stop losing money in crypto futures: five changes that work' },
  { category: 'leverage-and-liquidation', title: 'Your liquidation price is not a stop loss' },
  { category: 'leverage-and-liquidation', title: 'Isolated vs cross margin on Indian crypto exchanges' },
  { category: 'crypto-tax-india', title: 'Crypto futures losses in India: what you can and cannot set off' },
];

export const categoryFor = (slug) => CATEGORIES.find((c) => c.slug === slug);
export const postFor = (slug) => POSTS.find((p) => p.slug === slug);
export const postsIn = (category) => POSTS.filter((p) => p.category === category);
export const plannedIn = (category) => PLANNED.filter((p) => p.category === category);
export const categoryIndexable = (category) => postsIn(category).length >= MIN_POSTS_TO_INDEX;

export const postPath = (slug) => `/blog/${slug}`;
export const categoryPath = (slug) => `/blog/category/${slug}`;
