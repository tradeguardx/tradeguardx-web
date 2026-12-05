import { useEffect, useState } from 'react';
import LockDurationPicker from './LockDurationPicker';
import { durationLong, durationShort } from '../../../lib/lockDuration';
import { sx } from './sx';
import { formatRemaining } from './format';
import { pendingEndsAt } from '../../../lib/keptLock';
import { symbolLabel } from '../../../lib/labels';

/**
 * The manual kill switch with a trade open.
 *
 *  - after_close — "Lock now, keep this trade" (owner, 5 Dec 2026; was "lock
 *    when this trade closes"): the kill switch is on from the press and its
 *    timer runs from the press. The open trade keeps its stop and target;
 *    any new trade is closed. When the timer ends the lock is over, even if
 *    the trade is still open. The wire value stays `after_close`.
 *  - close_now: close everything at market and lock now.
 *
 * Keep it short (owner: "keep it simple, do not over explain"). Both the Live
 * guard panel and the top-bar modal render this, so they cannot disagree.
 */


const CHOICES = [
  {
    key: 'after_close',
    title: (n) => (n > 1 ? 'Lock now, keep these trades' : 'Lock now, keep this trade'),
    tag: null,
    body: (h, list, n) => `Locked for ${durationLong(h)} from now. ${n > 1 ? 'Your open trades stay' : `${list} stays`} open with its stop-loss and target. Any new trade is closed.`,
  },
  {
    key: 'close_now',
    title: () => 'Close everything and lock now',
    tag: null,
    // Every symbol was listed here too: nine option strikes made the choice
    // unreadable (owner, 20 Nov). The count says it; the positions table shows them.
    body: (h, list, n) => n > 1
      ? `We close all ${n} open trades at market and lock for ${durationLong(h)}.`
      : `We close ${list} at market and lock for ${durationLong(h)}.`,
  },
];

function listSymbols(symbols) {
  const s = (symbols ?? []).filter(Boolean).map(symbolLabel);
  if (s.length === 0) return 'your open positions';
  if (s.length === 1) return s[0];
  if (s.length === 2) return `${s[0]} and ${s[1]}`;
  if (s.length === 3) return `${s[0]}, ${s[1]} and ${s[2]}`;
  // Beyond three, name two and count the rest: the full list is in Open positions.
  return `${s[0]}, ${s[1]} and ${s.length - 2} more`;
}

