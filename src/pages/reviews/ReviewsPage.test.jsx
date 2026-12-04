import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const reviews = [{ id: 'r1', rating: 5, body: 'Stopped my overtrading.', displayName: 'Arif H.', createdAt: '2026-11-07T10:00:00Z', exchanges: ['Delta Exchange'] }];
vi.mock('../../api/reviewsApi', () => ({
  listPublicReviews: vi.fn(() => Promise.resolve({ reviews, stats: { count: 10, average: 5, histogram: { 5: 10, 4: 0, 3: 0, 2: 0, 1: 0 } }, total: 10, exchanges: [] })),
}));

import ReviewsPage from './ReviewsPage';

describe('/reviews ranks for "TradeGuardX reviews"', () => {
  it('H1 and title name the brand; the title carries the live rating', async () => {
    render(<MemoryRouter><ReviewsPage /></MemoryRouter>);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/^TradeGuardX reviews/);
    await waitFor(() => expect(document.title).toBe('TradeGuardX Reviews: Rated 5.0/5 by 10 Traders'));
  });
});
