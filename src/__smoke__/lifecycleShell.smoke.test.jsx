/**
 * Smoke: the shell in each kind of lifecycle state, rendered for real with
 * every API mocked. The helpers are unit-tested in lib/lifecycle.test.js;
 * this checks the pieces arrive on screen together — pill, band, lock,
 * sidebar, kill switch, rules — for a user the server calls unprotected.
 */
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { getExchangeCredentialsStatus } from '../api/exchangeCredentialsApi';
import { fetchNotificationSettings } from '../api/notificationsApi';
import { fetchBreaches } from '../api/breachesApi';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

const account = {
  id: 'acc-1', name: 'Delta main', propFirmSlug: 'delta_india', accountSize: 5000,
  dailyPnl: -42.5, currentEquity: 4957.5, dailyStartingEquity: 5000, tradeCountToday: 3,
  consecutiveLosses: 1, cooldownUntil: null, cooldownReason: null, accountCurrency: 'USD', timezone: 'Asia/Kolkata',
};

const auth = { user: null };
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ session: { access_token: 'tok' }, user: auth.user, logout: vi.fn() }),
}));
vi.mock('../lib/supabaseClient', () => ({
  supabase: { channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel: vi.fn() },
}));
vi.mock('../api/tradingAccountsApi', () => ({
  fetchTradingAccounts: vi.fn(async () => [account]),
  setRuleLockDays: vi.fn(),
}));
vi.mock('../api/exchangeCredentialsApi', () => ({
  getExchangeCredentialsStatus: vi.fn(async () => ({ status: 'active', enforcementCapable: true, lastValidatedAt: new Date().toISOString() })),
  exchangeFromBrokerSlug: (s) => (s === 'delta_india' ? 'delta_india' : null),
  connectExchangeCredentials: vi.fn(), disconnectExchangeCredentials: vi.fn(),
}));
vi.mock('../api/rulesApi', () => ({
  fetchRulesBundle: vi.fn(async () => ({
    templates: [
      { slug: 'daily-loss', name: 'Daily loss protection', eligible: true, definition: { fields: [{ key: 'mode', type: 'select', value: 'percent' }, { key: 'dailyLossPct', label: 'Daily loss', type: 'number', value: '2', suffix: '%', showWhen: { key: 'mode', equals: 'percent' } }] } },
      { slug: 'max-trades-day', name: 'Max trades per day', eligible: true, definition: { fields: [{ key: 'maxTrades', label: 'Max trades', type: 'number', value: '10' }] } },
    ],
    instances: [{ templateSlug: 'daily-loss', enabled: true, config: { mode: 'percent', dailyLossPct: '2' } }],
    ruleLock: { locked: false, days: 7 },
  })),
  saveRuleInstance: vi.fn(), cancelPendingRuleChange: vi.fn(),
}));
vi.mock('../api/notificationsApi', () => ({
  fetchNotificationSettings: vi.fn(async () => ({ telegramConnected: true, emailNotificationsEnabled: false })),
  updateNotificationSettings: vi.fn(), createTelegramBindingLink: vi.fn(), disconnectTelegram: vi.fn(),
}));
vi.mock('../api/calendarApi', async () => { const { calendarSample } = await import('../fixtures/calendarSample'); return { fetchCalendar: vi.fn(async () => calendarSample()), scheduleCalendarLock: vi.fn() }; });
vi.mock('../api/breachesApi', () => ({ fetchBreaches: vi.fn(async () => []), acknowledgeBreaches: vi.fn() }));
const d = (n) => new Date(Date.now() - n * 86400000);
const closedTrades = [
  { tradeUid: 't1', symbol: 'BTCUSD', side: 'BUY', status: 'CLOSED', pnl: 120, openedAt: d(3).toISOString(), closedAt: d(3).toISOString() },
  { tradeUid: 't2', symbol: 'ETHUSD', side: 'SELL', status: 'CLOSED', pnl: -80, openedAt: d(2).toISOString(), closedAt: d(2).toISOString() },
  { tradeUid: 't3', symbol: 'BTCUSD', side: 'BUY', status: 'CLOSED', pnl: -30, openedAt: d(1).toISOString(), closedAt: d(1).toISOString() },
];
vi.mock('../api/tradesApi', () => ({
  fetchJournalStats: vi.fn(async () => ({
    overview: { totalPnl: 10, winRate: 33.3, profitFactor: 1.09, avgHoldSeconds: 900, closedTrades: 3 },
    equityCurve: [{ date: '2026-09-17', cumPnl: 120 }, { date: '2026-09-18', cumPnl: 40 }, { date: '2026-09-19', cumPnl: 10 }],
    byDayOfWeek: [{ day: 'Mon', count: 1, pnl: 120 }, { day: 'Tue', count: 1, pnl: -80 }, { day: 'Wed', count: 1, pnl: -30 }],
    behavior: { totalRuleBlocks: 2 },
  })),
  fetchTaxSummary: vi.fn(async () => ({ fyLabel: 'FY2026-27', netTradingPnl: { value: 8930.9 }, positionCount: 12 })),
  fetchJournalTrades: vi.fn(async () => closedTrades),
  fetchUnifiedTrades: vi.fn(async () => closedTrades),
  fetchBehaviorTags: vi.fn(async () => ({ behaviorTags: [{ tag: 'OVERTRADER', severity: 'HIGH', matchCount: 2, tradeCount: 3, description: 'You take too many trades.' }], disciplineScore: { overall: 72 } })),
}));
vi.mock('../api/pricingApi', async () => {
  const { hookFrom } = await import('../test/pricingMock');
  const getPricingPlans = vi.fn(async () => [{ slug: 'pro', intervals: [{ interval: 'monthly', price: 1299 }] }]);
  return { getPricingPlans, usePricingPlans: hookFrom(getPricingPlans) };
});
vi.mock('../api/userApi', () => ({ armLockout: vi.fn(), LOCKOUT_HOUR_OPTIONS: [3, 6, 12] }));
vi.mock('../components/support/SupportChat', () => ({ default: () => null }));
vi.mock('../components/dashboard/WelcomeCelebration', () => ({ default: () => null }));
vi.mock('../components/dashboard/PhonePrompt', () => ({ default: () => null }));
vi.mock('../components/dashboard/VerifyEmailBanner', () => ({ default: () => null }));
vi.mock('../components/dashboard/TrialGate', () => ({ TrialBanner: () => null, UpgradeWall: () => null }));

