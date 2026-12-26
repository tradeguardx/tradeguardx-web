import { useEffect, useRef, useState, useId } from 'react';
import { Link } from 'react-router-dom';
import { sx } from '../shell/sx';
import { fmtMoney } from '../../../lib/session';
import { getUserZone } from '../../../lib/userZone';
import { instrumentOf } from '../../../lib/labels';
import { GRADE } from '../../revenge/revengeFormat';

/**
 * Overview, built like an app screen (Dec 2026).
 *
 * People do not read a dashboard, they glance at it. So every status here is
 * said three ways at once — a colour, an icon and one word — and a person who
 * catches only one of the three still gets it. Numbers are big, labels are
 * short and grey, and anything longer than a line waits behind "Why?".
 */

/* tone → colour set. Every status picks one of these, never its own colours. */
export const TONE = {
  red: { fg: 'var(--red)', solid: 'var(--red-solid)', tint: 'var(--red-tint)', line: 'var(--red-line)' },
  /* A real amber, not the accent: the theme maps --amber to the accent, so a
     warning here read as green "all good". (index.css .ovx) */
  amber: { fg: 'var(--ov-warn)', solid: 'var(--ov-warn-solid)', tint: 'var(--ov-warn-tint)', line: 'var(--ov-warn-line)' },
  mint: { fg: 'var(--mint)', solid: 'var(--mint-solid)', tint: 'var(--mint-tint)', line: 'var(--mint-line)' },
  neutral: { fg: 'var(--ink-3)', solid: 'var(--ink-faint)', tint: 'var(--surface-2)', line: 'var(--line)' },
};

/* Icons: two-path, 24-grid, stroked — same family as the sidebar. */
const ICONS = {
  lock: ['M6 11V8a6 6 0 1112 0v3', 'M5 11h14v10H5z'],
  shield: ['M12 3l7 3v6c0 4.2-2.9 7.6-7 9-4.1-1.4-7-4.8-7-9V6l7-3z', 'M9 12l2.2 2.2L15.5 10'],
  alert: ['M12 3l9.5 17h-19z', 'M12 10v4M12 17h.01'],
  eye: ['M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z', 'M12 14.6a2.6 2.6 0 100-5.2 2.6 2.6 0 000 5.2z'],
  wallet: ['M3 7h16a2 2 0 012 2v9a2 2 0 01-2 2H3z', 'M16 14h.01M3 7l12-4v4'],
  trades: ['M4 17l5-5 4 4 7-8', 'M15 8h5v5'],
  down: ['M12 4v15', 'M6 13l6 6 6-6'],
  limit: ['M4 12h16', 'M12 4v4M12 16v4'],
  bulb: ['M9 18h6M10 21h4', 'M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z'],
  bell: ['M12 4a5.2 5.2 0 00-5.2 5.2c0 5-2 6.3-2 6.3h14.4s-2-1.3-2-6.3A5.2 5.2 0 0012 4z', 'M10.2 18.4a2 2 0 003.6 0'],
  chevron: ['M9 6l6 6-6 6', ''],
  check: ['M5 12.5l4.5 4.5L19 7.5', ''],
  cross: ['M6 6l12 12', 'M18 6L6 18'],
  key: ['M14.5 4a5.5 5.5 0 00-5.2 7.3L4 16.6V20h3.4l5.3-5.3A5.5 5.5 0 1014.5 4z', 'M16.4 7.6h.01'],
  card: ['M3 7h18v12H3z', 'M3 11h18M8 15h4'],
  rules: ['M12 3l7 3v6c0 4.2-2.9 7.6-7 9-4.1-1.4-7-4.8-7-9V6l7-3z', 'M9 12l2.2 2.2L15.5 10'],
  streak: ['M4 8v12M10 11v9M16 14v6', 'M3 4l18 8'],
  target: ['M12 21a9 9 0 100-18 9 9 0 000 18z', 'M12 16a4 4 0 100-8 4 4 0 000 8z'],
  clock: ['M12 21a9 9 0 100-18 9 9 0 000 18z', 'M12 7v5l3 2'],
  off: ['M12 21a9 9 0 100-18 9 9 0 000 18z', 'M8 12h8'],
  // a gauge with its needle: the revenge score (same mark as the sidebar)
  gauge: ['M4 16a8 8 0 1116 0', 'M12 16l4.2-4.6M7 16h.01M17 16h.01'],
};

export function Icon({ name, size = 18, color = 'currentColor', stroke = 1.9 }) {
  const d = ICONS[name] ?? ['', ''];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }} aria-hidden>
      <path d={d[0]} />
      {d[1] && <path d={d[1]} />}
    </svg>
  );
}

/** Icon in a soft circle: the app-style badge used on every tile and row. */
export function IconDot({ name, tone = 'neutral', size = 36 }) {
  const t = TONE[tone] ?? TONE.neutral;
  return (
    <span style={sx('flex:none;display:grid;place-items:center', { width: size, height: size, borderRadius: Math.round(size * 0.32), background: t.tint, color: t.fg })}>
      <Icon name={name} size={Math.round(size * 0.5)} />
    </span>
  );
}

/**
 * The one status pill, used everywhere (header, switcher, sidebar, pages):
 * a colour, an icon and one word. tone: mint | amber | red | neutral.
 */
export function StatusPill({ tone = 'neutral', icon, word, size = 'md', title }) {
  const t = TONE[tone] ?? TONE.neutral;
  const sm = size === 'sm';
  return (
    <span title={title} data-status-pill={tone} style={sx('display:inline-flex;align-items:center;white-space:nowrap;border-radius:999px;font-weight:700', sm ? 'gap:4px;padding:2px 7px 2px 5px;font-size:11px' : 'gap:6px;padding:5px 11px 5px 8px;font-size:12.5px', { background: t.tint, color: t.fg })}>
      {icon && <Icon name={icon} size={sm ? 11 : 14} stroke={2.5} />}
      {word}
    </span>
  );
}

