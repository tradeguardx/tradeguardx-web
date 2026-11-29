import { afterEach, describe, expect, it } from 'vitest';
import { detectCountry, guessCountrySync, mirroredCountry, onMirrorCountry, setMirrorCountry } from './geo';
import { bandForCountry, detectBand, bandSync } from './priceBands';
import { zoneCountryCode } from './userZone';

/* Mirror shows the CUSTOMER's prices (29 Nov 2026): the owner, in India,
   mirrored a Dominican customer on US$15 Pro and saw rupee prices. */
describe('mirror country override', () => {
  afterEach(() => setMirrorCountry(null));

  it('the customer zone gives their country and band', () => {
    expect(zoneCountryCode('America/Santo_Domingo')).toBe('DO');
    expect(bandForCountry('DO')).toBe('b');
  });

  it('while mirroring, every lookup answers with the customer country', async () => {
    setMirrorCountry('DO');
    expect(mirroredCountry()).toBe('DO');
    expect(guessCountrySync()).toBe('DO');
    expect(await detectCountry()).toBe('DO');
    expect(bandSync()).toBe('b');
    expect(await detectBand()).toBe('b');
  });

  it('never writes the customer country into the operator’s saved location', () => {
    const before = JSON.stringify({ ...localStorage });
    setMirrorCountry('DO');
    guessCountrySync();
    expect(JSON.stringify({ ...localStorage })).toBe(before);
  });

  it('clearing it hands the lookups back to the operator, and listeners hear both', () => {
    const heard = [];
    const off = onMirrorCountry((c) => heard.push(c));
    setMirrorCountry('do');
    setMirrorCountry(null);
    off();
    expect(heard).toEqual(['DO', null]);
    expect(mirroredCountry()).toBeNull();
    expect(guessCountrySync()).not.toBe('DO');
  });

  it('rejects anything that is not a country code', () => {
    setMirrorCountry('Dominican Republic');
    expect(mirroredCountry()).toBeNull();
  });
});
