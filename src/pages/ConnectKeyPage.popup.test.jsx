import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

/**
 * "Let’s finish this together" popup (owner, 10 Dec 2026): on every visit to
 * the connect step, reloads included, 2.5 s in — but only once the page knows
 * the account is not connected.
 */
let guard = { guard: 'off', connection: null, loaded: true };
// Delta Global connects with a key; Delta India signs in and gets no popup.
let account = { id: 'acc-1', name: 'Delta main', propFirmSlug: 'delta_global' };
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ session: { access_token: 't' }, user: { id: 'u-12345678' } }) }));
vi.mock('../context/TradingAccountContext', () => ({
  useTradingAccounts: () => ({ selectedAccount: account, refreshTradingAccounts: vi.fn() }),
}));
vi.mock('../context/GuardContext', () => ({ useGuard: () => ({ selected: guard, refresh: vi.fn() }) }));
vi.mock('../components/common/ToastProvider', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../api/syncApi', () => ({ triggerHistoryBackfill: vi.fn(async () => ({})) }));
vi.mock('../lib/analytics', async (orig) => ({ ...(await orig()), trackCtaClick: vi.fn() }));

Element.prototype.scrollIntoView = vi.fn();
const { ConnectKeyFlow } = await import('./ConnectKeyPage');

const popup = () => screen.queryByRole('dialog');

describe('the help popup on the connect step', () => {
  beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); account = { id: 'acc-1', name: 'Delta main', propFirmSlug: 'delta_global' }; });
  afterEach(() => { vi.useRealTimers(); });

  it('opens 2.5 s in, on every fresh visit (a reload is a fresh visit)', () => {
    guard = { guard: 'off', connection: null, loaded: true };
    for (let visit = 0; visit < 2; visit += 1) {
      const { unmount } = render(<MemoryRouter><ConnectKeyFlow /></MemoryRouter>);
      act(() => { vi.advanceTimersByTime(2000); });
      expect(popup()).toBeNull();
      act(() => { vi.advanceTimersByTime(600); });
      expect(popup()).not.toBeNull();
      expect(screen.getByRole('heading', { name: 'Let’s finish this together' })).toBeTruthy();
      unmount();
    }
  });

  it('waits for the connection to load: never asks from unknown state', () => {
    guard = { guard: 'off', connection: null, loaded: false };
    render(<MemoryRouter><ConnectKeyFlow /></MemoryRouter>);
    act(() => { vi.advanceTimersByTime(5000); });
    expect(popup()).toBeNull();
  });

  it('never asks an account that is already connected', () => {
    guard = { guard: 'on', connection: { status: 'active' }, loaded: true };
    render(<MemoryRouter><ConnectKeyFlow /></MemoryRouter>);
    act(() => { vi.advanceTimersByTime(5000); });
    expect(popup()).toBeNull();
  });

  it('never asks on Delta India sign-in: one button, nothing to get stuck on', () => {
    account = { id: 'acc-2', name: 'Delta India', propFirmSlug: 'delta_india' };
    guard = { guard: 'off', connection: null, loaded: true };
    render(<MemoryRouter><ConnectKeyFlow /></MemoryRouter>);
    act(() => { vi.advanceTimersByTime(5000); });
    expect(popup()).toBeNull();
    // The WhatsApp card under it stays.
    expect(screen.getByText('Let’s finish this together')).toBeTruthy();
  });

  it('a sign-in connection is one card, and "Sign in again" can be backed out of', async () => {
    const { fireEvent } = await import('@testing-library/react');
    account = { id: 'acc-3', name: 'Delta India', propFirmSlug: 'delta_india' };
    guard = { guard: 'on', connection: { status: 'active', enforcementCapable: true, signedInWithDelta: true, exchangeAccountId: '27551251' }, loaded: true };
    render(<MemoryRouter><ConnectKeyFlow /></MemoryRouter>);
    // Said once, not three times; names the Delta account; no key wording.
    expect(screen.getAllByText('Connected and able to close positions')).toHaveLength(1);
    expect(screen.getByText('Signed in with Delta. We are watching this account live.')).toBeTruthy();
    expect(screen.getByText('ID 27551251')).toBeTruthy();
    expect(screen.queryByText('Your key is in place')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in again' }));
    expect(screen.getByText(/Signing in below replaces this connection/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Connect to Delta Exchange/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Keep this one' }));
    expect(screen.getByText('ID 27551251')).toBeTruthy();
  });

  it('a Delta connection that stopped working says so and asks for the sign-in again', () => {
    account = { id: 'acc-4', name: 'Delta India', propFirmSlug: 'delta_india' };
    guard = { guard: 'off', connection: { status: 'failed', signedInWithDelta: true }, loaded: true };
    render(<MemoryRouter><ConnectKeyFlow /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Sign in with Delta again' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toMatch(/stopped working, so nothing is watching this account/);
  });
});
