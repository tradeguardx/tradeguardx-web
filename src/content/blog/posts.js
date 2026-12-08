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
  },
  {
    slug: 'daily-loss-limits',
    name: 'Daily Loss Limits',
    blurb: 'How much you can lose in a day, how to calculate it, and how to make it actually stop you.',
  },
  {
    slug: 'overtrading',
    name: 'Overtrading',
    blurb: 'Why a market that never closes makes it so easy to take one trade too many, and how to cap it.',
  },
  {
    slug: 'trading-psychology',
    name: 'Trading Psychology',
    blurb: 'Revenge trading, tilt, and the late-night session — the behaviour that blows accounts, not the setups.',
  },
  {
    slug: 'risk-management',
    name: 'Risk Management',
    blurb: 'Position sizing in rupees, risk per trade, and the rules that keep a bad week from becoming a bad year.',
  },
  {
    slug: 'leverage-and-liquidation',
    name: 'Leverage & Liquidation',
    blurb: 'What leverage really multiplies, why a liquidation price is not a stop loss, and how margin modes change the maths.',
  },
  {
    slug: 'setup-guides',
    name: 'Setup Guides',
    blurb: 'Step-by-step guides to connecting your account and switching on your rules, with screenshots.',
  },
  {
    slug: 'crypto-tax-india',
    name: 'Crypto Tax India',
    blurb: 'How Indian rules treat crypto futures and VDA trades, written to be checked with your CA, not instead of one.',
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
