/**
 * The one on/off switch for the dashboard and setup.
 *
 * It was drawn by hand in eight places, each a few pixels different, all 22px
 * tall: too small to hit on a phone. The track is still 38x22, but the element
 * carries an invisible margin of touch area around it (46x38) that takes no
 * room in the layout.
 *
 *  - `disabled`: shows its state, faded, and does not change. `onBlocked` (if
 *    given) is told about the press, so the page can say why.
 *  - `locked`: on, with a padlock in the knob. Cannot be turned off.
 *  - `nested`: for a switch inside another button (a rule's header row). It is
 *    drawn as a span, since a button may not hold a button, handles Enter and
 *    Space itself, and keeps the press from reaching the row.
 */
const PAD_Y = 8;
const PAD_X = 4;
const HIT = { flex: 'none', display: 'inline-block', verticalAlign: 'middle', padding: `${PAD_Y}px ${PAD_X}px`, margin: `-${PAD_Y}px -${PAD_X}px`, border: 0, background: 'none', lineHeight: 0, WebkitTapHighlightColor: 'transparent' };
const TRACK = { position: 'relative', display: 'block', boxSizing: 'border-box', width: 38, height: 22, borderRadius: 999, borderWidth: 1, borderStyle: 'solid', transition: 'background-color .15s, border-color .15s' };
const KNOB = { position: 'absolute', top: 2, width: 16, height: 16, borderRadius: '50%', transition: 'left .15s', display: 'grid', placeItems: 'center' };

export default function Switch({ on, onChange, label, title, disabled = false, locked = false, busy = false, nested = false, onBlocked, style }) {
  const isOn = Boolean(on) || locked;
  const inert = disabled || locked;
  const press = (e) => {
    if (nested) e.stopPropagation();
    if (inert) { onBlocked?.(); return; }
    if (!busy) onChange?.(!isOn);
  };
  const track = locked
    ? { background: 'var(--mint-tint)', borderColor: 'var(--mint-line)' }
    : isOn && !disabled
      ? { background: 'var(--mint-solid)', borderColor: 'var(--mint-solid)' }
      : { background: 'var(--surface-3)', borderColor: 'var(--line)' };
  const knob = locked
    ? { background: 'var(--mint)' }
    : isOn && !disabled
      ? { background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,.3)' }
      : { background: 'var(--ink-faint)' };
  const inner = (
    <span style={{ ...TRACK, ...track, opacity: disabled ? 0.6 : busy ? 0.5 : 1 }}>
      <span style={{ ...KNOB, ...knob, left: isOn ? 18 : 2 }}>
        {locked && <svg aria-hidden="true" width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="var(--surface)" strokeWidth="3" strokeLinecap="round"><path d="M8 10V7.5a4 4 0 018 0V10" /><path d="M6 10h12v9H6z" /></svg>}
      </span>
    </span>
  );
  const shared = {
    role: 'switch',
    'aria-checked': isOn,
    'aria-label': label,
    'aria-disabled': inert || undefined,
    title,
    onClick: press,
    style: { ...HIT, cursor: inert ? 'not-allowed' : 'pointer', ...style },
  };
  if (nested) {
    return (
      <span {...shared} tabIndex={inert ? undefined : 0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(e); } }}>
        {inner}
      </span>
    );
  }
  return <button type="button" {...shared}>{inner}</button>;
}
