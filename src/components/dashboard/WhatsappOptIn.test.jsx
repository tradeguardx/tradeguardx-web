import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

const api = vi.hoisted(() => ({
  getMyWhatsapp: vi.fn(),
  connectWhatsapp: vi.fn(),
  updateWhatsapp: vi.fn(),
  disconnectWhatsapp: vi.fn(),
  sendWhatsappTest: vi.fn(),
  isWhatsappNotConfigured: (e) => e?.status === 503,
  whatsappErrorCode: (e) => e?.details?.error?.code ?? null,
}));
vi.mock('../../api/whatsappApi', () => api);
const { numberFromLink, POLL_MS } = await import('../../hooks/useWhatsapp');

const { WhatsappCard } = await import('./WhatsappOptIn');

const OFF = { configured: true, status: 'off', phone: null, alerts: false, marketing: false, pending: null, confirmedAt: null };
const LINK = 'https://wa.me/919800012345?text=Confirm%20TGX-AB12CD';

/** Let pending promises (mocked API calls) settle under fake timers. */
async function flush() {
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
}

describe('WhatsApp opt-in card', () => {
  let fakeTab;
  beforeEach(() => {
    vi.clearAllMocks();
    fakeTab = { closed: false, opener: {}, location: { href: '' }, close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue(fakeTab);
  });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('renders nothing when WhatsApp is not configured', async () => {
    api.getMyWhatsapp.mockResolvedValue({ configured: false });
    const { container } = render(<WhatsappCard accessToken="t" />);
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

  it('alerts start ticked, offers unticked, and connect sends exactly what was ticked', async () => {
    api.getMyWhatsapp.mockResolvedValue(OFF);
    api.connectWhatsapp.mockResolvedValue({ code: 'TGX-AB12CD', link: LINK, expiresAt: new Date(Date.now() + 30 * 60e3).toISOString() });
    render(<WhatsappCard accessToken="t" />);

    const alerts = await screen.findByRole('checkbox', { name: /risk alerts to me on WhatsApp/i });
    const offers = screen.getByRole('checkbox', { name: /offers and news/i });
    expect(alerts).toHaveAttribute('aria-checked', 'true');
    expect(offers).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(alerts); // untick: nothing selected
    expect(screen.getByText(/Reply STOP anytime/)).toBeInTheDocument();

    // Nothing ticked: says so and does not call the service.
    fireEvent.click(screen.getByRole('button', { name: 'Confirm on WhatsApp' }));
    expect(await screen.findByText('Pick at least one.')).toBeInTheDocument();
    expect(api.connectWhatsapp).not.toHaveBeenCalled();

    fireEvent.click(alerts);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm on WhatsApp' }));
    await flush();
    expect(api.connectWhatsapp).toHaveBeenCalledWith(expect.objectContaining({ alerts: true, marketing: false }));
    // The pre-opened tab is pointed at the wa.me link.
    expect(fakeTab.location.href).toBe(LINK);

    expect(await screen.findByText(/Waiting for your WhatsApp message/)).toBeInTheDocument();
    expect(screen.getByText('TGX-AB12CD')).toBeInTheDocument();
    expect(screen.getByText('+919800012345')).toBeInTheDocument();
    expect(screen.getByText('Confirm TGX-AB12CD')).toBeInTheDocument();
  });

  it('polls every 3 s while waiting and stops once active', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    api.getMyWhatsapp.mockResolvedValueOnce(OFF);
    api.connectWhatsapp.mockResolvedValue({ code: 'TGX-AB12CD', link: LINK, expiresAt: Date.now() + 30 * 60e3 });
    render(<WhatsappCard accessToken="t" />);
    await flush();

    fireEvent.click(screen.getByRole('checkbox', { name: /offers and news/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm on WhatsApp' }));
    await flush();
    expect(api.connectWhatsapp).toHaveBeenCalledWith(expect.objectContaining({ alerts: true, marketing: true }));
    expect(api.getMyWhatsapp).toHaveBeenCalledTimes(1);

    api.getMyWhatsapp.mockResolvedValue({ ...OFF, status: 'pending' });
    await act(async () => { await vi.advanceTimersByTimeAsync(POLL_MS); });
    expect(api.getMyWhatsapp).toHaveBeenCalledTimes(2);

    api.getMyWhatsapp.mockResolvedValue({ ...OFF, status: 'active', phone: '+919800012345', marketing: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(POLL_MS); });
    expect(api.getMyWhatsapp).toHaveBeenCalledTimes(3);
    expect(screen.getByText('On')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send test message' })).toBeInTheDocument();

    // Stopped: no more polls.
    await act(async () => { await vi.advanceTimersByTimeAsync(POLL_MS * 5); });
    expect(api.getMyWhatsapp).toHaveBeenCalledTimes(3);
  });

  it('stops polling when the code expires', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    api.getMyWhatsapp.mockResolvedValueOnce(OFF);
    api.connectWhatsapp.mockResolvedValue({ code: 'TGX-AB12CD', link: LINK, expiresAt: Date.now() + 5000 });
    render(<WhatsappCard accessToken="t" />);
    await flush();
    // Alerts are ticked by default.
    fireEvent.click(screen.getByRole('button', { name: 'Confirm on WhatsApp' }));
    await flush();

    api.getMyWhatsapp.mockResolvedValue({ ...OFF, status: 'pending' });
    await act(async () => { await vi.advanceTimersByTimeAsync(POLL_MS * 4); });
    const calls = api.getMyWhatsapp.mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(POLL_MS * 4); });
    expect(api.getMyWhatsapp).toHaveBeenCalledTimes(calls);
    expect(screen.getByText(/That code ran out/)).toBeInTheDocument();
  });

  it('hides itself when connect answers 503 not configured', async () => {
    api.getMyWhatsapp.mockResolvedValue(OFF);
    api.connectWhatsapp.mockRejectedValue({ status: 503, details: { error: { code: 'WHATSAPP_NOT_CONFIGURED' } } });
    const { container } = render(<WhatsappCard accessToken="t" />);
    await screen.findByRole('checkbox', { name: /risk alerts/i }); // ticked by default
    fireEvent.click(screen.getByRole('button', { name: 'Confirm on WhatsApp' }));
    await flush();
    expect(fakeTab.close).toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });

  it('when on: switches patch, test message and disconnect work', async () => {
    const ON = { ...OFF, status: 'active', phone: '+919800012345', alerts: true, marketing: false };
    api.getMyWhatsapp.mockResolvedValue(ON);
    api.updateWhatsapp.mockResolvedValue({ ...ON, marketing: true });
    api.sendWhatsappTest.mockRejectedValue({ status: 429, details: { error: { code: 'TOO_SOON' } } });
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
