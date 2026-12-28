import { describe, it, expect } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ExitTrailForm } from '../components/dashboard/TrailForm';
import { exitTrailSettings } from './exitTrail';
import { profitLockSettings, trailSuggestion } from './profitLock';

/* Rough starting numbers for trailing (owner, 28 Dec 2026). */
describe('trailing starting numbers', () => {
  it('starts below a take-profit: half, a quarter, then a tenth and half of that', () => {
    expect(trailSuggestion(500)).toEqual({ trigger: 250, initial: 150, step: 50, raise: 25 });
    expect(trailSuggestion(2000)).toEqual({ trigger: 1000, initial: 500, step: 200, raise: 100 });
  });
  it('starts at a daily target and locks 40% of it', () => {
    expect(trailSuggestion(750, { fixed: true })).toEqual({ trigger: 750, initial: 300, step: 75, raise: 40 });
  });
  it('gives nothing without a profit number', () => {
    expect(trailSuggestion('')).toBeNull();
    expect(trailSuggestion(0)).toBeNull();
  });
  it('always passes the save checks, small and large', () => {
    for (const tp of [1, 7, 15, 40, 99, 250, 1234, 50000]) {
      const s = trailSuggestion(tp);
      expect(exitTrailSettings({ exitTrailOn: true, exitProfitAmount: tp, exitTrailTrigger: s.trigger, exitTrailLock: s.initial, exitTrailStep: s.step, exitTrailRaise: s.raise }).error).toBeUndefined();
      const t = trailSuggestion(tp, { fixed: true });
      expect(profitLockSettings({ dailyTargetAmount: tp, profitLockInitial: t.initial, profitLockStep: t.step, profitLockRaise: t.raise }).error).toBeUndefined();
    }
  });

  function Host({ start }) {
    const [values, setValues] = useState(start);
    return (
      <>
        <input aria-label="tp" value={values.exitProfitAmount} onChange={(e) => setValues((v) => ({ ...v, exitProfitAmount: e.target.value }))} />
        <ExitTrailForm values={values} setValues={setValues} editing sym="$" />
      </>
    );
  }
  const box = (name) => screen.getByLabelText(name).value;

  it('fills empty boxes, follows the take-profit, and stops once the trader edits a box', () => {
    render(<Host start={{ exitTrailOn: true, exitProfitAmount: '5', exitTrailTrigger: '', exitTrailLock: '', exitTrailStep: '', exitTrailRaise: '' }} />);
    expect(box('If profit reaches')).toBe('2.5');
    fireEvent.change(screen.getByLabelText('tp'), { target: { value: '500' } });
    expect(box('If profit reaches')).toBe('250');
    expect(box('Lock profit')).toBe('150');
    fireEvent.change(screen.getByLabelText('Lock profit'), { target: { value: '100' } });
    fireEvent.change(screen.getByLabelText('tp'), { target: { value: '900' } });
    expect(box('If profit reaches')).toBe('250');
    expect(box('Lock profit')).toBe('100');
  });
  it('leaves the boxes empty when the trader clears them all', () => {
    render(<Host start={{ exitTrailOn: true, exitProfitAmount: '500', exitTrailTrigger: '', exitTrailLock: '', exitTrailStep: '', exitTrailRaise: '' }} />);
    for (const name of ['If profit reaches', 'Lock profit', 'For every increase in profit by', 'Trail profit by']) {
      fireEvent.change(screen.getByLabelText(name), { target: { value: '' } });
    }
    expect(box('If profit reaches')).toBe('');
    expect(box('Lock profit')).toBe('');
    expect(box('Trail profit by')).toBe('');
  });
  it('never types over numbers that were already saved', () => {
    render(<Host start={{ exitTrailOn: true, exitProfitAmount: '500', exitTrailTrigger: '400', exitTrailLock: '90', exitTrailStep: '', exitTrailRaise: '' }} />);
    expect(box('If profit reaches')).toBe('400');
    expect(box('For every increase in profit by')).toBe('');
  });
});
