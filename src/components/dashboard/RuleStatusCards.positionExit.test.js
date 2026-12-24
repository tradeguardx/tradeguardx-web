import { describe, expect, it } from 'vitest';
import { computeRule } from './RuleStatusCards';
import { outsideRuleLock, positionExitExample } from './RulesTerminal';
import { rowFromLive } from '../../api/liveApi';
import { normalise } from '../../hooks/useLiveAccount';

const fmt = (v) => '$' + Math.round(v);
const cfg = { exitLossAmount: 50, exitProfitAmount: 80 };
const run = (live, c = cfg) => computeRule('position-exit', c, live, 1000, fmt);

describe('computeRule: position-exit', () => {
  it('adds every open position and what the set already booked', () => {
    const r = run({ openPnl: { 'C-BTC': -72.4, 'P-BTC': 41.1 }, setBooked: -8 });
    expect(r.status).toBe('Open positions down $39 of $50');
    expect(r.tone).toBe('warn');
    expect(Math.round(r.bar.pct)).toBe(79);
  });

  it('measures a profit against the profit level', () => {
    const r = run({ openPnl: { a: 30, b: 10 }, setBooked: 0 });
    expect(r.status).toBe('Open positions up $40 of $80');
    expect(r.tone).toBe('ok');
    expect(r.bar.pct).toBe(50);
  });

  it('says there is nothing open when flat, whatever was booked', () => {
    const r = run({ openPnl: {}, setBooked: -30 });
    expect(r.status).toBe('No open positions');
    expect(r.bar.pct).toBe(0);
  });

  it('works with only one level set and never promises a lock', () => {
    const r = run({ openPnl: { a: -10 } }, { exitLossAmount: 50, exitProfitAmount: '' });
    expect(r.trigger).toBe('Closes all open positions at $50 down · no lock');
    const up = run({ openPnl: { a: 10 } }, { exitLossAmount: 50, exitProfitAmount: '' });
    expect(up.status).toBe('Open positions up $10');
    expect(up.bar.pct).toBe(0);
  });

  it('is muted with no level at all', () => {
    expect(run({ openPnl: { a: -10 } }, {}).tone).toBe('muted');
  });
});

describe('live row carries what the set booked', () => {
  it('passes setBooked from the engine snapshot to the tile', () => {
    const row = normalise(rowFromLive({ accountId: 'a1', openPnl: { x: -31.3 }, setBooked: -8, source: 'cache' }));
    expect(row.setBooked).toBe(-8);
    expect(run(row).status).toBe('Open positions down $39 of $50');
  });

  it('is zero from an older engine that does not send it', () => {
    expect(normalise(rowFromLive({ accountId: 'a1', openPnl: {} })).setBooked).toBe(0);
  });
});

describe('rule lock', () => {
  it('does not hold the exit rule, and holds the limits', () => {
    expect(outsideRuleLock('position-exit')).toBe(true);
    expect(outsideRuleLock('daily-loss')).toBe(false);
  });
});

describe('positionExitExample: the legs are added up, in the trader\'s numbers', () => {
  it('shows a loss and a profit example', () => {
    expect(positionExitExample({ exitLossAmount: '50', exitProfitAmount: '80' })).toEqual([
      'One position is down $80 and another is up $30. Together you are down $50, so we close both.',
      'One position is up $120 and another is down $40. Together you are up $80, so we close both.',
    ]);
  });
  it('keeps small amounts readable and skips a level that is not set', () => {
    expect(positionExitExample({ exitLossAmount: 0.15, exitProfitAmount: '' }, '$')).toEqual([
      'One position is down $0.24 and another is up $0.09. Together you are down $0.15, so we close both.',
    ]);
    expect(positionExitExample({})).toEqual([]);
  });
});
