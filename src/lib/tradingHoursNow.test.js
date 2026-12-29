import { describe, it, expect } from 'vitest';
import { tradingHoursNow, tradingHoursStatus } from './tradingHours';

/* Trading hours as a lock (29 Dec 2026). The same cases as user-service
   rulesService.tradingHours.test.ts: the two must agree. */
const IST = 'Asia/Kolkata';
const ist = (date, time) => new Date(`${date}T${time}:00+05:30`);
const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri'];
const cfg = { tradeFrom: '09:30', tradeTo: '15:30', tradeDays: WEEK };

describe('trading hours: open or closed now', () => {
  it('open inside the hours', () => {
    expect(tradingHoursStatus(cfg, ist('2026-12-28', '10:00'), IST)).toEqual({ set: true, open: true, nextOpen: null });
  });
  it('after hours opens next morning; Friday evening opens Monday; early morning opens today', () => {
    expect(tradingHoursStatus(cfg, ist('2026-12-28', '16:00'), IST).nextOpen.toISOString()).toBe(ist('2026-12-29', '09:30').toISOString());
    expect(tradingHoursStatus(cfg, ist('2026-12-25', '18:00'), IST).nextOpen.toISOString()).toBe(ist('2026-12-28', '09:30').toISOString());
    expect(tradingHoursStatus(cfg, ist('2026-12-28', '07:15'), IST).nextOpen.toISOString()).toBe(ist('2026-12-28', '09:30').toISOString());
  });
  it('days only, and hours across midnight', () => {
    expect(tradingHoursStatus({ tradeFrom: '', tradeTo: '', tradeDays: WEEK }, ist('2026-12-26', '11:00'), IST).nextOpen.toISOString()).toBe(ist('2026-12-28', '00:00').toISOString());
    const night = { tradeFrom: '22:00', tradeTo: '02:00', tradeDays: WEEK };
    expect(tradingHoursStatus(night, ist('2026-12-29', '01:00'), IST).open).toBe(true);
    expect(tradingHoursStatus(night, ist('2026-12-29', '12:00'), IST).nextOpen.toISOString()).toBe(ist('2026-12-29', '22:00').toISOString());
  });
  it('settings that say nothing are always open', () => {
    expect(tradingHoursStatus({}, ist('2026-12-26', '03:00'), IST)).toEqual({ set: false, open: true, nextOpen: null });
  });
});

describe('trading hours: from the rules of an account', () => {
  const bundle = (over = {}) => ({ instances: [{ templateSlug: 'trading-hours', enabled: true, config: cfg, updatedAt: '2026-12-20T04:30:00Z', ...over }] });
  const closedAt = ist('2026-12-28', '16:00').getTime();
  it('closed and held outside the hours; open inside them', () => {
    expect(tradingHoursNow(bundle(), closedAt, IST)).toMatchObject({ open: false, held: true });
    expect(tradingHoursNow(bundle(), ist('2026-12-28', '11:00').getTime(), IST)).toMatchObject({ open: true, held: false });
  });
  it('just saved: closed, but not held yet', () => {
    const saved = new Date(closedAt - 5 * 60000).toISOString();
    expect(tradingHoursNow(bundle({ updatedAt: saved }), closedAt, IST)).toMatchObject({ open: false, held: false });
  });
  it('rule off, missing, or saying nothing: null', () => {
    expect(tradingHoursNow(bundle({ enabled: false }), closedAt, IST)).toBeNull();
    expect(tradingHoursNow({ instances: [] }, closedAt, IST)).toBeNull();
    expect(tradingHoursNow(bundle({ config: {} }), closedAt, IST)).toBeNull();
    expect(tradingHoursNow(null, closedAt, IST)).toBeNull();
  });
});
