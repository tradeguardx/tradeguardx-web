import { mtMoney, mtPassPrice, mtPricesFor } from './mtPricing';
import { formatResumes } from '../components/dashboard/shell/format';
import { getUserZone } from './userZone';

/**
 * What Plan & billing says about a MetaTrader account's own plan (30 Nov 2026).
 *
 * A MetaTrader account is not covered by Pro: each one has its own seat
 * (mt_seats), sent by GET /user/trading-accounts as `mtSeat`:
 *   { state: none|pass|active|ending|ended, periodEnd, interval, band, cancelAtPeriodEnd }
 * Billing used to show the Pro plan whatever account was selected, so a
 * customer on a $7 pass saw "Pro · $15/month" on their MetaTrader account.
 *
 * Prices are in the seat's own currency (rupees for India's 'in' band since
 * 4 Dec 2026, US dollars otherwise), from the display table in mtPricing.js;
 * Dodo decides the charge.
 */

export const MT_INTERVAL_NAME = { pass: '3-day pass', monthly: 'Monthly', quarterly: 'Quarterly', yearly: 'Yearly' };
const PER = { monthly: '/month', quarterly: '/quarter', yearly: '/year' };
export const MT_UPGRADES = ['monthly', 'quarterly', 'yearly'];

/** "$29/month", "₹2,499/month", "$5", or null when the price is not known (no band from an older API). */
export function mtPriceText(interval, band) {
  if (interval === 'pass') return mtMoney(mtPassPrice(band), band);
  if (!PER[interval] || !band) return null;
  const n = mtPricesFor(band)?.[interval];
  return Number.isFinite(n) ? `${mtMoney(n, band)}${PER[interval]}` : null;
}

function dateOnly(iso) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: getUserZone() });
}

/**
 * Everything the plan card needs, from the seat alone. Pure, so it is tested
 * on its own (mtBilling.test.js).
 *   tone    'mint' covered and renewing · 'amber' ending/pass · 'red' none/ended
 *   title   "3-day pass · $5" / "Monthly · $29/month" / "No plan yet"
 *   when    "Ends tomorrow at 14:12 IST" / "Renews 29 Dec 2026" / …
 *   action  'upgrade' (offer the three plans) | 'manage' (billing portal)
 */
export function mtPlanView(seat) {
  const state = seat?.state ?? 'none';
  const interval = seat?.interval ?? (state === 'pass' ? 'pass' : null);
  /* The free day's seat (8 Dec 2026) is stored as a pass, but nobody paid. */
  const free = seat?.freeTrial === true;
  const name = free ? 'Free trial' : MT_INTERVAL_NAME[interval] ?? 'MetaTrader plan';
  const price = free ? null : mtPriceText(interval, seat?.band ?? null);
  const title = price ? `${name} · ${price}` : name;
  if (free && state === 'pass') {
    return {
      tone: 'amber',
      chip: 'FREE TRIAL',
      title,
      when: seat?.periodEnd ? `Ends ${formatResumes(seat.periodEnd)}` : 'Running',
      note: 'Your free day. Choose a plan to keep this account protected after it ends.',
      action: 'upgrade',
    };
  }
  switch (state) {
    case 'pass':
      return {
        tone: 'amber',
        chip: 'TRIAL PASS',
        title,
        when: seat?.periodEnd ? `Ends ${formatResumes(seat.periodEnd)}` : 'The 3 days start when MetaTrader connects',
        note: 'One-time payment, nothing renews. Choose a plan to keep this account protected after the pass.',
        action: 'upgrade',
      };
    case 'active':
      return {
        tone: 'mint',
        chip: 'ACTIVE',
        title,
        when: seat?.periodEnd ? `Renews ${dateOnly(seat.periodEnd)}` : 'Active',
        note: 'Renews automatically. Change or cancel it in the billing portal.',
        action: 'manage',
      };
    case 'ending':
      return {
        tone: 'amber',
        chip: 'ENDING',
        title,
        when: seat?.periodEnd ? `Ends ${dateOnly(seat.periodEnd)} · won’t renew` : 'Won’t renew',
        note: 'Cancelled: protection runs to the end of the period you paid for. Resume it in the billing portal.',
        action: 'manage',
      };
    case 'ended':
      return {
        tone: 'red',
        chip: 'ENDED',
        title: interval ? `${name} · ended` : 'Plan ended',
        when: seat?.periodEnd ? `Ended ${dateOnly(seat.periodEnd)}` : 'Ended',
        note: 'This MetaTrader account is not protected. Choose a plan and it is back on straight away.',
        action: 'upgrade',
      };
    default:
      return {
        tone: 'red',
        chip: 'NO PLAN',
        title: 'No plan yet',
        when: 'Not protected',
        note: 'Each plan covers this one MetaTrader account.',
        action: 'upgrade',
      };
  }
}

/** One short line for the list under Pro: "3-day pass · ends tomorrow at 14:12 IST". */
export function mtPlanLine(seat) {
  const v = mtPlanView(seat);
  const name = seat?.freeTrial ? 'Free trial' : MT_INTERVAL_NAME[seat?.interval] ?? v.title;
  return `${name} · ${v.when.charAt(0).toLowerCase()}${v.when.slice(1)}`;
}
