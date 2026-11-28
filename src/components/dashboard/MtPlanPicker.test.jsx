import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

const api = vi.hoisted(() => ({ startMtConnect: vi.fn(), getMtConnectStatus: vi.fn(), relinkMt: vi.fn(), searchMtServers: vi.fn(async () => []) }));
vi.mock('../../api/exchangeCredentialsApi', () => api);
const pay = vi.hoisted(() => ({ createCheckoutSession: vi.fn() }));
vi.mock('../../api/paymentsApi', () => pay);
const bands = vi.hoisted(() => ({ detectBand: vi.fn() }));
vi.mock('../../lib/priceBands', () => bands);

const { default: MtConnectFlow } = await import('./MtConnectFlow');

beforeEach(() => {
  vi.spyOn(window, 'open').mockReturnValue({ closed: false, close: vi.fn(), location: { href: '' } });
  const seatErr = Object.assign(new Error('Each MetaTrader account needs its own plan.'), { status: 402, details: { error: { code: 'MT_SEAT_REQUIRED' } } });
  api.startMtConnect.mockRejectedValue(seatErr);
  pay.createCheckoutSession.mockResolvedValue({ checkoutUrl: 'https://checkout.dodopayments.com/x' });
});
afterEach(() => vi.restoreAllMocks());

async function reachPicker() {
  render(<MtConnectFlow accountId="ta-1" accessToken="t" />);
  fireEvent.change(screen.getByLabelText('Broker server'), { target: { value: 'ICMarketsSC-MT5' } });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Enter password securely/ })); });
  await act(async () => {});
}

describe('MT plan picker (no seat yet)', () => {
  it('band B (LATAM) sees $29 / $75 / $249 and the $7 pass; choosing buys a seat FOR this MT account', async () => {
    bands.detectBand.mockResolvedValue('b');
    await reachPicker();
    expect(screen.getByText('Choose a plan for this MetaTrader account')).toBeTruthy();
    expect(screen.getByText('$29 a month')).toBeTruthy();
    expect(screen.getByText('$75 every 3 months')).toBeTruthy();
    expect(screen.getByText('$249 a year')).toBeTruthy();
    expect(screen.getByText('$7 for 3 days')).toBeTruthy();
    const assign = vi.fn();
    Object.defineProperty(window, 'location', { value: { ...window.location, assign }, writable: true });
    await act(async () => { fireEvent.click(screen.getByText('$29 a month')); });
    expect(pay.createCheckoutSession).toHaveBeenCalledWith(expect.objectContaining({ planSlug: 'mt', interval: 'monthly', tradingAccountId: 'ta-1' }));
    expect(assign).toHaveBeenCalledWith('https://checkout.dodopayments.com/x');
  });

  it('India sees band B prices ($29 / $75 / $249)', async () => {
    bands.detectBand.mockResolvedValue('in');
    await reachPicker();
    expect(screen.getByText('$29 a month')).toBeTruthy();
    expect(screen.getByText('$249 a year')).toBeTruthy();
  });

  it('band A sees $39 / $99 / $349', async () => {
    bands.detectBand.mockResolvedValue('a');
    await reachPicker();
    expect(screen.getByText('$39 a month')).toBeTruthy();
    expect(screen.getByText('$99 every 3 months')).toBeTruthy();
    expect(screen.getByText('$349 a year')).toBeTruthy();
  });
});
