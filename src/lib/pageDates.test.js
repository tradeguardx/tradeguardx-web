import { describe, expect, it } from 'vitest';
import { PAGE_DATES } from './pageDates';
import { SITEMAP_ROUTES, ROUTE_IMAGES } from './publicRoutes';
import { POSTS, postPath } from '../content/blog/posts';

/* <lastmod> for every submitted URL (29 Nov 2026). Regenerate with: node scripts/page-dates.mjs */
describe('sitemap dates', () => {
  it('cover every submitted page, as real past dates', () => {
    const today = new Date().toISOString().slice(0, 10);
    for (const { path } of SITEMAP_ROUTES) {
      expect(PAGE_DATES[path], path).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(PAGE_DATES[path] <= today, `${path} is dated in the future`).toBe(true);
    }
  });

  it('match the date each blog post shows', () => {
    for (const p of POSTS) expect(PAGE_DATES[postPath(p.slug)], p.slug).toBe(p.updated);
  });

  it('list images only for submitted pages, from the media library', () => {
    const paths = SITEMAP_ROUTES.map((r) => r.path);
    for (const [route, imgs] of Object.entries(ROUTE_IMAGES)) {
      expect(paths).toContain(route);
      for (const i of imgs) expect(i.src).toMatch(/^https:\/\/tradeguardx\.com\/media\//);
    }
  });
});
