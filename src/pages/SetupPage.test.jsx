import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';

/**
 * What is worth pinning here is the ORDER, that the steps are the real
 * screens, and that billing is skipped for someone who has already paid.
 *
 * Ported from the modal wizard this replaced — the behaviour outlived the
 * dialog it used to live in.
 */

const createTradingAccount = vi.fn(() => Promise.resolve({ id: 'acc-new' }));
vi.mock('../api/tradingAccountsApi', () => ({
  fetchSupportedProps: () => Promise.resolve([{ brokerId: 'delta_india', name: 'Delta', status: 'active', defaultTimezone: 'Asia/Kolkata', defaultResetTimeLocal: '05:30' }]),
  createTradingAccount: (a) => createTradingAccount(a),
}));
vi.mock('./ConnectKeyPage', () => ({
  ConnectKeyFlow: ({ embedded, onConnected }) => (
    <div>
      <span>connect-flow embedded={String(embedded)}</span>
      <button type="button" onClick={() => onConnected({ ok: true })}>connect</button>
    </div>
  ),
}));
vi.mock('../components/dashboard/billing/BillingStep', () => ({
  default: ({ onBack, returnTo }) => (
    <div>
      <span>billing step</span>
      <span>{`returnTo=${returnTo ?? 'none'}`}</span>
      {onBack && <button type="button" onClick={onBack}>billing back</button>}
    </div>
  ),
}));
vi.mock('../components/dashboard/VenueMark', () => ({ default: () => <span /> }));
vi.mock('../components/revenge/SetupRulesStep', () => ({
  default: ({ onContinue, thin }) => (
    <div>
      <span>{`rules step${thin ? ' (no score)' : ''}`}</span>
      <button type="button" onClick={onContinue}>save rules</button>
    </div>
  ),
}));
/* The alerts step follows the rules (29 Dec 2026); it is what ends setup or leads to the plan. */
vi.mock('../components/dashboard/SetupAlertsStep', () => ({
  default: ({ next, onContinue }) => <button type="button" onClick={onContinue}>{`alerts step → ${next}`}</button>,
}));
vi.mock('../components/revenge/RevengeSetupStep', () => ({
  default: ({ onContinue, continueLabel, onReport }) => (
    <div>
      <span>revenge score step</span>
      <button type="button" onClick={() => onReport?.({ report: { trades: 3, enoughData: false }, months: 3 })}>too few trades</button>
      <button type="button" onClick={onContinue}>{continueLabel || 'fix this — start free trial'}</button>
    </div>
  ),
}));

const auth = { session: { access_token: 't' }, user: { access: 'none', isTrial: false } };
vi.mock('../context/AuthContext', () => ({ useAuth: () => auth }));
const guardCtx = { selected: { gaps: [] }, refresh: vi.fn() };
vi.mock('../context/GuardContext', () => ({ useGuard: () => guardCtx }));

const accountsCtx = {
  accounts: [],
  selectedAccount: null,
  refreshTradingAccounts: vi.fn(),
  // Selecting the account just created is what lets step 4 read it.
  setSelectedTradingAccountId: vi.fn((id) => { accountsCtx.selectedAccount = { id, name: 'Delta main' }; }),
};
vi.mock('../context/TradingAccountContext', () => ({ useTradingAccounts: () => accountsCtx }));
const toastInfo = vi.fn();
const toastError = vi.fn();
vi.mock('../components/common/ToastProvider', () => ({ useToast: () => ({ info: toastInfo, success: vi.fn(), error: toastError }) }));

const startFreeTrial = vi.fn(() => Promise.resolve({ started: true }));
vi.mock('../api/subscriptionApi', () => ({ startFreeTrial: (a) => startFreeTrial(a) }));

const { default: SetupPage } = await import('./SetupPage');

const mount = (path = '/dashboard/setup') => render(<MemoryRouter initialEntries={[path]}><SetupPage /></MemoryRouter>);

beforeEach(() => {
  createTradingAccount.mockClear();
  toastError.mockClear();
  startFreeTrial.mockClear();
  auth.refetchSubscription = vi.fn();
  auth.user = { access: 'none', isTrial: false };
  accountsCtx.accounts = [];
  accountsCtx.selectedAccount = null;
  guardCtx.selected = { gaps: [] };
});

