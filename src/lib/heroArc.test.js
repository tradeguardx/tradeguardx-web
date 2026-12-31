import { describe, expect, it } from 'vitest';
import { arcPlaces, placeArcTiles } from './heroArc';

const IN = ['XM', 'Vantage', 'HFM', 'Octa'];

describe('hero arc', () => {
  it('India: Delta in the middle of nine, balanced either side', () => {
    const p = arcPlaces(IN, 'in');
    expect(Object.keys(p)).toHaveLength(9);
    expect(p.delta.do).toBe(0);
    expect(p.delta.po).toBe(0);
    expect(Object.values(p).reduce((s, t) => s + t.do, 0)).toBe(0);
  });

  it('phone: the five venues on the first row, brokers after the row break', () => {
    const p = arcPlaces(IN, 'in');
    for (const t of ['delta', 'coindcx', 'mt', 'shark', 'exness']) expect(p[t].p).toBeLessThan(50);
    for (const t of IN) expect(p[t].p).toBeGreaterThan(50);
  });

  it('outside India: no Indian exchange is placed', () => {
    const p = arcPlaces(['XM', 'Equiti', 'CFI'], 'global');
    expect(Object.keys(p).sort()).toEqual(['CFI', 'Equiti', 'XM', 'exness', 'mt']);
  });

  it('four tiles (US) stay on one phone row', () => {
    const p = arcPlaces(['OANDA', 'FOREX.com'], 'global');
    expect(Object.values(p).every((t) => t.p < 50)).toBe(true);
    expect(placeArcTiles('<a data-tile="FOREX.com"></a>', ['OANDA', 'FOREX.com'], 'global')).toContain('--n:9');
  });

  it('keeps a broker\'s colour and leaves unplaced tiles alone', () => {
    const html = placeArcTiles('<a data-tile="XM" style="--b:#f00"></a><a data-tile="delta"></a>', ['XM'], 'global');
    expect(html).toContain('style="--b:#f00;--d:');
    expect(html).toContain('<a data-tile="delta"></a>');
  });
});
