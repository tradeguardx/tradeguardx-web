import { Fragment } from 'react';
import { sx } from './shell/sx';
import { DAYS, daysOf, daysText } from '../../lib/tradingHours';

/**
 * A rule's settings as sentences (lib/ruleSentences.js). Reading: the values
 * are bold inside the sentence. Editing: the same sentence, with the values
 * as boxes to type in, so nothing moves when you press Edit.
 */

/** A value typed inside a sentence. `pre`/`post` sit inside the box. */
export function Amount({ value, onChange, pre, post, label, wide = false, fill = false }) {
  return (
    <span style={sx(`display:${fill ? 'flex' : 'inline-flex'};align-items:center;gap:4px;padding:0 10px;border:1px solid var(--line-strong);border-radius:9px;background:var(--surface);${INBOX}`)}>
      {pre && <span style={sx('font-size:13px;color:var(--ink-3)')}>{pre}</span>}
      <input type="number" inputMode="decimal" value={value ?? ''} onChange={(e) => onChange(e.target.value)} aria-label={label}
        style={sx("border:0;outline:0;background:transparent;padding:6px 0;color:var(--ink);font:700 15px/1.2 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums", fill ? { flex: 1, minWidth: 0, width: '100%' } : { width: wide ? 120 : pre ? 66 : 38 })} />
      {post && <span style={sx('font-size:13px;color:var(--ink-3)')}>{post}</span>}
    </span>
  );
}

/* A sentence is ordinary running text with the boxes inside it. It used to be
   a wrapping flex row: on a phone the words after a box dropped to a block of
   their own and the sentence fell apart (owner, 28 Dec 2026). Put a space
   between the pieces: {' '}. */
export const SENTENCE = 'display:block;font-size:13.5px;line-height:1.7;color:var(--ink-2)';
/* A box or group of buttons sitting inside the running text. */
const INBOX = 'vertical-align:middle;margin:3px 0';
const BOLD = "color:var(--ink);font-weight:700;font-variant-numeric:tabular-nums";

function shown(field, value, sym, token) {
  const bare = token.bare;
  if (field.type === 'select') return token.labels?.[value] ?? (field.options || []).find((o) => o.value === value)?.label ?? '—';
  if (field.type === 'toggle') return value ? 'On' : 'Off';
  if (field.type === 'days') return daysText(value);
  if (field.type === 'time') return value ? String(value) : 'any time';
  if (value === '' || value == null) return null;
  const pre = field.prefix === '$' ? sym : field.prefix;
  const n = Number(value);
  const num = Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: 2 }) : String(value);
  return `${pre ?? ''}${num}${!bare && field.suffix ? (field.suffix === '%' ? '%' : ` ${field.suffix}`) : ''}`;
}