describe('setup, as a page', () => {
  it('starts by asking which exchange', async () => {
    mount();
    expect(await screen.findByText('Where do you trade?')).toBeTruthy();
    expect(screen.queryByText(/connect-flow/)).toBeNull();
  });

  /* Connect, then pay (owner, 4 Dec 2026): exchange → name → key → score → plan → rules. */
  it('goes venue → key → score → rules → plan, and the plan step sends checkout back to setup', async () => {
    mount();
    fireEvent.click(await screen.findByText('Delta'));
    // Picking the exchange makes the account, named for them: no name step (27 Dec 2026).
    expect(await screen.findByText('connect-flow embedded=true')).toBeTruthy();
    expect(createTradingAccount).toHaveBeenCalledWith(expect.objectContaining({ propFirmSlug: 'delta_india', name: expect.stringMatching(/^Delta \w+/), timezone: 'Asia/Kolkata', dailyResetTimeLocal: '05:30' }));
    expect(screen.queryByText('billing step')).toBeNull();
    fireEvent.click(screen.getByText('connect'));
    expect(await screen.findByText('revenge score step')).toBeTruthy();
    // The score leads to the rules, never straight to the plan (27 Dec 2026).
    fireEvent.click(screen.getByText('fix this — start free trial'));
    expect(await screen.findByText(/^rules step/)).toBeTruthy();
    expect(screen.queryByText('billing step')).toBeNull();
    expect(screen.queryByText('Next')).toBeNull(); // the step's own Skip and Save only
    // The rules lead to the alerts, the alerts to the plan.
    fireEvent.click(screen.getByText('save rules'));
    expect(screen.queryByText('billing step')).toBeNull();
    fireEvent.click(await screen.findByText('alerts step → plan'));
    expect(await screen.findByText('billing step')).toBeTruthy();
    expect(screen.getByText('returnTo=setup')).toBeTruthy();
    // Back from the plan goes to the step before it.
    fireEvent.click(screen.getByText('billing back'));
    expect(await screen.findByText('alerts step → plan')).toBeTruthy();
  });

  it('"connect the key later" with no plan goes on to the plan, not out of setup', async () => {
    mount();
    fireEvent.click(await screen.findByText('Delta'));
    fireEvent.click(await screen.findByText("I'll connect later"));
    expect(await screen.findByText('billing step')).toBeTruthy();
  });

  it('after the score, someone who already pays goes straight to the rules', async () => {
    auth.user = { access: 'active', isTrial: false };
    mount();
    fireEvent.click(await screen.findByText('Delta'));
    fireEvent.click(await screen.findByText('connect'));
    fireEvent.click(await screen.findByText('fix this — start free trial'));
    expect(await screen.findByText('Set your rules', { selector: 'h2' })).toBeTruthy();
    expect(screen.queryByText('billing step')).toBeNull();
  });

  it('back from checkout: key → revenge score → rules, then done', async () => {
    accountsCtx.accounts = [{ id: 'acc-1', name: 'Delta main' }];
    accountsCtx.selectedAccount = { id: 'acc-1', name: 'Delta main' };
    guardCtx.selected = { gaps: [{ key: 'key' }, { key: 'rules' }] };
    mount('/dashboard/setup?checkout=success');
    // Paid a moment ago: the plan step reads done even before the plan reaches us.
    expect(await screen.findByText('connect-flow embedded=true')).toBeTruthy();
    fireEvent.click(screen.getByText('connect'));
    expect(await screen.findByText('revenge score step')).toBeTruthy();
    expect(screen.getByText('Your discipline score', { selector: 'h2' })).toBeTruthy();
    fireEvent.click(screen.getByText('fix this — start free trial'));
    expect(await screen.findByText('Set your rules', { selector: 'h2' })).toBeTruthy();
    // Already paid: the alerts step after the rules is the last thing, and says so.
    fireEvent.click(screen.getByText('save rules'));
    expect(await screen.findByText('alerts step → done')).toBeTruthy();
    expect(screen.queryByText('billing step')).toBeNull();
  });

  it('"connect the key later" ends setup for someone who already pays — no score without a key', async () => {
    auth.user = { access: 'active', isTrial: false };
    guardCtx.refresh.mockClear();
    mount();
    fireEvent.click(await screen.findByText('Delta'));
    fireEvent.click(await screen.findByText("I'll connect later"));
    await vi.waitFor(() => expect(guardCtx.refresh).toHaveBeenCalled());
    expect(screen.queryByText('revenge score step')).toBeNull();
  });

  it('uses the real screens, embedded — not simplified copies', async () => {
    // A setup flow with its own connect form would be a second implementation
    // of the most important step in the product, drifting within a release.
    auth.user = { access: 'active', isTrial: false };
    mount();
    fireEvent.click(await screen.findByText('Delta'));
    expect(await screen.findByText('connect-flow embedded=true')).toBeTruthy();
  });

  it('skips the plan step for someone whose payment method is already attached', async () => {
    // Nothing to sell. Showing a price to a paying customer and making them
    // dismiss it is worse than not showing it at all.
    auth.user = { access: 'trial', isTrial: true, trialAutoRenews: true };
    mount();
    fireEvent.click(await screen.findByText('Delta'));
    expect(await screen.findByText('connect-flow embedded=true')).toBeTruthy();
    expect(screen.queryByText('billing step')).toBeNull();
  });

  /* With no active plan the new account inherits the case: billing is the
     user's plan, restarted on Plan & billing, not a step of this account. */
  it('skips the plan step when the plan is off, and says the guard is off if they stop at the key', async () => {
    auth.user = { access: 'expired', isExpired: true, planState: 'te' };
    toastInfo.mockClear();
    mount();
    fireEvent.click(await screen.findByText('Delta'));
    expect(await screen.findByText('connect-flow embedded=true')).toBeTruthy();
    expect(screen.queryByText('billing step')).toBeNull();
    fireEvent.click(screen.getByText("I'll connect later"));
    expect(toastInfo).toHaveBeenCalledWith('Your guard is off until your plan is active.');
  });

  /* A legacy no-card trial is not a payment method: they are asked. */
  /* The free day (8 Dec 2026) is chosen ON the plan step: while it runs,
     that step is done. */
  it('skips the plan step while the free day runs', async () => {
    auth.user = { access: 'trial', isTrial: true, trialAutoRenews: false };
    mount();
    fireEvent.click(await screen.findByText('Delta'));
    expect(await screen.findByText('connect-flow embedded=true')).toBeTruthy();
    expect(screen.queryByText('billing step')).toBeNull();
  });

  /* Cancelled is not unattached: the method is still there, they told us to
     stop using it, and setup is not where that gets fixed. */
  it('skips the plan step for someone who cancelled but still has a method', async () => {
    auth.user = { access: 'trial', isTrial: true, trialAutoRenews: false, subscriptionCanceled: true };
    mount();
    fireEvent.click(await screen.findByText('Delta'));
    expect(await screen.findByText('connect-flow embedded=true')).toBeTruthy();
    expect(screen.queryByText('billing step')).toBeNull();
  });

  it('names what each skip costs, rather than saying "skip"', async () => {
    auth.user = { access: 'active', isTrial: false };
    mount();
    fireEvent.click(await screen.findByText('Delta'));
    expect(await screen.findByText(/connect later/i)).toBeTruthy();
  });
});

