/**
 * MetaTrader seat prices, per MT account, USD (owner, 28 Nov 2026). A DISPLAY
 * copy: the Dodo products in payments-service config/mtProducts.ts decide what
 * is charged. India pays band B, in USD (owner, 28 Nov 2026).
 *
 *   band A (the 48 listed in priceBands.js): $39 / $99 / $349
 *   band B (everyone else, LATAM and India included): $29 / $75 / $249
 *   3-day pass (one per user):               $7
 */
export const MT_SEAT_PRICES = {
  a: { monthly: 39, quarterly: 99, yearly: 349 },
  b: { monthly: 29, quarterly: 75, yearly: 249 },
};
export const MT_PASS_PRICE = 7;

/** Prices for a band: India pays band B; unknown reads as band A (list price), like checkout. */
export function mtPricesFor(band) {
  return MT_SEAT_PRICES[band === 'b' || band === 'in' ? 'b' : 'a'];
}

/** "$29.08" style per-month figure for longer plans. */
export function perMonth(total, months) {
  const v = total / months;
  return Number.isInteger(v) ? `$${v}` : `$${v.toFixed(2)}`;
}
