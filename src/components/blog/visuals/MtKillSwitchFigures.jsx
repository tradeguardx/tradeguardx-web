import Figure from '../Figure';

/*
 * Figures for /blog/best-mt5-kill-switch. The founder's brief shipped these as
 * JPGs; they are rebuilt here as HTML so the labels are real text, they stay
 * sharp on a phone, and they animate in like the rest of the blog. Prop firms
 * are left out on purpose (owner rule, 6 Nov 2026), so there are three options,
 * not the brief's four.
 */

const GOOD = { bg: 'rgba(0,212,170,.08)', border: 'rgba(0,212,170,.28)', text: '#5eead4' };
const MID = { bg: 'rgba(245,158,11,.08)', border: 'rgba(245,158,11,.28)', text: '#fbbf24' };
const BAD = { bg: 'rgba(244,63,94,.08)', border: 'rgba(244,63,94,.28)', text: '#fb7185' };

const OPTIONS = [
  { key: 'cloud', name: 'Cloud guard', sub: 'TradeGuardX', tone: GOOD },
  { key: 'ea', name: 'Risk EA', sub: 'MQL5 Market', tone: MID },
  { key: 'lock', name: 'Phone app lock', sub: 'Screen Time', tone: MID },
];

/* ---------- 1. Picks ---------- */

const PICKS = [
  {
    label: 'Best for most traders',
    name: 'Cloud kill switch (TradeGuardX)',
    body: 'Catches phone, web and PC trades, even with the laptop shut. Hard to undo mid-tilt.',
    tone: GOOD,
    icon: '🏆',
  },
  {
    label: 'Best one-time cost',
    name: 'Risk-manager EA (MQL5 Market)',
    body: 'Usually a single purchase, with extras like break-even and trailing stops. Needs your PC or a VPS on.',
    tone: MID,
    icon: '💳',
  },
  {
    label: 'Best if you won’t share a password',
    name: 'iPhone Screen Time app lock',
    body: 'Read-only access. Locks the MT5 app, but not your laptop or the web.',
    tone: MID,
    icon: '🔐',
  },
];

export function PicksFigure() {
  return (
    <Figure label="Best MT5 kill switch 2027 picks" caption="Picks by type of tool. Individual products vary; check the one you choose.">
      <p className="bv-eyebrow">Best MT5 kill switch 2027</p>
      <p className="mb-4 font-display text-[20px] font-bold text-white sm:text-[22px]">Our picks, by the way you trade</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {PICKS.map((p, i) => (
          <div
            key={p.name}
            className="bv-row rounded-xl border p-4"
            style={{ '--delay': `${0.12 * i}s`, borderColor: p.tone.border, background: p.tone.bg }}
          >
            <p className="text-[11px] font-bold uppercase tracking-[0.12em]" style={{ color: p.tone.text }}>
              <span aria-hidden>{p.icon} </span>
              {p.label}
            </p>
            <p className="mt-2 font-display text-[17px] font-bold leading-snug text-white">{p.name}</p>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-400">{p.body}</p>
          </div>
        ))}
      </div>
    </Figure>
  );
}

/* ---------- 2. Comparison ---------- */

const ROWS = [
  ['Where it runs', [['A server, 24/7', GOOD], ['Your PC or a VPS', MID], ['Your iPhone', MID]]],
  ['Catches trades from your phone', [['✓ Yes', GOOD], ['~ Only if the PC is on', MID], ['~ Blocks the iPhone app only', MID]]],
  ['Works with the laptop shut', [['✓ Yes', GOOD], ['✗ Needs PC or VPS', BAD], ['✓ Yes', GOOD]]],
  ['Closes open trades', [['✓ Yes', GOOD], ['✓ Yes, while running', GOOD], ['✗ Read-only, can’t', BAD]]],
  ['Can you switch it off mid-tilt?', [['Hard: rules lock, no cancel', GOOD], ['Easy: one click', BAD], ['Some friction', MID]]],
  ['What it needs from you', [['Trading password (on a secure page)', MID], ['Nothing extra', GOOD], ['Read-only access', GOOD]]],
];