describe('a second account', () => {
  const existing = { id: 'acc-1', name: 'Shark', venueSlug: 'shark' };

  it('resumes an unfinished account when that is what they came back for', async () => {
    accountsCtx.accounts = [existing];
    accountsCtx.selectedAccount = existing;
    /* The account exists but its key does not — the state this page is for. */
    guardCtx.selected = { gaps: [{ key: 'key' }] };
    mount('/dashboard/setup');
    // The key comes before the plan (4 Dec 2026).
    expect(await screen.findByText('connect-flow embedded=true')).toBeTruthy();
  });

  it('with a plan, resuming lands on the key', async () => {
    auth.user = { access: 'active', isTrial: false };
    accountsCtx.accounts = [existing];
    accountsCtx.selectedAccount = existing;
    guardCtx.selected = { gaps: [{ key: 'key' }] };
    mount('/dashboard/setup');
    expect(await screen.findByText('connect-flow embedded=true')).toBeTruthy();
  });

  it('starts from the exchange picker when they asked for a new one', async () => {
    accountsCtx.accounts = [existing];
    accountsCtx.selectedAccount = existing;
    guardCtx.selected = { gaps: [{ key: 'key' }] };
    mount('/dashboard/setup?new=1');
    /* The picker, not the key form for the account they already had. */
    expect(await screen.findByText('Delta')).toBeTruthy();
    expect(screen.queryByText('connect-flow embedded=true')).toBeNull();
  });

  it('walks the new account through its own steps', async () => {
    accountsCtx.accounts = [existing];
    accountsCtx.selectedAccount = existing;
    guardCtx.selected = { gaps: [{ key: 'key' }] };
    mount('/dashboard/setup?new=1');
    fireEvent.click(await screen.findByText('Delta'));
    expect(await screen.findByText(/connect-flow/)).toBeTruthy();
    expect(createTradingAccount).toHaveBeenCalledTimes(1);
  });
});

