import { describe, expect, it } from 'vitest';
import { setupWithMeMessage, setupWithMeRef } from '../../lib/setupWithMe';

describe('Set it up with me', () => {
  it('names the venue and carries a short ref the founder can look up', () => {
    const m = setupWithMeMessage({ venueName: 'Delta', userId: 'e629599b-47fd-47fa-a866-a4bd38969a50' });
    expect(m).toBe("Hi, I'd like help connecting Delta to TradeGuardX. (ref: e629599b)");
    expect(setupWithMeRef(null)).toBeNull();
  });

  it('quotes the error when the key failed', () => {
    const m = setupWithMeMessage({ venueName: 'Shark', userId: 'abcdef1234', errorTitle: 'IP not allowed' });
    expect(m).toContain('"IP not allowed" while connecting Shark');
    expect(m).toContain('(ref: abcdef12)');
  });
});

import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import SetupWithMe, { SetupWithMeOnError } from './SetupWithMe';

vi.mock('../../lib/analytics', () => ({ trackCtaClick: vi.fn() }));

describe('Set it up with me, rendered', () => {
  it('the card says "Let’s finish this together", opening WhatsApp with the venue and ref typed', () => {
    render(<SetupWithMe venueName="Delta" userId="e629599b-47fd" />);
    expect(screen.getByText(/Let’s finish this together/)).toBeTruthy();
    const a = screen.getByRole('link', { name: /Help me on WhatsApp/ });
    const url = new URL(a.getAttribute('href'));
    expect(url.origin + url.pathname).toBe('https://wa.me/918820285150');
    expect(url.searchParams.get('text')).toContain('connecting Delta');
    expect(url.searchParams.get('text')).toContain('ref: e629599b');
  });

  it('coming back: the louder version', () => {
    render(<SetupWithMe venueName="Shark" userId="x" returning />);
    expect(screen.getByText(/Let’s finish this together/)).toBeTruthy();
  });

  it('after a failed key: quotes the error', () => {
    render(<SetupWithMeOnError venueName="Shark" userId="abc" errorTitle="IP not allowed" />);
    const a = screen.getByRole('link', { name: /Send me this on WhatsApp/ });
    expect(new URL(a.getAttribute('href')).searchParams.get('text')).toContain('"IP not allowed"');
  });
});

import { fireEvent } from '@testing-library/react';
import { SetupWithMePopup } from './SetupWithMe';

describe('the popup', () => {
  it('asks once, opens WhatsApp on yes, and closes on "No thanks" or Escape', () => {
    const onClose = vi.fn();
    render(<SetupWithMePopup venueName="CoinDCX" userId="abc12345xyz" onClose={onClose} />);
    expect(screen.getByRole('dialog')).toBeTruthy();
    const yes = screen.getByRole('link', { name: /Yes, help me on WhatsApp/ });
    expect(new URL(yes.getAttribute('href')).searchParams.get('text')).toContain('connecting CoinDCX');
    fireEvent.click(screen.getByText(/I’ll do it myself/));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('the popup on MetaTrader', () => {
  it('talks about the broker password, not an API key', () => {
    render(<SetupWithMePopup venueName="MetaTrader 5" userId="abc12345xyz" isMt onClose={() => {}} />);
    expect(screen.getByText(/never ask for your password/i)).toBeTruthy();
    expect(screen.queryByText(/key or secret/i)).toBeNull();
  });
});

import { waitFor } from '@testing-library/react';
import { displayWhatsAppNumber } from '../../lib/setupWithMe';

function asComputer(yes) {
  window.matchMedia = vi.fn().mockImplementation((q) => ({ matches: yes, media: q, addEventListener() {}, removeEventListener() {} }));
}

describe('on a laptop the WhatsApp button shows a QR for the phone', () => {
  it('popup heading is "Let’s finish this together"', () => {
    asComputer(false);
    render(<SetupWithMePopup venueName="Delta" userId="abc12345" onClose={() => {}} />);
    expect(screen.getByRole('heading', { name: 'Let’s finish this together' })).toBeTruthy();
  });

  it('on a computer, Yes turns the popup into a QR with an "open on this computer" fallback', async () => {
    asComputer(true);
    const onClose = vi.fn();
    render(<SetupWithMePopup venueName="Delta" userId="abc12345" onClose={onClose} />);
    fireEvent.click(screen.getByRole('link', { name: /Yes, help me on WhatsApp/ }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: /Scan to chat on your phone/ })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('img', { name: /QR code/ })).toBeTruthy());
    const open = screen.getByRole('link', { name: /Open WhatsApp on this computer/ });
    expect(new URL(open.getAttribute('href')).searchParams.get('text')).toContain('connecting Delta');
    expect(screen.getByText('+91 88202 85150')).toBeTruthy();
  });

  it('on a phone, Yes opens WhatsApp straight away', () => {
    asComputer(false);
    const onClose = vi.fn();
    render(<SetupWithMePopup venueName="Delta" userId="abc12345" onClose={onClose} />);
    fireEvent.click(screen.getByRole('link', { name: /Yes, help me on WhatsApp/ }));
    expect(onClose).toHaveBeenCalled();
  });

  it('the card on a computer opens the QR too', () => {
    asComputer(true);
    render(<SetupWithMe venueName="Delta" userId="abc12345" />);
    fireEvent.click(screen.getByRole('link', { name: /Help me on WhatsApp/ }));
    expect(screen.getByRole('heading', { name: /Scan to chat on your phone/ })).toBeTruthy();
  });

  it('formats the number', () => {
    expect(displayWhatsAppNumber('918820285150')).toBe('+91 88202 85150');
    expect(displayWhatsAppNumber('447700900123')).toBe('+447700900123');
  });
});