const CARD = 'border-radius:22px;background:var(--surface);box-shadow:var(--shadow-card);border:1px solid var(--line)';
const BTN = 'display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:11px 18px;border-radius:12px;font-size:13.5px;font-weight:700;text-decoration:none;cursor:pointer;border:1px solid transparent';

/* Motion is off in tests and for anyone who asked their device for less of it. */
const canAnimate = () => typeof window !== 'undefined'
  && typeof window.requestAnimationFrame === 'function'
  && import.meta.env?.MODE !== 'test'
  && !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

/**
 * A number that runs up to its value when it first appears, and glides to a
 * new one when it changes. `format` turns the running number into text, so
 * the currency and decimals are the caller's. Screen readers get the final
 * value at once, never the running one.
 */
export function CountUp({ value, format = (n) => String(Math.round(n)), ms = 650 }) {
  const target = Number(value);
  const [shown, setShown] = useState(() => (Number.isFinite(target) && canAnimate() ? 0 : target));
  const from = useRef(Number.isFinite(target) && canAnimate() ? 0 : target);
  /* A number that moves while you watch flashes green or red for a moment,
     like a price tick. Not on first load: only on a real change. */
  const last = useRef(null);
  const [flash, setFlash] = useState(null);
  useEffect(() => {
    if (!Number.isFinite(target)) return undefined;
    const prev = last.current;
    last.current = target;
    if (prev == null || prev === target || !canAnimate()) return undefined;
    setFlash({ dir: target > prev ? 'up' : 'down', n: Date.now() });
    const id = setTimeout(() => setFlash(null), 900);
    return () => clearTimeout(id);
  }, [target]);
  useEffect(() => {
    if (!Number.isFinite(target)) return undefined;
    if (!canAnimate() || from.current === target) { from.current = target; setShown(target); return undefined; }
    const start = from.current;
    const t0 = performance.now();
    let raf = 0;
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / ms);
      const v = start + (target - start) * (1 - Math.pow(1 - k, 3));
      from.current = v;
      setShown(k < 1 ? v : target);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  if (!Number.isFinite(target)) return <span>{format(target)}</span>;
  return (
    <span key={flash?.n ?? 0} className={flash ? `ovx-flash ovx-flash--${flash.dir}` : undefined} style={sx('font-variant-numeric:tabular-nums')}>
      <span aria-hidden>{format(shown)}</span>
      <span style={sx('position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap')}>{format(target)}</span>
    </span>
  );
}

/** "6d 15h 12m" with small unit letters — a countdown you read in one glance. */
export function BigClock({ ms }) {
  const total = Math.max(0, Math.floor((ms ?? 0) / 1000));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const parts = d > 0 ? [[d, 'd'], [h, 'h'], [m, 'm']] : h > 0 ? [[h, 'h'], [m, 'm'], [s, 's']] : [[m, 'm'], [s, 's']];
  return (
    <span style={sx('font-variant-numeric:tabular-nums')}>
      {parts.map(([v, u], i) => (
        <span key={u}>
          {i > 0 && ' '}
          {i > 0 && u !== 'd' ? String(v).padStart(2, '0') : v}
          <span style={sx('font-size:.5em;font-weight:600;color:var(--ink-3);margin-left:2px')}>{u}</span>
        </span>
      ))}
    </span>
  );
}

/**
 * hero: { tone, icon, word, big, line, chip, bar:{pct}, action:{label,to}, why }
 * The only loud thing on the screen. One button at most.
 */
/**
 * A ring gauge: how much is left, read at a glance like a fuel gauge.
 * pct = share remaining (0–100). The middle shows the share, or `text`
 * ("2/3") when a count reads better than a percent.
 */
export function Ring({ pct, tone = 'mint', label = 'left', text, size = 168 }) {
  const t = TONE[tone] ?? TONE.neutral;
  const v = Math.max(0, Math.min(100, Number(pct) || 0));
  const stroke = Math.round(size * 0.085);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="ovx-ring" role="img" aria-label={`${text ?? `${Math.round(v)}%`} ${label}`} style={sx('position:relative;flex:none', { width: size, height: size })}>
      <svg width="100%" height="100%" viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)', overflow: 'visible' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={t.solid} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)}
          className="ovx-ring-arc"
          style={{ '--ovx-c': c, transition: 'stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)', filter: `drop-shadow(0 4px 10px ${t.tint})` }}
        />
      </svg>
      <div style={sx('position:absolute;inset:0;display:grid;place-content:center;text-align:center')}>
        <div style={sx("font:700 34px/1 'Space Grotesk',sans-serif;letter-spacing:-.04em;font-variant-numeric:tabular-nums", { color: t.fg })}>{text ?? `${Math.round(v)}%`}</div>
        <div style={sx('margin-top:4px;font-size:12px;font-weight:600;color:var(--ink-3)')}>{label}</div>
      </div>
    </div>
  );
}

/** The day as a small line, from real closed-trade points only.
 *  Soft fill down to a dashed zero line, a dot on the latest point. Nothing
 *  drawn when every point rounds to $0.00: a line there is rounding noise. */
