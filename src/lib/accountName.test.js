import { describe, expect, it } from 'vitest';
import { randomAccountName } from './accountName';

describe('randomAccountName', () => {
  it('is the exchange plus a word', () => {
    expect(randomAccountName('Delta', [], () => 0)).toBe('Delta Falcon');
  });
  it('never repeats one of their names', () => {
    expect(randomAccountName('Delta', ['delta falcon'], () => 0)).toBe('Delta Atlas');
  });
  it('still finds a free name when every word is taken', () => {
    const words = ['Falcon', 'Atlas', 'Orion', 'Nova', 'Comet', 'Summit', 'Harbor', 'Cedar', 'Aurora', 'Vertex', 'Zenith', 'Lynx', 'Ember', 'Granite', 'Willow', 'Sterling'];
    expect(randomAccountName('Delta', words.map((w) => `Delta ${w}`), () => 0)).toBe('Delta Falcon 2');
  });
});