function Part({ token, field, values, setValues, editing, sym }) {
  const value = values[field.key];
  const set = (val) => setValues((v) => ({ ...v, [field.key]: val }));
  if (!editing) {
    const text = shown(field, value, sym, token);
    return text == null ? <span style={sx('color:var(--ink-faint);font-weight:600')}>not set</span> : <strong style={sx(BOLD)}>{text}</strong>;
  }
  if (field.type === 'select') {
    /* The same look as the profit target's choices: a dot and a name, green
       when chosen. Solid black buttons read as actions, not as a choice. */
    return (
      <span role="radiogroup" aria-label={field.label} style={sx(`display:inline-flex;gap:7px;flex-wrap:wrap;${INBOX}`)}>
        {(field.options || []).map((opt) => {
          const on = value === opt.value;
          return (
            <button key={opt.value} type="button" role="radio" aria-checked={on} onClick={() => set(opt.value)}
              style={sx('display:inline-flex;align-items:center;gap:7px;padding:8px 12px 8px 10px;border-radius:9px;font-size:13px;font-weight:700;color:var(--ink)', { border: on ? '1.5px solid var(--mint-solid)' : '1px solid var(--line-strong)', background: on ? 'var(--mint-tint)' : 'var(--surface)' })}>
              <span aria-hidden="true" style={sx('flex:none;width:14px;height:14px;border-radius:50%;background:var(--surface)', { border: on ? '4px solid var(--mint-solid)' : '1.5px solid var(--line-strong)' })} />
              {token.labels?.[opt.value] ?? opt.label}
            </button>
          );
        })}
      </span>
    );
  }
  if (field.type === 'time') {
    return (
      <span style={sx(`display:inline-flex;align-items:center;padding:0 10px;border:1px solid var(--line-strong);border-radius:9px;background:var(--surface);${INBOX}`)}>
        <input type="time" value={value ?? ''} onChange={(e) => set(e.target.value)} aria-label={field.label}
          style={sx("border:0;outline:0;background:transparent;padding:8px 0;color:var(--ink);font:700 15px/1.2 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums")} />
      </span>
    );
  }
  if (field.type === 'days') {
    /* Seven chips, tick the days you trade. Green is a day you trade. */
    const on = new Set(daysOf(value));
    const flip = (k) => set(DAYS.map((d) => d.key).filter((d) => (d === k ? !on.has(d) : on.has(d))));
    return (
      <span role="group" aria-label={field.label} style={sx(`display:inline-flex;gap:6px;flex-wrap:wrap;${INBOX}`)}>
        {DAYS.map((d) => {
          const ticked = on.has(d.key);
          return (
            <button key={d.key} type="button" aria-pressed={ticked} onClick={() => flip(d.key)}
              style={sx('min-width:42px;padding:8px 0;border-radius:9px;font-size:13px;font-weight:700;text-align:center', { border: ticked ? '1.5px solid var(--mint-solid)' : '1px solid var(--line-strong)', background: ticked ? 'var(--mint-tint)' : 'var(--surface)', color: ticked ? 'var(--ink)' : 'var(--ink-faint)', textDecoration: ticked ? 'none' : 'line-through' })}>
              {d.label}
            </button>
          );
        })}
      </span>
    );
  }
  if (field.type === 'toggle') {
    return (
      <button type="button" role="switch" aria-checked={Boolean(value)} aria-label={field.label} onClick={() => set(!value)} style={sx('position:relative;display:inline-block;vertical-align:middle;width:38px;height:22px;border-radius:999px;padding:0', { background: value ? 'var(--mint-solid)' : 'var(--surface-3)', border: `1px solid ${value ? 'var(--mint-solid)' : 'var(--line)'}` })}>
        <span style={sx('position:absolute;top:2px;width:16px;height:16px;border-radius:50%', { left: value ? '18px' : '2px', background: value ? '#fff' : 'var(--ink-faint)' })} />
      </button>
    );
  }
  return <Amount value={value} onChange={set} label={field.label} pre={field.prefix === '$' ? sym : field.prefix} post={token.bare ? null : field.suffix} fill={token.fill} />;
}

export default function RuleSentenceForm({ spec, fields, values, setValues, editing, sym = '$' }) {
  const byKey = Object.fromEntries(fields.map((x) => [x.key, x]));
  const lines = spec.lines
    .map((line) => line.filter((t) => typeof t === 'string' || byKey[t.f]))
    .filter((line) => line.some((t) => typeof t !== 'string'));
  const boxes = editing && spec.boxes ? spec.boxes.filter(([, t]) => byKey[t.f]) : null;
  if (boxes?.length) {
    return (
      <div data-rule-sentences="boxes" style={sx('margin-bottom:15px')}>
        <div style={sx('display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px 14px;align-items:end;max-width:760px')}>
          {boxes.map(([label, t]) => (
            <label key={t.f} style={sx('display:grid;gap:5px;font-size:12px;font-weight:600;color:var(--ink-3)')}>
              {label}
              <Part token={{ ...t, fill: true }} field={byKey[t.f]} values={values} setValues={setValues} editing sym={sym} />
            </label>
          ))}
        </div>
        {spec.note && <div style={sx('margin-top:10px;font-size:12.5px;line-height:1.5;color:var(--ink-3)')}>{spec.note}</div>}
      </div>
    );
  }
  return (
    <div data-rule-sentences="1" style={sx('margin-bottom:15px;max-width:82ch')}>
      <div style={sx(spec.row ? 'display:flex;flex-wrap:wrap;align-items:center;column-gap:26px' : 'display:grid', spec.row ? { rowGap: editing ? 8 : 4 } : { gap: editing ? 11 : 7 })}>
        {lines.map((line, i) => (
          <div key={i} style={sx(SENTENCE, spec.row ? { whiteSpace: 'nowrap' } : null)}>
            {line.map((t, j) => (
              <Fragment key={j}>
                {j > 0 && ' '}
                {typeof t === 'string'
                  ? t
                  : <Part token={t} field={byKey[t.f]} values={values} setValues={setValues} editing={editing} sym={sym} />}
              </Fragment>
            ))}
          </div>
        ))}
      </div>
      {spec.note && <div style={sx('margin-top:10px;font-size:12.5px;line-height:1.5;color:var(--ink-3)')}>{spec.note}</div>}
    </div>
  );
}