function Spark({ values, color }) {
  const id = useId();
  if (!values || values.length < 2) return null;
  const all = [0, ...values];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  if (hi - lo < 0.005) return null;
  const span = hi - lo;
  const W = 100;
  const H = 36;
  const PAD = 4;
  const x = (i) => (i / (all.length - 1)) * W;
  const y = (v) => PAD + (1 - (v - lo) / span) * (H - PAD * 2);
  const line = all.map((v, i) => `${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(' ');
  const zero = y(0);
  const area = `M0,${zero.toFixed(2)} L${line.replaceAll(' ', ' L')} L${W},${zero.toFixed(2)} Z`;
  const end = all[all.length - 1];
  return (
    <div aria-hidden className="ovx-spark" style={sx('position:relative;margin-top:10px', { height: H })}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={sx('display:block;width:calc(100% - 6px);height:100%;overflow:visible')}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity={end < 0 ? 0.04 : 0.22} />
            <stop offset="1" stopColor={color} stopOpacity={end < 0 ? 0.22 : 0.04} />
          </linearGradient>
        </defs>
        <line x1="0" x2={W} y1={zero} y2={zero} stroke="var(--line-strong)" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        <path d={area} fill={`url(#${id})`} />
        <polyline className="ovx-spark-line" points={line} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="ovx-spark-dot" style={sx('position:absolute;right:1px;width:9px;height:9px;border-radius:50%;border:2px solid var(--surface);transform:translateY(-50%)', { top: `${(y(end) / H) * 100}%`, background: color, boxShadow: `0 0 0 3px color-mix(in srgb, ${color} 22%, transparent)` })} />
    </div>
  );
}

/* The card's one button takes the status colour, like the setup cards' buttons. */
const CTA = {
  red: { background: 'var(--red-btn)', color: '#fff', boxShadow: '0 8px 20px -10px var(--red-solid)' },
  amber: { background: 'var(--ov-warn-solid)', color: '#1f1300', boxShadow: '0 8px 20px -10px var(--ov-warn-solid)' },
  mint: { background: 'var(--mint-solid)', color: 'var(--on-mint)', boxShadow: '0 8px 20px -10px var(--mint-solid)' },
  neutral: { background: 'var(--ink)', color: 'var(--surface)' },
};

/* The card's status as a badge on the right, where a ring sits on other
   cards: the icon on a solid disc inside two soft rings that ripple slowly
   outward. Replaces a 230px outline icon cropped by the card's corner. */
export function Emblem({ icon, tone = 'neutral', size = 148 }) {
  const t = TONE[tone] ?? TONE.neutral;
  const disc = Math.round(size * 0.46);
  return (
    <span aria-hidden className="ovx-emblem" data-tone={tone} style={sx('position:relative;flex:none;display:grid;place-items:center', { width: size, height: size, '--ovx-c': t.solid })}>
      <span className="ovx-emblem-ring" style={sx('position:absolute;inset:0;border-radius:50%', { background: `radial-gradient(circle, ${t.tint} 0 55%, transparent 72%)`, border: `1px solid ${t.line}` })} />
      <span className="ovx-emblem-ring ovx-emblem-ring--2" style={sx('position:absolute;border-radius:50%', { inset: Math.round(size * 0.14), border: `1px solid ${t.line}`, background: 'var(--surface)' })} />
      <span className="ovx-emblem-disc" style={sx('position:relative;display:grid;place-items:center;border-radius:50%;color:#fff', { width: disc, height: disc, background: `linear-gradient(150deg, color-mix(in srgb, ${t.solid} 78%, #fff), ${t.solid})`, boxShadow: `0 10px 24px -10px ${t.solid}, inset 0 1px 0 rgba(255,255,255,.35)` })}>
        <Icon name={icon} size={Math.round(disc * 0.46)} stroke={2.2} />
      </span>
    </span>
  );
}

export function Hero({ hero }) {
  const [why, setWhy] = useState(false);
  const t = TONE[hero.tone] ?? TONE.neutral;
  return (
    <section className="ovx-hero" data-ov-hero={hero.tone} data-ov-breathe={hero.breathe ? '1' : undefined} style={sx(CARD, 'position:relative;overflow:hidden;isolation:isolate', { padding: '22px 24px', background: `linear-gradient(165deg, ${t.tint}, var(--surface) 62%)`, borderColor: t.line })}>
      <div className="ovx-hero-row" style={sx('display:flex;align-items:center;gap:24px')}>
      <div style={sx('flex:1;min-width:0')}>
      <div className={hero.ring ? undefined : 'ovx-hero-head'} style={sx('display:flex;align-items:center;gap:10px;flex-wrap:wrap')}>
        <span style={sx('display:inline-flex;align-items:center;gap:7px;padding:6px 12px 6px 8px;border-radius:999px', { background: t.tint, color: t.fg })}>
          <Icon name={hero.icon} size={16} stroke={2.2} />
          <span style={sx('font-size:13px;font-weight:800;letter-spacing:.01em')}>{hero.word}</span>
        </span>
        {hero.chip && <span style={sx('font-size:12.5px;color:var(--ink-3)')}>{hero.chip}</span>}
      </div>
      <div className={hero.small ? 'ovx-big ovx-big--s' : 'ovx-big'} style={sx("margin-top:16px;font:700 46px/1 'Space Grotesk',sans-serif;letter-spacing:-.04em;color:var(--ink)", hero.small ? { fontSize: 30, lineHeight: 1.15, letterSpacing: '-.03em' } : null)}>{hero.big}</div>
      {hero.line && <div style={sx('margin-top:10px;font-size:14.5px;line-height:1.45;color:var(--ink-2)')}>{hero.line}</div>}
      {hero.bar && !hero.ring && (
        <div style={sx('margin-top:16px;height:8px;border-radius:999px;background:var(--surface-3);overflow:hidden')}>
          <div className="ovx-fill" style={sx('height:100%;border-radius:999px;transition:width .5s ease', { width: `${Math.max(0, Math.min(100, hero.bar.pct))}%`, background: t.solid })} />
        </div>
      )}
      {(hero.action || hero.why) && (
        <div style={sx('display:flex;flex-wrap:wrap;gap:8px;margin-top:18px')}>
          {hero.action && (hero.action.to
            ? <Link to={hero.action.to} className="ovx-cta" style={sx(BTN, CTA[hero.tone] ?? CTA.neutral)}>{hero.action.label}</Link>
            : <button type="button" onClick={hero.action.onClick} className="ovx-cta" style={sx(BTN, CTA[hero.tone] ?? CTA.neutral)}>{hero.action.label}</button>)}
          {hero.why && (
            <button type="button" aria-expanded={why} onClick={() => setWhy((v) => !v)} style={sx(BTN, { background: 'transparent', color: 'var(--ink-2)', borderColor: 'var(--line-strong)', fontWeight: 600 })}>
              {why ? 'Hide' : 'Why?'}
            </button>
          )}
        </div>
      )}
      {hero.extra}
      </div>
      {hero.ring
        ? <Ring pct={hero.ring.pct} tone={hero.tone} label={hero.ring.label} text={hero.ring.text} />
        : <Emblem icon={hero.icon} tone={hero.tone} />}
      </div>
      {why && hero.why && <div style={sx('margin:14px 0 0;font-size:13.5px;line-height:1.6;color:var(--ink-2);max-width:60ch')}>{hero.why}</div>}
    </section>
  );
}

/** tiles: [{ icon, tone, label, value, sub, to }] — a 2×2 grid, app style. */
export function Tiles({ tiles }) {
  return (
    <div className="ovx-tiles" style={sx('display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px')}>
      {tiles.map((t) => {
        const body = (
          <>
            <div style={sx('display:flex;align-items:center;gap:9px;min-width:0')}>
              <IconDot name={t.icon} tone={t.tone} size={30} />
              <span className="ovx-tile-label" style={sx('font-size:12.5px;font-weight:600;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis')}>{t.label}</span>
            </div>
            <div style={sx("margin-top:14px;font:700 28px/1.05 'Space Grotesk',sans-serif;letter-spacing:-.03em;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis", { color: t.fg ?? 'var(--ink)' })}>
              {/* Up or down, as a ticker shows it. */}
              {t.dir && <span aria-hidden className="ovx-tick" style={sx('display:inline-block;margin-right:6px;font-size:.5em;vertical-align:.32em')}>{t.dir === 'up' ? '\u25B2' : '\u25BC'}</span>}
              {t.value}
            </div>
            {t.spark ? <Spark values={t.spark} color={t.sparkColor ?? 'var(--ink-3)'} /> : t.pips ? (
              <div aria-hidden style={sx('display:flex;gap:3px;margin-top:8px')}>
                {t.pips.map((on, i) => <span key={i} style={sx('flex:0 1 10px;min-width:3px;height:6px;border-radius:999px', { background: typeof on === 'string' ? on : on ? (t.barColor ?? 'var(--ink)') : 'var(--surface-3)' })} />)}
              </div>
            ) : t.bar != null ? (
              <div aria-hidden style={sx('margin-top:8px;height:5px;border-radius:999px;background:var(--surface-3);overflow:hidden')}>
                <div className="ovx-fill" style={sx('height:100%;border-radius:999px;transition:width .5s ease', { width: `${Math.max(0, Math.min(100, t.bar))}%`, background: t.barColor ?? 'var(--mint-solid)' })} />
              </div>
            ) : null}
            {t.sub && <div style={sx('margin-top:6px;font-size:12px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis', t.subFg ? { color: t.subFg } : null)} title={typeof t.sub === 'string' ? t.sub : undefined}>{t.sub}</div>}
          </>
        );
        const style = sx(CARD, 'display:block;min-width:0;padding:16px;text-decoration:none;color:inherit');
        const tn = t.tone ?? 'neutral';
        if (t.to) return <Link key={t.label} to={t.to} className="ovx-tile" data-tone={tn} style={style}>{body}</Link>;
        if (t.onClick) return <button key={t.label} type="button" onClick={t.onClick} className="ovx-tile" data-tone={tn} style={sx(style, 'text-align:left;font:inherit;cursor:pointer;width:100%')}>{body}</button>;
        return <div key={t.label} className="ovx-tile" data-tone={tn} style={style}>{body}</div>;
      })}
    </div>
  );
}

/* Which icon a figure wears, by its name: the same figure has the same icon
   on every page, so people find it by shape before they read the label. */
const STAT_ICON = {
  'Trades': 'trades', 'Net P&L': 'wallet', 'Win rate': 'target', 'Guard acted': 'shield',
  'Profit factor': 'limit', 'Expectancy': 'bulb', 'Max drawdown': 'down', 'Avg R:R': 'streak',
  'Avg hold': 'clock', 'Discipline': 'rules',
};
const toneOfFg = (fg) => (fg === 'var(--red)' ? 'red' : fg === 'var(--mint)' ? 'mint' : fg === 'var(--amber)' ? 'amber' : 'neutral');

/**
 * One figure on Journal, All trades and the like: icon, short label, the
 * number, one line under it. stat: { k, v, note, fg }. The icon takes the
 * figure's own colour, so a red number is red twice.
 */
export function StatTile({ stat, compact }) {
  const tn = toneOfFg(stat.fg);
  /* Money that is up or down gets the ticker arrow, like the Overview tiles. */
  const dir = /P&L/i.test(String(stat.k)) && tn === 'mint' ? 'up' : /P&L/i.test(String(stat.k)) && tn === 'red' ? 'down' : null;
  return (
    <div className="ovx-stat" data-tone={tn} style={sx(CARD, 'min-width:0', compact ? 'padding:13px 14px;border-radius:16px' : 'padding:16px 17px;border-radius:18px')}>
      <div style={sx('display:flex;align-items:center;gap:9px;min-width:0')}>
        <IconDot name={STAT_ICON[stat.k] ?? 'limit'} tone={tn} size={compact ? 26 : 30} />
        <span className="ovx-tile-label" style={sx('font-size:12.5px;font-weight:600;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis')}>{stat.k}</span>
      </div>
      <div style={sx("font:700 27px/1.05 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums;letter-spacing:-.035em", compact ? 'margin-top:10px;font-size:21px' : 'margin-top:13px', { color: stat.fg ?? 'var(--ink)' })}>{dir && <span aria-hidden className="ovx-tick" style={sx('display:inline-block;margin-right:6px;font-size:.5em;vertical-align:.32em')}>{dir === 'up' ? '\u25B2' : '\u25BC'}</span>}{stat.v}</div>
      {stat.note && <div style={sx('margin-top:6px;font-size:11.5px;line-height:1.45;color:var(--ink-3);text-wrap:pretty')}>{stat.note}</div>}
    </div>
  );
}

/**
 * A page with nothing to show yet: a mark, one line of what is missing and
 * why, and at most one way forward. Never a blank screen.
 */
export function EmptyState({ icon = 'clock', title, line, action }) {
  return (
    <section style={sx(CARD, 'display:flex;flex-direction:column;align-items:center;text-align:center;padding:44px 24px')}>
      <span aria-hidden style={sx('display:grid;place-items:center;width:64px;height:64px;border-radius:20px;background:var(--surface-2);color:var(--ink-3);box-shadow:inset 0 0 0 1px var(--line)')}>
        <Icon name={icon} size={30} stroke={1.6} />
      </span>
      <h2 style={sx("margin:16px 0 0;font:600 17px/1.25 'Space Grotesk',sans-serif;letter-spacing:-.015em")}>{title}</h2>
      {line && <p style={sx('margin:6px 0 0;max-width:46ch;font-size:13.5px;line-height:1.55;color:var(--ink-3)')}>{line}</p>}
      {action && (action.to
        ? <Link to={action.to} style={sx(BTN, 'margin-top:18px', CTA.neutral)}>{action.label}</Link>
        : <button type="button" onClick={action.onClick} style={sx(BTN, 'margin-top:18px', CTA.neutral)}>{action.label}</button>)}
    </section>
  );
}

const timeOf = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: getUserZone() });

