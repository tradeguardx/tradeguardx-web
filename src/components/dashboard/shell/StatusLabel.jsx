/**
 * The one small status word for the dashboard and setup: a dot and a word, no
 * pill (owner, 28 Dec 2026: "these badges not looking good"). Colour says the
 * same thing everywhere: green is working, amber is waiting on you, red has
 * stopped, grey is off.
 */
const TONES = {
  on: { color: 'var(--mint)', dot: 'var(--mint-solid)' },
  wait: { color: 'var(--amber)', dot: 'var(--amber-solid)' },
  stop: { color: 'var(--red)', dot: 'var(--red-solid)' },
  off: { color: 'var(--ink-3)', dot: 'var(--ink-faint)' },
};

export default function StatusLabel({ tone = 'off', children, style }) {
  const t = TONES[tone] ?? TONES.off;
  return (
    <span data-status={tone} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, lineHeight: 1.2, color: t.color, whiteSpace: 'nowrap', ...style }}>
      <span aria-hidden="true" style={{ flex: 'none', width: 7, height: 7, borderRadius: '50%', background: t.dot }} />
      {children}
    </span>
  );
}
