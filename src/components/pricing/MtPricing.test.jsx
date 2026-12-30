import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MtPricingCards, MtTrialStrip } from './MtPricing';
import { mtLines, MT_INCLUDED } from '../../lib/mtPricingContent';

const renderCards = (props) => render(<MemoryRouter><MtPricingCards {...props} /></MemoryRouter>);

describe('MetaTrader pricing on /pricing', () => {
  it('band A: $39 / $99 / $349 with savings against monthly', () => {
    expect(mtLines('a').map((l) => [l.price, l.savingsPct])).toEqual([[39, 0], [99, 15], [349, 25]]);
  });

  it('India pays in rupees, nothing added: ₹2,499 / ₹6,499 / ₹21,999 (owner, 5 Dec 2026)', () => {
    expect(mtLines('in').map((l) => [l.price, l.perMonth, l.savingsPct])).toEqual([[2499, '₹2,499', 0], [6499, '₹2,166', 13], [21999, '₹1,833', 27]]);
  });

  it('India cards are in rupees', () => {
    const { container } = renderCards({ band: 'in', signedIn: true });
    expect(container.textContent).toContain('₹21,999');
    expect(container.textContent).toContain('billed yearly in INR · no extra charges');
    expect(container.textContent).not.toContain('$');
  });

  it('cards show dollar prices and start the MetaTrader setup when signed in', () => {
    const { container } = renderCards({ band: 'a', signedIn: true });
    expect(container.querySelectorAll('[data-mt-card]')).toHaveLength(3);
    expect(container.textContent).toContain('$349');
    // Dollar prices are before tax; Dodo adds the buyer's sales tax or VAT (owner, 4 Dec 2026).
    expect(container.textContent).toContain('billed yearly in USD · plus tax');
    for (const a of container.querySelectorAll('a')) expect(a.getAttribute('href')).toBe('/dashboard/setup?new=1&venue=mt');
  });

  it('trial strip: the free day, no price, starts the MetaTrader setup (owner, 8 Dec 2026)', () => {
    const { container } = render(<MemoryRouter><MtTrialStrip signedIn /></MemoryRouter>);
    expect(container.textContent).toContain('1 day of everything, free');
    expect(container.textContent).toContain('No card');
    expect(container.textContent).not.toMatch(/\$|₹|3 days|pass/);
    expect(container.querySelector('[data-mt-trial-strip] a').getAttribute('href')).toBe('/dashboard/setup?new=1&venue=mt');
  });

  it('trial strip signed out goes to signup', () => {
    const { container } = render(<MemoryRouter><MtTrialStrip /></MemoryRouter>);
    expect(container.querySelector('[data-mt-trial-strip] a').getAttribute('href')).toBe('/signup');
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