/**
 * Your day: P&L after each closed trade today, drawn from the trades
 * themselves. Nothing estimated — no trades, no line.
 */
export function DayChart({ points, currency, limit = null }) {
  const uid = useId().replace(/:/g, '');
  if (!points || points.length === 0) return null;
  const vals = [0, ...points.map((p) => p.cum)];
  const minV = Math.min(...vals);
  /* The loss limit joins the picture once the day has gone a good way toward
     it; on a small red day the line would only squash the chart flat. */
  const showLimit = Number.isFinite(limit) && limit > 0 && minV <= -0.4 * limit;
  let lo = Math.min(minV, showLimit ? -limit : 0);
  let hi = Math.max(...vals);
  /* The scale never zooms in past a real amount of money (5% of the loss
     limit, else one unit): a one-cent day used to fill the card with a red
     wedge. Now it is a line that barely leaves break-even, which is true. */
  const floor = Number.isFinite(limit) && limit > 0 ? limit * 0.05 : 1;
  /* A near-flat day sits in the middle of a shorter card, not against its
     top edge above an empty box. */
  const calm = hi - lo < floor / 4;
  if (hi - lo < floor) {
    const extra = floor - (hi - lo);
    lo -= extra / 2; hi += extra / 2;
  }
  const span = hi - lo || 1;
  const W = 600;
  const H = 140;
  const x = (i) => (i / Math.max(1, vals.length - 1)) * W;
  const y = (v) => 10 + (1 - (v - lo) / span) * (H - 20);
  const line = vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const zeroY = y(0);
  const area = `${line} L${W} ${zeroY.toFixed(1)} L0 ${zeroY.toFixed(1)} Z`;
  const last = vals[vals.length - 1];
  const tone = last < 0 ? TONE.red : last > 0 ? TONE.mint : TONE.neutral;
  const low = points.reduce((a, p) => (p.cum < a.cum ? p : a), points[0]);
  const pctX = (i) => `${(x(i) / W) * 100}%`;
  const pctY = (v) => `${(y(v) / H) * 100}%`;
  return (
    <section className="ovx-day" style={sx(CARD, 'padding:18px 20px 14px')}>
      <div style={sx('display:flex;align-items:baseline;justify-content:space-between;gap:12px')}>
        <div style={{ minWidth: 0 }}>
          <h2 style={sx("margin:0;font:600 16px/1.2 'Space Grotesk',sans-serif;letter-spacing:-.015em")}>Your day</h2>
          <div style={sx('margin-top:3px;font-size:12.5px;color:var(--ink-3)')}>
            {points.length} {points.length === 1 ? 'trade' : 'trades'} closed{low.cum < 0 && points.length > 1 ? ` · lowest ${fmtMoney(low.cum, currency, { sign: true })} at ${timeOf(low.t)}` : ''}
          </div>
        </div>
        <span style={sx("font:700 20px/1 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums;letter-spacing:-.02em;white-space:nowrap;flex:none", { color: tone.fg })}>{fmtMoney(last, currency, { sign: true })}</span>
      </div>
      <div style={sx('position:relative;margin:14px 6px 0')}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`P&L through the day, ending ${fmtMoney(last, currency, { sign: true })}`} style={sx('display:block;width:100%;overflow:visible', { height: calm ? 72 : 140 })}>
          <defs>
            {/* Above break-even is green, below it red: the same day can be both. */}
            <clipPath id={`${uid}-up`}><rect x="0" y="-10" width={W} height={zeroY + 10} /></clipPath>
            <clipPath id={`${uid}-dn`}><rect x="0" y={zeroY} width={W} height={H - zeroY + 10} /></clipPath>
            <linearGradient id={`${uid}-gu`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--mint-solid)" stopOpacity=".22" /><stop offset="1" stopColor="var(--mint-solid)" stopOpacity=".03" /></linearGradient>
            <linearGradient id={`${uid}-gd`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--red-solid)" stopOpacity=".03" /><stop offset="1" stopColor="var(--red-solid)" stopOpacity=".2" /></linearGradient>
          </defs>
          <path d={area} fill={`url(#${uid}-gu)`} clipPath={`url(#${uid}-up)`} />
          <path d={area} fill={`url(#${uid}-gd)`} clipPath={`url(#${uid}-dn)`} />
          <line x1="0" x2={W} y1={zeroY} y2={zeroY} stroke="var(--line-strong)" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
          {showLimit && <line x1="0" x2={W} y1={y(-limit)} y2={y(-limit)} stroke="var(--red-solid)" strokeOpacity=".55" strokeDasharray="2 5" vectorEffect="non-scaling-stroke" />}
          <path d={line} fill="none" stroke="var(--mint-solid)" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" clipPath={`url(#${uid}-up)`} />
          <path d={line} fill="none" stroke="var(--red-solid)" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" clipPath={`url(#${uid}-dn)`} />
        </svg>
        {showLimit && (
          <span style={sx('position:absolute;left:0;transform:translateY(-135%);font-size:11px;font-weight:600;color:var(--red);font-variant-numeric:tabular-nums;white-space:nowrap', { top: pctY(-limit) })}>
            limit {fmtMoney(-limit, currency, { decimals: 0 })}
          </span>
        )}
        {/* One dot per closed trade, green for a win and red for a loss; the
            last one is the larger, where the day stands now. */}
        {points.length <= 30 && points.map((p, i) => {
          const isLast = i === points.length - 1;
          const c = isLast ? tone.solid : p.pnl > 0 ? 'var(--mint-solid)' : p.pnl < 0 ? 'var(--red-solid)' : 'var(--ink-faint)';
          const d = isLast ? 11 : 7;
          return <span key={p.t + ':' + i} aria-hidden className="ovx-dot" style={sx('position:absolute;border-radius:50%', { animationDelay: `${Math.min(1.1, 0.25 + (i / Math.max(1, points.length - 1)) * 0.8).toFixed(2)}s`, left: `calc(${pctX(i + 1)} - ${d / 2}px)`, top: `calc(${pctY(p.cum)} - ${d / 2}px)`, width: d, height: d, background: c, boxShadow: `0 0 0 ${isLast ? 3 : 2}px var(--surface)` })} />;
        })}
      </div>
      <div style={sx('display:flex;justify-content:space-between;margin-top:8px;font-size:11.5px;color:var(--ink-faint);font-variant-numeric:tabular-nums')}>
        <span>{timeOf(points[0].t)}</span>{timeOf(points[points.length - 1].t) !== timeOf(points[0].t) && <span>{timeOf(points[points.length - 1].t)}</span>}
      </div>
    </section>
  );
}

