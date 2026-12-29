import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import RuleSentenceForm from '../components/dashboard/RuleSentenceForm';
import { ruleOutcome } from './ruleOutcome';
import { ruleSentences } from './ruleSentences';
import { tradeStatusOf } from './tradeStatus';
import { daysText, tradingHoursError, tradingHoursText } from './tradingHours';

const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri'];
const FIELDS = [
  { key: 'tradeFrom', type: 'time', label: 'Trade from' },
  { key: 'tradeTo', type: 'time', label: 'Trade until' },
  { key: 'tradeDays', type: 'days', label: 'Trading days' },
];

describe('trading hours', () => {
  it('says the hours and days the way a trader would', () => {
    expect(tradingHoursText({ tradeFrom: '09:00', tradeTo: '21:00', tradeDays: WEEK })).toBe('09:00–21:00, Mon–Fri');
    expect(tradingHoursText({ tradeFrom: '', tradeTo: '', tradeDays: ['tue', 'thu'] })).toBe('all day, Tue, Thu');
    expect(daysText([...WEEK, 'sat', 'sun'])).toBe('every day');
    expect(daysText('sun,sat')).toBe('Sat–Sun');
  });
  it('refuses what the server refuses', () => {
    expect(tradingHoursError({ tradeFrom: '09:00', tradeTo: '21:00', tradeDays: WEEK })).toBeNull();
    expect(tradingHoursError({ tradeFrom: '', tradeTo: '', tradeDays: WEEK })).toBeNull();
    expect(tradingHoursError({ tradeFrom: '09:00', tradeTo: '', tradeDays: WEEK })).toMatch(/both/);
    expect(tradingHoursError({ tradeFrom: '09:00', tradeTo: '09:00', tradeDays: WEEK })).toMatch(/same/);
    expect(tradingHoursError({ tradeFrom: '09:00', tradeTo: '21:00', tradeDays: [] })).toMatch(/at least one day/);
    expect(tradingHoursError({ tradeFrom: '', tradeTo: '', tradeDays: [...WEEK, 'sat', 'sun'] })).toMatch(/untick/);
  });
  it('blocks new trades outside the hours (29 Dec 2026: it works as a lock)', () => {
    expect(ruleOutcome('trading-hours')).toBe('hours');
  });
  it('reads as a sentence, and a day is ticked or unticked with one press', () => {
    const values = { tradeFrom: '09:00', tradeTo: '21:00', tradeDays: WEEK };
    const spec = ruleSentences('trading-hours', values);
    const { container, rerender } = render(<RuleSentenceForm spec={spec} fields={FIELDS} values={values} setValues={() => {}} editing={false} />);
    expect(container.textContent).toContain('I trade from 09:00 to 21:00');
    expect(container.textContent).toContain('On Mon–Fri');

    let next = values;
    const setValues = vi.fn((fn) => { next = fn(next); });
    rerender(<RuleSentenceForm spec={spec} fields={FIELDS} values={values} setValues={setValues} editing />);
    expect(screen.getByRole('button', { name: 'Mon' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Sat' })).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Mon' }));
    expect(next.tradeDays).toEqual(['tue', 'wed', 'thu', 'fri']);
    fireEvent.change(screen.getByLabelText('Trade from'), { target: { value: '10:30' } });
    expect(next.tradeFrom).toBe('10:30');
  });
  it('a trade it closed says so in Activity, not "Blocked by lock"', () => {
    const trade = { tradeUid: 'a', status: 'CLOSED', openedAt: '2026-12-28T16:00:00Z', closedAt: '2026-12-28T16:00:02Z', metadata: { blocked: true, blockedReason: 'trading_hours', lockReason: 'trading_hours' } };
    const breach = { tradeUid: 'a', breachType: 'trade_closed_outside_hours', createdAt: '2026-12-28T16:00:01Z', context: { outsideHours: true, tradingHours: '09:00–21:00, Mon–Fri' } };
    const st = tradeStatusOf(trade, [breach]);
    expect(st.key).toBe('blocked');
    expect(st.label).toBe('Closed: outside trading hours');
    expect(st.detail).toBe('Trading hours');
  });
});
