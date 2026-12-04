import { describe, expect, it } from 'vitest';
import { preloadsFor } from './lazyPages';
import { ARTICLE_LOADERS, preloadArticle } from './pages/blog/articles';
import { POSTS } from './content/blog/posts';

/*
 * Pages that download on demand (29 Nov 2026). A prerendered page that is not
 * preloaded before the first render flashes from its HTML to a blank screen
 * and back, so the routes Google sees must all be covered here.
 */

describe('preloadsFor', () => {
  it('waits for the post page and the article on a blog post', () => {
    expect(preloadsFor('/blog/connect-metatrader-tradeguardx')).toHaveLength(2);
    expect(preloadsFor('/blog/connect-metatrader-tradeguardx/')).toHaveLength(2);
  });

  it('covers every exchange page level', () => {
    for (const p of ['/exchanges', '/exchanges/metatrader', '/exchanges/metatrader/connect']) {
      expect(preloadsFor(p), p).toHaveLength(1);
    }
  });

  it('every page Google sees waits for its own code (4 Dec 2026: all public pages split out)', async () => {
    const { PRERENDER_ROUTES } = await import('./lib/publicRoutes.js');
    const routes = PRERENDER_ROUTES;
    for (const p of routes) expect(preloadsFor(p).length, p).toBeGreaterThan(0);
  });

  it('waits for nothing on an unknown public URL (the 404 page is in main)', () => {
    expect(preloadsFor('/no-such-page/at-all/really')).toHaveLength(0);
  });
});

describe('article loaders', () => {
  it('exist for every published post, and nothing else', () => {
    expect(Object.keys(ARTICLE_LOADERS).sort()).toEqual(POSTS.map((p) => p.slug).sort());
  });

  it('resolve an unknown slug to null instead of throwing', async () => {
    await expect(preloadArticle('no-such-post')).resolves.toBeNull();
  });
});

describe('dashboard loading (29 Nov 2026: it felt slower after the split)', () => {
  it('fetches the shell and the page together on a direct visit', () => {
    for (const p of ['/dashboard/rules', '/dashboard/overview', '/dashboard/trades/abc-123', '/dashboard/account/billing', '/dashboard']) {
      expect(preloadsFor(p), p).toHaveLength(2);
    }
  });

  it('still fetches the shell for a dashboard path it has no page for', () => {
    expect(preloadsFor('/dashboard/no-such-page')).toHaveLength(1);
  });
});
