import { describe, it, expect } from 'vitest';
import { lockProgressPct } from './lockProgress';

const H = 3600 * 1000;

describe('lock progress bar', () => {
  it('a daily-limit lock that has just begun is nearly empty, not nearly full', () => {
    // 19h 16m left of the day: the bar used to show 80%.
    expect(lockProgressPct({ remainingMs: 19 * H + 16 * 60000 })).toBeLessThan(21);
  });

  it('fills toward release and is full at release', () => {
    expect(lockProgressPct({ remainingMs: 12 * H })).toBe(50);
    expect(lockProgressPct({ remainingMs: 1 * H })).toBeGreaterThan(95);
    expect(lockProgressPct({ remainingMs: 0 })).toBe(100);
  });

  it('a lock the trader pressed uses its real start', () => {
    const armedAtMs = 1_000_000_000_000;
    const untilMs = armedAtMs + 6 * H;
    expect(lockProgressPct({ remainingMs: 4.5 * H, untilMs, armedAtMs })).toBe(25);
  });

  it('a loss-streak cooldown uses its configured hours', () => {
    expect(lockProgressPct({ remainingMs: 1 * H, windowMs: 4 * H })).toBe(75);
  });

  it('more than a day left shows empty, never a guess', () => {
    expect(lockProgressPct({ remainingMs: 6 * 24 * H })).toBe(0);
  });
});
