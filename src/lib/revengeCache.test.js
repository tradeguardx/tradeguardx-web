import { beforeEach, describe, expect, it } from 'vitest';
import { readRevengeScore, saveRevengeScore } from './revengeCache';

describe('the revenge score Overview shows', () => {
  beforeEach(() => window.localStorage.clear());

  it('keeps the headline of a scored report, per account', () => {
    saveRevengeScore('acc-1', { enoughData: true, score: 61.6, grade: 'someTilt', verdict: 'Mostly calm.', trades: 40 }, 2);
    const v = readRevengeScore('acc-1');
    expect(v).toMatchObject({ score: 62, grade: 'someTilt', verdict: 'Mostly calm.', months: 2 });
    expect(v.trades).toBeUndefined();
    expect(readRevengeScore('acc-2')).toBeNull();
  });

  it('never stores a report that has no score to show', () => {
    saveRevengeScore('acc-1', { enoughData: false, score: 80 });
    saveRevengeScore('acc-1', { enoughData: true, score: null });
    saveRevengeScore('acc-1', { locked: true });
    saveRevengeScore('acc-1', null);
    expect(readRevengeScore('acc-1')).toBeNull();
  });

  it('reads nothing from a broken or out-of-range entry', () => {
    window.localStorage.setItem('tgx_revenge_score_acc-1', '{not json');
    expect(readRevengeScore('acc-1')).toBeNull();
    window.localStorage.setItem('tgx_revenge_score_acc-1', JSON.stringify({ score: 140 }));
    expect(readRevengeScore('acc-1')).toBeNull();
    expect(readRevengeScore(null)).toBeNull();
  });
});
