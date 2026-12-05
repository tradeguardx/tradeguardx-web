/**
 * MetaTrader seat prices, per MT account (owner). A DISPLAY copy: the Dodo
 * products in payments-service config/mtProducts.ts decide what is charged.
 *
 *   band A (the 48 listed in priceBands.js): $30 / $79 / $279, pass $5
 *   band B (everyone else, LATAM included):  $25 / $65 / $239, pass $5
 *   India, in rupees:                        ₹1,999 / ₹5,499 / ₹19,999, pass ₹499
 *
 * Monthly $30 (A) / $25 (B) since 5 Dec 2026 (owner; were $29 / $24). Lowered 4 Dec 2026 (owner; were $39/$99/$349, $29/$75/$249, ₹2,499/₹6,499/
 * ₹21,999, pass $7/₹599). Floor: MetaApi costs $10–12 per account a month, so
 * every plan, yearly included, keeps about $4–5 a month after tax and fees.
 *
 * Every MT price on the site goes through mtMoney / mtPassPrice / perMonth
 * here, so a band never shows one currency's number with the other's sign.
 */
export const MT_SEAT_PRICES = {
  a: { monthly: 30, quarterly: 79, yearly: 279 },
  b: { monthly: 25, quarterly: 65, yearly: 239 },
  in: { monthly: 1999, quarterly: 5499, yearly: 19999 },
};
const PASS = { a: 5, b: 5, in: 499 }; // India pass ₹499 since 4 Dec 2026 (owner; was ₹399)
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

/**
 * Tax (owner, 4 Dec 2026): dollar prices are BEFORE tax, so Dodo adds any
 * sales tax or VAT the buyer's country charges at checkout (the USD products
 * are tax_inclusive: false). Since 5 Dec 2026 rupee prices are before GST
 * too (owner: "exclude tax for MT5 for india also"): Dodo adds 18% GST at
 * checkout and shows the total before payment.
 */
export function mtTaxText(band) {
  return mtBandKey(band) === 'in' ? 'plus GST' : 'plus tax';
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
