import { describe, expect, it } from 'vitest';
import { alertView } from './alertView';

const v = (breachType, severity = 'critical', extra = {}) => alertView({ breachType, severity, ...extra }, 'Main');

describe('alertView: by type, never "getting close" for something that happened', () => {
  it.each([
    ['trade_blocked_cooldown', 'warning'],
    ['missing_stop_loss', 'warning'],
    ['protection_disconnected', 'warning'],
    ['manual_lock_started', 'warning'],
    ['max_trades_day_exceeded', 'warning'],
    ['risk_per_trade_exceeded', 'warning'],
    ['live_pnl_paused', 'warning'],
  ])('%s (%s) does not say "getting close"', (t, s) => {
    expect(v(t, s).headline).not.toMatch(/getting close/);
  });

  it('only real limits say "Limit hit"', () => {
    for (const t of ['daily_target_reached', 'daily_target_closed', 'profit_lock_hit', 'kill_switch_incomplete', 'manual_lock_closing', 'metatrader_key_invalid', 'some_new_type']) {
      expect(v(t).kicker).not.toBe('Limit hit');
    }
    expect(v('daily_loss_exceeded').kicker).toBe('Limit hit');
  });

  it('good news is green', () => {
    expect(v('daily_target_closed').tone).toBe('mint');
    expect(v('protection_restored', 'info').tone).toBe('mint');
  });

  it('a failure is never offered as a save to share', () => {
    for (const t of ['kill_switch_incomplete', 'trade_not_blocked', 'delta_key_invalid', 'protection_disconnected', 'instrument_not_closable', 'enforcement_unavailable']) {
      expect(v(t).share).toBe(false);
    }
    expect(v('trade_blocked_cooldown').share).toBe(true);
  });

  it('a lost connection goes to the connect page', () => {
    expect(v('delta_key_invalid').go.to).toBe('/dashboard/connect');
    expect(v('protection_disconnected', 'warning').go.to).toBe('/dashboard/connect');
    expect(v('delta_key_invalid', 'critical', { context: { lockBypassed: true } }).kicker).toBe('Lock not enforced');
  });

  it('no plan goes to billing', () => {
    expect(v('enforcement_unavailable', 'critical', { ruleSlug: 'daily-loss', context: { reason: 'unentitled' } }).go.to).toBe('/dashboard/account/billing');
  });
});

import { alertBody } from './alertView';
describe('alertBody', () => {
  it('drops a lead-in the headline already says', () => {
    const view = alertView({ breachType: 'daily_loss_exceeded', severity: 'critical' }, 'Main');
    expect(alertBody('Daily loss limit hit: down 4.00 USD. Limit: 4 USD.', view)).toBe('Down 4.00 USD. Limit: 4 USD.');
  });
  it('keeps everything else as is', () => {
    const view = alertView({ breachType: 'daily_target_closed', severity: 'critical' }, 'Main');
    const msg = 'Daily profit target hit: up 27049.34 INR (target 27000.00 INR).';
    expect(alertBody(msg, view)).toBe(msg);
    expect(alertBody('Trade on BTCUSDT blocked — cooldown active.', view)).toBe('Trade on BTCUSDT blocked — cooldown active.');
  });
});

describe('alertView: position exit closes, it does not lock', () => {
  it('names what happened without calling it a limit or a lock', () => {
    const loss = v('position_exit_loss');
    const profit = v('position_exit_profit');
    expect(loss.kicker).toBe('Positions closed');
    expect(loss.tone).toBe('amber');
    expect(profit.tone).toBe('mint');
    expect(JSON.stringify([loss.title, profit.title]).toLowerCase()).not.toMatch(/lock|limit hit/);
  });
});
