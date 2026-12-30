/**
 * The reviews quoted on the homepage: real ones from /reviews, picked for
 * saying what changed for the trader.
 *
 * `parts` are the trader's own words, exactly as they wrote them, spelling
 * included; where something is skipped between two parts the page shows "…".
 * `mark` is the phrase to highlight and must be inside the first part.
 * Never edit a quote and never add one that is not on /reviews.
 */
export const FEATURED_REVIEWS = [
  {
    id: 'ZBS9z0u7pzgB--v8GZs7oy',
    name: 'Ratnesh S.',
    exchange: 'Delta Exchange',
    parts: ['I searched on google for tool to control my revenge trading and since then tradeguardX has saved a lot.'],
    mark: 'control my revenge trading',
  },
  {
    id: 'gdnDVqaPfIATnnN2tf87QK',
    name: 'Dipak C.',
    exchange: 'Delta Exchange',
    parts: ['TradeGuardX use karne ke baad mujhe apne risk ko control karne aur trading rules follow karne mein kaafi help mil rahi hai.'],
    mark: 'risk ko control karne',
  },
  {
    id: 'HTRhqj2MBUcMVueHkqHOsY',
    name: 'Kumud N.',
    exchange: 'Shark Exchange',
    parts: ['Controlled risk management and overtrading from this tool very useful tool'],
    mark: 'Controlled risk management and overtrading',
  },
  {
    id: 'n0Q8K9NQfWbQ761_lDOFV9',
    name: 'Sahabz',
    exchange: 'Delta Exchange',
    parts: ['You help traders maintain discipline, control overtrading, and improve their trading habits.'],
    mark: 'maintain discipline, control overtrading',
  },
];

/**
 * The picks still true today. Before the live list loads they all stand; once
 * it has, one that was deleted, hidden, renamed or reworded drops out.
 */
export function currentFeatured(live) {
  if (!live) return FEATURED_REVIEWS;
  const byId = new Map(live.reviews.map((r) => [r.id, r]));
  return FEATURED_REVIEWS.filter((f) => {
    const r = byId.get(f.id);
    return r && !r.hidden && r.displayName === f.name && f.parts.every((p) => r.body?.includes(p));
  });
}
