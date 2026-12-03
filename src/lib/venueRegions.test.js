import { describe, it, expect } from 'vitest';
import { VENUE_REGIONS, regionForCountry, venueRegion, venueOfferedIn, splitByRegion, regionMarkup } from './venueRegions';

describe('venue regions (owner, 28 Nov 2026)', () => {
  it('crypto (Delta, CoinDCX, Shark) is India only for now; Exness everywhere (owner, 3 Dec 2026)', () => {
    expect(VENUE_REGIONS.coindcx).toBe('in');
    expect(VENUE_REGIONS.shark).toBe('in');
    expect(venueRegion('delta_india')).toBe('in');
    expect(venueRegion('bybit')).toBe('none');
    expect(venueRegion('exness')).toBeNull();
  });

  it('country → region; unknown stays null', () => {
    expect(regionForCountry('IN')).toBe('in');
    expect(regionForCountry('us')).toBe('global');
    expect(regionForCountry(null)).toBeNull();
  });

  it('matches suffixed ids by prefix, not by substring', () => {
    expect(venueRegion('coindcx_futures')).toBe('in');
    expect(venueRegion('sharkx')).toBeNull();
  });

  it('an unknown region sees every venue', () => {
    expect(venueOfferedIn('coindcx', null)).toBe(true);
    expect(venueOfferedIn('coindcx', 'global')).toBe(false);
    expect(venueOfferedIn('bybit', 'in')).toBe(false);
  });

  it('splits a list, keeping order', () => {
    const list = ['delta_india', 'coindcx', 'shark', 'exness', 'bybit'].map((brokerId) => ({ brokerId }));
    const [here, other] = splitByRegion(list, 'global', (v) => v.brokerId);
    expect(here.map((v) => v.brokerId)).toEqual(['exness']);
    // Bybit is offered in no region publicly (owner, 3 Dec 2026): "Other regions" only.
    expect(other.map((v) => v.brokerId)).toEqual(['delta_india', 'coindcx', 'shark', 'bybit']);
  });

  it('tags landing markup from the table', () => {
    expect(regionMarkup('<span data-venue="coindcx">x</span><span data-venue="delta">y</span>'))
      .toBe('<span data-venue="coindcx" data-geo="in">x</span><span data-venue="delta" data-geo="in">y</span>');
  });
});
