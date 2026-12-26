/**
 * Review: Journal, All trades and the Tax centre, shown as one sidebar item
 * with tabs (26 Dec 2026).
 *
 * They were three of fourteen sidebar items. A new user read fourteen
 * destinations at one level before finding the three that protect them.
 * These three are the same job (looking back at what you traded), so they
 * share one item and each keeps its own URL: every link, lock and redirect
 * that points at /dashboard/trades or /dashboard/tax still lands there.
 *
 * `id` is the lifecycle lock key (life.locks) and the icon key.
 */
export const REVIEW_TABS = [
  { id: 'journal', to: '/dashboard/journal', label: 'Journal' },
  { id: 'trades', to: '/dashboard/trades', label: 'All trades' },
  { id: 'tax', to: '/dashboard/tax', label: 'Tax centre' },
];

const under = (pathname, to) => pathname === to || pathname.startsWith(`${to}/`);

export function isReviewPath(pathname) {
  return REVIEW_TABS.some((t) => under(pathname, t.to));
}

/** The tab a path belongs to. A single trade (/dashboard/trades/:id) is under All trades. */
export function reviewTabOf(pathname) {
  return REVIEW_TABS.find((t) => under(pathname, t.to)) ?? null;
}

/**
 * The tabs to offer. The Tax centre covers Indian exchanges only, so it is
 * offered when this account has one, or when the page is already open (it
 * explains itself there).
 */
export function reviewTabsFor({ taxOn, pathname }) {
  return REVIEW_TABS.filter((t) => t.id !== 'tax' || taxOn || under(pathname, t.to));
}
