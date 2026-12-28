import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const fetchRulesBundle = vi.fn();
const saveRuleInstance = vi.fn();
vi.mock('../../api/rulesApi', () => ({
  fetchRulesBundle: (...a) => fetchRulesBundle(...a),
  saveRuleInstance: (...a) => saveRuleInstance(...a),
}));
vi.mock('../dashboard/RulesTerminal', async () => {
  // Only buildFields is needed; the page itself is far too heavy to load here.
  const buildFields = (template, instance) => {
    const cfg = instance?.config ?? {};
    return template.definition.fields.map((f) => ({ ...f, value: Object.prototype.hasOwnProperty.call(cfg, f.key) ? cfg[f.key] : f.value }));
  };
  return { buildFields };
});

import SetupRulesStep from './SetupRulesStep';

const sel = (key, label, value, options, extra = {}) => ({ key, type: 'select', label, value, options: options.map(([l, v]) => ({ label: l, value: v })), ...extra });
const num = (key, label, value, extra = {}) => ({ key, type: 'number', label, value, ...extra });
const MODE = [['% of balance', 'percent'], ['$ amount', 'amount']];
const templates = [
  { slug: 'close-after-losses', name: 'Break after losses in a row', definition: { fields: [num('consecutiveLosses', 'Soft cooldown after losses', '3'), num('cooldownHours', 'Soft cooldown duration', '3', { suffix: 'hr' }), num('hardLossCount', 'Hard lock after losses', '5'), num('hardCooldownHours', 'Hard lock duration', '12', { suffix: 'hr' })] } },
  { slug: 'daily-loss', name: 'Daily loss protection', definition: { fields: [
    sel('mode', 'Limit type', 'percent', MODE),
    num('dailyLossPct', 'Daily loss limit', '2', { suffix: '%', showWhen: { key: 'mode', equals: 'percent' } }),
    num('warningPct', 'Warning at', '1.5', { suffix: '%', showWhen: { key: 'mode', equals: 'percent' } }),
    num('dailyLossAmount', 'Daily loss limit', '500', { prefix: '$', showWhen: { key: 'mode', equals: 'amount' } }),
    num('warningAmount', 'Warning at', '375', { prefix: '$', showWhen: { key: 'mode', equals: 'amount' } }),
  ] } },
  { slug: 'daily-profit-target', name: 'Daily profit target', definition: { fields: [
    sel('mode', 'Target type', 'percent', MODE),
    num('dailyTargetPct', 'Daily profit target', '3', { suffix: '%', showWhen: { key: 'mode', equals: 'percent' } }),
    num('dailyTargetAmount', 'Daily profit target', '750', { prefix: '$', showWhen: { key: 'mode', equals: 'amount' } }),
    sel('targetAction', 'When the target is reached', 'after_close', [['Lock after the trade closes', 'after_close'], ['Trail a profit lock', 'trail']]),
    num('profitLockInitial', 'Lock in at first', '300', { prefix: '$', showWhen: { key: 'targetAction', equals: 'trail' } }),
  ] } },
  { slug: 'max-trades-day', name: 'Max trades per day', definition: { fields: [num('maxTrades', 'Trade limit per day', '10')] } },
  { slug: 'risk-per-trade', name: 'Risk per trade', definition: { fields: [
    sel('mode', 'Limit type', 'percent', [['% of balance', 'percent'], ['Flat amount', 'amount']], { selectable: true }),
    num('maxRiskPct', 'Max risk per trade', '1', { suffix: '%', showWhen: { key: 'mode', equals: 'percent' } }),
    num('maxRiskAmount', 'Max loss per trade', '', { prefix: '$', showWhen: { key: 'mode', equals: 'amount' } }),
    sel('onBreach', 'When breached', 'alert', [['Alert me only', 'alert'], ['Close the position', 'close']]),
  ] } },
];
const report = {
  enoughData: true, score: 28, revengeTrades: 12, currency: 'USD',
  profile: { losses: 14, avgLoss: -8.4 }, worstDay: { date: '2026-12-06', pnl: -51.86 },
  checks: [{ id: 'cost', status: 'problem', value: 56, fix: { rule: 'daily-loss', text: 'x: y' } }, { id: 'streaks', status: 'problem', value: 50, fix: { rule: 'close-after-losses', text: 'x: y' } }],
};
const account = { id: 'acc-1', accountCurrency: 'USD' };
const mount = (props = {}) => {
  const onContinue = vi.fn();
  render(<SetupRulesStep accessToken="t" account={account} report={report} onContinue={onContinue} {...props} />);
  return onContinue;
};
const saved = () => saveRuleInstance.mock.calls.map(([a]) => a);
const SAVE = { name: 'Save rules and choose a plan' };

