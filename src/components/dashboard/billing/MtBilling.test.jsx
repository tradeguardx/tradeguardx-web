import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const checkout = vi.fn(async () => ({ checkoutUrl: 'https://checkout.example/x' }));
const portal = vi.fn(async () => ({ portalUrl: 'https://portal.example/x' }));
vi.mock('../../../api/paymentsApi', () => ({ createCheckoutSession: (...a) => checkout(...a), openBillingPortal: (...a) => portal(...a) }));

const { MtPlanPanel, MtPlansList } = await import('./MtBilling');

/** A stand-in window.location whose assign() we can watch (jsdom's cannot be spied on). */
function stubLocation() {
  const real = window.location;
  const assign = vi.fn();
  Object.defineProperty(window, 'location', { configurable: true, value: { ...real, assign } });
  return { assign, restore: () => Object.defineProperty(window, 'location', { configurable: true, value: real }) };
}

const meta = (mtSeat) => ({ id: 'acc-mt', name: 'Meta 5', propFirmSlug: 'mt', mtSeat });

describe('MtPlanPanel', () => {
  it('on a pass: shows the pass, never Pro, and upgrades this account through the MT checkout', async () => {
    const { assign, restore } = stubLocation();
    render(<MtPlanPanel account={meta({ state: 'pass', periodEnd: null, interval: 'pass', band: 'b' })} accessToken="t" proActive otherAccounts={1} />);
    expect(screen.getByText('3-day pass · $7')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Pro · Monthly|\$15/);
    expect(document.body.textContent).toMatch(/Your Pro plan covers your other account/);
    fireEvent.click(document.querySelector('[data-mt-upgrade="monthly"]'));
    await waitFor(() => expect(checkout).toHaveBeenCalledWith({ accessToken: 't', planSlug: 'mt', interval: 'monthly', tradingAccountId: 'acc-mt' }));
    expect(assign).toHaveBeenCalledWith('https://checkout.example/x');
    restore();
  });

  it('on a monthly plan: shows renewal and opens the billing portal to manage it', async () => {
    const { assign, restore } = stubLocation();
    render(<MtPlanPanel account={meta({ state: 'active', periodEnd: new Date(Date.UTC(2026, 11, 29)).toISOString(), interval: 'monthly', band: 'b' })} accessToken="t" />);
    expect(screen.getByText('Monthly · $29/month')).toBeTruthy();
    expect(document.querySelector('[data-mt-upgrade]')).toBeNull();
    fireEvent.click(document.querySelector('[data-mt-manage]'));
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://portal.example/x'));
    restore();
  });
});

describe('MtPlansList', () => {
  it('lists only MetaTrader accounts that have a plan', () => {
    const { container } = render(
      <MtPlansList
        accounts={[
          { id: 'c', name: 'Davis', propFirmSlug: 'exness' },
          meta({ state: 'pass', periodEnd: null, interval: 'pass' }),
          { id: 'n', name: 'New MT', propFirmSlug: 'mt', mtSeat: { state: 'none', periodEnd: null } },
        ]}
        onOpen={() => {}}
      />,
    );
    expect(container.textContent).toContain('Meta 5');
    expect(container.textContent).not.toContain('Davis');
    expect(container.textContent).not.toContain('New MT');
  });

  it('renders nothing when there are no MetaTrader plans', () => {
    const { container } = render(<MtPlansList accounts={[{ id: 'c', name: 'Davis', propFirmSlug: 'exness' }]} />);
    expect(container.innerHTML).toBe('');
  });
});
