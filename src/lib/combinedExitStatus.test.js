import { describe, expect, it } from 'vitest';
import { buildTimeline } from './guardActivity';
import { tradeStatusOf } from './tradeStatus';

/* From a real account, 28 Dec 2026 (anonymised): the rule closed both trades,
   but Activity said "nothing was closed" on one and "Triggered lock" on the other. */
const first = { tradeUid: 'a', symbol: 'ETHUSD', side: 'sell', status: 'CLOSED', openedAt: '2026-12-28T07:41:48.700Z', closedAt: '2026-12-28T13:21:24.714Z', pnl: -36.03, metadata: {} };
const second = { tradeUid: 'b', symbol: 'ETHUSD', side: 'sell', status: 'CLOSED', openedAt: '2026-12-28T13:26:09.230Z', closedAt: '2026-12-28T13:38:00.208Z', pnl: -33.48, metadata: {} };
const breaches = [
  { tradeUid: 'a', breachType: 'risk_per_trade_exceeded', createdAt: '2026-12-28T08:13:34Z', context: { onBreach: 'alert' } },
  { tradeUid: null, breachType: 'position_exit_loss', createdAt: '2026-12-28T13:21:23.117Z', context: { side: 'loss', threshold: 27, positionSetPnl: -35.55, bookedSinceFlat: 10.15 } },
  { tradeUid: null, breachType: 'position_exit_loss', createdAt: '2026-12-28T13:37:57Z', context: { side: 'loss', threshold: 27, positionSetPnl: -30.19, bookedSinceFlat: 0 } },
  { tradeUid: null, breachType: 'consecutive_losses_exceeded', createdAt: '2026-12-28T13:38:00.400Z', context: { consecutiveLosses: 2, threshold: 2, cooldownHours: 15 } },
];

describe('a trade closed by Combined SL & TP', () => {
  const items = buildTimeline([first, second], breaches, { now: Date.parse('2026-12-28T14:00:00Z') });
  const of = (uid) => items.find((i) => i.trade?.tradeUid === uid);

  it('names the rule over an earlier alert, and explains the booked part', () => {
    expect(of('a').status.label).toBe('Closed by Combined SL');
    expect(of('a').why).toMatch(/35\.55.*27.*TradeGuardX closed.*10\.15.*already booked/);
  });

  it('names the rule over the streak it completed; the lock keeps its own row', () => {
    expect(of('b').status.label).toBe('Closed by Combined SL');
    expect(of('b').status.all.map((s) => s.key)).toEqual(['exit', 'triggered']);
    expect(of('b').why).not.toMatch(/already booked/);
    expect(items.filter((i) => i.kind === 'lock')).toHaveLength(1);
  });

  it('says Combined TP for a profit close', () => {
    const s = tradeStatusOf(first, [{ ...breaches[1], breachType: 'position_exit_profit' }], { pnl: 500 });
    expect([s.label, s.tone]).toEqual(['Closed by Combined TP', 'mint']);
  });

  it('does not claim a trade closed earlier, or one opened after', () => {
    expect(tradeStatusOf(second, [breaches[1]], { pnl: -1 }).key).toBe('clean');
    expect(tradeStatusOf({ ...first, closedAt: '2026-12-28T13:00:00Z' }, [breaches[1]], { pnl: -1 }).key).toBe('clean');
  });
});