describe('resuming and the last step label', () => {
  it('a return visit with ?venue= in the URL resumes at Connect key and makes no account, when the account exists', async () => {
    auth.user = { access: 'active', isTrial: false };
    accountsCtx.accounts = [{ id: 'acc-1', name: 'Exness-Demo' }];
    accountsCtx.selectedAccount = { id: 'acc-1', name: 'Exness-Demo' };
    guardCtx.selected = { gaps: [{ key: 'key' }] };
    mount('/dashboard/setup?venue=delta_india');
    expect(await screen.findByText(/connect-flow/)).toBeTruthy();
    expect(createTradingAccount).not.toHaveBeenCalled();
  });

  it('back from signing in at Delta (?connected=1): the revenge score, not the plan', async () => {
    accountsCtx.accounts = [{ id: 'acc-1', name: 'Delta main', propFirmSlug: 'delta_india' }];
    accountsCtx.selectedAccount = { id: 'acc-1', name: 'Delta main', propFirmSlug: 'delta_india' };
    guardCtx.selected = { gaps: [{ key: 'rules' }] }; // key in, no plan yet
    mount('/dashboard/setup?connected=1');
    expect(await screen.findByText('revenge score step')).toBeTruthy();
    expect(screen.queryByText('billing step')).toBeNull();
    fireEvent.click(screen.getByText('fix this — start free trial'));
    expect(await screen.findByText(/^rules step/)).toBeTruthy();
  });

  it('a score with too few trades is passed over: straight on to the rules, and Back skips it', async () => {
    accountsCtx.accounts = [{ id: 'acc-1', name: 'Delta main', propFirmSlug: 'delta_india' }];
    accountsCtx.selectedAccount = { id: 'acc-1', name: 'Delta main', propFirmSlug: 'delta_india' };
    guardCtx.selected = { gaps: [{ key: 'rules' }] };
    mount('/dashboard/setup?connected=1');
    fireEvent.click(await screen.findByText('too few trades'));
    expect(await screen.findByText('rules step (no score)')).toBeTruthy();
    expect(screen.queryByText('revenge score step')).toBeNull();
    fireEvent.click(screen.getByText('Back'));
    expect(await screen.findByText('connect-flow embedded=true')).toBeTruthy();
  });

  it('MetaTrader: connect → rules → plan, no score', async () => {
    const mt = { id: 'mt-1', name: 'Elefin MT5', propFirmSlug: 'mt', mtSeat: null };
    accountsCtx.accounts = [mt];
    accountsCtx.selectedAccount = mt;
    guardCtx.selected = { gaps: [{ key: 'rules' }] }; // connected, no rules, no plan
    mount('/dashboard/setup');
    expect(await screen.findByText('rules step (no score)')).toBeTruthy();
    expect(screen.queryByText('revenge score step')).toBeNull();
    fireEvent.click(screen.getByText('save rules'));
    fireEvent.click(await screen.findByText('alerts step → plan'));
    expect(await screen.findByText('billing step')).toBeTruthy();
    fireEvent.click(screen.getByText('billing back'));
    expect(await screen.findByText('alerts step → plan')).toBeTruthy();
  });

  it('a plain return with the key in resumes at the rules; with rules saved, at the plan', async () => {
    accountsCtx.accounts = [{ id: 'acc-1', name: 'Delta main', propFirmSlug: 'delta_india' }];
    accountsCtx.selectedAccount = { id: 'acc-1', name: 'Delta main', propFirmSlug: 'delta_india' };
    guardCtx.selected = { gaps: [{ key: 'rules' }] };
    const first = mount('/dashboard/setup');
    expect(await screen.findByText(/^rules step/)).toBeTruthy();
    first.unmount();
    guardCtx.selected = { gaps: [] }; // rules drafted, still no plan
    mount('/dashboard/setup');
    expect(await screen.findByText('billing step')).toBeTruthy();
  });

  it('Delta India: the step is "Connect Delta", with no talk of a key', async () => {
    auth.user = { access: 'active', isTrial: false };
    accountsCtx.accounts = [{ id: 'acc-1', name: 'Delta main', propFirmSlug: 'delta_india' }];
    accountsCtx.selectedAccount = { id: 'acc-1', name: 'Delta main', propFirmSlug: 'delta_india' };
    guardCtx.selected = { gaps: [{ key: 'key' }] };
    mount('/dashboard/setup?venue=delta_india');
    expect(await screen.findByRole('heading', { name: 'Connect your Delta account' })).toBeTruthy();
    expect(screen.getAllByText('Connect Delta').length).toBeGreaterThan(0);
    expect(screen.queryByText("I'll connect the key later")).toBeNull();
  });

  it('once the account is made, new=1 leaves the URL, so a reload on Connect stays on Connect', async () => {
    guardCtx.selected = { gaps: [{ key: 'key' }] };
    let seen = '';
    const Probe = () => { seen = useLocation().search; return null; };
    render(<MemoryRouter initialEntries={['/dashboard/setup?venue=delta_india&new=1']}><SetupPage /><Probe /></MemoryRouter>);
    fireEvent.click(await screen.findByText('Delta'));
    expect(await screen.findByText(/connect-flow/)).toBeTruthy();
    expect(seen).toBe('?venue=delta_india');
  });

  it('?venue= with new=1 opens the exchange picker for a second account; a page load never makes one', async () => {
    accountsCtx.accounts = [{ id: 'acc-1', name: 'Exness-Demo' }];
    accountsCtx.selectedAccount = { id: 'acc-1', name: 'Exness-Demo' };
    mount('/dashboard/setup?venue=delta_india&new=1');
    expect(await screen.findByText('Where do you trade?')).toBeTruthy();
    expect(createTradingAccount).not.toHaveBeenCalled();
  });

  it('a failed create stays on the exchange step and says so', async () => {
    createTradingAccount.mockRejectedValueOnce(new Error('Server said no'));
    mount();
    fireEvent.click(await screen.findByText('Delta'));
    expect(await screen.findByText('Where do you trade?')).toBeTruthy();
    await vi.waitFor(() => expect(toastError).toHaveBeenCalledWith('Could not create the account', 'Server said no'));
  });

  it('someone who already holds a plan sees "Plan active", never a ticked "Start free trial"', async () => {
    auth.user = { access: 'active', isTrial: false };
    accountsCtx.accounts = [{ id: 'acc-1', name: 'Exness-Demo' }];
    accountsCtx.selectedAccount = { id: 'acc-1', name: 'Exness-Demo' };
    guardCtx.selected = { gaps: [{ key: 'key' }] };
    mount();
    await screen.findByText(/connect-flow/);
    expect(screen.getAllByText('Plan active').length).toBeGreaterThan(0);
    expect(screen.queryByText('Start free trial')).toBeNull();
  });
});

