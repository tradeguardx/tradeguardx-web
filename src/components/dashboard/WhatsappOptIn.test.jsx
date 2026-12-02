import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../lib/geo', () => ({
  guessCountrySync: () => 'IN',
  detectCountry: () => Promise.resolve(null),
}));
const api = vi.hoisted(() => ({
  getMyWhatsapp: vi.fn(),
  connectWhatsapp: vi.fn(),
  sendWhatsappOtp: vi.fn(),
  verifyWhatsappOtp: vi.fn(),
  updateWhatsapp: vi.fn(),
  disconnectWhatsapp: vi.fn(),
  sendWhatsappTest: vi.fn(),
  isWhatsappNotConfigured: (e) => e?.status === 503,
  whatsappErrorCode: (e) => e?.details?.error?.code ?? null,
  whatsappRetryAfter: (e) => e?.details?.error?.retryAfter ?? null,
  whatsappAttemptsLeft: (e) => e?.details?.error?.attemptsLeft ?? null,
}));
vi.mock('../../api/whatsappApi', () => api);
const { numberFromLink, OTP_POLL_MS } = await import('../../hooks/useWhatsapp');

const { WhatsappCard } = await import('./WhatsappOptIn');

const OFF = { configured: true, status: 'off', phone: null, alerts: false, marketing: false, pending: null, otp: null, confirmedAt: null };
const ON = { ...OFF, status: 'active', phone: '+919876543210', alerts: true, marketing: false };
const SAVED = '+919876543210';
const LINK = 'https://wa.me/919800012345?text=Confirm%20TGX-AB12CD';
const inMin = (m) => new Date(Date.now() + m * 60e3).toISOString();
const err = (status, code, extra = {}) => ({ status, details: { error: { code, ...extra } } });

/** Let pending promises (mocked API calls) settle. */
async function flush() {
  await act(async () => { for (let i = 0; i < 5; i += 1) await Promise.resolve(); });
}

