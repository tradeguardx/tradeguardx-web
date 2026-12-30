import { describe, expect, it } from 'vitest';
import { FEATURED_REVIEWS, currentFeatured } from './featuredReviews';

const live = (change = (r) => r) => ({
  reviews: FEATURED_REVIEWS.map((f) => ({ id: f.id, displayName: f.name, hidden: false, body: `Hi. ${f.parts.join(' and ')} Bye.` })).map(change),
});
const first = FEATURED_REVIEWS[0].id;

describe('currentFeatured', () => {
  it('shows every pick before the live list loads, and when all still match', () => {
    expect(currentFeatured(null)).toHaveLength(FEATURED_REVIEWS.length);
    expect(currentFeatured(live())).toHaveLength(FEATURED_REVIEWS.length);
  });
  it.each([
    ['hidden', { hidden: true }],
    ['reworded', { body: 'something else' }],
    ['renamed', { displayName: 'A TradeGuardX trader' }],
    ['deleted', { id: 'gone' }],
  ])('drops a review that was %s', (_, patch) => {
    const out = currentFeatured(live((r) => (r.id === first ? { ...r, ...patch } : r)));
    expect(out.map((f) => f.id)).not.toContain(first);
    expect(out).toHaveLength(FEATURED_REVIEWS.length - 1);
  });
  it('highlights a phrase that is really in the quote', () => {
    for (const f of FEATURED_REVIEWS) expect(f.parts[0]).toContain(f.mark);
  });
});
