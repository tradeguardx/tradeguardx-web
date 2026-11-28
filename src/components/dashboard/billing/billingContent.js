/**
 * The five protections, as a list.
 *
 * They were five cards with proof panels — a live countdown, a tax table, an
 * account list, a detected-pattern panel. Individually good, together they
 * ran past the fold and pushed the plan panel off screen, so the screen that
 * exists to sell a subscription spent most of its height demonstrating
 * features to someone who had not yet seen the price.
 *
 * One line each. The summary IS the fix — what the protection does — so what
 * hides behind the disclosure is the part the summary cannot carry: why it
 * matters, and the one caveat or specific that a buyer deserves before
 * paying rather than after.
 *
 * The first pass put a restated "Fix:" down there. Expanding cost a click
 * and returned the sentence already on screen, which teaches people that the
 * chevrons are not worth pressing.
 */

export const PROTECTIONS = [
  {
    id: 'kill',
    pain: 'You hit your daily limit, then take “one more” to win it back. One red trade becomes five.',
    detail: "We cannot stop an order being placed inside the exchange's own app — no exchange gives anyone that switch. We close the position immediately after it opens, then check you are actually flat.",
    n: '01',
    title: 'Rule-based kill switch',
    body: 'At your limit we close your positions, cancel open orders and lock the day — in about 120ms, with the app closed.',
    gradient: 'linear-gradient(145deg,#ff8a80,#d63a2f)',
    color: '#fff',
    glyph: 'shield',
  },
  {
    id: 'manual',
    pain: "You know you're tilted, but you can't stop clicking.",
    detail: 'Rules cannot be loosened while it runs, either. Raising the limit that locked you would be a way straight out of it, so the clock is the only way out.',
    n: '02',
    title: 'Manual kill switch',
    body: 'Lock yourself out for 3, 6 or 12 hours. There is no cancel button, only the clock.',
    gradient: 'linear-gradient(145deg,#ffd666,#e0a400)',
    color: '#2a1a00',
    glyph: 'power',
  },
  {
    id: 'tax',
    pain: "A year of trades, and your CA wants a reconciled P&L you've never built.",
    detail: 'Two illustrative treatments, side by side. Reconciled per account and never merged — two accounts under one login can be two taxpayers. Export as PDF or CSV.',
    /* Legally careful, and it belongs next to the claim it qualifies rather
       than loose under the list where it qualifies nothing on screen. */
    note: 'Illustrative, not a confirmed liability. Review with your CA.',
    n: '03',
    title: 'Tax management',
    body: 'Every trade reconciled into one financial-year P&L, with a report you can hand to your CA.',
    gradient: 'linear-gradient(145deg,#7cb0fd,#2563eb)',
    color: '#fff',
    glyph: 'receipt',
  },
  {
    id: 'accounts',
    pain: "You trade on more than one exchange, or scalp in one account and swing in another — and one set of rules can't fit them all.",
    detail: 'Delta, CoinDCX, Shark and Exness (and Bybit outside India), all on the one plan. Give each account its own limits — a tight daily loss for scalping, a wider one for swings, a hard trade cap on the account you overtrade. Nothing is shared between them, so a lockout on one leaves the others trading.',
    n: '04',
    title: 'One plan, every exchange, unlimited accounts',
    body: 'Connect every exchange we support on one Pro plan — as many accounts as you trade, each with its own rules and guard.',
    gradient: 'linear-gradient(145deg,color-mix(in srgb, var(--mint-solid) 60%, white),var(--mint-solid))',
    color: 'var(--on-mint)',
    glyph: 'windows',
  },
  {
    id: 'journal',
    pain: 'You repeat the same mistake because you never wrote it down.',
    detail: 'It reads your closed trades, not your notes — so a habit you never admitted to still shows up, with a number against it.',
    n: '05',
    title: 'Journal + AI trade analyser',
    body: 'A two-minute journal after each session. The AI puts a cost on each habit and suggests a rule to stop it.',
    gradient: 'linear-gradient(145deg,#b191fb,#7c3aed)',
    color: '#fff',
    glyph: 'sparkle',
  },
];