/** One suggestion, worked out from the user's own day. One button. */
export function NextStep({ step }) {
  if (!step) return null;
  return (
    <section className="ovx-next" style={sx(CARD, 'display:flex;align-items:center;gap:14px;padding:16px 18px;flex-wrap:wrap')}>
      <IconDot name={step.icon} tone={step.tone ?? 'amber'} size={40} />
      <div style={sx('flex:1 1 240px;min-width:0')}>
        <div style={sx('font-size:14.5px;font-weight:700;color:var(--ink)')}>{step.title}</div>
        {step.line && <div style={sx('margin-top:3px;font-size:13px;line-height:1.45;color:var(--ink-3)')}>{step.line}</div>}
      </div>
      <Link to={step.to} style={sx(BTN, { background: 'var(--ink)', color: 'var(--surface)' })}>{step.cta}</Link>
    </section>
  );
}

/**
 * The revenge report, on Overview.
 *
 * It was one sidebar item among fourteen, behind another button, and it is
 * the thing people buy for. `cached` is the last score this device saw
 * (lib/revengeCache): Overview never asks the server for the report. With no
 * score seen here, the card invites; it never shows a number it does not have.
 */
export function RevengeCard({ cached }) {
  const grade = cached?.grade ? GRADE[cached.grade] : null;
  const t = TONE[grade?.tone] ?? TONE.neutral;
  const r = 23;
  const c = 2 * Math.PI * r;
  return (
    <Link to="/dashboard/revenge" className="ovx-next ovx-revenge" style={sx(CARD, 'display:flex;align-items:center;gap:14px;padding:16px 18px;flex-wrap:wrap;text-decoration:none;color:inherit')}>
      {cached ? (
        <span role="img" aria-label={`Revenge score ${cached.score} out of 100`} style={sx('position:relative;flex:none;width:56px;height:56px;display:grid;place-items:center')}>
          <svg aria-hidden width="56" height="56" viewBox="0 0 56 56" style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)' }}>
            <circle cx="28" cy="28" r={r} fill="none" stroke="var(--surface-3)" strokeWidth="6" />
            <circle className="ovx-ring-arc" cx="28" cy="28" r={r} fill="none" stroke={t.solid} strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - cached.score / 100)} style={{ '--ovx-c': c }} />
          </svg>
          <span style={sx("position:relative;font:700 18px/1 'Space Grotesk',sans-serif;letter-spacing:-.03em;font-variant-numeric:tabular-nums;color:var(--ink)")}>{cached.score}</span>
        </span>
      ) : (
        <IconDot name="gauge" tone="mint" size={44} />
      )}
      <span style={sx('flex:1 1 240px;min-width:0')}>
        <span style={sx('display:flex;align-items:center;gap:8px;flex-wrap:wrap')}>
          <span style={sx('font-size:14.5px;font-weight:700;color:var(--ink)')}>{cached ? 'Your revenge score' : 'How do you trade after a loss?'}</span>
          {grade && <span style={sx('font-size:11.5px;font-weight:700;padding:3px 9px;border-radius:999px', { background: t.tint, color: t.fg })}>{grade.label}</span>}
        </span>
        <span style={sx('display:block;margin-top:3px;font-size:13px;line-height:1.45;color:var(--ink-3)')}>
          {cached ? (cached.verdict ?? '100 means you never chase a loss.') : 'Your revenge report scores it out of 100 from your own trades, and shows what chasing losses cost you.'}
        </span>
      </span>
      <span className="ovx-revenge-go" style={sx(BTN, { background: 'var(--ink)', color: 'var(--surface)' })}>{cached ? 'Open report' : 'See my score'}<Icon name="chevron" size={14} stroke={2.4} /></span>
    </Link>
  );
}

