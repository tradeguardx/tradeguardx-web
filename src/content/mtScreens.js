/**
 * The MetaTrader setup screenshots (founder's recordings, 29 Nov 2026), in the
 * media library (content_assets). One list for the blog walkthrough
 * (/blog/connect-metatrader-tradeguardx) and the quick guide
 * (/exchanges/metatrader/connect), so a replaced screenshot changes both.
 * All 1600 px wide, desktop captures.
 */
const M = 'https://tradeguardx.com/media/2026/11/';

export const MT_SCREENS = {
  chooseMt: {
    src: `${M}01-choose-metatrader-cbc81624.jpg`,
    h: 899,
    alt: 'The “Which exchange do you trade on?” screen in TradeGuardX, with MetaTrader (MT4/MT5) next to Delta Exchange, CoinDCX, Shark Exchange and Exness',
  },
  name: { src: `${M}02-name-account-613451f4.jpg`, h: 899, alt: 'The “Name the account” step, with the display name field and the daily reset time' },
  plan: {
    src: `${M}03-choose-plan-330ad1e2.jpg`,
    h: 899,
    alt: 'The plan screen listing the plan options and what’s included: rule-based kill switch, manual kill switch, every device and terminal, and “we never see your password”',
  },
  server: { src: `${M}04-platform-and-server-f952c1db.jpg`, h: 899, alt: 'The “Connect MetaTrader” step, with MT5 selected and the broker server filled in' },
  login: {
    src: `${M}05-secure-login-7dd612fe.jpg`,
    h: 899,
    alt: 'The secure “Configure trading account” page that opens inside TradeGuardX, with fields for the trading account login and password',
  },
  connecting: { src: `${M}06-connecting-36d94e26.jpg`, h: 899, alt: 'The “Connecting to your broker” step with a countdown timer' },
  connected: { src: `${M}07-connected-a10d5a14.jpg`, h: 899, alt: 'The “Set your rules” step, with the message that Meta is connected' },
  rules: { src: `${M}08-rules-d99e3bfd.jpg`, h: 899, alt: 'The Rules page listing the seven rules, each with an on/off switch' },
  manual: { src: `${M}09-manual-kill-switch-6eb339db.jpg`, h: 899, alt: 'The Manual kill switch window, with lock durations and the option to close everything now' },
  before: {
    src: `${M}10a-live-test-trade-open-9022320a.jpg`,
    h: 900,
    alt: 'Before: TradeGuardX on a laptop showing the open trade, next to the MT5 app on a phone with the buy position open',
  },
  after: {
    src: `${M}10b-live-test-closed-and-locked-ecfe9b86.jpg`,
    h: 900,
    alt: 'After the kill switch: TradeGuardX shows a lockout countdown, and the MT5 app on the phone shows no open positions',
  },
  guard: { src: `${M}11-what-the-guard-did-3001c0cd.jpg`, h: 899, alt: 'The “What the guard did” panel, listing the closed ETHUSDm trades and the account lock' },
};
