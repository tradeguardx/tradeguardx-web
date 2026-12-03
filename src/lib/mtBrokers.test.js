import { describe, expect, it } from 'vitest';
import { MT_BROKERS, MT_BROKERS_HEADLINE, mtBrokersFor, searchMtBrokers } from './mtBrokers';

describe('MetaTrader brokers we name', () => {
  it('names them everywhere, India included (owner, 2 Dec 2026)', () => {
    expect(mtBrokersFor('global').map((b) => b.name)).toContain('XM');
    expect(mtBrokersFor('in').length).toBe(MT_BROKERS.length);
    expect(mtBrokersFor(null).length).toBe(MT_BROKERS.length);
  });

  it('every headline name is in the list', () => {
    for (const n of MT_BROKERS_HEADLINE) expect(MT_BROKERS.some((b) => b.name === n)).toBe(true);
  });

  it('search ignores case and spaces', () => {
    expect(searchMtBrokers('icmar', 'global').map((b) => b.name)).toEqual(['IC Markets']);
    expect(searchMtBrokers('vANT', 'global').map((b) => b.name)).toEqual(['Vantage']);
    expect(searchMtBrokers('', 'global')).toEqual([]);
  });

  it('never names a prop firm', () => {
    const banned = /ftmo|funded|prop|the5ers|topstep|fundednext/i;
    for (const b of MT_BROKERS) expect(banned.test(b.name)).toBe(false);
  });
});

import catalogueFile from '../content/mtCatalogue.json';
import { brandOf, searchMtCatalogue } from './mtBrokers';

const catalogue = { brokers: catalogueFile.brokers.map(([company, mt4, mt5]) => ({ company, mt4, mt5 })) };

describe('MetaApi catalogue (src/content/mtCatalogue.json)', () => {
  it('every featured brand is in it, so we never advertise a broker that will not connect', () => {
    const missing = MT_BROKERS.filter((b) => !catalogue.brokers.some((e) => brandOf(e)?.name === b.name));
    expect(missing.map((b) => b.name)).toEqual([]);
  });

  it('search finds a brand once, with its companies counted', () => {
    const xm = searchMtCatalogue(catalogue, 'xm').filter((h) => h.brand?.name === 'XM');
    expect(xm).toHaveLength(1);
    expect(xm[0].companies).toBeGreaterThan(1);
  });

  it('finds an unlisted company by its server name', () => {
    const anyUnbranded = catalogue.brokers.find((e) => !brandOf(e) && (e.mt5[0] || e.mt4[0]));
    const server = (anyUnbranded.mt5[0] ?? anyUnbranded.mt4[0]).split('-')[0];
    expect(searchMtCatalogue(catalogue, server, 50).some((h) => h.company === anyUnbranded.company)).toBe(true);
  });
});

import { HERO_DEFAULT, MT_MORE_LABEL, heroBrokerChipsHtml, heroBrokersFor } from './mtBrokers';

describe('hero brokers by country', () => {
  it('UAE, Nigeria, Europe and India get their own; unknown gets the default', () => {
    expect(heroBrokersFor('AE')).toEqual(['XM', 'Equiti', 'CFI', 'Vantage', 'HFM']);
    for (const c of ['AE', 'NG', 'MY', 'BR', 'PK', 'DE', 'GB', 'US', null]) expect(heroBrokersFor(c)).not.toContain('Exness');
    expect(heroBrokersFor('NG')).toContain('HFM');
    expect(heroBrokersFor('DE')).not.toContain('Exness');
    expect(heroBrokersFor(null)).toEqual(HERO_DEFAULT.filter((n) => MT_BROKERS.some((b) => b.name === n)));
    expect(heroBrokersFor('IN')).toEqual(['XM', 'Vantage', 'HFM', 'Octa']);
    expect(heroBrokersFor(null, 'in')).toEqual(['XM', 'Vantage', 'HFM', 'Octa']);
    expect(heroBrokerChipsHtml('AE')).toContain('Equiti');
  });

  it('"+ 1,000+ more" stays true', () => {
    expect(catalogue.brokers.length).toBeGreaterThanOrEqual(Number(MT_MORE_LABEL.replace(/\D/g, '')));
  });
});

describe('the catalogue never lists a prop firm', () => {
  it('no funded / prop / evaluation names', () => {
    const bad = /fund|prop|ftmo|challenge|evaluat|5ers|topstep/i;
    const hits = catalogue.brokers.filter((e) => bad.test(e.company) || [...e.mt4, ...e.mt5].some((x) => bad.test(x)));
    expect(hits.map((e) => e.company)).toEqual([]);
  });
});

describe('every hero group names only featured brands in the catalogue', () => {
  it('no country gets a name that is not a featured brand', () => {
    for (const c of ['DE', 'GB', 'US', 'CA', 'AU', 'CH', 'TR', 'KZ', 'CN', 'JP', 'KR', 'AE', 'NG', 'MY', 'BR', 'IN', 'ZZ']) {
      const names = heroBrokersFor(c);
      expect(names.length, c).toBeGreaterThan(1);
      for (const n of names) expect(MT_BROKERS.some((b) => b.name === n), `${c}: ${n}`).toBe(true);
    }
  });
});

import { exnessChipHtml, exnessOffered } from './mtBrokers';

describe('Exness chip by country (3 Dec 2026)', () => {
  it('hidden where Exness takes no retail clients, shown elsewhere', () => {
    for (const c of ['ES', 'DE', 'FR', 'GB', 'US', 'CA']) expect(exnessOffered(c), c).toBe(false);
    for (const c of ['IN', 'AE', 'NG', 'BR', null]) expect(exnessOffered(c), String(c)).toBe(true);
    expect(exnessChipHtml('ES')).toBe('');
    expect(exnessChipHtml('AE')).toContain('Exness');
  });
});
