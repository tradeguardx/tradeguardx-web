import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { shouldAskWhatsapp, dayOf } from './whatsappPromptGate';

vi.mock('./WhatsappOptIn', () => ({
  WhatsappCard: ({ onConnected }) => (
    <button type="button" onClick={() => onConnected?.()}>fake-card-verify</button>
  ),
}));

const { WhatsappPromptDialog } = await import('./WhatsappPrompt');

const NOW = Date.parse('2026-12-03T10:00:00');
const base = {
  wa: { configured: true, status: 'off', otp: null },
  settings: { phone: '+919876543210', phonePrompted: true },
  memo: {},
  reviewMemo: {},
  now: NOW,
  pathname: '/dashboard/overview',
};

describe('who sees the daily WhatsApp popup', () => {
  it('asks a user with WhatsApp off', () => {
    expect(shouldAskWhatsapp(base)).toBe(true);
  });
  it('never asks when WhatsApp is unavailable, on, or stopped', () => {
    expect(shouldAskWhatsapp({ ...base, wa: { configured: false } })).toBe(false);
    expect(shouldAskWhatsapp({ ...base, wa: { ...base.wa, status: 'active' } })).toBe(false);
    expect(shouldAskWhatsapp({ ...base, wa: { ...base.wa, status: 'stopped' } })).toBe(false);
  });
  it('waits while a code is out, but asks again if the code failed', () => {
    const otp = { phone: '+91', expiresAt: new Date(NOW + 5 * 60e3).toISOString(), undeliverable: false };
    expect(shouldAskWhatsapp({ ...base, wa: { ...base.wa, otp } })).toBe(false);
    expect(shouldAskWhatsapp({ ...base, wa: { ...base.wa, otp: { ...otp, undeliverable: true } } })).toBe(true);
  });
  it('not before the first-time number prompt has been answered', () => {
    expect(shouldAskWhatsapp({ ...base, settings: { phone: null, phonePrompted: false } })).toBe(false);
  });
  it('once a day, never after "Don’t ask again", never on the review popup’s day', () => {
    expect(shouldAskWhatsapp({ ...base, memo: { lastDay: dayOf(NOW) } })).toBe(false);
    expect(shouldAskWhatsapp({ ...base, memo: { lastDay: dayOf(NOW - 86_400_000) } })).toBe(true);
    expect(shouldAskWhatsapp({ ...base, memo: { never: true } })).toBe(false);
    expect(shouldAskWhatsapp({ ...base, reviewMemo: { lastDay: dayOf(NOW) } })).toBe(false);
  });
  it('not on setup, billing, review or the Alerts page', () => {
    for (const p of ['/dashboard/setup', '/dashboard/account/billing', '/dashboard/review', '/dashboard/alerts']) {
      expect(shouldAskWhatsapp({ ...base, pathname: p })).toBe(false);
    }
  });
});

describe('the popup', () => {
  it('offers Not now and Don’t ask again, then Done once connected', () => {
    const onLater = vi.fn();
    const onNever = vi.fn();
    const { rerender } = render(
      <WhatsappPromptDialog token="t" savedPhone="+91" connected={false} onConnected={() => {}} onLater={onLater} onNever={onNever} />,
    );
    expect(screen.getByRole('dialog')).toHaveTextContent('Get your risk alerts on WhatsApp');
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    fireEvent.click(screen.getByRole('button', { name: 'Don’t ask again' }));
    expect(onLater).toHaveBeenCalledTimes(1);
    expect(onNever).toHaveBeenCalledTimes(1);
    rerender(<WhatsappPromptDialog token="t" savedPhone="+91" connected onConnected={() => {}} onLater={onLater} onNever={onNever} />);
    expect(screen.getByRole('dialog')).toHaveTextContent('WhatsApp alerts are on');
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onLater).toHaveBeenCalledTimes(2);
  });
});
