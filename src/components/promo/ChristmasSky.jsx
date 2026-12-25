import { useEffect, useRef } from 'react';
import './christmasSky.css';

const BULB_COLORS = ['#f87171', '#fbbf24', '#34d399', '#60a5fa', '#f472b6'];
const BULBS = Array.from({ length: 28 }, (_, i) => ({ c: BULB_COLORS[i % BULB_COLORS.length], delay: `${(i % 5) * 0.36}s` }));

/* Deterministic, so the snow looks the same on every render. */
const FLAKES = Array.from({ length: 26 }, (_, i) => ({
  x: `${(i * 37) % 100}%`,
  s: `${2 + (i % 3)}px`,
  d: `${4.5 + (i % 5) * 0.9}s`,
  delay: `${(i * 0.53) % 5}s`,
  drift: `${((i % 4) - 1.5) * 10}px`,
}));

/** Santa in his sleigh behind two reindeer, facing right. */
function SantaSleigh() {
  return (
    <svg viewBox="0 0 118 34" aria-hidden>
      {/* sparkle trail */}
      <g fill="#fde68a" className="xm-dust">
        <circle cx="3" cy="22" r="1" />
        <circle cx="8" cy="19" r="1.3" />
        <circle cx="13" cy="24" r="0.9" />
      </g>
      {/* sleigh */}
      <path d="M18 20h30c2 0 3-1 3.5-3l1-5h3l-1.2 6c-.6 3.6-3 6-6.8 6H22c-2.3 0-4-1.7-4-4z" fill="#dc2626" />
      <path d="M17 27.5h33c2.5 0 4-1.2 5-3" fill="none" stroke="#fbbf24" strokeWidth="1.6" strokeLinecap="round" />
      {/* gift sack */}
      <path d="M21 19c-1-4 1-8 5-8s6 3 5 8z" fill="#92400e" />
      {/* Santa */}
      <path d="M33 19v-6c0-3 2-5 5-5s5 2 5 5v6z" fill="#ef4444" />
      <circle cx="38" cy="7.5" r="3.2" fill="#fcd9b6" />
      <path d="M34.5 9.5c1 3 6 3 7 0-.2 2.6-1.6 4.5-3.5 4.5s-3.3-1.9-3.5-4.5z" fill="#fff" />
      <path d="M34.6 6.4c.4-3 2-4.4 4.2-4.4 2.3 0 3.8 1.6 5.6 3.2l-1.4.9c-1-.6-1.9-.6-2.6 0z" fill="#ef4444" />
      <circle cx="44.6" cy="5.4" r="1.2" fill="#fff" />
      <path d="M34.4 6.6h7.4" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
      {/* reins */}
      <path d="M42 13 L 70 15 L 96 13" fill="none" stroke="#fbbf24" strokeWidth="0.8" />
      {/* reindeer: body, head, antlers, two leg poses */}
      {[64, 90].map((x, i) => (
        <g key={x} fill="#a16207">
          <ellipse cx={x} cy="16" rx="8" ry="3.6" />
          <path d={`M${x + 6} 14l4-5 2.4 1-2.6 5z`} />
          <ellipse cx={x + 12} cy="8.6" rx="2.6" ry="2" />
          <path d={`M${x + 11} 7l-1.5-4M${x + 10.2} 4.6l-2-1M${x + 12.6} 6.8l1.4-4M${x + 13.4} 4.4l1.8-1`} stroke="#78350f" strokeWidth="0.9" strokeLinecap="round" fill="none" />
          {i === 1 && <circle cx={x + 14.6} cy="8.8" r="1.1" fill="#ef4444" />}
          <g className="xm-leg-a" stroke="#78350f" strokeWidth="1.2" strokeLinecap="round">
            <path d={`M${x - 5} 18.5l-3 5M${x - 2} 19l-1 5.5M${x + 3} 19l3 5M${x + 6} 18.5l1.5 5.5`} />
          </g>
          <g className="xm-leg-b" stroke="#78350f" strokeWidth="1.2" strokeLinecap="round">
            <path d={`M${x - 5} 18.5l1 5.5M${x - 2} 19l-3 5M${x + 3} 19l0 5.5M${x + 6} 18.5l3.5 4.5`} />
          </g>
        </g>
      ))}
    </svg>
  );
}

/**
 * The night sky behind a Christmas offer strip: fairy lights, falling snow
 * and Santa's sleigh crossing it. Pure CSS animation (christmasSky.css),
 * under the text, paused when off-screen or the tab is hidden.
 */
export default function ChristmasSky() {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let onScreen = true;
    const sync = () => {
      if (onScreen && !document.hidden) el.removeAttribute('data-paused');
      else el.setAttribute('data-paused', '');
    };
    let io;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; sync(); });
      io.observe(el);
    }
    document.addEventListener('visibilitychange', sync);
    return () => {
      io?.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  return (
    <div ref={ref} className="xm-sky" aria-hidden data-christmas-sky>
      <div className="xm-lights">
        {BULBS.map((b, i) => <span key={i} className="xm-bulb" style={{ '--c': b.c, '--delay': b.delay }} />)}
      </div>
      {FLAKES.map((f, i) => (
        <span key={i} className="xm-flake" style={{ '--x': f.x, '--s': f.s, '--d': f.d, '--delay': f.delay, '--drift': f.drift }} />
      ))}
      <div className="xm-santa"><SantaSleigh /></div>
    </div>
  );
}
