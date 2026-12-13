import { useEffect, useState } from 'react';
import { sx } from './shell/sx';
import { useIsMobile } from '../../hooks/useIsMobile';

/**
 * How to reach the venue's create-key form, as the two or three taps it is.
 *
 * Step one of the connect flow used to render the whole createSteps list —
 * every field of the form written out — directly above step two, which draws
 * that same form already filled in. Two descriptions of one screen, the first
 * arriving before the reader has seen the screen at all. Finding the page is
 * the only job step one has.
 *
 * The venue-specific detail did not go anywhere: the fields are in the replica,
 * where they sit beside the value to paste, and the code the venue texts you is
 * in otpNote under the same replica, at the point it arrives. The full written
 * walkthrough is still what the account page and the settings panel render, and
 * still what shows if the screenshots fail to load.
 *
 * LAYOUT IS THE WHOLE DIFFICULTY HERE, because the one screen this is for is a
 * phone. Two things broke it:
 *
 *   - The label sat inline with the chips, so "In the Delta app" ate a third of
 *     the row and forced a wrap after two taps. It is a caption; it belongs on
 *     its own line.
 *   - Each chip was grouped with the separator BEFORE it, so a wrap put a
 *     dangling "› Create API key" at the start of the next line, which reads as
 *     a rendering fault rather than a breadcrumb. The separator now trails the
 *     chip it follows, the way every breadcrumb does, so a wrapped line begins
 *     with a word.
 *
 * MOTION: the chips light up one after another, in the order you tap them, so
 * the row reads as a route and not as three unrelated buttons. It walks the
 * route three times and then rests: a loop that never stops beside text people
 * are reading is a distraction. Nothing moves for reduced-motion users.
 */
const TAP_MS = 850;
const PASSES = 3;

export default function VenuePath({ venue }) {
  const path = venue?.navPath;
  const isMobile = useIsMobile();
  const count = path?.length ?? 0;
  const [tick, setTick] = useState(-1);
  useEffect(() => {
    if (count < 2) return undefined;
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    // One beat per chip plus one beat of rest between passes.
    const beats = (count + 1) * PASSES;
    let n = 0;
    const id = setInterval(() => {
      setTick(n < beats ? n : -1);
      if (n >= beats) clearInterval(id);
      n += 1;
    }, TAP_MS);
    return () => clearInterval(id);
  }, [count]);
  const lit = tick < 0 ? -1 : tick % (count + 1);
  if (!path?.length) return null;
  // A four-tap path (Exness) wraps on a phone as three chips and a lone
  // fourth. Two per row reads as an even 2×2 instead; short paths stay a row.
  const grid = isMobile && path.length > 3;

  // Delta is the one venue with a working app flow, and its desktop users get
  // a direct link, so the taps are the phone path. The other two have no app
  // create-key screen at all, so theirs is the only path there is.
  const where = venue.desktopOnly || !venue.mobilePath ? `On ${venue.name}` : `In the ${venue.name} app`;

  return (
    <div style={sx('margin-top:13px')}>
      <span style={sx('display:block;margin-bottom:7px;font-size:11.5px;color:var(--ink-faint)')}>{where}</span>
      <div style={sx(grid ? 'display:grid;grid-template-columns:1fr 1fr;gap:7px' : 'display:flex;align-items:center;gap:7px;flex-wrap:wrap')}>
        {path.map((tap, i) => (
          <span key={tap} style={sx('display:inline-flex;align-items:center;gap:7px;white-space:nowrap;min-width:0')}>
            <span style={sx('padding:6px 11px;border:1px solid var(--line-strong);border-radius:8px;background:var(--surface-2);font-size:12.5px;font-weight:600;transition:background .3s ease,border-color .3s ease,box-shadow .3s ease,transform .3s ease', grid ? 'flex:1;min-width:0;text-align:center;overflow:hidden;text-overflow:ellipsis' : '', lit === i ? 'border-color:var(--mint);background:var(--mint-tint);box-shadow:0 0 0 3px var(--mint-tint);transform:translateY(-1px)' : '')}>
              {tap}
            </span>
            {/* In the grid the last chip keeps an invisible arrow so all four
                chips are the same width. */}
            {(i < path.length - 1 || grid) && (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--ink-faint)" strokeWidth="2" strokeLinecap="round" aria-hidden style={i === path.length - 1 ? { visibility: 'hidden', flex: 'none' } : { flex: 'none', transition: 'transform .3s ease, opacity .3s ease', opacity: lit === i ? 1 : 0.7, transform: lit === i ? 'translateX(2px)' : 'none' }}>
                <path d="M9 6l6 6-6 6" />
              </svg>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}
