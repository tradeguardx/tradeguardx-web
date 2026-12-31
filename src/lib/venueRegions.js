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
  // Crypto is for traders in India only for now (owner, 3 Dec 2026): Delta
  // Global is not offered publicly outside India; dashboard pickers keep it
  // under "Other regions".
  delta: 'in',
  coindcx: 'in',
  shark: 'in',
  // Bybit: not shown publicly anywhere (owner, 3 Dec 2026: "no crypto outside
  // India for now"). Dashboard pickers keep it under "Other regions", so an
  // existing Bybit user can still reconnect.
  bybit: 'none',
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
  if (r === 'none') return false;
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

export const isPrerender = () => typeof navigator !== 'undefined' && navigator.webdriver === true;

/** The visitor's country (ISO code): ?country= preview, a device guess at once, then /api/geo. */
export function useVisitorCountry() {
  const [country, setCountry] = useState(() => (isPrerender() ? null : countryOverride() ?? guessCountrySync()));
  useEffect(() => {
    if (isPrerender() || countryOverride()) return undefined;
    let live = true;
    detectCountry().then((c) => { if (live && c) setCountry(String(c).toUpperCase()); }).catch(() => {});
    return () => { live = false; };
  }, []);
  return country;
}

/**
 * The visitor's region: a guess from the device at once, then /api/geo.
 * The prerenderer gets 'global', as the homepage does, so "/" is never
 * baked with one visitor's region.
 */
/** ?region=in|global previews another region's page (owner, 2 Dec 2026). Display only. */
/** ?country=AE previews a country's homepage (prices and brokers). Display only. */
export function countryOverride() {
  try {
    const c = new URLSearchParams(window.location.search).get('country');
    return c && /^[A-Za-z]{2}$/.test(c) ? c.toUpperCase() : null;
  } catch {
    return null;
  }
}

export function regionOverride() {
  try {
    const r = new URLSearchParams(window.location.search).get('region');
    if (r === 'in' || r === 'global') return r;
    const c = countryOverride();
    return c ? regionForCountry(c) : null;
  } catch {
    return null;
  }
}

export function useVisitorRegion() {
  const [region, setRegion] = useState(() => (isPrerender() ? 'global' : regionOverride() ?? regionForCountry(guessCountrySync())));
  useEffect(() => {
    if (isPrerender() || regionOverride()) return undefined;
    let live = true;
    detectCountry().then((c) => { if (live && c) setRegion(regionForCountry(c)); }).catch(() => {});
    return () => { live = false; };
  }, []);
  return region;
}
