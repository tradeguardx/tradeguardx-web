import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

const api = vi.hoisted(() => ({
  startMtConnect: vi.fn(),
  searchMtServers: vi.fn(async () => []),
  getMtConnectStatus: vi.fn(),
  relinkMt: vi.fn(),
}));
vi.mock('../../api/exchangeCredentialsApi', () => api);

const { default: MtConnectFlow } = await import('./MtConnectFlow');

const LINK = 'https://app.metaapi.cloud/configure-trading-account-credentials/acc-1/tok';
let win;

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  localStorage.clear();
  win = { closed: false, location: { href: '' }, close: vi.fn(), opener: {} };
  vi.spyOn(window, 'open').mockReturnValue(win);
  Object.values(api).forEach((f) => f.mockReset());
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const flush = async (ms = 0) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
/* Step 1 is broker → platform → server (4 Dec 2026). A broker with no known
   servers opens the typed box straight away. */
const typeServer = async (value) => {
  fireEvent.change(screen.getByLabelText('Search your broker'), { target: { value: 'Acme Broker' } });
  fireEvent.click(screen.getByRole('button', { name: /Continue with/ }));
  await flush();
  fireEvent.change(screen.getByLabelText(/MT5 server/), { target: { value } });
};

describe('MtConnectFlow', () => {
  it('server → MetaApi secure page shown inside our page → closes itself → polls until connected', async () => {
    api.startMtConnect.mockResolvedValue({ state: 'awaiting_password', metaApiAccountId: 'acc-1', configurationLink: LINK });
    api.getMtConnectStatus
      .mockResolvedValueOnce({ state: 'awaiting_password' })
      .mockResolvedValueOnce({ state: 'starting' })
      .mockResolvedValueOnce({ state: 'connected', connection: { id: 'c1', protected: true } });
    const onConnected = vi.fn();
    render(<MtConnectFlow accountId="ta-1" accessToken="t" onConnected={onConnected} />);

    expect(screen.getByText('Choose your platform and broker server')).toBeTruthy();
    await typeServer('ICMarketsSC-MT5');
    fireEvent.click(screen.getByRole('button', { name: /^Continue with / }));
    await flush();
    expect(window.open).not.toHaveBeenCalled(); // never leaves our page
    expect(api.startMtConnect).toHaveBeenCalledWith(expect.objectContaining({ platform: 'mt5', server: 'ICMarketsSC-MT5' }));
    expect(screen.getByTitle('MetaApi secure login').getAttribute('src')).toBe(LINK);
    expect(screen.getByText(/We never see it\./)).toBeTruthy();

    await flush(4000);
    await flush(4000);
    // Password saved: the frame closes and the wait is explained.
    expect(screen.queryByTitle('MetaApi secure login')).toBeNull();
    expect(screen.getByText('MetaApi is setting things up for you. Please wait.')).toBeTruthy();
    await flush(4000);
    expect(onConnected).toHaveBeenCalledWith({ id: 'c1', protected: true });
    expect(screen.getByText(/Connected — protection is on/)).toBeTruthy();
    expect(sessionStorage.getItem('tgx.mt.pending.ta-1')).toBeNull();
  });

  it('a wrong server shows the server\'s own suggestions, tappable', async () => {
    const err = Object.assign(new Error("We couldn't find that server. Did you mean: ICMarketsSC-MT5?"), {
      status: 400,
      details: { error: { code: 'MT_SERVER_NOT_FOUND', suggestions: ['ICMarketsSC-MT5', 'ICMarketsSC-Demo'] } },
    });
    api.startMtConnect.mockRejectedValue(err);
    render(<MtConnectFlow accountId="ta-1" accessToken="t" />);
    await typeServer('ICMarkets');
    fireEvent.click(screen.getByRole('button', { name: /^Continue with / }));
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'ICMarketsSC-Demo' }));
    expect(screen.getByLabelText(/MT5 server/).value).toBe('ICMarketsSC-Demo');
  });

  it('broker rejected the login → "Enter login again" gets a fresh secure link', async () => {
    api.startMtConnect.mockResolvedValue({ state: 'awaiting_password', metaApiAccountId: 'acc-1', configurationLink: LINK });
    api.getMtConnectStatus.mockResolvedValue({ state: 'broker_login_failed', message: 'Your broker did not accept the login.' });
    api.relinkMt.mockResolvedValue({ configurationLink: `${LINK}2` });
    render(<MtConnectFlow accountId="ta-1" accessToken="t" />);
    await typeServer('Exness-MT5Real8');
    fireEvent.click(screen.getByRole('button', { name: /^Continue with / }));
    await flush();
    await flush(4000);
    expect(screen.getByText(/did not accept the login/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Enter login again/ }));
    await flush();
    expect(api.relinkMt).toHaveBeenCalledWith(expect.objectContaining({ metaApiAccountId: 'acc-1' }));
    expect(screen.getByTitle('MetaApi secure login').getAttribute('src')).toBe(`${LINK}2`);
  });

  it('a reconnect restarts the paused terminal: no secure page, the same wait', async () => {
    api.startMtConnect.mockResolvedValue({ state: 'resuming', metaApiAccountId: 'acc-7' });
    api.getMtConnectStatus.mockResolvedValueOnce({ state: 'starting' }).mockResolvedValueOnce({ state: 'connected', connection: { id: 'c7' } });
    const onConnected = vi.fn();
    render(<MtConnectFlow accountId="ta-1" accessToken="t" onConnected={onConnected} />);
    await typeServer('Exness-MT5Trial7');
    fireEvent.click(screen.getByRole('button', { name: /^Continue with / }));
    await flush();
    expect(screen.queryByTitle('MetaApi secure login')).toBeNull();
    expect(screen.getByText(/Reconnecting with your saved login/)).toBeTruthy();
    await flush(4000);
    await flush(4000);
    expect(api.getMtConnectStatus).toHaveBeenCalledWith(expect.objectContaining({ metaApiAccountId: 'acc-7' }));
    expect(onConnected).toHaveBeenCalledWith({ id: 'c7' });
  });

  it('while MetaApi sets up: a 10-minute countdown, no Start over; after it, Start over', async () => {
    sessionStorage.setItem('tgx.mt.pending.ta-1', JSON.stringify({ metaApiAccountId: 'acc-9', link: LINK, platform: 'mt5', server: 'XM-Real', startedAt: Date.now() }));
    api.getMtConnectStatus.mockResolvedValue({ state: 'starting' });
    render(<MtConnectFlow accountId="ta-1" accessToken="t" />);
    await flush();
    await flush(1000);
    expect(screen.getByText('MetaApi is setting things up for you. Please wait.')).toBeTruthy();
    expect(screen.getByText(/^9:5\d$|^10:00$/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull();
    await flush(10 * 60_000);
    expect(screen.getByText('This is taking longer than it should.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start over' })).toBeTruthy();
  });

  it('a reload resumes the pending connection instead of starting a new one', async () => {
    sessionStorage.setItem('tgx.mt.pending.ta-1', JSON.stringify({ metaApiAccountId: 'acc-9', link: LINK, platform: 'mt5', server: 'XM-Real', startedAt: Date.now() }));
    api.getMtConnectStatus.mockResolvedValue({ state: 'starting' });
    render(<MtConnectFlow accountId="ta-1" accessToken="t" />);
    await flush();
    expect(api.getMtConnectStatus).toHaveBeenCalledWith(expect.objectContaining({ metaApiAccountId: 'acc-9' }));
    expect(api.startMtConnect).not.toHaveBeenCalled();
    expect(screen.getByText(/logging in to your broker/)).toBeTruthy();
  });

  it('broker cards first, then MT5/MT4 cards and the broker\'s real servers as chips (4 Dec 2026)', async () => {
    api.searchMtServers.mockResolvedValue([{ server: 'Exness-MT5Real8', broker: 'Exness Technologies Ltd' }, { server: 'Exness-MT5Trial12', broker: 'Exness Technologies Ltd' }]);
    render(<MtConnectFlow accountId="ta-1" accessToken="t" />);
    expect(screen.getByText('Which broker is your MetaTrader account with?')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Pick your server to continue/ }).disabled).toBe(true);
    fireEvent.click(document.querySelector('[data-mt-broker-card="Exness"]'));
    await flush();
    expect(screen.getByRole('radio', { name: /MT5/ }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText(/app icon shows a 4 or a 5/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Exness-MT5Real8' }));
    expect(screen.getByRole('button', { name: /Continue with Exness-MT5Real8/ })).toBeTruthy();
    // Real servers only (owner, 5 Dec 2026): no demo chips.
    expect(document.querySelector('[data-mt-servers-demo]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Exness-MT5Trial12' })).toBeNull();
    // The low-numbered plain Exness MT5 servers show without opening anything (24 Dec 2026).
    expect(screen.getByRole('button', { name: 'Exness-MT5Real9' })).toBeTruthy();
    expect(document.querySelector('[data-mt-trust]').textContent).toMatch(/never to us/);
  });


  it('an account that needs its plan goes straight to pricing, server remembered (7 Dec 2026)', async () => {
    api.startMtConnect.mockRejectedValue(Object.assign(new Error('Each MetaTrader account needs its own plan.'), { status: 402, details: { error: { code: 'MT_SEAT_REQUIRED' } } }));
    const onChoosePlan = vi.fn();
    const { unmount } = render(<MtConnectFlow accountId="ta-seat" accessToken="t" onChoosePlan={onChoosePlan} />);
    await typeServer('VantageMarkets-Live 15');
    fireEvent.click(screen.getByRole('button', { name: /^Continue with / }));
    await flush();
    expect(onChoosePlan).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();
    unmount();
    // Back from checkout: same server, one press to connect.
    render(<MtConnectFlow accountId="ta-seat" accessToken="t" onChoosePlan={onChoosePlan} />);
    expect(screen.getByRole('button', { name: 'Continue with VantageMarkets-Live 15 →' })).toBeTruthy();
  });

  it('without a plan page, the refusal says why under the button', async () => {
    api.startMtConnect.mockRejectedValue(Object.assign(new Error('Each MetaTrader account needs its own plan.'), { status: 402, details: { error: { code: 'MT_SEAT_REQUIRED' } } }));
    render(<MemoryRouter><MtConnectFlow accountId="ta-1" accessToken="t" /></MemoryRouter>);
    await typeServer('VantageMarkets-Live 15');
    fireEvent.click(screen.getByRole('button', { name: /^Continue with / }));
    await flush();
    expect(screen.getByRole('alert').textContent).toMatch(/needs a plan before it can connect/);
  });

  it('in setup the connected (preview) account leads on to the rules, not to pricing (27 Dec 2026)', async () => {
    const onPreviewNext = vi.fn();
    const onChoosePlan = vi.fn();
    const preview = { balance: 1000, equity: 1000, currency: 'USD', positions: [] };
    render(<MemoryRouter><MtConnectFlow accountId="ta-1" accessToken="t" preview={preview} onChoosePlan={onChoosePlan} onPreviewNext={onPreviewNext} freeTrialNext /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Set your rules →' }));
    expect(onPreviewNext).toHaveBeenCalled();
    expect(onChoosePlan).not.toHaveBeenCalled();
  });
});