beforeEach(() => {
  fetchRulesBundle.mockReset().mockResolvedValue({ templates, instances: [] });
  saveRuleInstance.mockReset().mockResolvedValue({ saved: true });
});

describe('setup: the rules step, before the plan', () => {
  it('offers exactly four rules, as flat amounts: no % choice anywhere', async () => {
    mount();
    await screen.findByLabelText('Daily loss limit');
    expect(screen.getAllByRole('switch').map((s) => s.getAttribute('aria-label').split(':')[0]))
      .toEqual(['Daily loss protection', 'Max trades per day', 'Daily profit target', 'Break after losses in a row']);
    expect(screen.queryByText('% of balance')).toBeNull();
    // The other rules sit under "More rules", closed until asked for (owner, 28 Dec 2026).
    expect(screen.queryByRole('switch', { name: /Risk per trade/ })).toBeNull();
  });

  it('fills in the numbers from their own trades, and every one can be changed', async () => {
    const onContinue = mount();
    const daily = await screen.findByLabelText('Daily loss limit');
    expect(daily.value).toBe('15'); // two average losing trades of 8.4, rounded down
    expect(screen.getByLabelText('Losses in a row').value).toBe('2'); // they keep trading after two losses
    expect(screen.getByLabelText('Cooldown hours').value).toBe('3');
    expect(screen.getByText(/come from your own trades/)).toBeTruthy();

    fireEvent.change(daily, { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', SAVE));
    await waitFor(() => expect(onContinue).toHaveBeenCalled());
    expect(saved().map((c) => c.templateSlug).sort()).toEqual(['close-after-losses', 'daily-loss', 'max-trades-day']); // the three that are on
    const dl = saved().find((c) => c.templateSlug === 'daily-loss');
    expect(dl).toMatchObject({ tradingAccountId: 'acc-1', enabled: true, config: { mode: 'amount', dailyLossAmount: 20, warningAmount: 15 } });
    expect(dl.config.dailyLossPct).toBeUndefined(); // the % fields are never saved
    expect(saved().find((c) => c.templateSlug === 'close-after-losses').config).toMatchObject({ consecutiveLosses: 2, cooldownHours: 3, hardLossCount: 5, hardCooldownHours: 12 });
  });

  it('rules that are off are pre-filled too, ready to switch on', async () => {
    const onContinue = mount();
    await screen.findByLabelText('Daily loss limit');
    expect(screen.getByRole('switch', { name: 'Max trades per day: on' })).toBeTruthy(); // always on, at 3
    expect(screen.getByLabelText('Trade limit per day').value).toBe('3');
    fireEvent.change(screen.getByLabelText('Trade limit per day'), { target: { value: '6' } });
    fireEvent.click(screen.getByRole('switch', { name: 'Daily profit target: off' }));
    const target = screen.getByLabelText('Daily profit target');
    expect(target.value).toBe('20'); // one and a half times their $15 daily limit, rounded down
    fireEvent.change(target, { target: { value: '40' } });
    fireEvent.click(screen.getByRole('button', SAVE));
    await waitFor(() => expect(onContinue).toHaveBeenCalled());
    expect(saved().find((c) => c.templateSlug === 'max-trades-day')).toMatchObject({ enabled: true, config: { maxTrades: 6 } });
    const pt = saved().find((c) => c.templateSlug === 'daily-profit-target');
    expect(pt.config).toMatchObject({ mode: 'amount', dailyTargetAmount: 40, targetAction: 'after_close' });
    expect(pt.config.profitLockInitial).toBeUndefined();
  });

  it('never says the guard is on', async () => {
    mount();
    await screen.findByLabelText('Daily loss limit');
    expect(screen.queryByText(/guard is on/i)).toBeNull();
  });

  it('what they already saved wins over a suggestion', async () => {
    fetchRulesBundle.mockResolvedValue({ templates, instances: [{ templateSlug: 'daily-loss', enabled: true, config: { mode: 'amount', dailyLossAmount: 40, warningAmount: 30 } }] });
    const onContinue = mount();
    expect((await screen.findByLabelText('Daily loss limit')).value).toBe('40');
    fireEvent.click(screen.getByRole('button', SAVE));
    await waitFor(() => expect(onContinue).toHaveBeenCalled());
    expect(saved().find((c) => c.templateSlug === 'daily-loss').config.warningAmount).toBe(30); // their own warning level is kept
  });

  it('no report to go on: default numbers, daily loss and the cooldown on', async () => {
    const onContinue = mount({ report: { enoughData: false, trades: 3 }, thin: true });
    expect((await screen.findByLabelText('Daily loss limit')).value).toBe('500');
    expect(screen.getByLabelText('Losses in a row').value).toBe('3');
    expect(screen.getByRole('switch', { name: 'Max trades per day: on' })).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Daily profit target: off' })).toBeTruthy();
    expect(screen.queryByText(/come from your own trades/)).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: 'Daily profit target: off' }));
    expect(screen.getByLabelText('Daily profit target').value).toBe('750');
    fireEvent.click(screen.getByRole('button', SAVE));
    await waitFor(() => expect(onContinue).toHaveBeenCalled());
    expect(saved().map((c) => c.templateSlug).sort()).toEqual(['close-after-losses', 'daily-loss', 'daily-profit-target', 'max-trades-day']);
  });

  it('a blank limit on a rule that is on is refused; off rules are not written', async () => {
    const onContinue = mount();
    await screen.findByLabelText('Daily loss limit');
    fireEvent.click(screen.getByRole('switch', { name: 'Break after losses in a row: on' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Max trades per day: on' }));
    fireEvent.change(screen.getByLabelText('Daily loss limit'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', SAVE));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(saveRuleInstance).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Daily loss limit'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', SAVE));
    await waitFor(() => expect(onContinue).toHaveBeenCalled());
    expect(saved().map((c) => c.templateSlug)).toEqual(['daily-loss']);
  });

  it('can be skipped: nothing is saved, and setup carries on', async () => {
    const onContinue = mount();
    await screen.findByLabelText('Daily loss limit');
    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    expect(onContinue).toHaveBeenCalled();
    expect(saveRuleInstance).not.toHaveBeenCalled();
  });

  it('a failed save stays on the step and says so', async () => {
    saveRuleInstance.mockRejectedValue(new Error('Server said no'));
    const onContinue = mount();
    await screen.findByLabelText('Daily loss limit');
    fireEvent.click(screen.getByRole('button', SAVE));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Server said no/);
    expect(onContinue).not.toHaveBeenCalled();
  });

  it('More rules: closed at first; opened, a rule is set in the Rules page\'s own form and saved with the rest', async () => {
    const hours = { id: 't-hours', slug: 'trading-hours', name: 'Trading hours', description: 'old text', definition: { fields: [
      { key: 'tradeFrom', type: 'time', label: 'Trade from', value: '09:00' },
      { key: 'tradeTo', type: 'time', label: 'Trade until', value: '21:00' },
      { key: 'tradeDays', type: 'days', label: 'Trading days', value: ['mon', 'tue', 'wed', 'thu', 'fri'] },
    ] } };
    fetchRulesBundle.mockResolvedValue({ templates: [...templates, hours], instances: [] });
    mount();
    await screen.findByLabelText('Daily loss limit');
    expect(screen.queryByRole('switch', { name: /Trading hours/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /More rules/ }));
    expect(screen.queryByText('old text')).toBeNull(); // never the template's own description
    fireEvent.click(screen.getByRole('switch', { name: 'Trading hours: off' }));
    fireEvent.click(screen.getByRole('button', { name: 'Fri' }));
    fireEvent.click(screen.getByRole('button', SAVE));
    await waitFor(() => expect(saveRuleInstance).toHaveBeenCalledWith(expect.objectContaining({
      templateSlug: 'trading-hours', enabled: true,
      config: { tradeFrom: '09:00', tradeTo: '21:00', tradeDays: ['mon', 'tue', 'wed', 'thu'] },
    })));
  });

  it('More rules: a rule switched on with settings that cannot work is not saved', async () => {
    const hours = { id: 't-hours', slug: 'trading-hours', name: 'Trading hours', definition: { fields: [
      { key: 'tradeFrom', type: 'time', label: 'Trade from', value: '09:00' },
      { key: 'tradeTo', type: 'time', label: 'Trade until', value: '09:00' },
      { key: 'tradeDays', type: 'days', label: 'Trading days', value: ['mon'] },
    ] } };
    fetchRulesBundle.mockResolvedValue({ templates: [...templates, hours], instances: [] });
    mount();
    await screen.findByLabelText('Daily loss limit');
    fireEvent.click(screen.getByRole('button', { name: /More rules/ }));
    fireEvent.click(screen.getByRole('switch', { name: 'Trading hours: off' }));
    fireEvent.click(screen.getByRole('button', SAVE));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Trading hours: The start and the end time cannot be the same/);
    expect(saveRuleInstance).not.toHaveBeenCalled();
  });
});
