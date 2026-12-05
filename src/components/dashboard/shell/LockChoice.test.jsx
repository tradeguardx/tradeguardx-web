import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { OpenTradeLockChoice, PendingLockPanel } from './LockChoice';
import { activePending, pendingEndsAt } from '../../../lib/keptLock';

/**
 * The manual kill switch with a trade open: close everything now, or "Lock
 * now, keep this trade" (owner, 5 Dec 2026 — on from the press, timer from
 * the press, the trade keeps running).
 */
const renderChoice = (onArm = vi.fn()) => {
  render(<OpenTradeLockChoice symbols={['BTCUSD']} hours={6} setHours={() => {}} busy={false} onArm={onArm} />);
  return onArm;
};

describe('OpenTradeLockChoice', () => {
  it('names the open trade and defaults to locking now and keeping it', () => {
    renderChoice();
    expect(screen.getByText(/BTCUSD is open/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Lock now, keep this trade/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: /Close everything and lock now/ })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText(/Locked for 6 hours from now\. BTCUSD stays open with its stop-loss and target\. Any new trade is closed\./)).toBeInTheDocument();
  });

  it('asks for a confirm, then locks now and keeps the trade', () => {
    const onArm = renderChoice();
    fireEvent.click(screen.getByRole('button', { name: 'Arm the lockout' }));
    expect(screen.getByText(/Locked for 6 hours from now\. BTCUSD stays open; any new trade is closed\. There is no cancel\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Lock now, keep this trade' }));
    expect(onArm).toHaveBeenCalledWith('after_close');
  });

  it('arms close-now when chosen, and says the trade closes at market', () => {
    const onArm = renderChoice();
    fireEvent.click(screen.getByRole('radio', { name: /Close everything and lock now/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Arm the lockout' }));
    expect(screen.getByText(/BTCUSD will be closed at market now/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close it and lock 6h' }));
    expect(onArm).toHaveBeenCalledWith('close_now');
  });

  it('Back returns to the choice without arming', () => {
    const onArm = renderChoice();
    fireEvent.click(screen.getByRole('button', { name: 'Arm the lockout' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('button', { name: 'Arm the lockout' })).toBeInTheDocument();
    expect(onArm).not.toHaveBeenCalled();
  });
});

describe('PendingLockPanel (the kill switch is on, trade kept)', () => {
  it('shows the timer from the press, what is kept, and no cancel', () => {
    const requestedAt = new Date(Date.now() - 3_600_000).toISOString(); // pressed an hour ago
    const { container } = render(<PendingLockPanel pending={{ hours: 3, symbols: ['BTCUSD', 'ETHUSD'], requestedAt }} />);
    expect(screen.getByText(/Kill switch on/)).toBeInTheDocument();
    expect(container.querySelector('[data-field="remaining"]').textContent).toMatch(/^1h 59m|^2h 00m/);
    expect(screen.getByText('BTCUSD and ETHUSD kept open. Any new trade is closed.')).toBeInTheDocument();
    expect(screen.getByText(/no cancel/)).toBeInTheDocument();
  });

  it('is gone once the timer has run out, even with the trade still open', () => {
    const requestedAt = new Date(Date.now() - 4 * 3_600_000).toISOString();
    const { container } = render(<PendingLockPanel pending={{ hours: 3, symbols: ['BTCUSD'], requestedAt }} />);
    expect(container.textContent).toBe('');
  });

  it('ends at press + hours; the API\'s endsAt wins when present', () => {
    const p = { hours: 3, requestedAt: '2026-12-05T10:00:00.000Z', symbols: [] };
    expect(new Date(pendingEndsAt(p)).toISOString()).toBe('2026-12-05T13:00:00.000Z');
    expect(new Date(pendingEndsAt({ ...p, endsAt: '2026-12-05T13:00:01.000Z' })).toISOString()).toBe('2026-12-05T13:00:01.000Z');
    expect(activePending(p, Date.parse('2026-12-05T12:59:59Z'))).toBe(p);
    expect(activePending(p, Date.parse('2026-12-05T13:00:00Z'))).toBeNull();
  });
});

describe('many open trades (20 Nov: nine option strikes listed twice)', () => {
  const nine = ['MV-BTC-59800-211126', 'MV-BTC-60000-211126', 'MV-BTC-60200-211126', 'MV-BTC-60400-211126', 'MV-BTC-60600-211126', 'MV-BTC-60800-211126', 'MV-BTC-61000-211126', 'MV-BTC-61200-211126', 'MV-BTC-61400-211126'];
  it('counts them instead of listing every symbol', () => {
    render(<OpenTradeLockChoice symbols={nine} hours={3} setHours={() => {}} busy={false} onArm={() => {}} />);
    expect(screen.getByText('You have 9 trades open')).toBeTruthy();
    expect(screen.getByText(/MV-BTC-59800-211126, MV-BTC-60000-211126 and 7 more are open\./)).toBeTruthy();
    expect(screen.getByText('Lock now, keep these trades')).toBeTruthy();
    expect(screen.getByText(/We close all 9 open trades at market/)).toBeTruthy();
    expect(screen.queryByText(/MV-BTC-61400-211126/)).toBeNull();
  });
});
