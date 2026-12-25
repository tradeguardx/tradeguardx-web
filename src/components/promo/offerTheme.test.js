import { describe, it, expect } from 'vitest';
import { offerThemeName } from './ActivePromo';

describe('offerThemeName', () => {
  it('keeps the theme the admin set', () => {
    expect(offerThemeName({ code: 'XMAS10', theme: 'diwali' })).toBe('diwali');
  });
  it('reads a Christmas offer from its code', () => {
    for (const code of ['XMAS10', 'CHRISTMAS15', 'SANTA5', 'xmas20']) expect(offerThemeName({ code, theme: null })).toBe('christmas');
  });
  it('anything else has no theme', () => {
    expect(offerThemeName({ code: 'LEVELUP10', theme: null })).toBeNull();
    expect(offerThemeName(null)).toBeNull();
  });
});