export const GLYPH = {
  shield: ['M12 3l7 3v6c0 4.2-2.9 7.5-7 9-4.1-1.5-7-4.8-7-9V6l7-3z', 'M12 8v4M12 15h.01'],
  power: ['M12 3v9', 'M6.4 6.6a8 8 0 1011.2 0'],
  receipt: ['M7 3h10v18l-2.5-1.6L12 21l-2.5-1.6L7 21V3z', 'M10 8h4M10 12h4'],
  windows: ['M4 7h11v11H4z', 'M9 4h11v11'],
  sparkle: ['M12 3l1.8 4.4L18 9l-4.2 1.6L12 15l-1.8-4.4L6 9l4.2-1.6z', 'M18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z'],
  warn: ['M12 3.5l9 16H3l9-16z', 'M12 10v4M12 17h.01'],
};

export const COUPON_REFUSAL = {
  UNKNOWN: 'We don’t recognise that code.',
  EXPIRED: 'That code has expired.',
  USED_UP: 'That code has been fully claimed.',
  WRONG_PLAN: 'That code doesn’t apply to this plan — try another billing option.',
  UNSUPPORTED: 'We can’t preview that code here, but it will still be applied at checkout.',
  OWN_REFERRAL: 'That’s your own referral code. Share it with a friend — it gives them the discount and you the voucher.',
  NOT_NEW: 'Referral codes are for traders new to Pro, so this one can’t be used on your account.',
  LOOKUP: 'Couldn’t check that code just now. It will still be applied at checkout.',
};

/*
 * The same list for a MetaTrader account (owner, 28 Nov 2026: MT gets the
 * crypto billing page). Only what is true for MT: no tax centre, and one plan
 * per MetaTrader account rather than every exchange on one plan. Close times
 * are the measured ones (Exness MT5 demo, 28 Nov 2026: 0.8–1.0 s).
 */
export const MT_PROTECTIONS = [
  {
    id: 'kill',
    pain: 'You hit your daily limit, then take “one more” to win it back. One red trade becomes five.',
    detail: 'No broker lets an outside tool switch trading off on your account, so we do the next best thing: every position is closed the moment it opens, then we check you are actually flat.',
    title: 'Rule-based kill switch',
    body: 'At your limit we close your positions and lock the day — within about a second, with MetaTrader closed.',
    gradient: 'linear-gradient(145deg,#ff8a80,#d63a2f)',
    color: '#fff',
    glyph: 'shield',
  },
  {
    id: 'manual',
    pain: "You know you're tilted, but you can't stop clicking.",
    detail: 'Rules cannot be loosened while it runs, either. Raising the limit that locked you would be a way straight out of it, so the clock is the only way out.',
    title: 'Manual kill switch',
    body: 'Lock yourself out for 3, 6 or 12 hours. There is no cancel button, only the clock.',
    gradient: 'linear-gradient(145deg,#ffd666,#e0a400)',
    color: '#2a1a00',
    glyph: 'power',
  },
  {
    id: 'everywhere',
    pain: 'You lock the desktop terminal, then open the trade on your phone.',
    detail: 'We watch the account at your broker, not one app. A trade opened from MT4 or MT5 on desktop, phone or web during a lock is closed in under a second.',
    title: 'Every device, every terminal',
    body: 'Desktop, phone and web terminal are all covered — the lock follows the account, not the app.',
    gradient: 'linear-gradient(145deg,#7cb0fd,#2563eb)',
    color: '#fff',
    glyph: 'windows',
  },
  {
    id: 'login',
    pain: 'Handing your trading password to a website you met today.',
    detail: 'You type it on MetaApi’s secure page, our connection partner. TradeGuardX never sees or stores it.',
    title: 'We never see your password',
    body: 'Your login goes to MetaApi’s secure page, not to us. Personal brokerage accounts only.',
    gradient: 'linear-gradient(145deg,color-mix(in srgb, var(--mint-solid) 60%, white),var(--mint-solid))',
    color: 'var(--on-mint)',
    glyph: 'shield',
  },
  {
    id: 'journal',
    pain: 'You repeat the same mistake because you never wrote it down.',
    detail: 'It reads your closed trades, not your notes — so a habit you never admitted to still shows up, with a number against it.',
    title: 'Journal + AI trade analyser',
    body: 'A two-minute journal after each session. The AI puts a cost on each habit and suggests a rule to stop it.',
    gradient: 'linear-gradient(145deg,#b191fb,#7c3aed)',
    color: '#fff',
    glyph: 'sparkle',
  },
];