export function ComparisonFigure() {
  return (
    <Figure label="MT5 kill switch options compared" caption="How each type of tool is built to work. Individual products vary; check the specific tool you pick.">
      <p className="bv-eyebrow">MT5 kill switch options</p>
      <p className="mb-4 font-display text-[20px] font-bold text-white sm:text-[22px]">Three ways to enforce a daily limit on MT5</p>
      {/* Phone: one card per option, so nothing hides behind a sideways scroll.
          The table below is the same data for wider screens. */}
      <div className="space-y-3 sm:hidden">
        {OPTIONS.map((o, c) => (
          <div key={o.key} className="bv-row rounded-xl border p-3.5" style={{ '--delay': `${0.12 * c}s`, borderColor: o.tone.border }}>
            <p className="font-display text-[16px] font-bold text-white">
              {o.name} <span className="text-[12px] font-medium text-slate-500">({o.sub})</span>
            </p>
            <dl className="mt-2 space-y-1.5">
              {ROWS.map(([label, cells]) => (
                <div key={label} className="flex items-start justify-between gap-3 text-[13px]">
                  <dt className="text-slate-400">{label}</dt>
                  <dd className="text-right font-semibold" style={{ color: cells[c][1].text }}>
                    {cells[c][0]}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
      <div className="-mx-1 hidden overflow-x-auto px-1 pb-1 sm:block">
        <table className="w-full min-w-[560px] border-separate text-left" style={{ borderSpacing: '6px' }}>
          <caption className="sr-only">Cloud guard, risk EA and phone app lock compared</caption>
          <thead>
            <tr>
              <th scope="col" className="w-[26%]" />
              {OPTIONS.map((o) => (
                <th key={o.key} scope="col" className="pb-1 text-center align-bottom">
                  <span className="block font-display text-[14px] font-bold text-white">{o.name}</span>
                  <span className="block text-[11.5px] font-medium text-slate-500">({o.sub})</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([label, cells], r) => (
              <tr key={label} className="bv-row" style={{ '--delay': `${0.08 * r}s` }}>
                <th scope="row" className="pr-2 text-[13px] font-semibold leading-snug text-slate-300">
                  {label}
                </th>
                {cells.map(([text, tone], c) => (
                  <td
                    key={c}
                    className="rounded-lg border px-2.5 py-2 text-center text-[12.5px] font-semibold leading-snug"
                    style={{ borderColor: tone.border, background: tone.bg, color: tone.text }}
                  >
                    {text}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Figure>
  );
}

/* ---------- 3. Where each one runs ---------- */

const NODES = [
  { name: 'Cloud guard', icon: '☁️', body: 'A cloud MT5 terminal logged in to your account. Sees every fill from any device.', tone: GOOD, x: 22, y: 17 },
  { name: 'Risk EA', icon: '🖥️', body: 'Runs on a chart in your own MT5. Works only while that PC or VPS is on.', tone: MID, x: 78, y: 17 },
  { name: 'Phone app lock', icon: '📱', body: 'Watches read-only, then blocks the MT5 app on that phone.', tone: MID, x: 50, y: 84 },
];

export function WhereItRunsFigure() {
  return (
    <Figure label="Where each MT5 kill switch option runs" replayable>
      <p className="bv-eyebrow">Where each one runs</p>
      <p className="mb-4 font-display text-[20px] font-bold text-white sm:text-[22px]">The closer to your account, the harder to bypass</p>

      {/* Phone: a simple stack. Wider screens: the hub diagram. */}
      <div className="space-y-3 sm:hidden">
        <div className="rounded-xl border border-white/20 bg-white/[.03] p-4">
          <p className="font-display text-[16px] font-bold text-white">Your broker’s MT5 server</p>
          <p className="text-[13px] text-slate-400">Where your trades actually live</p>
        </div>
        {NODES.map((n, i) => (
          <div key={n.name} className="bv-row rounded-xl border p-4" style={{ '--delay': `${0.15 * i}s`, borderColor: n.tone.border }}>
            <p className="font-display text-[15px] font-bold text-white">
              <span aria-hidden>{n.icon} </span>
              {n.name}
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-slate-400">{n.body}</p>
          </div>
        ))}
      </div>

      {/* Positioning lives on the outer box: the entrance animation sets
          transform on the inner one, which would undo a translate. */}
      <div className="relative hidden h-[420px] sm:block">
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {NODES.map((n, i) => (
            <line
              key={n.name}
              x1="50"
              y1="50"
              x2={n.x}
              y2={n.y}
              stroke={n.tone.text}
              strokeOpacity=".5"
              strokeWidth="1.5"
              strokeDasharray="5 5"
              vectorEffect="non-scaling-stroke"
              className="bv-fade"
              style={{ '--delay': `${0.2 + 0.15 * i}s` }}
            />
          ))}
        </svg>
        <div className="absolute left-1/2 top-1/2 w-[32%] -translate-x-1/2 -translate-y-1/2">
          <div className="rounded-xl border border-white/25 bg-[#0b0f17] p-4 text-center">
            <p className="font-display text-[16px] font-bold leading-snug text-white">Your broker’s MT5 server</p>
            <p className="mt-1 text-[12.5px] text-slate-400">Where your trades actually live</p>
          </div>
        </div>
        {NODES.map((n, i) => (
          <div key={n.name} className="absolute w-[40%] -translate-x-1/2 -translate-y-1/2" style={{ left: `${n.x}%`, top: `${n.y}%` }}>
            <div className="bv-row rounded-xl border bg-[#0b0f17] p-3.5" style={{ '--delay': `${0.15 * i}s`, borderColor: n.tone.border }}>
              <p className="font-display text-[15px] font-bold text-white">
                <span aria-hidden>{n.icon} </span>
                {n.name}
              </p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-slate-400">{n.body}</p>
            </div>
          </div>
        ))}
      </div>
    </Figure>
  );
}

/* ---------- 4. Seven checks ---------- */

const CHECKS = [
  'Does it see trades from every device: phone app, web terminal and PC?',
  'Does it keep running with your laptop shut?',
  'Does it close positions and cancel pending orders, not just alert you?',
  'Does it lock new trades until a reset time you chose?',
  'How hard is it to switch off on a bad day? Harder is better.',
  'What does it need from your account, and who sees your password?',
  'Does it show you what it did, trade by trade?',
];

export function SevenChecksFigure() {
  return (
    <Figure label="Seven checks before picking an MT5 kill switch">
      <p className="bv-eyebrow">Before you pick</p>
      <p className="mb-4 font-display text-[20px] font-bold text-white sm:text-[22px]">7 checks for any MT5 kill switch</p>
      <ol className="space-y-2">
        {CHECKS.map((c, i) => (
          <li
            key={c}
            className="bv-row flex items-center gap-3 rounded-xl border border-white/[.08] bg-white/[.02] px-3 py-2.5"
            style={{ '--delay': `${0.07 * i}s` }}
          >
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display text-[14px] font-bold"
              style={{ background: GOOD.bg, color: GOOD.text }}
            >
              {i + 1}
            </span>
            <span className="text-[14px] font-medium leading-snug text-slate-200">{c}</span>
          </li>
        ))}
      </ol>
    </Figure>
  );
}

/* ---------- 5. Which one fits ---------- */

const FITS = [
  ['You revenge-trade on your phone after a loss', 'A cloud guard (TradeGuardX)', GOOD],
  ['iPhone only, and you won’t share your trading password', 'A Screen Time app lock (read-only)', MID],
  ['You trade at a desk, your PC or VPS is always on, and you want a one-time cost', 'A risk EA', MID],
  ['You’ve never broken your own loss rule', 'Probably none of these', { bg: 'rgba(255,255,255,.03)', border: 'rgba(255,255,255,.15)', text: '#94a3b8' }],
];

export function WhichOneFigure() {
  return (
    <Figure label="Which MT5 kill switch fits you">
      <p className="bv-eyebrow">Which one fits</p>
      <p className="mb-4 font-display text-[20px] font-bold text-white sm:text-[22px]">Pick by the way you actually lose money</p>
      <div className="space-y-2.5">
        {FITS.map(([who, pick, tone], i) => (
          <div key={who} className="bv-row grid items-center gap-2 sm:grid-cols-[1fr_auto_1fr] sm:gap-3" style={{ '--delay': `${0.1 * i}s` }}>
            <div className="rounded-xl border border-white/[.08] bg-white/[.02] px-4 py-3 text-[14px] font-medium text-slate-200">{who}</div>
            <span className="hidden text-slate-500 sm:block" aria-hidden>
              →
            </span>
            <div className="rounded-xl border px-4 py-3 text-[14px] font-semibold" style={{ borderColor: tone.border, background: tone.bg, color: tone.text }}>
              <span className="text-slate-500 sm:hidden" aria-hidden>
                →{' '}
              </span>
              {pick}
            </div>
          </div>
        ))}
      </div>
    </Figure>
  );
}