/** Today's trades, newest first, like a bank app's transaction list. */
export function TradeList({ rows, currency, loading }) {
  return (
    <section className="ovx-list" style={sx(CARD, 'padding:6px 0')}>
      <div style={sx('display:flex;align-items:center;justify-content:space-between;padding:12px 18px 6px')}>
        <h2 style={sx("margin:0;font:600 16px/1.2 'Space Grotesk',sans-serif;letter-spacing:-.015em")}>Today&rsquo;s trades</h2>
        <Link to="/dashboard/trades" style={sx('display:inline-flex;align-items:center;gap:2px;font-size:13px;font-weight:600;color:var(--mint);text-decoration:none')}>See all<Icon name="chevron" size={14} stroke={2.2} /></Link>
      </div>
      {loading ? (
        <div style={sx('padding:14px 18px;font-size:13px;color:var(--ink-3)')}>Loading…</div>
      ) : rows.length === 0 ? (
        <div style={sx('padding:14px 18px 16px;font-size:13px;color:var(--ink-3)')}>No closed trades yet today.</div>
      ) : rows.map((r) => {
        const win = r.pnl > 0;
        const loss = r.pnl < 0;
        const sym = instrumentOf(r.symbol) ?? r.symbol ?? 'Trade';
        return (
          <div key={r.key} className="ovx-row" style={sx('display:flex;align-items:center;gap:12px;padding:10px 18px')}>
            <span style={sx("flex:none;width:38px;height:38px;border-radius:12px;display:grid;place-items:center;font:700 11px/1 'Space Grotesk',sans-serif;background:var(--surface-2);color:var(--ink-2)")}>{String(sym).slice(0, 3).toUpperCase()}</span>
            <span style={sx('flex:1;min-width:0')}>
              <span style={sx('display:block;font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis')}>{sym}</span>
              <span style={sx('display:block;margin-top:2px;font-size:12px;color:var(--ink-3)')}>{r.long ? 'Long' : 'Short'} · {timeOf(r.t)}</span>
            </span>
            <span style={sx('flex:none;text-align:right')}>
              <span style={sx("display:block;font:700 14.5px/1.1 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums", { color: loss ? 'var(--red)' : win ? 'var(--mint)' : 'var(--ink-2)' })}>{Number.isFinite(r.pnl) ? fmtMoney(r.pnl, currency, { sign: true, decimals: r.pnl && Math.abs(r.pnl) < 0.005 && Math.abs(r.pnl) >= 0.0005 ? 3 : 2 }) : '—'}</span>
              <span style={sx('display:inline-flex;align-items:center;gap:4px;margin-top:3px;font-size:11.5px;font-weight:600', { color: loss ? 'var(--red)' : win ? 'var(--mint)' : 'var(--ink-3)' })}>
                <Icon name={loss ? 'down' : 'trades'} size={12} stroke={2.4} />{loss ? 'Loss' : win ? 'Win' : 'Flat'}
              </span>
            </span>
          </div>
        );
      })}
    </section>
  );
}

