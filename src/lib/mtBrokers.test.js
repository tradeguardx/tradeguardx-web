import { describe, expect, it } from 'vitest';
import { MT_BROKERS, MT_BROKERS_HEADLINE, mtBrokerPillsHtml, mtBrokersFor, searchMtBrokers } from './mtBrokers';

describe('MetaTrader brokers we name', () => {
  it('names them outside India only (RBI alert list, 2 Dec 2026)', () => {
    expect(mtBrokersFor('global').map((b) => b.name)).toContain('XM');
    expect(mtBrokersFor('in')).toEqual([]);
    expect(mtBrokersFor(null).length).toBe(MT_BROKERS.length);
  });

  it('every headline name is in the list', () => {
    for (const n of MT_BROKERS_HEADLINE) expect(MT_BROKERS.some((b) => b.name === n)).toBe(true);
  });

  it('search ignores case and spaces', () => {
    expect(searchMtBrokers('icmar', 'global').map((b) => b.name)).toEqual(['IC Markets']);
    expect(searchMtBrokers('vANT', 'global').map((b) => b.name)).toEqual(['Vantage']);
    expect(searchMtBrokers('xm', 'in')).toEqual([]);
    expect(searchMtBrokers('', 'global')).toEqual([]);
  });

  it('renders the marquee pills', () => {
    expect(mtBrokerPillsHtml()).toContain('<li class="bm-pill">XM</li>');
  });

  it('never names a prop firm', () => {
    const banned = /ftmo|funded|prop|the5ers|topstep|fundednext/i;
    for (const b of MT_BROKERS) expect(banned.test(b.name)).toBe(false);
  });
});