export function OpenTradeLockChoice({ symbols, hours, setHours, busy, onArm, firstRef }) {
  const [choice, setChoice] = useState('after_close');
  const [confirming, setConfirming] = useState(false);
  const list = listSymbols(symbols);
  const n = symbols?.length ?? 0;

  return (
    <div>
      <div style={sx('padding:12px 13px;margin-bottom:13px;border:1px solid var(--amber-line);border-radius:11px;background:var(--amber-tint)')}>
        <div style={sx('font-size:12.5px;font-weight:700;color:var(--amber)')}>{n > 1 ? `You have ${n} trades open` : 'You have a trade open'}</div>
        <p style={sx('margin:4px 0 0;font-size:12.5px;line-height:1.5;color:var(--ink-2)')}>{list} {n === 1 ? 'is' : 'are'} open.</p>
      </div>

      <div style={sx("font:600 9.5px/1 'JetBrains Mono',monospace;letter-spacing:.15em;text-transform:uppercase;color:var(--ink-faint);margin-bottom:11px")}>Lock duration</div>
      <div style={sx('margin-bottom:15px')}>
        <LockDurationPicker hours={hours} setHours={setHours} disabled={confirming} firstRef={firstRef} startsNow={choice === 'close_now'} />
      </div>

      <div role="radiogroup" aria-label="What happens to your open trade" style={sx('display:grid;gap:8px;margin-bottom:13px')}>
        {CHOICES.map((c) => {
          const on = choice === c.key;
          return (
            <button
              key={c.key}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={confirming}
              onClick={() => setChoice(c.key)}
              style={sx('display:flex;gap:11px;align-items:flex-start;width:100%;text-align:left;padding:12px 13px;border-radius:11px', {
                border: `1px solid ${on ? 'var(--ink)' : 'var(--line)'}`,
                background: on ? 'var(--surface)' : 'var(--surface-2)',
              })}
            >
              <span aria-hidden style={sx('flex:none;width:16px;height:16px;margin-top:1px;border-radius:50%;display:grid;place-items:center', { border: `1.5px solid ${on ? 'var(--ink)' : 'var(--line-strong)'}` })}>
                {on && <span style={sx('width:8px;height:8px;border-radius:50%;background:var(--ink)')} />}
              </span>
              <span style={sx('flex:1;min-width:0')}>
                <span style={sx('display:flex;align-items:center;gap:7px;flex-wrap:wrap')}>
                  <span style={sx('font-size:13px;font-weight:700;color:var(--ink)')}>{c.title(n)}</span>
                  {c.tag && <span style={sx("font:600 9px/1 'JetBrains Mono',monospace;letter-spacing:.1em;text-transform:uppercase;padding:3px 6px;border-radius:5px;background:var(--mint-tint);color:var(--mint)")}>{c.tag}</span>}
                </span>
                <span style={sx('display:block;margin-top:4px;font-size:12px;line-height:1.5;color:var(--ink-2)')}>{c.body(hours, list, n)}</span>
              </span>
            </button>
          );
        })}
      </div>

      {!confirming && (
        <button type="button" className="ks-arm" onClick={() => setConfirming(true)} style={sx('width:100%;padding:12px;border:1px solid var(--red-line);border-radius:10px;background:var(--red-tint);color:var(--red);font-size:13px;font-weight:700')}>Arm the lockout</button>
      )}
      {confirming && (
        <div style={sx('padding:13px 14px;border:1px solid var(--red-line);border-radius:11px;background:var(--red-tint)')}>
          <div style={sx('font-size:12.5px;font-weight:700;color:var(--red)')}>Read this before you confirm</div>
          <p style={sx('margin:5px 0 11px;font-size:12.5px;line-height:1.5;color:var(--ink-2)')}>
            {choice === 'close_now'
              ? `${list} will be closed at market now, and you won't be able to trade this account for ${durationLong(hours)}. There is no cancel.`
              : `Locked for ${durationLong(hours)} from now. ${list} stays open; any new trade is closed. There is no cancel.`}
          </p>
          <div style={sx('display:flex;gap:8px;flex-wrap:wrap')}>
            <button type="button" disabled={busy} onClick={() => onArm(choice)} style={sx('flex:1 1 180px;padding:10px;border:1px solid var(--red-solid);border-radius:9px;background:var(--red-solid);color:#fff;font-size:12.5px;font-weight:700')}>
              {busy ? 'Arming…' : choice === 'close_now' ? `Close ${n === 1 ? 'it' : 'all'} and lock ${durationShort(hours)}` : n > 1 ? 'Lock now, keep these trades' : 'Lock now, keep this trade'}
            </button>
            <button type="button" disabled={busy} onClick={() => setConfirming(false)} style={sx('padding:10px 13px;border:1px solid var(--line-strong);border-radius:9px;background:var(--surface);color:var(--ink-2);font-size:12.5px;font-weight:600')}>Back</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** "Lock now, keep this trade" is running: the timer, and what is kept. */
export function PendingLockPanel({ pending }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!pending) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [pending]);
  const end = pendingEndsAt(pending);
  if (!pending || end == null || end <= now) return null;
  const list = listSymbols(pending.symbols);
  const many = (pending.symbols?.length ?? 0) > 1;
  return (
    <div data-tgx-kept-lock="1" style={sx('padding:16px 17px;border:1px solid var(--red-line);border-radius:12px;background:var(--red-tint)')}>
      <div style={sx('display:flex;align-items:center;gap:8px')}>
        <span style={sx('width:7px;height:7px;border-radius:50%;background:var(--red-solid);animation:tgxPulse 2s ease-in-out infinite')} />
        <span style={sx('font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--red);font-weight:700')}>Kill switch on · {durationShort(pending.hours)}</span>
      </div>
      <div data-field="remaining" style={sx("margin-top:10px;font:600 26px/1.1 'Space Grotesk',sans-serif;color:var(--ink);font-variant-numeric:tabular-nums")}>{formatRemaining(end - now)}</div>
      <p style={sx('margin:8px 0 0;font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>
        {list} kept open{many ? '' : ' with its stop-loss and target'}. Any new trade is closed.
      </p>
      <p style={sx('margin:8px 0 0;font-size:11.5px;color:var(--ink-3)')}>Armed by you · no cancel</p>
    </div>
  );
}
