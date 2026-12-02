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
  sendWhatsappOtp: vi.fn(),
  verifyWhatsappOtp: vi.fn(),
  updateWhatsapp: vi.fn(),
  disconnectWhatsapp: vi.fn(),
  sendWhatsappTest: vi.fn(),
  isWhatsappNotConfigured: () => false,
  whatsappErrorCode: (e) => e?.details?.error?.code ?? null,
  whatsappRetryAfter: () => null,
  whatsappAttemptsLeft: (e) => e?.details?.error?.attemptsLeft ?? null,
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

    it('unticking the box completes the prompt with no code sent', async () => {
      wa.sendWhatsappOtp.mockClear();
      api.updateNotificationSettings.mockClear();
      await open(OFF);
      const alerts = await screen.findByRole('checkbox', { name: /risk alerts and occasional offers/i });
      expect(alerts).toHaveAttribute('aria-checked', 'true');
      expect(screen.getAllByRole('checkbox')).toHaveLength(1); // one box covers alerts + offers
      fireEvent.click(alerts);
      // The generic row is replaced, not doubled up.
      expect(screen.queryByText('Send me risk alerts on this number')).not.toBeInTheDocument();

      fireEvent.change(await screen.findByLabelText('Mobile number'), { target: { value: '9876543210' } });
      fireEvent.click(screen.getByRole('button', { name: /save & get alerts/i }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(api.updateNotificationSettings).toHaveBeenCalledWith(
        expect.objectContaining({ phone: '+919876543210', mobileNotificationsEnabled: false, markPhonePrompted: true }),
      );
      expect(wa.sendWhatsappOtp).not.toHaveBeenCalled();
    });

    it('save sends a code to the typed number; the right code turns WhatsApp on', async () => {
      wa.sendWhatsappOtp.mockReset();
      wa.verifyWhatsappOtp.mockReset();
      wa.sendWhatsappOtp.mockResolvedValue({ sentTo: '+919876543210', expiresAt: new Date(Date.now() + 600e3).toISOString(), resendAfter: new Date(Date.now() + 30e3).toISOString() });
      wa.verifyWhatsappOtp.mockRejectedValueOnce({ status: 400, details: { error: { code: 'BAD_CODE', attemptsLeft: 1 } } });
      wa.verifyWhatsappOtp.mockResolvedValueOnce({ ...OFF, status: 'active', phone: '+919876543210', alerts: true });
      await open(OFF);
      // Alerts are ticked by default: no click needed.
      expect(await screen.findByRole('checkbox', { name: /risk alerts and occasional offers/i })).toHaveAttribute('aria-checked', 'true');
      fireEvent.change(await screen.findByLabelText('Mobile number'), { target: { value: '9876543210' } });
      fireEvent.click(screen.getByRole('button', { name: /save & get alerts/i }));

      await waitFor(() => expect(wa.sendWhatsappOtp).toHaveBeenCalledWith(
        expect.objectContaining({ phone: '+919876543210', alerts: true, marketing: true }),
      ));
      expect(api.updateNotificationSettings).toHaveBeenCalledWith(expect.objectContaining({ phone: '+919876543210', mobileNotificationsEnabled: true }));
      expect(await screen.findByText(/We sent a 6-digit code to your WhatsApp/)).toBeInTheDocument();
      expect(screen.getByTestId('whatsapp-mark')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Resend code in 0:/ })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Skip for now' })).toBeInTheDocument();

      const box = screen.getByLabelText('6-digit code');
      fireEvent.change(box, { target: { value: '000000' } });
      expect(await screen.findByText('That code isn’t right — 1 try left.')).toBeInTheDocument();

      fireEvent.change(box, { target: { value: '123456' } });
      expect(await screen.findByText(/WhatsApp alerts are on/)).toBeInTheDocument();
      expect(wa.verifyWhatsappOtp).toHaveBeenLastCalledWith(expect.objectContaining({ code: '123456' }));
      fireEvent.click(screen.getByRole('button', { name: 'Done' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('"Change number" goes back to the number form; Skip closes', async () => {
      wa.sendWhatsappOtp.mockReset();
      wa.sendWhatsappOtp.mockResolvedValue({ sentTo: '+919876543210', expiresAt: new Date(Date.now() + 600e3).toISOString(), resendAfter: null });
      await open(OFF);
      fireEvent.change(await screen.findByLabelText('Mobile number'), { target: { value: '9876543210' } });
      fireEvent.click(screen.getByRole('button', { name: /save & get alerts/i }));
      fireEvent.click(await screen.findByRole('button', { name: 'Change number' }));
      expect(await screen.findByLabelText('Mobile number')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /save & get alerts/i }));
      fireEvent.click(await screen.findByRole('button', { name: 'Skip for now' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(wa.sendWhatsappOtp).toHaveBeenCalledTimes(2);
    });
  });
});
