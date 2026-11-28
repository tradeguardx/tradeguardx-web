import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

/**
 * MetaTrader is pay first, then connect (owner, 28 Nov 2026). An MT account
 * whose seat does not cover it sees only "Choose a plan" on Connect key, never
 * the connect form; an unknown seat (loading) still shows the form.
 */

let account;
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ session: { access_token: 't' } }) }));
vi.mock('../context/TradingAccountContext', () => ({
  useTradingAccounts: () => ({ selectedAccount: account, refreshTradingAccounts: vi.fn() }),
}));
vi.mock('../context/GuardContext', () => ({ useGuard: () => ({ selected: { guard: 'off', connection: null }, refresh: vi.fn() }) }));
vi.mock('../components/common/ToastProvider', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../api/syncApi', () => ({ triggerHistoryBackfill: vi.fn(async () => ({})) }));
vi.mock('../components/dashboard/MtConnectFlow', () => ({ default: () => <div data-testid="mt-connect-form">connect form</div> }));

Element.prototype.scrollIntoView = vi.fn();
const { ConnectKeyFlow } = await import('./ConnectKeyPage');
const renderFlow = () => render(<MemoryRouter><ConnectKeyFlow /></MemoryRouter>);

describe('Connect key for a MetaTrader account', () => {
  it('no plan: only "Choose a plan", no connect form, no API-key wording', () => {
    account = { id: 'm1', name: 'Meta', propFirmSlug: 'mt', mtSeat: { state: 'none' } };
    renderFlow();
    expect(screen.queryByTestId('mt-connect-form')).toBeNull();
    expect(screen.getByRole('button', { name: /Choose a plan/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Connect MetaTrader');
    expect(screen.queryByText('Exchange API key')).toBeNull();
  });

  it('an ended plan is not a plan either', () => {
    account = { id: 'm1', name: 'Meta', propFirmSlug: 'mt', mtSeat: { state: 'ended' } };
    renderFlow();
    expect(screen.queryByTestId('mt-connect-form')).toBeNull();
  });

  it.each(['active', 'ending', 'pass'])('a %s plan shows the connect form', (state) => {
    account = { id: 'm1', name: 'Meta', propFirmSlug: 'mt', mtSeat: { state } };
    renderFlow();
    expect(screen.getByTestId('mt-connect-form')).toBeInTheDocument();
  });

  it('seat not known yet: the form, never a "not paid" verdict from missing data', () => {
    account = { id: 'm1', name: 'Meta', propFirmSlug: 'mt' };
    renderFlow();
    expect(screen.getByTestId('mt-connect-form')).toBeInTheDocument();
  });
});