describe('going back over finished steps', () => {
  it('Back to the exchange step for an existing account shows its name, never a second create', async () => {
    accountsCtx.accounts = [{ id: 'acc-1', name: 'Exness-Demo' }];
    accountsCtx.selectedAccount = { id: 'acc-1', name: 'Exness-Demo' };
    guardCtx.selected = { gaps: [{ key: 'key' }] };
    mount();
    // No key yet, so they are on the key step; its Back goes to the exchange.
    await screen.findByText(/connect-flow/);
    fireEvent.click(screen.getByText('Back'));
    expect(await screen.findByText('Exness-Demo')).toBeTruthy();
    expect(screen.queryByText('Where do you trade?', { selector: 'button' })).toBeNull();
    expect(screen.getByText('Add another account')).toBeTruthy();
  });

  it('with every step done, going back shows "Setup is complete" and a way to the overview', async () => {
    auth.user = { access: 'active', isTrial: false };
    accountsCtx.accounts = [{ id: 'acc-1', name: 'Exness-Demo' }];
    accountsCtx.selectedAccount = { id: 'acc-1', name: 'Exness-Demo' };
    // Key still missing on mount so the page does not redirect straight away…
    guardCtx.selected = { gaps: [{ key: 'key' }] };
    const view = mount();
    await screen.findByText(/connect-flow/);
    fireEvent.click(screen.getByText('Next'));
    // …then the key connects (as the guard state refreshes) while they look on.
    guardCtx.selected = { gaps: [] };
    view.rerender(<MemoryRouter><SetupPage /></MemoryRouter>);
    expect(await screen.findByText(/Setup is complete/)).toBeTruthy();
    expect(screen.getByText('Go to overview')).toBeTruthy();
  });
});

