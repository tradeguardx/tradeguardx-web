import { useState } from 'react';
import { isBetaVenue } from '../../lib/venues';
import { sx } from './shell/sx';

/**
 * The square mark that stands for a venue.
 *
 * Uses the venue's own logo when we hold the file, and a branded monogram
 * otherwise — never a broken image and never a blank tile. Adding a venue's
 * logo is therefore just dropping `public/brokers/<file>.svg` in and naming
 * it here; nothing else changes.
 *
 * `accent` is only used by the monogram, and is a colour taken from the
 * venue's own branding so the fallback still reads as that venue rather than
 * as a generic grey box.
 */
const VENUES = {
  delta: { logo: '/brokers/delta-exchange.svg', accent: '#FD7D02', short: 'DX' },
  coindcx: { logo: 'https://tradeguardx.com/media/2026/12/venue-coindcx-icon-4eb273dd.png', fill: true, accent: '#EF7A18', short: 'CD' },
  bitget: { logo: '/brokers/bitget.svg', accent: '#00F0FF', short: 'BG' },
  /* `fill`: a square tile that carries its own background (the venue's
     own site icon), so it covers the mark edge to edge. Held in the media
     library. */
  bybit: { logo: 'https://tradeguardx.com/media/2026/12/venue-bybit-icon-d275b222.png', fill: true, accent: '#F7A600', short: 'BY' },
  shark: { logo: 'https://tradeguardx.com/media/2026/12/venue-shark-icon-2b9739c2.png', fill: true, accent: '#4DB8E8', short: 'SK' },
  blofin: { logo: null, accent: '#FF8C1A', short: 'BF' },
  exness: { logo: 'https://tradeguardx.com/media/2026/12/venue-exness-icon-cfe52cbb.png', fill: true, accent: '#E6B800', short: 'EX' },
  mt: { logo: '/brokers/metatrader.png', accent: '#2E7BEB', short: 'MT' },
};

function familyOf(slug) {
  const s = String(slug ?? '');
  if (s.startsWith('delta')) return 'delta';
  if (s.startsWith('coindcx')) return 'coindcx';
  if (s.startsWith('bybit')) return 'bybit';
  if (s.startsWith('bitget')) return 'bitget';
  if (s.startsWith('shark')) return 'shark';
  if (s.startsWith('blofin')) return 'blofin';
  if (s.startsWith('exness')) return 'exness';
  if (s === 'mt' || s.startsWith('metatrader')) return 'mt';
  return null;
}

/**
 * "BETA" beside a venue's name. Small, but it is the difference between a
 * user choosing CoinDCX knowing no real key has run through it end to end,
 * and finding that out during a breach.
 */
export function VenueBetaBadge({ slug }) {
  if (!isBetaVenue(slug)) return null;
  return (
    <span
      title="Live, but newly added — tell us straight away if anything looks wrong."
      style={sx("font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:3px 6px;border-radius:5px;background:var(--amber-tint);color:var(--amber);border:1px solid var(--amber-line);white-space:nowrap")}
    >
      Beta
    </span>
  );
}

export default function VenueMark({ slug, name, size = 38, radius = 11, accent: accentOverride }) {
  const [imgFailed, setImgFailed] = useState(false);
  const venue = VENUES[familyOf(slug)] ?? null;
  const logo = venue?.logo && !imgFailed ? venue.logo : null;
  const accent = venue?.accent ?? accentOverride ?? 'var(--ink-3)';
  const initials = String(name || '').replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase();
  const short = venue?.short ?? (initials || '·');

  return (
    <span
      aria-hidden
      style={sx('flex:none;display:grid;place-items:center;overflow:hidden', {
        width: size,
        height: size,
        borderRadius: radius,
        background: logo ? 'var(--surface-2)' : `color-mix(in srgb, ${accent} 12%, var(--surface-2))`,
        border: `1px solid ${logo ? 'var(--line)' : `color-mix(in srgb, ${accent} 34%, transparent)`}`,
      })}
    >
      {logo ? (
        <img src={logo} alt="" onError={() => setImgFailed(true)} style={venue?.fill ? { width: '100%', height: '100%', objectFit: 'cover' } : { width: size * 0.56, height: size * 0.56, objectFit: 'contain' }} />
      ) : (
        <span style={sx("font:700 12px/1 Manrope,sans-serif;letter-spacing:.04em", { color: accent })}>{short}</span>
      )}
    </span>
  );
}
