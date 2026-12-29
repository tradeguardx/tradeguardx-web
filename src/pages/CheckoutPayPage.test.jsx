import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const fetchDeal = vi.fn();
const confirm = vi.fn();
vi.mock('../api/paymentsApi', () => ({ fetchRazorpayCheckout: (...a) => fetchDeal(...a), confirmRazorpayCheckout: (...a) => confirm(...a) }));
import CheckoutPayPage from './CheckoutPayPage';

const DEAL = { keyId: 'rzp_test_x', subscriptionId: 'sub_1', mode: 'pay', payable: true, interval: 'monthly', amount: 1299, firstChargeAt: null, success: '/dashboard/billing?checkout=success', cancel: '/dashboard/billing?checkout=cancelled' };
let options;
const openWindow = vi.fn();
const replace = vi.fn();
const realLocation = window.location;
const show = (deal = {}) => {
  fetchDeal.mockResolvedValue({ ...DEAL, ...deal });
  render(<MemoryRouter initialEntries={['/checkout/pay#tok.sig']}><CheckoutPayPage /></MemoryRouter>);
};

beforeEach(() => {
  [fetchDeal, confirm, openWindow, replace].forEach((f) => f.mockReset());
  window.Razorpay = function Razorpay(o) { options = o; this.open = openWindow; };
  Object.defineProperty(window, 'location', { configurable: true, value: { ...realLocation, origin: 'http://localhost', replace } });
});
afterEach(() => {
  delete window.Razorpay;
  Object.defineProperty(window, 'location', { configurable: true, value: realLocation });
});

describe('the payment page', () => {
  it('opens Razorpay once by itself for the subscription in the link', async () => {
    show();
    await waitFor(() => expect(openWindow).toHaveBeenCalledTimes(1));
    expect(fetchDeal).toHaveBeenCalledWith({ token: 'tok.sig' });
    expect(options).toMatchObject({ key: 'rzp_test_x', subscription_id: 'sub_1' });
    expect(options.subscription_card_change).toBeUndefined();
    act(() => options.modal.ondismiss());
    expect(openWindow).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Pay ₹1,299' }));
    await waitFor(() => expect(openWindow).toHaveBeenCalledTimes(2));
  });

  it('confirms with the server, then goes where the server says', async () => {
    confirm.mockResolvedValue({ active: true, next: '/dashboard/setup?checkout=success' });
    show();
    await waitFor(() => expect(openWindow).toHaveBeenCalled());
    await act(() => options.handler({ razorpay_payment_id: 'pay_1', razorpay_signature: 's' }));
    expect(confirm).toHaveBeenCalledWith({ token: 'tok.sig', paymentId: 'pay_1', signature: 's' });
    expect(replace).toHaveBeenCalledWith('/dashboard/setup?checkout=success');
  });

  it('never tells someone who paid that it failed because we were slow', async () => {
    confirm.mockRejectedValue(Object.assign(new Error('timeout'), { status: 504 }));
    show();
    await waitFor(() => expect(openWindow).toHaveBeenCalled());
    await act(() => options.handler({ razorpay_payment_id: 'pay_1', razorpay_signature: 's' }));
    expect(replace).toHaveBeenCalledWith(DEAL.success);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('does not ask again for something already paid', async () => {
    show({ payable: false });
    await waitFor(() => expect(replace).toHaveBeenCalledWith(DEAL.success));
    expect(openWindow).not.toHaveBeenCalled();
  });

  it('says when the first charge is, for days already paid', async () => {
    show({ firstChargeAt: '2027-01-14T06:00:00Z', interval: 'yearly', amount: 8999 });
    expect(await screen.findByText(/The first ₹8,999 is taken on 14 Jan 2027, then every year\./)).toBeTruthy();
  });

  it('asks for a new card after a failed renewal', async () => {
    show({ mode: 'card' });
    await waitFor(() => expect(openWindow).toHaveBeenCalled());
    expect(options.subscription_card_change).toBe(true);
    expect(screen.getByText(/did not go through/)).toBeTruthy();
  });

  it('gives an expired link a way back', async () => {
    fetchDeal.mockRejectedValue(new Error('This payment link has expired. Choose your plan again.'));
    render(<MemoryRouter initialEntries={['/checkout/pay#x']}><CheckoutPayPage /></MemoryRouter>);
    expect((await screen.findByRole('alert')).textContent).toMatch(/expired/);
    expect(screen.getByRole('link', { name: 'Go to Plan & billing' }).getAttribute('href')).toBe('/dashboard/billing');
  });
});
