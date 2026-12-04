/**
 * MetaTrader seat prices, per MT account (owner). A DISPLAY copy: the Dodo
 * products in payments-service config/mtProducts.ts decide what is charged.
 *
 *   band A (the 48 listed in priceBands.js): $39 / $99 / $349, pass $5
 *   band B (everyone else, LATAM included):  $29 / $75 / $249, pass $5
 *   India, in rupees (owner, 4 Dec 2026):    ₹2,499 / ₹6,499 / ₹21,999, pass ₹399 (pass $7→$5, ₹599→₹399: owner, 4 Dec 2026)
 *
 * Every MT price on the site goes through mtMoney / mtPassPrice / perMonth
 * here, so a band never shows one currency's number with the other's sign.
 */
export const MT_SEAT_PRICES = {
  a: { monthly: 39, quarterly: 99, yearly: 349 },
  b: { monthly: 29, quarterly: 75, yearly: 249 },
  in: { monthly: 2499, quarterly: 6499, yearly: 21999 },
};
const PASS = { a: 5, b: 5, in: 399 };
/** USD pass price (bands A and B). Use mtPassPrice(band) wherever the band is known. */
export const MT_PASS_PRICE = 5;

/** 'a' | 'b' | 'in' for any band value; unknown reads as band A (list price), like checkout. */
export function mtBandKey(band) {
  return band === 'in' ? 'in' : band === 'b' ? 'b' : 'a';
}

export function mtPricesFor(band) {
  return MT_SEAT_PRICES[mtBandKey(band)];
}

export function mtPassPrice(band) {
  return PASS[mtBandKey(band)];
}

export function mtCurrency(band) {
  return mtBandKey(band) === 'in' ? 'INR' : 'USD';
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
