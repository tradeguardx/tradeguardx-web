import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MtPricingCards } from './MtPricing';
import { mtLines, MT_INCLUDED } from '../../lib/mtPricingContent';

const renderCards = (props) => render(<MemoryRouter><MtPricingCards {...props} /></MemoryRouter>);

describe('MetaTrader pricing on /pricing', () => {
  it('band A: $39 / $99 / $349 with savings against monthly', () => {
    expect(mtLines('a').map((l) => [l.price, l.savingsPct])).toEqual([[39, 0], [99, 15], [349, 25]]);
  });

  it('India pays band B in dollars', () => {
    expect(mtLines('in').map((l) => l.price)).toEqual([29, 75, 249]);
  });

  it('cards show dollar prices and start the MetaTrader setup when signed in', () => {
    const { container } = renderCards({ band: 'a', signedIn: true });
    expect(container.querySelectorAll('[data-mt-card]')).toHaveLength(3);
    expect(container.textContent).toContain('$349');
    expect(container.textContent).toContain('$7 one-time pass');
    for (const a of container.querySelectorAll('a')) expect(a.getAttribute('href')).toBe('/dashboard/setup?new=1&venue=mt');
  });

  it('signed out, every CTA goes to signup', () => {
    const { container } = renderCards({ band: 'b', signedIn: false });
    for (const a of container.querySelectorAll('a')) expect(a.getAttribute('href')).toBe('/signup');
  });

  it('never mentions the tax centre, prop firms or funded accounts', () => {
    const text = JSON.stringify(MT_INCLUDED).toLowerCase();
    for (const w of ['tax', 'prop', 'funded', 'extension']) expect(text).not.toContain(w);
  });
});
