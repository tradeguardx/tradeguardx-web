import { describe, expect, it } from 'vitest';
import { isReviewPath, reviewTabOf, reviewTabsFor } from './reviewNav';

describe('review tabs: Journal, All trades, Tax centre', () => {
  it('knows its three pages, and a single trade under All trades', () => {
    expect(isReviewPath('/dashboard/journal')).toBe(true);
    expect(isReviewPath('/dashboard/trades')).toBe(true);
    expect(isReviewPath('/dashboard/tax')).toBe(true);
    expect(reviewTabOf('/dashboard/trades/abc-123')?.id).toBe('trades');
  });

  it('does not claim other pages', () => {
    expect(isReviewPath('/dashboard/overview')).toBe(false);
    expect(isReviewPath('/dashboard/revenge')).toBe(false);
    // A prefix that is not a path segment is not a match.
    expect(isReviewPath('/dashboard/taxes')).toBe(false);
  });

  it('offers the Tax centre only where the account has one, or when it is already open', () => {
    const ids = (o) => reviewTabsFor(o).map((t) => t.id);
    expect(ids({ taxOn: true, pathname: '/dashboard/journal' })).toEqual(['journal', 'trades', 'tax']);
    expect(ids({ taxOn: false, pathname: '/dashboard/journal' })).toEqual(['journal', 'trades']);
    expect(ids({ taxOn: false, pathname: '/dashboard/tax' })).toEqual(['journal', 'trades', 'tax']);
  });
});
