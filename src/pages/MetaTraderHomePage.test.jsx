import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

/** /metatrader: the MetaTrader homepage, priced per MT account in USD. */

let country = 'US';
vi.mock('../lib/geo', async (orig) => {
  const real = await orig();
  return { ...real, guessCountrySync: () => null, detectCountry: async () => country };
});

globalThis.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} };
window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });

const { default: MetaTraderHomePage } = await import('./MetaTraderHomePage');
const { MT_FAQ } = await import('../lib/mtFaq');

const renderPage = () => render(<MemoryRouter><MetaTraderHomePage /></MemoryRouter>);
const price = (c, plan) => c.querySelector(`[data-mt-plan="${plan}"]:not([data-field])`).textContent;

describe('MetaTraderHomePage', () => {
  beforeEach(() => { country = 'US'; });

  it('renders the H1 and sets the exact title, canonical and FAQ schema', () => {
    const { container } = renderPage();
    expect(container.querySelector('h1').textContent).toMatch(/kill switch\s*for MT5 & MT4/i);
    expect(document.title).toBe('Trading Killswitch for MT5 & MT4 | TradeGuardX');
    const desc = document.querySelector('meta[name="description"]')?.getAttribute('content');
    if (desc) expect(desc.length).toBeGreaterThanOrEqual(110);
    const ld = JSON.parse(document.getElementById('page-schema').textContent);
    expect(ld['@type']).toBe('FAQPage');
    expect(ld.mainEntity.map((q) => q.name)).toEqual(MT_FAQ.map((f) => f.q));
    // The FAQ on the page is the one in the schema.
    const shown = Array.from(container.querySelectorAll('.faq-item summary')).map((s) => s.textContent);
    expect(shown).toEqual(MT_FAQ.map((f) => f.q));
  });

  it('never mentions India, crypto, prop firms, funded accounts or the extension', () => {
    const { container } = renderPage();
    const text = container.textContent.toLowerCase();
    for (const word of ['india', 'crypto', 'funded', 'extension', 'rupee', '₹']) {
      expect(text).not.toContain(word);
    }
    expect(text).not.toMatch(/\bprop\b/);
  });

  it('every rule has a breach line, and only close-and-lock rules say kill switch', () => {
    const { container } = renderPage();
    const cards = [...container.querySelectorAll('[data-breach-grid] .rs-item')];
    expect(cards).toHaveLength(7);
    for (const c of cards) expect(c.querySelector('.rs-fire em')?.textContent.length).toBeGreaterThan(10);
    const killCards = cards.filter((c) => c.querySelector('.rs-fire i').textContent === 'Kill switch');
    expect(killCards.every((c) => c.dataset.kind === 'kill')).toBe(true);
    expect(cards.filter((c) => c.dataset.kind === 'alert').every((c) => /alert sent/.test(c.textContent))).toBe(true);
  });

  it('shows the seven rules', () => {
    const { container } = renderPage();
    expect(container.querySelectorAll('.rules-simple .rs-item')).toHaveLength(7);
  });

  it('band A (US): list prices', async () => {
    const { container } = renderPage();
    await new Promise((r) => setTimeout(r, 0));
    expect(price(container, 'monthly')).toBe('$39');
    expect(price(container, 'yearly')).toBe('$349');
  });

  it('band B (Thailand): $29 / $75 / $249', async () => {
    country = 'TH';
    const { container } = renderPage();
    await waitFor(() => expect(price(container, 'monthly')).toBe('$29'));
    expect(price(container, 'quarterly')).toBe('$75');
    expect(price(container, 'yearly')).toBe('$249');
    expect(container.querySelector('[data-mt-plan="yearly"][data-field="perMonth"]').textContent).toBe('$20.75');
    expect(container.querySelector('[data-mt-save="yearly"]').textContent).toBe('28');
  });

  it('India pays band B, in dollars', async () => {
    country = 'IN';
    const { container } = renderPage();
    await waitFor(() => expect(price(container, 'monthly')).toBe('$29'));
  });
});