/**
 * Your setup: everything the user still has to do, in one row.
 *
 * Each item is said three ways — a tick, warning or cross; green, amber or
 * red; and one word — and links to the exact place it is fixed. Always the
 * same items in the same order, so a user learns where to look. When all of
 * them are done the row folds to one line, so it never nags someone who is
 * finished. Until the data has loaded it shows grey placeholders: never a
 * cross for something we have not checked yet.
 *
 * items: [{ id, icon, label, state: 'ok'|'warn'|'bad', value, to }]
 */
const MARK = { ok: { tone: 'mint', icon: 'check' }, warn: { tone: 'amber', icon: 'alert' }, bad: { tone: 'red', icon: 'cross' } };

/* What still needs doing comes first, so on a phone it is never off-screen. */
const RANK = { bad: 0, warn: 1, ok: 2 };

export function SetupRow({ items, loading, startOpen = false }) {
  const [open, setOpen] = useState(startOpen);
  const done = items.filter((i) => i.state === 'ok').length;
  const allDone = !loading && done === items.length;
  if (allDone && !open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="ovx-setup-done" style={sx(CARD, 'width:100%;display:flex;align-items:center;gap:10px;padding:12px 16px;text-align:left;color:var(--ink);cursor:pointer')}>
        <IconDot name="check" tone="mint" size={28} />
        <span style={sx('flex:1;font-size:14px;font-weight:700')}>All set</span>
        <span style={sx('font-size:12.5px;color:var(--ink-3)')}>{items.length} of {items.length} done</span>
        <Icon name="chevron" size={15} color="var(--ink-faint)" />
      </button>
    );
  }
  return (
    <section className="ovx-setup" aria-label="Your setup" style={sx(CARD, 'padding:14px 16px 16px;min-width:0;overflow:hidden')}>
      <div style={sx('display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;flex-wrap:wrap')}>
        <h2 style={sx("margin:0;font:600 16px/1.2 'Space Grotesk',sans-serif;letter-spacing:-.015em")}>Your setup</h2>
        {!loading && (
          <span style={sx('display:inline-flex;align-items:center;gap:10px')}>
            {/* One segment per step, finished ones filled: progress at a glance. */}
            <span aria-hidden style={sx('display:inline-flex;gap:4px')}>
              {items.map((it, i) => <span key={it.id} style={sx('width:22px;height:6px;border-radius:999px', { background: i < done ? 'var(--mint-solid)' : 'var(--surface-3)' })} />)}
            </span>
            <span style={sx('font-size:12.5px;font-weight:700;color:var(--ink-2);font-variant-numeric:tabular-nums')}>{done} of {items.length} done</span>
          </span>
        )}
      </div>
      <div className="ovx-setup-items" style={sx('display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;align-items:stretch')}>
        {(loading ? items : [...items].sort((a, b) => RANK[a.state] - RANK[b.state])).map((it) => {
          if (loading) {
            return (
              <div key={it.id} aria-hidden style={sx('min-width:0;padding:14px;border-radius:16px;background:var(--surface-2)')}>
                <span style={sx('display:block;width:34px;height:34px;border-radius:11px;background:var(--surface-3);animation:tgxPulse 1.4s ease-in-out infinite')} />
                <span style={sx('display:block;margin-top:12px;width:60%;height:9px;border-radius:999px;background:var(--surface-3);animation:tgxPulse 1.4s ease-in-out infinite')} />
              </div>
            );
          }
          const m = MARK[it.state] ?? MARK.warn;
          const t = TONE[m.tone];
          const todo = it.state !== 'ok';
          /* Finished steps step back (grey, a small check on the icon); the
             ones left to do stand up: white card, a strip of their colour,
             and a real button. The check is green, like the progress bar
             above it: done is the one thing here that is simply good. */
          const body = (
            <>
              {todo && <span aria-hidden style={sx('position:absolute;left:0;right:0;top:0;height:3px', { background: t.solid })} />}
              <span style={sx('position:relative;display:inline-grid;place-items:center;width:34px;height:34px;border-radius:11px', todo ? { background: t.tint, color: t.fg } : { background: 'var(--surface-3)', color: 'var(--ink-3)' })}>
                <Icon name={it.icon} size={17} stroke={2.1} />
                {!todo && (
                  <span aria-hidden style={sx('position:absolute;right:-5px;bottom:-5px;display:grid;place-items:center;width:17px;height:17px;border-radius:50%;background:var(--mint-solid);color:#fff;box-shadow:0 0 0 2px var(--surface-2)')}>
                    <Icon name="check" size={10} stroke={3} />
                  </span>
                )}
              </span>
              <div style={sx('margin-top:12px;font-size:12px;color:var(--ink-3)')}>{it.label}</div>
              <div style={sx("margin-top:2px;font:700 15px/1.25 'Space Grotesk',sans-serif;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis", { color: todo ? t.fg : 'var(--ink-2)' })}>{it.value}</div>
              {todo && it.cta && (
                <div style={sx('margin-top:12px;display:inline-flex;align-items:center;gap:3px;padding:7px 11px 7px 12px;border-radius:9px;font-size:12.5px;font-weight:800', it.state === 'bad' ? { background: 'var(--red-btn)', color: '#fff' } : { background: 'var(--ov-warn-solid)', color: '#1f1300' })}>
                  {it.cta}<Icon name="chevron" size={13} stroke={2.6} />
                </div>
              )}
            </>
          );
          return (
            <Link
              key={it.id}
              to={it.to}
              aria-label={`${it.label}: ${it.value}`}
              className={todo ? 'ovx-setup-item ovx-setup-todo' : 'ovx-setup-item'}
              style={sx('position:relative;overflow:hidden;display:flex;flex-direction:column;align-items:flex-start;min-width:0;padding:14px;border-radius:16px;text-decoration:none;color:inherit',
                todo
                  ? { background: 'var(--surface)', border: `1px solid ${t.line}`, boxShadow: '0 6px 18px -12px rgba(15,23,42,.35)' }
                  : { background: 'var(--surface-2)', border: '1px solid transparent' })}
            >{body}</Link>
          );
        })}
      </div>
      {allDone && <button type="button" onClick={() => setOpen(false)} style={sx('margin-top:10px;padding:0;border:0;background:none;font-size:12.5px;font-weight:600;color:var(--ink-3);cursor:pointer')}>Fold away</button>}
    </section>
  );
}
