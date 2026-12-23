import { describe, expect, it } from 'vitest';
import { ruleTitle, withRuleTitles } from './ruleNames';

describe('rule names', () => {
  it('reads as a sentence, not a table label', () => {
    expect(ruleTitle('close-after-losses', 'Close After N Losses')).toBe('Break after losses in a row');
    expect(ruleTitle('minimum-hold', 'Minimum Hold (Anti–Early Close)')).toBe('Minimum hold time');
  });
  it('keeps the row name for a rule it has not met', () => {
    expect(ruleTitle('brand-new', 'Brand New Rule')).toBe('Brand New Rule');
  });
  it('renames templates and leaves the rest of the bundle alone', () => {
    const b = { templates: [{ slug: 'daily-loss', name: 'Daily Loss Protection', definition: { fields: [] } }], instances: [{ templateSlug: 'daily-loss' }], isRetail: true };
    const out = withRuleTitles(b);
    expect(out.templates[0].name).toBe('Daily loss protection');
    expect(out.templates[0].definition).toBe(b.templates[0].definition);
    expect(out.instances).toBe(b.instances);
    expect(withRuleTitles(null)).toBeNull();
  });
});
