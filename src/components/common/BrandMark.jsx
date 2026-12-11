import { useId } from 'react';
import './brandMark.css';

/* The shield-and-tick from the brand kit (Video/Export/logo/current-shield,
   11 Dec 2026), in its 64-unit geometry. */
const SHIELD = 'M32 6 C38.5 9.5 45.5 11 53 11 V30 C53 44.5 44 53.5 32 59 C20 53.5 11 44.5 11 30 V11 C18.5 11 25.5 9.5 32 6 Z';
const CHECK = 'M23 32.5 L29.5 39 L41.5 27';

/**
 * The shield-and-tick mark, alive: a scan band sweeps down inside the shield
 * and the tick redraws as it passes — the guard is watching. Static for
 * prefers-reduced-motion. Sits inside a tile (Tile #0f2f30 on dark) drawn by
 * the caller; the mark itself is the teal outline only. Drawn at the kit's
 * favicon weight (bigger mark, 5.2 stroke): our tiles are ~32 px, where the
 * kit's thinner symbol version reads weak.
 */
export default function BrandMark({ className = 'h-[21px] w-[21px] text-accent' }) {
  const clip = `tgx-shield-${useId().replace(/:/g, '')}`;
  return (
    <svg className={`tgx-mark ${className}`} viewBox="9 4 46 57" fill="none" stroke="currentColor" strokeWidth="5.2" aria-hidden>
      <defs>
        <clipPath id={clip}>
          <path d={SHIELD} />
        </clipPath>
        <linearGradient id={`${clip}-scan`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="currentColor" stopOpacity="0" />
          <stop offset="0.55" stopColor="currentColor" stopOpacity="0.32" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect className="tgx-mark__scan" x="9" y="-14" width="46" height="18" fill={`url(#${clip}-scan)`} stroke="none" />
      </g>
      <path d={SHIELD} strokeLinecap="round" strokeLinejoin="round" />
      <path className="tgx-mark__check" d={CHECK} strokeLinecap="round" strokeLinejoin="round" pathLength="1" />
    </svg>
  );
}
