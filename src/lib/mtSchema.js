import { MT_SEAT_PRICES } from './mtPricing';
import { BAND_A_COUNTRIES } from './priceBands';

/**
 * MetaTrader's own prices for Google (4 Dec 2026). The site-wide
 * SoftwareApplication in index.html lists Pro, the crypto and Exness plan, so
 * without this a MetaTrader page told Google "$29 / $75 / $249", which is Pro.
 *
 * Same rules as the Pro markup: band A in US dollars (eligibleRegion = band A),
 * India in rupees, band B not marked up, so a US searcher never sees the
 * lower price. Dollar prices are before tax (Dodo adds it); rupees include GST.
 */
const SITE = 'https://tradeguardx.com';
const TERMS = [
  ['monthly', 'P1M', 'Monthly'],
  ['quarterly', 'P3M', 'Quarterly'],
  ['yearly', 'P1Y', 'Yearly'],
];

function offer(band, [iv, duration, label]) {
  const inr = band === 'in';
  const price = String(MT_SEAT_PRICES[band][iv]);
  const currency = inr ? 'INR' : 'USD';
  return {
    '@type': 'Offer',
    name: `MetaTrader plan — ${label.toLowerCase()}, per account`,
    url: `${SITE}/metatrader`,
    price,
    priceCurrency: currency,
    priceSpecification: {
      '@type': 'UnitPriceSpecification',
      price,
      priceCurrency: currency,
      billingDuration: duration,
      valueAddedTaxIncluded: inr,
    },
    eligibleRegion: inr ? ['IN'] : [...BAND_A_COUNTRIES].sort(),
  };
}

export const MT_SOFTWARE_LD = {
  '@type': 'SoftwareApplication',
  '@id': `${SITE}/metatrader#software`,
  name: 'TradeGuardX for MetaTrader 4 & 5',
  description:
    'A server-side kill switch for MetaTrader 4 and 5 accounts at any broker: daily loss limit, max trades and a manual lock, enforced on desktop, phone and web terminals. One plan per MetaTrader account.',
  url: `${SITE}/metatrader`,
  applicationCategory: 'FinanceApplication',
  applicationSubCategory: 'Trading risk management',
  operatingSystem: 'Web',
  publisher: { '@id': `${SITE}/#organization` },
  offers: [...TERMS.map((t) => offer('a', t)), ...TERMS.map((t) => offer('in', t))],
};
