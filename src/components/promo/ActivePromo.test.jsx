import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

/**
 * The strip is driven by the API offer (useActiveOffer), never by env, and
 * says exactly what the coupon does.
 */

const state = { value: { ready: false, offer: null, band: null } };
vi.mock('../../hooks/useActiveOffer', () => ({ useActiveOffer: () => state.value }));
vi.mock('../../lib/foundingMember', () => ({ getFoundingMemberConfig: () => null }));
vi.mock('../../api/pricingApi', async () => {
  const { hookFrom } = await import('../../test/pricingMock');
  const getPricingPlans = async () => [{ slug: 'pro', name: 'Pro', priceMonthly: 1299, currency: 'INR', features: { primary: true } }];
  return { getPricingPlans, usePricingPlans: hookFrom(getPricingPlans) };
});

globalThis.ResizeObserver ??= class { observe() {} disconnect() {} };

const { default: ActivePromo } = await import('./ActivePromo');

const DIWALI = {
  code: 'DIWALI30', discountPct: 30, cycles: 1, intervals: ['monthly', 'quarterly', 'yearly'],
  audience: 'in', headline: 'DIWALI OFFER', title: null, theme: 'diwali', endsAt: Date.now() + 3 * 86400000,
};
const renderStrip = () => render(<MemoryRouter><ActivePromo /></MemoryRouter>);

beforeEach(() => {
  sessionStorage.clear();
  state.value = { ready: false, offer: null, band: null };
});

describe('ActivePromo', () => {
  it('shows nothing until the offer and band have answered', () => {
    renderStrip();
    expect(screen.queryByRole('region', { name: /promotion/i })).toBeNull();
  });

  it('shows nothing when there is no applicable offer', () => {
    state.value = { ready: true, offer: null, band: 'in' };
    renderStrip();
    expect(screen.queryByRole('region', { name: /promotion/i })).toBeNull();
  });

  it('says "first payment — any plan" for the Diwali offer, with the real first-month price', async () => {
    state.value = { ready: true, offer: DIWALI, band: 'in' };
    renderStrip();
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('30% off your first payment — any plan');
    expect(screen.getByText('DIWALI OFFER')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy code DIWALI30' })).toBeTruthy();
    expect(await screen.findByText('Pro from ₹909 for your first month')).toBeTruthy();
    expect(screen.getByText(/then ₹1,299\/mo/)).toBeTruthy();
  });

  it('says "first month" for a monthly-only first-payment offer', () => {
    state.value = { ready: true, offer: { ...DIWALI, intervals: ['monthly'], theme: null }, band: 'in' };
    renderStrip();
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(/^30% off your first month$/);
  });

  it('draws the Diwali sky only for theme diwali', () => {
    state.value = { ready: true, offer: DIWALI, band: 'in' };
    const { container, unmount } = renderStrip();
    expect(container.querySelector('[data-diwali-sky]')).not.toBeNull();
    expect(container.querySelector('[data-offer-theme="diwali"]')).not.toBeNull();
    unmount();
    state.value = { ready: true, offer: { ...DIWALI, theme: null }, band: 'in' };
    const again = renderStrip();
    expect(again.container.querySelector('[data-diwali-sky]')).toBeNull();
  });
});

describe('no layout shift (4 Dec 2026): the space index.html reserves', () => {
  const html = document.documentElement;
  beforeEach(() => {
    localStorage.clear();
    html.style.setProperty('--tg-promo-h', '76px');
    html.classList.add('tg-promo-space');
  });

  it('is left alone while the offer is still loading', () => {
    renderStrip();
    expect(html.classList.contains('tg-promo-space')).toBe(true);
    expect(html.style.getPropertyValue('--tg-promo-h')).toBe('76px');
  });

  it('is given back when there is no offer, and not reserved next visit', () => {
    state.value = { ready: true, offer: null, band: 'in' };
    renderStrip();
    expect(html.classList.contains('tg-promo-space')).toBe(false);
    expect(localStorage.getItem('tgx_promo_h')).toBe('0');
  });

  it('is set to the real strip height and remembered while it shows', () => {
    const spy = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(68);
    state.value = { ready: true, offer: DIWALI, band: 'in' };
    renderStrip();
    expect(screen.getByRole('region', { name: /promotion/i })).toBeTruthy();
    expect(html.classList.contains('tg-promo-space')).toBe(true);
    expect(html.style.getPropertyValue('--tg-promo-h')).toBe('68px');
    expect(localStorage.getItem('tgx_promo_h')).toBe('68');
    spy.mockRestore();
  });
});