describe('WhatsApp opt-in card', () => {
  beforeEach(() => { vi.clearAllMocks(); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('renders nothing when WhatsApp is not configured', async () => {
    api.getMyWhatsapp.mockResolvedValue({ configured: false });
    const { container } = render(<WhatsappCard accessToken="t" savedPhone={SAVED} />);
    await flush();
    expect(api.getMyWhatsapp).toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing while loading or when the status call fails', async () => {
    let fail;
    api.getMyWhatsapp.mockReturnValue(new Promise((_, rej) => { fail = rej; }));
    const { container } = render(<WhatsappCard accessToken="t" />);
    expect(container).toBeEmptyDOMElement(); // loading: no verdict
    await act(async () => { fail(new Error('network')); });
    expect(container).toBeEmptyDOMElement();
  });

  it('send → code step → verify turns WhatsApp on', async () => {
    api.getMyWhatsapp.mockResolvedValue(OFF);
    api.sendWhatsappOtp.mockResolvedValue({ sentTo: SAVED, expiresAt: inMin(10), resendAfter: inMin(-1) });
    api.verifyWhatsappOtp.mockResolvedValue({ ...ON });
    render(<WhatsappCard accessToken="t" savedPhone={SAVED} />);

    const alerts = await screen.findByRole('checkbox', { name: /risk alerts and occasional offers/i });
    expect(alerts).toHaveAttribute('aria-checked', 'true');
    expect(screen.getAllByRole('checkbox')).toHaveLength(1); // one box covers alerts + offers
    expect(screen.getByText(/6-digit code to your WhatsApp to confirm/)).toBeInTheDocument();
    // The saved number is prefilled in the WhatsApp number field.
    expect(await screen.findByLabelText('WhatsApp number')).toHaveValue('98765 43210');

    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
    await flush();
    expect(api.sendWhatsappOtp).toHaveBeenCalledWith(expect.objectContaining({ phone: SAVED, alerts: true, marketing: true }));
    expect(screen.getByText(/We sent a 6-digit code to your WhatsApp/)).toBeInTheDocument();
    expect(screen.getByText('+91 98765 43210')).toBeInTheDocument();
    expect(screen.getByText('Waiting for code')).toBeInTheDocument();

    const box = screen.getByLabelText('6-digit code');
    expect(box).toHaveAttribute('inputmode', 'numeric');
    expect(box).toHaveAttribute('autocomplete', 'one-time-code');
    expect(box).toHaveAttribute('maxlength', '6');
    // Six digits submit by themselves.
    fireEvent.change(box, { target: { value: '123 456' } });
    await flush();
    expect(api.verifyWhatsappOtp).toHaveBeenCalledWith(expect.objectContaining({ code: '123456' }));
    expect(screen.getByText('On')).toBeInTheDocument();
    expect(screen.getByText(/WhatsApp alerts are on/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send test message' })).toBeInTheDocument();
  });

  it('nothing ticked: says so and sends no code', async () => {
    api.getMyWhatsapp.mockResolvedValue(OFF);
    render(<WhatsappCard accessToken="t" savedPhone={SAVED} />);
    fireEvent.click(await screen.findByRole('checkbox', { name: /risk alerts and occasional offers/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByText('Pick at least one.')).toBeInTheDocument();
    expect(api.sendWhatsappOtp).not.toHaveBeenCalled();
  });

  it('a wrong code says how many tries are left; an expired one says to send a new one', async () => {
    api.getMyWhatsapp.mockResolvedValue(OFF);
    api.sendWhatsappOtp.mockResolvedValue({ sentTo: SAVED, expiresAt: inMin(10), resendAfter: inMin(-1) });
    api.verifyWhatsappOtp.mockRejectedValueOnce(err(400, 'BAD_CODE', { attemptsLeft: 2 }));
    render(<WhatsappCard accessToken="t" savedPhone={SAVED} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Send code' }));
    await flush();

    const box = screen.getByLabelText('6-digit code');
    fireEvent.change(box, { target: { value: '111111' } });
    await flush();
    expect(screen.getByText('That code isn’t right — 2 tries left.')).toBeInTheDocument();
    expect(box).toHaveValue(''); // cleared for the next try

    api.verifyWhatsappOtp.mockRejectedValueOnce(err(410, 'CODE_EXPIRED'));
    fireEvent.change(box, { target: { value: '222222' } });
    await flush();
    expect(screen.getByText('That code expired. Send a new one.')).toBeInTheDocument();

    api.verifyWhatsappOtp.mockRejectedValueOnce(err(429, 'TOO_MANY_ATTEMPTS'));
    fireEvent.change(box, { target: { value: '333333' } });
    await flush();
    expect(screen.getByText('Too many wrong tries. Send a new code.')).toBeInTheDocument();
  });

  it('Resend is held back with a countdown until resendAfter', async () => {
    api.getMyWhatsapp.mockResolvedValue(OFF);
    render(<WhatsappCard accessToken="t" savedPhone={SAVED} />);
    const send = await screen.findByRole('button', { name: 'Send code' });

    vi.useFakeTimers({ shouldAdvanceTime: false });
    api.sendWhatsappOtp.mockResolvedValue({ sentTo: SAVED, expiresAt: inMin(10), resendAfter: new Date(Date.now() + 30e3).toISOString() });
    fireEvent.click(send);
    await flush();
    const resend = screen.getByRole('button', { name: 'Resend code in 0:30' });
    expect(resend).toBeDisabled();

    await act(async () => { await vi.advanceTimersByTimeAsync(10e3); });
    expect(screen.getByRole('button', { name: 'Resend code in 0:20' })).toBeDisabled();

    await act(async () => { await vi.advanceTimersByTimeAsync(21e3); });
    const ready = screen.getByRole('button', { name: 'Resend code' });
    expect(ready).toBeEnabled();
    fireEvent.click(ready);
    await flush();
    expect(api.sendWhatsappOtp).toHaveBeenCalledTimes(2);
    expect(api.sendWhatsappOtp).toHaveBeenLastCalledWith(expect.objectContaining({ phone: SAVED, alerts: true }));
  });

  it('TOO_SOON on resend counts down from retryAfter', async () => {
    api.getMyWhatsapp.mockResolvedValue(OFF);
    api.sendWhatsappOtp.mockResolvedValueOnce({ sentTo: SAVED, expiresAt: inMin(10), resendAfter: inMin(-1) });
    render(<WhatsappCard accessToken="t" savedPhone={SAVED} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Send code' }));
    await flush();
    api.sendWhatsappOtp.mockRejectedValueOnce(err(429, 'TOO_SOON', { retryAfter: 45 }));
    fireEvent.click(screen.getByRole('button', { name: 'Resend code' }));
    await flush();
    expect(screen.getByRole('button', { name: /Resend code in 0:4[45]/ })).toBeDisabled();
    expect(screen.getByText(/Wait 45 seconds/)).toBeInTheDocument();
  });

  it('when WhatsApp cannot reach the number, says so and lets them change it', async () => {
    api.getMyWhatsapp.mockResolvedValue(OFF);
    render(<WhatsappCard accessToken="t" savedPhone={SAVED} />);
    const send = await screen.findByRole('button', { name: 'Send code' });

    vi.useFakeTimers({ shouldAdvanceTime: false });
    api.sendWhatsappOtp.mockResolvedValue({ sentTo: SAVED, expiresAt: inMin(10), resendAfter: inMin(1) });
    fireEvent.click(send);
    await flush();
    expect(screen.getByLabelText('6-digit code')).toBeInTheDocument();

    api.getMyWhatsapp.mockResolvedValue({ ...OFF, status: 'pending', otp: { phone: SAVED, expiresAt: inMin(10), undeliverable: true } });
    await act(async () => { await vi.advanceTimersByTimeAsync(OTP_POLL_MS); });
    expect(screen.getByText(/We couldn’t reach/)).toHaveTextContent('We couldn’t reach +91 98765 43210 on WhatsApp. Check the number or use another.');
    expect(screen.queryByLabelText('6-digit code')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send code' })).toBeInTheDocument();
  });

  it('a send failure on our side (e.g. billing) is not blamed on the number', async () => {
    api.getMyWhatsapp.mockResolvedValue(OFF);
    render(<WhatsappCard accessToken="t" savedPhone={SAVED} />);
    const send = await screen.findByRole('button', { name: 'Send code' });

    vi.useFakeTimers({ shouldAdvanceTime: false });
    api.sendWhatsappOtp.mockResolvedValue({ sentTo: SAVED, expiresAt: inMin(10), resendAfter: inMin(1) });
    fireEvent.click(send);
    await flush();

    api.getMyWhatsapp.mockResolvedValue({ ...OFF, status: 'pending', otp: { phone: SAVED, expiresAt: inMin(10), undeliverable: false, sendFailed: true } });
    await act(async () => { await vi.advanceTimersByTimeAsync(OTP_POLL_MS); });
    expect(screen.getByText(/couldn’t send the code right now/)).toBeInTheDocument();
    expect(screen.queryByText(/We couldn’t reach/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('6-digit code')).toBeInTheDocument();
  });

  it('shows the undeliverable line on load too', async () => {
    api.getMyWhatsapp.mockResolvedValue({ ...OFF, otp: { phone: '+919800012345', expiresAt: inMin(5), undeliverable: true } });
    render(<WhatsappCard accessToken="t" savedPhone={SAVED} />);
    expect(await screen.findByText(/We couldn’t reach/)).toHaveTextContent('+91 98000 12345');
  });

  it('a reload with a code out goes straight to the code step', async () => {
    api.getMyWhatsapp.mockResolvedValue({ ...OFF, status: 'pending', otp: { phone: SAVED, expiresAt: inMin(5), undeliverable: false } });
    render(<WhatsappCard accessToken="t" />);
    expect(await screen.findByLabelText('6-digit code')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Change number' }));
    expect(screen.getByRole('button', { name: 'Send code' })).toBeInTheDocument();
  });

  it('hides itself when send answers 503 not configured', async () => {
    api.getMyWhatsapp.mockResolvedValue(OFF);
    api.sendWhatsappOtp.mockRejectedValue(err(503, 'WHATSAPP_NOT_CONFIGURED'));
    const { container } = render(<WhatsappCard accessToken="t" savedPhone={SAVED} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Send code' }));
    await flush();
    expect(container).toBeEmptyDOMElement();
  });

  it('"Didn’t get a code?" falls back to messaging us', async () => {
    const tab = { closed: false, opener: {}, location: { href: '' }, close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue(tab);
    api.getMyWhatsapp.mockResolvedValue(OFF);
    api.sendWhatsappOtp.mockResolvedValue({ sentTo: SAVED, expiresAt: inMin(10), resendAfter: inMin(1) });
    api.connectWhatsapp.mockResolvedValue({ code: 'TGX-AB12CD', link: LINK, expiresAt: inMin(30) });
    render(<WhatsappCard accessToken="t" savedPhone={SAVED} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Send code' }));
    await flush();
    fireEvent.click(screen.getByRole('button', { name: /Didn’t get a code\? Send us a WhatsApp message instead/ }));
    await flush();
    expect(api.connectWhatsapp).toHaveBeenCalledWith(expect.objectContaining({ alerts: true, marketing: true }));
    expect(tab.location.href).toBe(LINK);
    expect(screen.getByText(/Waiting for your WhatsApp message/)).toBeInTheDocument();
    expect(screen.getByText('TGX-AB12CD')).toBeInTheDocument();
  });

  it('when on: switches patch, test message and disconnect work', async () => {
    api.getMyWhatsapp.mockResolvedValue(ON);
    api.updateWhatsapp.mockResolvedValue({ ...ON, marketing: true });
    api.sendWhatsappTest.mockRejectedValue(err(429, 'TOO_SOON'));
    api.disconnectWhatsapp.mockResolvedValue({ status: 'off' });
    render(<WhatsappCard accessToken="t" />);

    fireEvent.click(await screen.findByRole('switch', { name: 'Offers and news' }));
    await flush();
    expect(api.updateWhatsapp).toHaveBeenCalledWith(expect.objectContaining({ marketing: true }));
    expect(screen.getByRole('switch', { name: 'Offers and news' })).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Send test message' }));
    expect(await screen.findByText('Wait a minute before sending another.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    await flush();
    expect(api.disconnectWhatsapp).toHaveBeenCalled();
    expect(screen.getByText('Off')).toBeInTheDocument();
  });

  it('reads the number from a wa.me link', () => {
    expect(numberFromLink(LINK)).toBe('+919800012345');
    expect(numberFromLink('https://api.whatsapp.com/send?phone=447400123456&text=x')).toBe('+447400123456');
    expect(numberFromLink('not a link')).toBeNull();
  });
});

describe('connected card wording', () => {
  it('formats the number and says what is sent from the switches', async () => {
    const { displayPhone, cardWhat } = await import('./WhatsappOptIn');
    expect(displayPhone('+919770239258')).toBe('+91 97702 39258');
    expect(displayPhone('+447911123456')).toBe('+44 7911123456');
    expect(cardWhat({ alerts: true, marketing: true })).toMatch(/risk alerts .* and occasional offers/);
    expect(cardWhat({ alerts: true, marketing: false })).toMatch(/^Only serious risk alerts/);
    expect(cardWhat({ alerts: false, marketing: true })).toMatch(/^Only occasional offers/);
    expect(cardWhat({ alerts: false, marketing: false })).toMatch(/nothing is sent/);
  });
});

