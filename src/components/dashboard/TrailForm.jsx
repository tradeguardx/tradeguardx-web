import { useEffect, useRef } from 'react';
import { sx } from './shell/sx';
import { Amount, SENTENCE } from './RuleSentenceForm';
import { exitTrailSettings } from '../../lib/exitTrail';
import { ladderRows, profitLockSettings, TARGET_ACTIONS, targetActionOf, trailSuggestion } from '../../lib/profitLock';

/**
 * The profit target and trailing forms (28 Dec 2026, owner: "not easy and not
 * looking good for traders").
 *
 * The old form was a row of grey boxes with capital labels; a trader had to
 * work out how "Lock profit", "For every increase in profit by" and "Trail
 * profit by" fit together. Here the settings are read as sentences with the
 * amounts typed inside them, in the order things happen, and a ladder shows
 * the result in the trader's own numbers.
 */

const money = (sym) => (n) => `${sym}${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const has = (v) => v !== '' && v != null && Number.isFinite(Number(v));

function Step({ n, title, children }) {
  return (
    <div style={sx('display:grid;grid-template-columns:22px minmax(0,1fr);gap:11px;margin-bottom:18px')}>
      <span aria-hidden="true" style={sx('width:22px;height:22px;border-radius:50%;display:grid;place-items:center;background:var(--ink);color:var(--surface);font-size:11.5px;font-weight:700;margin-top:1px')}>{n}</span>
      <div style={sx('min-width:0')}>
        <div style={sx('font-size:13.5px;font-weight:700;color:var(--ink);margin-bottom:9px')}>{title}</div>
        {children}
      </div>
    </div>
  );
}

/**
 * The trail in the trader's own numbers. Each row: how high profit went, and
 * the part of it that is safe. The dark part of the bar is the safe part.
 */
export function TrailLadder({ rows, sym, peakHead = 'If profit reaches' }) {
  if (!rows.length) return null;
  const m = money(sym);
  const max = Math.max(...rows.map(([p]) => p));
  return (
    <div data-trail-ladder="1" style={sx('display:grid;gap:9px')}>
      <div style={sx('display:flex;justify-content:space-between;gap:10px;font-size:11.5px;font-weight:600;color:var(--ink-3)')}>
        <span>{peakHead}</span><span style={sx('text-align:right')}>we close if it falls back to</span>
      </div>
      {rows.map(([peak, floor]) => (
        <div key={peak} style={sx('display:grid;grid-template-columns:minmax(58px,auto) minmax(40px,1fr) minmax(58px,auto);align-items:center;gap:10px')}>
          <span style={sx("font:700 13.5px/1 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums;color:var(--ink)")}>{m(peak)}</span>
          <span aria-hidden="true" style={sx('position:relative;display:block;height:10px;border-radius:999px;background:var(--surface-3);overflow:hidden')}>
            <span style={sx('position:absolute;inset:0 auto 0 0;border-radius:999px;background:var(--mint-tint)', { width: `${(peak / max) * 100}%` })} />
            <span style={sx('position:absolute;inset:0 auto 0 0;border-radius:999px;background:var(--mint-solid)', { width: `${(Math.max(floor, 0) / max) * 100}%` })} />
          </span>
          <span style={sx("text-align:right;font:700 13.5px/1 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums;color:var(--mint)")}>{m(floor)}</span>
        </div>
      ))}
    </div>
  );
}

function Card({ children, ...rest }) {
  return <div {...rest} style={sx('padding:13px 14px;border:1px solid var(--line);border-radius:12px;background:var(--surface-2);max-width:620px')}>{children}</div>;
}

const NOTE = 'display:block;margin-top:10px;font-size:12.5px;line-height:1.55;color:var(--ink-3)';
const WARN = 'display:block;font-size:12.5px;line-height:1.5;color:var(--amber);font-weight:600';

/** Daily profit target: the ladder and what happens, or why the amounts do not work. */
export function ProfitLockPreview({ values, sym = '$' }) {
  const check = profitLockSettings(values);
  return (
    <Card data-profit-lock-preview="1">
      {check.error ? <span style={sx(WARN)}>{check.error}</span> : (
        <>
          <TrailLadder rows={ladderRows(check.params)} sym={sym} peakHead="If today’s profit reaches" />
          <span style={sx(NOTE)}>
            If profit falls back to the green amount, we close your trades and lock the account until the daily reset.
            {check.params.step == null ? ' Fill in the second line to make the protected amount rise.' : ' The protected amount never moves down.'}
            {' '}Counts all of today&apos;s trades, open and closed.
          </span>
        </>
      )}
    </Card>
  );
}

/** Combined SL & TP: the same ladder, for the trades open now, with no lock. */
export function ExitTrailPreview({ values, sym = '$' }) {
  const check = exitTrailSettings(values);
  if (!check) return null;
  return (
    <Card data-exit-trail-preview="1">
      {check.error ? <span style={sx(WARN)}>{check.error}</span> : (
        <>
          <TrailLadder rows={ladderRows(check.params, Number(values.exitProfitAmount) || 0)} sym={sym} peakHead="If open profit reaches" />
          <span style={sx(NOTE)}>
            If profit falls back to the green amount, we close your open trades. Your account is not locked. The protected amount never moves down. In a fast move the close can land below it.
          </span>
        </>
      )}
      <span style={sx(NOTE, 'color:var(--ink-2)')}>
        Counts only the trades open now, added up, and starts again once they are all closed. To protect the whole day&apos;s profit, use <strong>Daily Profit Target</strong> and choose Trail.
      </span>
    </Card>
  );
}

/** The two trailing sentences; `k` names the four config keys. */
function TrailSentences({ values, set, sym, k, editing, startText }) {
  const m = money(sym);
  const bold = (v) => <strong style={sx('color:var(--ink)')}>{has(v) ? m(v) : '—'}</strong>;
  const start = k.trigger
    ? (editing ? <Amount value={values[k.trigger]} onChange={set(k.trigger)} pre={sym} label="If profit reaches" /> : bold(values[k.trigger]))
    : bold(values[k.fixedTrigger]);
  const stepping = has(values[k.step]) && Number(values[k.step]) > 0 && has(values[k.raise]) && Number(values[k.raise]) > 0;
  /* Editing: four labelled boxes, two by two, the way trailing is set on
     trading platforms (owner's reference, 28 Dec 2026). Reading stays a
     sentence. Where the start is the day's target it is shown, not typed. */
  if (editing) {
    const cell = (label, node) => (
      <label style={sx('display:grid;gap:5px;font-size:12px;font-weight:600;color:var(--ink-3)')}>
        {label}
        {node}
      </label>
    );
    const fixed = <span style={sx("display:flex;align-items:center;padding:6px 10px;border:1px dashed var(--line-strong);border-radius:9px;background:var(--surface-2);color:var(--ink);font:700 15px/1.2 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums;margin:3px 0")}>{has(values[k.fixedTrigger]) ? m(values[k.fixedTrigger]) : '—'}</span>;
    const box = (key, label) => <Amount value={values[key]} onChange={set(key)} pre={sym} label={label} fill />;
    return (
      <div data-trail-boxes="1" style={sx('display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px;align-items:end;max-width:440px;margin-bottom:12px')}>
        {cell('If profit reaches', k.trigger ? box(k.trigger, 'If profit reaches') : fixed)}
        {cell('Lock profit', box(k.initial, 'Lock profit'))}
        {cell('For every increase in profit by', box(k.step, 'For every increase in profit by'))}
        {cell('Trail profit by', box(k.raise, 'Trail profit by'))}
      </div>
    );
  }
  return (
    <div style={sx('display:grid;gap:9px;margin-bottom:12px')}>
      <div style={sx(SENTENCE)}>
        {startText} {start} we protect{' '}
        {editing ? <Amount value={values[k.initial]} onChange={set(k.initial)} pre={sym} label="Lock profit" /> : bold(values[k.initial])}
      </div>
      {(editing || stepping) && (
        <div style={sx(SENTENCE)}>
          Then for every extra{' '}
          {editing ? <Amount value={values[k.step]} onChange={set(k.step)} pre={sym} label="For every increase in profit by" /> : bold(values[k.step])}
          {' '}of profit we protect{' '}
          {editing ? <Amount value={values[k.raise]} onChange={set(k.raise)} pre={sym} label="Trail profit by" /> : bold(values[k.raise])}
          {' '}more
        </div>
      )}
    </div>
  );
}

/**
 * Trailing switched on with its boxes still empty: put rough numbers in, worked
 * out from the trader's own profit number, so they start from something
 * sensible and the ladder draws at once. Only ever fills when ALL the boxes are
 * empty, so it never types over a number the trader gave.
 */
function useTrailStart(active, base, k, values, setValues, startAtBase) {
  const keys = [k.trigger, k.initial, k.step, k.raise].filter(Boolean);
  const now = keys.map((key) => (has(values[key]) ? String(Number(values[key])) : '')).join('|');
  /* What we last put in. While the boxes still hold exactly that, the trader
     has not touched them, so they follow the profit number as it is typed
     ("5", "50", "500") instead of sticking at the numbers for "5". */
  const filled = useRef(null);
  useEffect(() => {
    if (!active) return;
    const untouched = now.replace(/\|/g, '') === '' || now === filled.current;
    if (!untouched) return;
    const sug = trailSuggestion(base, { fixed: startAtBase });
    if (!sug) return;
    const next = { ...(k.trigger ? { [k.trigger]: String(sug.trigger) } : {}), [k.initial]: String(sug.initial), [k.step]: String(sug.step), [k.raise]: String(sug.raise) };
    const text = keys.map((key) => next[key]).join('|');
    if (text === now) { filled.current = text; return; }
    filled.current = text;
    setValues((v) => ({ ...v, ...next }));
  // keys is rebuilt each render from k, which is a module constant
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, now, base, k, setValues, startAtBase]);
}

const TARGET_KEYS = { fixedTrigger: 'dailyTargetAmount', initial: 'profitLockInitial', step: 'profitLockStep', raise: 'profitLockRaise' };
const EXIT_KEYS = { trigger: 'exitTrailTrigger', initial: 'exitTrailLock', step: 'exitTrailStep', raise: 'exitTrailRaise' };

/** Daily profit target in amount mode: target, what happens at it, and the trail. */
export function ProfitTargetForm({ values, setValues, editing, sym = '$', options = [] }) {
  const set = (key) => (val) => setValues((v) => ({ ...v, [key]: val }));
  const m = money(sym);
  const action = targetActionOf(values);
  useTrailStart(editing && action === 'trail', values.dailyTargetAmount, TARGET_KEYS, values, setValues, true);
  const target = has(values.dailyTargetAmount) && Number(values.dailyTargetAmount) > 0 ? m(values.dailyTargetAmount) : 'the target';
  const trail = (
    <>
      <TrailSentences values={values} set={set} sym={sym} k={TARGET_KEYS} editing={editing} startText="When today’s profit reaches" />
      <ProfitLockPreview values={values} sym={sym} />
    </>
  );

  if (!editing) {
    return (
      <div data-profit-target-form="view" style={sx('margin-bottom:15px')}>
        {/* One plain line, like the other rules. Two grey boxes were far too
            big for two short facts (owner, 28 Dec 2026). */}
        <div style={sx(SENTENCE, { marginBottom: action === 'trail' ? 9 : 0 })}>
          Profit target <strong style={sx('color:var(--ink);font-variant-numeric:tabular-nums')}>{has(values.dailyTargetAmount) ? m(values.dailyTargetAmount) : '—'}</strong>
          <span aria-hidden="true" style={sx('color:var(--ink-faint)')}> · </span>
          When reached: <strong style={sx('color:var(--ink)')}>{TARGET_ACTIONS[action].label}</strong>
        </div>
        {action === 'trail' && trail}
      </div>
    );
  }

  return (
    <div data-profit-target-form="edit" style={sx('margin-bottom:4px')}>
      <Step n={1} title="Your profit target for the day">
        <Amount value={values.dailyTargetAmount} onChange={set('dailyTargetAmount')} pre={sym} label="Daily profit target" wide />
      </Step>
      <Step n={2} title={`When you reach ${target}`}>
        <div role="radiogroup" aria-label="When you reach the target" style={sx('display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:9px;max-width:760px')}>
          {options.map((opt) => {
            const on = action === opt.value;
            return (
              <button key={opt.value} type="button" role="radio" aria-checked={on} onClick={() => set('targetAction')(opt.value)}
                style={sx('display:block;text-align:left;padding:12px 13px;border-radius:11px', { border: on ? '1.5px solid var(--mint-solid)' : '1px solid var(--line)', background: on ? 'var(--mint-tint)' : 'var(--surface)' })}>
                <span style={sx('display:flex;align-items:center;gap:8px')}>
                  <span aria-hidden="true" style={sx('flex:none;width:15px;height:15px;border-radius:50%;display:grid;place-items:center', { border: on ? '4.5px solid var(--mint-solid)' : '1.5px solid var(--line-strong)', background: 'var(--surface)' })} />
                  <span style={sx('font-size:13.5px;font-weight:700;color:var(--ink)')}>{TARGET_ACTIONS[opt.value]?.label ?? opt.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </Step>
      {action === 'trail' && <Step n={3} title="How much profit to protect">{trail}</Step>}
    </div>
  );
}

/** Combined SL & TP: the trailing sentences and ladder, shown while trailing is on. */
export function ExitTrailForm({ values, setValues, editing, sym = '$' }) {
  const set = (key) => (val) => setValues((v) => ({ ...v, [key]: val }));
  /* From the take-profit; with none set, from the stop-loss amount. */
  useTrailStart(editing, has(values.exitProfitAmount) ? values.exitProfitAmount : values.exitLossAmount, EXIT_KEYS, values, setValues, !has(values.exitProfitAmount));
  return (
    <div data-exit-trail-form="1" style={sx('margin-bottom:15px')}>
      <TrailSentences values={values} set={set} sym={sym} k={EXIT_KEYS} editing={editing} startText="When open profit reaches" />
      <ExitTrailPreview values={values} sym={sym} />
    </div>
  );
}
