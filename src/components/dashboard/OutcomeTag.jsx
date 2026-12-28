import { sx } from './shell/sx';
import { Icon as OvIcon } from './overview/OverviewParts';
import { OUTCOMES } from '../../lib/ruleOutcome';

const TONE = {
  red: { background: 'var(--red-tint)', color: 'var(--red)' },
  blue: { background: 'color-mix(in srgb,var(--blue) 12%,transparent)', color: 'var(--blue)' },
  amber: { background: 'var(--ov-warn-tint)', color: 'var(--ov-warn)' },
};

/** "Locks account" / "Closes trades · no lock" / "Alert only": the same tag on the Rules page and in setup. */
export default function OutcomeTag({ kind, plain = false }) {
  const o = OUTCOMES[kind];
  if (!o) return null;
  /* `plain`: coloured words with a small icon, no pill. In a list of rules a
     pill beside every name (plus status and trailing pills) read as clutter,
     and on a phone they wrapped onto lines of their own (owner, 28 Dec 2026). */
  if (plain) {
    return (
      <span data-rule-outcome={kind} style={sx('display:inline-flex;align-items:center;gap:4px;font-weight:700;white-space:nowrap', { color: TONE[o.tone].color })}>
        <OvIcon name={o.icon} size={11} stroke={2.6} />{o.label}
      </span>
    );
  }
  return (
    <span data-rule-outcome={kind} style={sx('display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:700;padding:3px 8px 3px 6px;border-radius:999px;white-space:nowrap', TONE[o.tone])}>
      <OvIcon name={o.icon} size={11} stroke={2.6} />{o.label}
    </span>
  );
}