import DashboardLayout from '../components/dashboard/DashboardLayout';
import OverviewPage from '../pages/OverviewPage';
import LiveGuardPage from '../pages/LiveGuardPage';
import RulesTerminal from '../components/dashboard/RulesTerminal';
import AllTradesPage from '../pages/AllTradesPage';
import { ToastProvider } from '../components/common/ToastProvider';
import { useState } from 'react';
import { useTradingAccounts } from '../context/TradingAccountContext';
import { fetchTradingAccounts } from '../api/tradingAccountsApi';

/* A page with its own state that refreshes the accounts, as setup does
   after "Continue" on Name the account. */
function RefreshProbe() {
  const { refreshTradingAccounts } = useTradingAccounts();
  const [step, setStep] = useState(1);
  return (
    <div>
      <span>{`probe step ${step}`}</span>
      <button type="button" onClick={() => { setStep(2); void refreshTradingAccounts(); }}>probe continue</button>
    </div>
  );
}

function mount(path) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/dashboard" element={<DashboardLayout />}>
            <Route path="overview" element={<OverviewPage />} />
            <Route path="live" element={<LiveGuardPage />} />
            <Route path="rules" element={<RulesTerminal />} />
            <Route path="trades" element={<AllTradesPage />} />
            <Route path="probe" element={<RefreshProbe />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

const base = { id: 'u1', name: 'Prashant Pathak', email: 'p@x.com', planKnown: true };
const failed = { ...base, planState: 'pf', planProtected: false, access: 'expired', isExpired: true };
const cancelledTrial = { ...base, planState: 'tc', planProtected: true, planStateEndsAt: '2026-10-15T12:00:00Z', access: 'trial', isTrial: true, trialAutoRenews: false, subscriptionCanceled: true };
const cancelled = { ...base, planState: 'pc', planProtected: true, planStateEndsAt: '2026-11-15T12:00:00Z', access: 'active', subscriptionCanceled: true };

beforeEach(() => { localStorage.clear(); });

describe('key connected, never started a trial (s3)', () => {
  beforeEach(() => { auth.user = { ...base, planState: 'none', planProtected: false, access: 'none' }; });

  it('shows every rule, none switchable, under the one step left', async () => {
    mount('/dashboard/rules');
    await waitFor(() => expect(screen.getByText('Your rules switch on with your plan')).toBeTruthy());
    expect(screen.getAllByText('Setup · step 5 of 5').length).toBeGreaterThan(1); // logo line and the card (plan step is 5 of 5 since 27 Dec 2026)
    expect(screen.getByRole('button', { name: 'Choose a plan →' })).toBeTruthy();
    expect(await screen.findByText('Daily loss protection')).toBeTruthy();
    expect(screen.getByText('Max trades per day')).toBeTruthy();
    for (const sw of screen.getAllByRole('switch')) expect(sw.getAttribute('aria-disabled')).toBe('true');
  });

  it('locks All trades until a plan starts', async () => {
    mount('/dashboard/trades');
    await waitFor(() => expect(screen.getAllByText('Starts with your plan').length).toBeGreaterThan(0));
  });
});

describe('payment failed (pf)', () => {
  beforeEach(() => { auth.user = failed; });

  it('says so in the pill and the band, and points at Plan & billing', async () => {
    // The band shows on every page but Overview, whose hero says it instead.
    mount('/dashboard/trades');
    await waitFor(() => expect(screen.getAllByText('Not protected · payment failed').length).toBeGreaterThan(0));
    expect(screen.getByText('Payment failed. Your guard is off.')).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Pay ₹1,299 →' })[0].getAttribute('href')).toBe('/dashboard/account/billing');
  });

  it('on Overview the hero says it once, with the one way out, and no band above it', async () => {
    mount('/dashboard/overview');
    await waitFor(() => expect(document.querySelector('[data-ov-hero]')).toBeTruthy());
    expect(screen.getByText('Not protected')).toBeTruthy();
    expect(screen.queryByText('Payment failed. Your guard is off.')).toBeNull();
    expect(screen.getAllByRole('link').some((a) => a.getAttribute('href') === '/dashboard/account/billing')).toBe(true);
  });

  it('turns the Overview hero off and stops implying enforcement', async () => {
    mount('/dashboard/overview');
    await waitFor(() => expect(document.querySelector('[data-ov-hero]')).toBeTruthy());
    expect(document.querySelector('[data-ov-hero="mint"]')).toBeNull();
    expect(screen.queryByText(/left of today/)).toBeNull();
    expect(screen.queryByText('Protected')).toBeNull();
  });

  it('locks Live guard with one way out, and leaves the page underneath', async () => {
    mount('/dashboard/live');
    await waitFor(() => expect(screen.getByText('Off until your payment goes through')).toBeTruthy());
    const cta = screen.getAllByRole('link', { name: 'Pay ₹1,299' }).find((a) => a.getAttribute('href').includes('return='));
    expect(cta.getAttribute('href')).toBe('/dashboard/account/billing?return=%2Fdashboard%2Flive');
  });

  it('does not lock All trades: your record stays readable', async () => {
    mount('/dashboard/trades');
    await waitFor(() => expect(screen.getAllByText('Not protected · payment failed').length).toBeGreaterThan(0));
    expect(screen.queryByText('Off until your payment goes through')).toBeNull();
  });

  it('switches the kill switch off until the payment goes through, and says why', async () => {
    mount('/dashboard/overview');
    await waitFor(() => expect(screen.getAllByText('Not protected · payment failed').length).toBeGreaterThan(0));
    const ks = screen.getByRole('button', { name: 'Kill switch' });
    expect(ks.getAttribute('aria-disabled')).toBe('true');
    expect(ks.getAttribute('title')).toBe('Switches back on when your plan is active again');
  });

  it('marks the sidebar: LOCKED pages, "!" on Plan & billing, rules SAVED', async () => {
    mount('/dashboard/overview');
    // Live guard is locked. Journal is not marked: All trades and Tax are
    // still open, so its item opens All trades instead of a lock card.
    await waitFor(() => expect(screen.getAllByText('LOCKED').length).toBe(1));
    const nav = screen.getByRole('navigation', { name: 'Dashboard' });
    const journal = [...nav.querySelectorAll('a')].find((a) => a.textContent.trim() === 'Journal');
    expect(journal.getAttribute('href')).toBe('/dashboard/trades');
    expect(screen.getByText('SAVED')).toBeTruthy();
    expect(screen.getByText('Pro · payment failed')).toBeTruthy();
  });

  it('shows rules view-only', async () => {
    mount('/dashboard/rules');
    await waitFor(() => expect(screen.getByText('Not enforced')).toBeTruthy());
    expect(screen.getByText(/Your rules are saved\. They act on your trades again once your plan is on\./)).toBeTruthy();
    const switches = await screen.findAllByRole('switch');
    for (const sw of switches) expect(sw.getAttribute('aria-disabled')).toBe('true');
  });
});

describe('Pro cancelled, still inside the period (pc)', () => {
  beforeEach(() => { auth.user = cancelled; });

  it('is protected, says until when, and locks nothing', async () => {
    mount('/dashboard/live');
    await waitFor(() => expect(screen.getAllByText(/Protected · until 15 Nov/).length).toBeGreaterThan(0));
    expect(screen.getByText('Pro ends 15 Nov.')).toBeTruthy();
    expect(screen.queryByText('LOCKED')).toBeNull();
    expect(screen.queryByText(/Needs an active plan/)).toBeNull();
  });
});

describe('trial cancelled, but this account’s key was never connected (s2)', () => {
  beforeEach(() => {
    auth.user = { ...base, planState: 'tc', planProtected: true, planStateEndsAt: '2026-10-15T12:00:00Z', access: 'trial', isTrial: true, subscriptionCanceled: true };
    getExchangeCredentialsStatus.mockImplementation(async () => ({ status: 'not_connected' }));
  });
  afterEach(() => {
    getExchangeCredentialsStatus.mockImplementation(async () => ({ status: 'active', enforcementCapable: true, lastValidatedAt: new Date().toISOString() }));
  });

  it('is setup, not a trial: red pill, "Nothing is watching", Live guard locked', async () => {
    mount('/dashboard/live');
    await waitFor(() => expect(screen.getByText('Connect Delta to see this')).toBeTruthy());
    expect(screen.getAllByText('Not protected').length).toBeGreaterThan(0);
    // Locked page: the lock card makes the ask, so the band steps aside.
    expect(screen.queryByText('Nothing is watching Delta main yet.')).toBeNull();
    expect(screen.getAllByText('Setup · step 2 of 5').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Connect Delta' }).some((a) => a.getAttribute('href') === '/dashboard/setup?return=%2Fdashboard%2Flive')).toBe(true);
    expect(screen.getByRole('button', { name: 'Kill switch' }).getAttribute('aria-disabled')).toBe('true');
  });
});

describe('an API that does not send the lifecycle state yet', () => {
  beforeEach(() => { auth.user = { ...base, access: 'active' }; });

  it('leaves the shell exactly as before: no locks, no plan band', async () => {
    mount('/dashboard/live');
    await waitFor(() => expect(screen.getAllByText(/ARMED/i).length).toBeGreaterThan(0));
    expect(screen.queryByText('LOCKED')).toBeNull();
  });
});

describe('a reload shows one skeleton, then the real page — nothing in between', () => {
  beforeEach(() => { auth.user = failed; });
  afterEach(() => {
    getExchangeCredentialsStatus.mockImplementation(async () => ({ status: 'active', enforcementCapable: true, lastValidatedAt: new Date().toISOString() }));
  });

  it('holds every state-dependent part until the key status is known', async () => {
    let release;
    const held = new Promise((r) => { release = () => r({ status: 'active', enforcementCapable: true }); });
    getExchangeCredentialsStatus.mockImplementation(() => held);
    mount('/dashboard/live');
    expect(await screen.findByText('Loading your dashboard…')).toBeTruthy();
    // No guess on screen: no lock, no band, no page, no plan line.
    expect(screen.queryByText('Off until your payment goes through')).toBeNull();
    expect(screen.queryByText('Payment failed. Your guard is off.')).toBeNull();
    expect(screen.queryByText('Pro · payment failed')).toBeNull();
    release();
    expect(await screen.findByText('Off until your payment goes through')).toBeTruthy();
    expect(screen.queryByText('Loading your dashboard…')).toBeNull();
  });
});

describe('after the first load, a refresh never swaps the page for the skeleton', () => {
  beforeEach(() => { auth.user = cancelledTrial; });
  afterEach(() => { fetchTradingAccounts.mockImplementation(async () => [account]); });

  it('keeps the page mounted, and its state, while accounts reload', async () => {
    mount('/dashboard/probe');
    expect(await screen.findByText('probe step 1')).toBeTruthy();
    let release;
    fetchTradingAccounts.mockImplementation(() => new Promise((r) => { release = () => r([account]); }));
    screen.getByText('probe continue').click();
    // Setup used to be unmounted here and come back on step one, empty.
    expect(await screen.findByText('probe step 2')).toBeTruthy();
    expect(screen.queryByText('Loading your dashboard…')).toBeNull();
    release?.();
    await waitFor(() => expect(screen.getByText('probe step 2')).toBeTruthy());
    expect(screen.queryByText('Loading your dashboard…')).toBeNull();
  });
});

describe('an ended plan: a refresh never swaps the page for the old upgrade wall', () => {
  beforeEach(() => { auth.user = failed; });
  afterEach(() => { fetchTradingAccounts.mockImplementation(async () => [account]); });

  /* 10 Dec 2026: an expired user adding an account pressed Continue, the
     accounts reloaded, life was briefly unknown, and the legacy wall (meant
     only for an API with no plan state) replaced setup for a moment. Setup
     remounted on "Name the account" and every Continue made another account. */
  it('keeps the page mounted, and its state, while accounts reload', async () => {
    mount('/dashboard/probe');
    expect(await screen.findByText('probe step 1')).toBeTruthy();
    let release;
    fetchTradingAccounts.mockImplementation(() => new Promise((r) => { release = () => r([account]); }));
    screen.getByText('probe continue').click();
    expect(await screen.findByText('probe step 2')).toBeTruthy();
    release?.();
    await waitFor(() => expect(screen.getByText('probe step 2')).toBeTruthy());
  });
});

describe('a cancelled trial, armed, with no alert channel — each fact said once', () => {
  beforeEach(() => {
    auth.user = cancelledTrial;
    fetchNotificationSettings.mockImplementation(async () => ({ telegramConnected: false, emailNotificationsEnabled: false }));
  });
  afterEach(() => {
    fetchNotificationSettings.mockImplementation(async () => ({ telegramConnected: true, emailNotificationsEnabled: false }));
  });

  it('one banner, no setup card, alerts shown as off in Your setup', async () => {
    mount('/dashboard/overview');
    await waitFor(() => expect(screen.getByText('Trial cancelled. You won’t be charged.')).toBeTruthy());
    // Not a second banner line.
    expect(screen.queryByText('No alert channel connected')).toBeNull();
    // No "finish setup" card over a guard that is already on.
    expect(screen.queryByText(/Finish setup to turn the guard on/)).toBeNull();
    // Alerts wait in "Your setup", with the way to turn them on.
    const alerts = await screen.findByRole('link', { name: 'Alerts: Off' });
    expect(alerts.getAttribute('href')).toBe('/dashboard/alerts');
  });
});

describe('breach toasts', () => {
  afterEach(() => { fetchBreaches.mockImplementation(async () => []); });

  it('an ordinary trade opened/closed note never raises a "Limit hit" toast', async () => {
    auth.user = cancelled;
    fetchBreaches.mockImplementation(async () => [
      { id: 'i1', severity: 'info', breachType: 'trade_closed', ruleSlug: null, message: 'Trade closed: BTCUSD', tradingAccountId: 'acc-1', createdAt: new Date().toISOString() },
    ]);
    mount('/dashboard/overview');
    await waitFor(() => expect(screen.getAllByText(/Protected · until 15 Nov/).length).toBeGreaterThan(0));
    expect(screen.queryByText('Limit hit')).toBeNull();
  });

  it('a rule reached with no plan is an amber "Not enforced" toast that goes to Plan & billing', async () => {
    auth.user = failed;
    fetchBreaches.mockImplementation(async () => [
      { id: 'u1', severity: 'warning', breachType: 'enforcement_unavailable', ruleSlug: 'daily-loss', context: { reason: 'unentitled' }, message: "Daily loss limit reached · not enforced. Your plan isn't active.", tradingAccountId: 'acc-1', createdAt: new Date().toISOString() },
    ]);
    mount('/dashboard/overview');
    expect(await screen.findByText('Daily loss limit reached on Delta main')).toBeTruthy();
    expect(screen.getAllByText('Not enforced').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'See plans' })).toBeTruthy();
    expect(screen.queryByText('Limit hit')).toBeNull();
  });
});
