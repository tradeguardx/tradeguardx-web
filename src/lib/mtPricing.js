/**
 * MetaTrader seat prices, per MT account (owner). A DISPLAY copy: the Dodo
 * products in payments-service config/mtProducts.ts decide what is charged.
 *
 *   band A (the 48 listed in priceBands.js): $39 / $99 / $349, pass $5
 *   band B (everyone else, LATAM included):  $29 / $75 / $249, pass $5
 *   India, in rupees, GST included:          ₹2,499 / ₹6,499 / ₹21,999, pass ₹499
 *
 * Back to these on 5 Dec 2026 (owner: "go back to original pricing ... just
 * amend the Indian pricing"), after a day at $30/$79/$279, $25/$65/$239,
 * ₹1,999/₹5,499/₹19,999 plus GST. The pass stays $5 / ₹499 (was $7 / ₹599). Floor: MetaApi costs $10–12 per account a month, so
 * every plan, yearly included, keeps about $4–5 a month after tax and fees.
 *
 * Every MT price on the site goes through mtMoney / mtPassPrice / perMonth
 * here, so a band never shows one currency's number with the other's sign.
 *
 * The 3-day pass is RETIRED (owner, 8 Dec 2026): the free day (1 day, no card,
 * one per person) covers a trader's first MetaTrader account instead. The
 * pass price stays only so billing can still name a pass bought before then
 * (lib/mtBilling, BillingPage). Never offer it on a page.
 */
export const MT_SEAT_PRICES = {
  a: { monthly: 39, quarterly: 99, yearly: 349 },
  b: { monthly: 29, quarterly: 75, yearly: 249 },
  in: { monthly: 2499, quarterly: 6499, yearly: 21999 },
};
const PASS = { a: 5, b: 5, in: 499 }; // what a pass cost when last sold (retired 8 Dec 2026)

/** 'a' | 'b' | 'in' for any band value; unknown reads as band A (list price), like checkout. */
export function mtBandKey(band) {
  return band === 'in' ? 'in' : band === 'b' ? 'b' : 'a';
}

export function mtPricesFor(band) {
  return MT_SEAT_PRICES[mtBandKey(band)];
}

/** A retired pass's price, for billing history only. */
export function mtPassPrice(band) {
  return PASS[mtBandKey(band)];
}

export function mtCurrency(band) {
  return mtBandKey(band) === 'in' ? 'INR' : 'USD';
}

/**
 * Tax (owner, 4 Dec 2026): dollar prices are BEFORE tax, so Dodo adds any
 * sales tax or VAT the buyer's country charges at checkout (the USD products
 * are tax_inclusive: false). Rupee prices are the full price: nothing is
 * added at checkout, whoever sells it (Razorpay or Dodo).
 */
export function mtTaxText(band) {
  return mtBandKey(band) === 'in' ? 'no extra charges' : 'plus tax';
}

/** "₹2,499" / "$29" / "$29.08". */
export function mtMoney(n, band) {
  if (!Number.isFinite(n)) return '';
  if (mtBandKey(band) === 'in') return `₹${Math.round(n).toLocaleString('en-IN')}`;
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
}

/** Per-month figure for longer plans: "$29.08", or "₹1,833" (rupees round to whole). */
export function perMonth(total, months, band) {
  const v = total / months;
  return mtMoney(mtBandKey(band) === 'in' ? Math.round(v) : v, band);
}
