import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const geo = vi.hoisted(() => ({ guess: 'IN' }));
vi.mock('../../lib/geo', () => ({
  guessCountrySync: () => geo.guess,
  detectCountry: () => Promise.resolve(null),
}));
const api = vi.hoisted(() => ({
  fetchNotificationSettings: vi.fn(),
  updateNotificationSettings: vi.fn(),
}));
vi.mock('../../api/notificationsApi', () => api);
const wa = vi.hoisted(() => ({
  getMyWhatsapp: vi.fn(),
  connectWhatsapp: vi.fn(),
  updateWhatsapp: vi.fn(),
  disconnectWhatsapp: vi.fn(),
  sendWhatsappTest: vi.fn(),
  isWhatsappNotConfigured: () => false,
  whatsappErrorCode: () => null,
}));
vi.mock('../../api/whatsappApi', () => wa);
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1' }, session: { access_token: 't' } }),
}));
vi.mock('../common/ToastProvider', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));

const { default: PhonePrompt } = await import('./PhonePrompt');

/**
 * The first-time prompt used to be India-only (+91, exactly 10 digits). It now
 * takes any country and saves E.164. Save is always pressable and says what is missing.
 */
describe('PhonePrompt', () => {
  async function open(whatsapp = { configured: false }) {
    wa.getMyWhatsapp.mockResolvedValue(whatsapp);
    api.fetchNotificationSettings.mockResolvedValue({ phone: null, phonePrompted: false });
    api.updateNotificationSettings.mockResolvedValue({});
    render(<PhonePrompt />);
    return screen.findByRole('dialog');
  }

  it('Save is always pressable and says what is missing, then saves E.164', async () => {
    await open();
    const save = screen.getByRole('button', { name: /save & get alerts/i });
    const field = await screen.findByLabelText('Mobile number'); // lazy chunk
    expect(save).toBeEnabled();

    fireEvent.click(save);
    expect(await screen.findByText('Enter your mobile number first.')).toBeInTheDocument();
    expect(api.updateNotificationSettings).not.toHaveBeenCalled();

    fireEvent.change(field, { target: { value: '98765' } });
    fireEvent.click(save);
    expect(await screen.findByText(/complete India mobile number/)).toBeInTheDocument();
    expect(api.updateNotificationSettings).not.toHaveBeenCalled();

    fireEvent.change(field, { target: { value: '9876543210' } });
    fireEvent.click(save);
    await waitFor(() => expect(api.updateNotificationSettings).toHaveBeenCalledWith(
      expect.objectContaining({ phone: '+919876543210', markPhonePrompted: true }),
    ));
  });

  it('saves a non-Indian number pasted in international form', async () => {
    await open();
    fireEvent.change(await screen.findByLabelText('Mobile number'), { target: { value: '+971 50 123 4567' } });
    expect(screen.getByRole('button', { name: /country code/i })).toHaveTextContent('+971');
    fireEvent.click(screen.getByRole('button', { name: /save & get alerts/i }));
    await waitFor(() => expect(api.updateNotificationSettings).toHaveBeenCalledWith(
      expect.objectContaining({ phone: '+971501234567' }),
    ));
  });

  it('starts on the visitor country, not always India', async () => {
    geo.guess = 'GB';
    await open();
    expect(await screen.findByRole('button', { name: /country code/i })).toHaveTextContent('+44');
    geo.guess = 'IN';
  });

  it('shows no WhatsApp option when WhatsApp is not configured', async () => {
    await open({ configured: false });
    await waitFor(() => expect(wa.getMyWhatsapp).toHaveBeenCalled());
    expect(screen.queryByRole('checkbox', { name: /WhatsApp/i })).not.toBeInTheDocument();
    expect(screen.getByText('Send me risk alerts on this number')).toBeInTheDocument();
  });

  describe('with WhatsApp set up', () => {
    const OFF = { configured: true, status: 'off', phone: null, alerts: false, marketing: false, pending: null };

    it('alerts start ticked; unticking lets the prompt complete without WhatsApp', async () => {
      wa.connectWhatsapp.mockClear();
      api.updateNotificationSettings.mockClear();
      await open(OFF);
      const alerts = await screen.findByRole('checkbox', { name: /risk alerts to me on WhatsApp/i });
      expect(alerts).toHaveAttribute('aria-checked', 'true');
      expect(screen.getByRole('checkbox', { name: /offers and news/i })).toHaveAttribute('aria-checked', 'false');
      fireEvent.click(alerts);
      // The generic row is replaced, not doubled up.
      expect(screen.queryByText('Send me risk alerts on this number')).not.toBeInTheDocument();

      fireEvent.change(await screen.findByLabelText('Mobile number'), { target: { value: '9876543210' } });
      fireEvent.click(screen.getByRole('button', { name: /save & get alerts/i }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(api.updateNotificationSettings).toHaveBeenCalledWith(
        expect.objectContaining({ phone: '+919876543210', mobileNotificationsEnabled: false, markPhonePrompted: true }),
      );
      expect(wa.connectWhatsapp).not.toHaveBeenCalled();
    });

    it('ticking alerts leads to the confirm step and connects with the right flags', async () => {
      wa.connectWhatsapp.mockReset();
      wa.connectWhatsapp.mockResolvedValue({ code: 'TGX-AB12CD', link: 'https://wa.me/919800012345?text=Confirm%20TGX-AB12CD', expiresAt: Date.now() + 1800e3 });
      const tab = { closed: false, location: { href: '' }, close: vi.fn() };
      const spy = vi.spyOn(window, 'open').mockReturnValue(tab);
      await open(OFF);
      // Alerts are ticked by default: no click needed.
      expect(await screen.findByRole('checkbox', { name: /risk alerts to me on WhatsApp/i })).toHaveAttribute('aria-checked', 'true');
      fireEvent.change(await screen.findByLabelText('Mobile number'), { target: { value: '9876543210' } });
      fireEvent.click(screen.getByRole('button', { name: /save & get alerts/i }));

      fireEvent.click(await screen.findByRole('button', { name: 'Confirm on WhatsApp' }));
      await waitFor(() => expect(wa.connectWhatsapp).toHaveBeenCalledWith(expect.objectContaining({ alerts: true, marketing: false })));
      expect(api.updateNotificationSettings).toHaveBeenCalledWith(expect.objectContaining({ mobileNotificationsEnabled: true }));
      expect(await screen.findByText(/Waiting for your WhatsApp message/)).toBeInTheDocument();
      expect(tab.location.href).toContain('wa.me/919800012345');

      // Skipping still closes cleanly.
      fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      spy.mockRestore();
    });
  });
});
