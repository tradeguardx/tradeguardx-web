import { useEffect, useState } from 'react';
import { detectCountry, guessCountrySync } from './geo';

/**
 * WHERE EACH VENUE IS OFFERED (owner, 28 Nov 2026). The one place to change it.
 *
 *   'in'      offered to traders in India only (an Indian exchange)
 *   'global'  offered to traders outside India only
 *   (MetaTrader is offered everywhere, India in US dollars — owner, 28 Nov 2026)
 *   absent    offered everywhere
 *
 * Read by the homepage (data-venue markup, see regionMarkup), /exchanges,
 * /pricing and the dashboard venue pickers. Public pages HIDE another
 * region's venues; the dashboard pickers only COLLAPSE them under "Other
 * regions", so a trader who is travelling or on a VPN is never locked out of
 * their own exchange. The /india page always shows India's list.
 */
export const VENUE_REGIONS = {
  coindcx: 'in',
  shark: 'in',
  bybit: 'global',
  blofin: 'global',
};

/** 'in' for India, 'global' for any other known country, null when unknown. */
export function regionForCountry(country) {
  if (!country) return null;
  return String(country).toUpperCase() === 'IN' ? 'in' : 'global';
}

/** By prefix, as venueFor does: dashboard broker ids can carry a suffix. */
export function venueRegion(slug) {
  if (!slug) return null;
  const s = String(slug).toLowerCase();
  const key = Object.keys(VENUE_REGIONS).find((k) => s === k || s.startsWith(`${k}-`) || s.startsWith(`${k}_`));
  return key ? VENUE_REGIONS[key] : null;
}

/** Whether a venue is offered in a region. An unknown region sees everything. */
export function venueOfferedIn(slug, region) {
  const r = venueRegion(slug);
  return !r || !region || r === region;
}

/** Split a list into [offered here, other regions]. */
export function splitByRegion(list, region, slugOf = (x) => x.slug) {
  const here = [];
  const elsewhere = [];
  for (const item of list) (venueOfferedIn(slugOf(item), region) ? here : elsewhere).push(item);
  return [here, elsewhere];
}

/**
 * Landing HTML marks each venue mention with data-venue="<slug>". This adds
 * data-geo from the table above, which tgx.scoped.css already hides for the
 * other region (.tgx-home[data-region=…] [data-geo=…]). Done once on the
 * markup string, so the region rule lives here and not in the HTML.
 */
export function regionMarkup(html) {
  return html.replace(/data-venue="([a-z0-9-]+)"/g, (m, slug) => {
    const r = venueRegion(slug);
    return r ? `${m} data-geo="${r}"` : m;
  });
}

const isPrerender = () => typeof navigator !== 'undefined' && navigator.webdriver === true;

/**
 * The visitor's region: a guess from the device at once, then /api/geo.
 * The prerenderer gets 'global', as the homepage does, so "/" is never
 * baked with one visitor's region.
 */
export function useVisitorRegion() {
  const [region, setRegion] = useState(() => (isPrerender() ? 'global' : regionForCountry(guessCountrySync())));
  useEffect(() => {
    if (isPrerender()) return undefined;
    let live = true;
    detectCountry().then((c) => { if (live && c) setRegion(regionForCountry(c)); }).catch(() => {});
    return () => { live = false; };
  }, []);
  return region;
}
