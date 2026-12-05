import { describe, it, expect } from 'vitest';
import { MT_SOFTWARE_LD } from './mtSchema';

describe('MetaTrader prices for Google', () => {
  it('band A dollars and India rupees both before tax, never band B or Pro prices', () => {
    const o = MT_SOFTWARE_LD.offers.map((x) => [x.priceCurrency, x.price, x.priceSpecification.billingDuration, x.priceSpecification.valueAddedTaxIncluded]);
    expect(o).toEqual([
      ['USD', '30', 'P1M', false], ['USD', '79', 'P3M', false], ['USD', '279', 'P1Y', false],
      ['INR', '1999', 'P1M', false], ['INR', '5499', 'P3M', false], ['INR', '19999', 'P1Y', false],
    ]);
    expect(MT_SOFTWARE_LD.offers[0].eligibleRegion).toContain('US');
    expect(MT_SOFTWARE_LD.offers[0].eligibleRegion).not.toContain('IN');
    expect(MT_SOFTWARE_LD.offers[3].eligibleRegion).toEqual(['IN']);
  });
});
