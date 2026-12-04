import { mtPricesFor, perMonth } from './mtPricing';

/** /pricing's MetaTrader view: price lines and what an MT plan includes (owner, 28 Nov 2026). */

const MONTHS = { monthly: 1, quarterly: 3, yearly: 12 };

/** Each interval's price, per-month figure and saving against monthly. */
export function mtLines(band) {
  const p = mtPricesFor(band);
  return ['monthly', 'quarterly', 'yearly'].map((iv) => ({
    interval: iv,
    price: p[iv],
    perMonth: perMonth(p[iv], MONTHS[iv], band),
    savingsPct: iv === 'monthly' ? 0 : Math.round((1 - p[iv] / (p.monthly * MONTHS[iv])) * 100),
  }));
}

export const MT_INCLUDED = [
  {
    group: 'Protection',
    items: [
      ['Automatic kill switch', 'Break a rule and we close your positions and lock the account, in about a second, with MetaTrader closed.'],
      ['Manual kill switch', 'Feel the tilt coming? Lock yourself out for 3, 6 or 12 hours. There is no cancel button.'],
      ['Every rule', 'Daily loss limit, daily profit target, max trades per day, cooldown after losses in a row, risk per trade.'],
      ['Rules that hold', 'Your rules lock at your first trade of the day and stay locked until the reset.'],
      ['Alerts on Telegram and email', 'Every breach and lock, plus stop-loss and drawdown alerts.'],
    ],
  },
  {
    group: 'Insight',
    items: [
      ['Trade journal', 'Every MetaTrader trade recorded on its own, with performance analytics and a P&L calendar.'],
      ['Economic calendar', 'High-impact events like CPI, FOMC and payrolls, in your own timezone.'],
    ],
  },
  {
    group: 'Your account',
    items: [
      ['Any MT4 or MT5 broker', 'Personal brokerage accounts, live or demo. Pick your broker’s server from a list.'],
      ['Desktop, phone and web', 'Lock the account once and it holds in every terminal you trade it from.'],
      ['We never see your password', 'You type it on our connection partner’s secure page. It never passes through us.'],
      ['One plan per account', 'Each MetaTrader account runs its own secure cloud terminal, so each has its own plan.'],
    ],
  },
];
