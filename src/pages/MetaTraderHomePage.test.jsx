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
    expect(document.title).toBe('Trading Kill Switch for MT5 & MT4 — TradeGuardX');
    const desc = document.querySelector('meta[name="description"]')?.getAttribute('content');
    if (desc) expect(desc.length).toBeGreaterThanOrEqual(110);
    const graph = JSON.parse(document.getElementById('page-schema').textContent)['@graph'];
    const ld = graph.find((n) => n['@type'] === 'FAQPage');
    expect(ld.mainEntity.map((q) => q.name)).toEqual(MT_FAQ.map((f) => f.q));
    // The MT5 setup video is marked up too (29 Nov 2026).
    const video = graph.find((n) => n['@type'] === 'VideoObject');
    expect(video.embedUrl).toContain('VTbgupptiak');
    expect(video.duration).toBe('PT2M28S');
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

  it('offers the free day, not a paid pass (owner, 8 Dec 2026)', () => {
    const { container } = renderPage();
    expect(container.querySelector('.hero-ctas').textContent).toMatch(/Start free trial/);
    expect(container.querySelector('#get-started').textContent).toMatch(/free for a day/);
    expect(container.querySelector('#get-started').textContent).not.toMatch(/pass/i);
  });

  it('shows the seven-rules video in the rules section', () => {
    const { container } = renderPage();
    const v = container.querySelector('#rules video');
    expect([...v.querySelectorAll('source')].map((s) => s.getAttribute('src')).join(' ')).toMatch(/tgx-seven-rules-web.*tgx-seven-rules-mobile-911e6bf6/);
    expect(v.hasAttribute('muted') && v.hasAttribute('playsinline')).toBe(true);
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

  it('India pays in rupees (owner, 4 Dec 2026)', async () => {
    country = 'IN';
    const { container } = renderPage();
    await waitFor(() => expect(price(container, 'monthly')).toBe('₹2,499'));
    expect(price(container, 'quarterly')).toBe('₹6,499');
    expect(price(container, 'yearly')).toBe('₹21,999');
    expect(container.querySelector('[data-mt-plan="yearly"][data-field="perMonth"]').textContent).toBe('₹1,833');
    expect(container.querySelector('[data-mt-pass]')).toBeNull();
    expect(container.querySelector('[data-mt-currency]').textContent).toBe('rupees');
  });
});