describe('the free trial starts by itself at connect (28 Dec 2026)', () => {
  const fresh = { access: 'none', isTrial: false, freeTrialAvailable: true, connectTrialDays: 3 };
  const connected = (propFirmSlug) => {
    accountsCtx.accounts = [{ id: 'acc-1', name: 'Main', propFirmSlug }];
    accountsCtx.selectedAccount = accountsCtx.accounts[0];
    guardCtx.selected = { loaded: true, connection: { status: 'active' }, gaps: [{ key: 'rules' }] };
  };
  it('starts once when the key is in, and reads the plan again', async () => {
    connected('delta_india');
    auth.user = fresh;
    const { rerender } = mount();
    await vi.waitFor(() => expect(auth.refetchSubscription).toHaveBeenCalled());
    rerender(<MemoryRouter initialEntries={['/dashboard/setup']}><SetupPage /></MemoryRouter>);
    expect(startFreeTrial).toHaveBeenCalledTimes(1);
  });
  it('not before the key is in', async () => {
    connected('delta_india');
    guardCtx.selected = { loaded: true, connection: null, gaps: [{ key: 'key' }, { key: 'rules' }] };
    auth.user = fresh;
    mount();
    expect(await screen.findByText('connect-flow embedded=true')).toBeTruthy();
    expect(startFreeTrial).not.toHaveBeenCalled();
  });
  it('not while the account is still loading, when it has no gaps yet', async () => {
    connected('delta_india');
    guardCtx.selected = { loaded: false, connection: null, gaps: [] };
    auth.user = fresh;
    mount();
    await new Promise((r) => setTimeout(r, 50));
    expect(startFreeTrial).not.toHaveBeenCalled();
  });
  it('never for MetaTrader, a used trial, or a server without the connect trial', async () => {
    for (const [slug, user] of [['mt', fresh], ['delta_india', { ...fresh, freeTrialAvailable: false }], ['delta_india', { ...fresh, connectTrialDays: null }]]) {
      connected(slug);
      auth.user = user;
      const view = mount();
      await screen.findByText(/^rules step/);
      view.unmount();
    }
    expect(startFreeTrial).not.toHaveBeenCalled();
  });
  it('says the trial is on and when it ends, and the rules finish setup', async () => {
    connected('delta_india');
    auth.user = { access: 'trial', isTrial: true, trialEndsAtFirstLock: true, trialEndsAt: '2026-12-31T10:00:00Z' };
    mount();
    expect(await screen.findByText(/Your free trial is on/)).toBeTruthy();
    expect(screen.getByText(/until the morning after your first lock, or/)).toBeTruthy();
    // On the trial there is no plan step: rules, then alerts, then finished.
    fireEvent.click(screen.getByText('save rules'));
    // Nothing is said about the trial's end in a popup until setup is done...
    expect(screen.queryByText('You’re all set')).toBeNull();
    fireEvent.click(await screen.findByText('alerts step → done'));
    // ...then once, as the last thing: it ends at the first lock.
    expect(await screen.findByText('You’re all set')).toBeTruthy();
    expect(screen.getByText('The morning after your first lock')).toBeTruthy();
    expect(screen.getByText(/if no rule locks you/)).toBeTruthy();
  });
  it('does not announce a trial that has already had its first lock', async () => {
    connected('delta_india');
    auth.user = { access: 'trial', isTrial: true, trialEndsAtFirstLock: true, trialFirstLock: true, trialEndsAt: '2026-12-31T10:00:00Z' };
    mount();
    fireEvent.click(await screen.findByText('save rules'));
    fireEvent.click(await screen.findByText('alerts step → done'));
    await vi.waitFor(() => expect(guardCtx.refresh).toHaveBeenCalled());
    expect(screen.queryByText('You’re all set')).toBeNull();
  });
});
