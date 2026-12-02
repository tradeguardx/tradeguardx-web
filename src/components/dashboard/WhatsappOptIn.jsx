import { useEffect, useRef, useState } from 'react';
import { messageFromLink, numberFromLink, useWhatsapp } from '../../hooks/useWhatsapp';
import { sx } from './shell/sx';

/**
 * WhatsApp opt-in — shared by the first-time phone prompt and the Alerts page.
 *
 * Consent is the user messaging us first. They pick what they want (risk
 * alerts, offers — both OFF by default), press "Confirm on WhatsApp", WhatsApp
 * opens with "Confirm TGX-XXXXXX" ready to send, and our webhook turns
 * WhatsApp on for the number that sent it. Meanwhile we poll GET /me.
 *
 * HIDDEN UNLESS WE KNOW IT WORKS. The service goes live before our WhatsApp
 * number exists; then GET /me says `configured: false` (or 503). Nothing is
 * shown while loading, on any error, or when not configured — never a
 * WhatsApp option that cannot finish.
 */

/* ───────────────────────── small pieces ───────────────────────── */

function CheckRow({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      style={sx('display:flex;width:100%;align-items:flex-start;gap:11px;padding:11px 12px;border-radius:11px;border:1px solid;text-align:left;transition:background-color .15s,border-color .15s', {
        borderColor: checked ? 'var(--mint-line)' : 'var(--line)',
        backgroundColor: checked ? 'var(--mint-tint)' : 'transparent',
      })}
    >
      <span
        aria-hidden
        style={sx('flex:none;margin-top:1px;width:18px;height:18px;border-radius:6px;border:1px solid;display:grid;place-items:center', {
          borderColor: checked ? 'var(--mint-solid)' : 'var(--line-input, var(--line-strong))',
          backgroundColor: checked ? 'var(--mint-solid)' : 'transparent',
        })}
      >
        {checked && (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="var(--on-mint)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l4 4L19 7" /></svg>
        )}
      </span>
      <span style={sx('font-size:13px;line-height:1.45;color:var(--ink-2)')}>{label}</span>
    </button>
  );
}

function Switch({ on, onClick, label, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      style={sx('flex:none;position:relative;width:38px;height:22px;border-radius:999px', on
        ? 'border:0;background:var(--mint-solid)'
        : 'background:var(--surface-3);border:1px solid var(--line)', disabled ? 'opacity:.6' : '')}
    >
      <span style={sx('position:absolute;width:16px;height:16px;border-radius:50%', on
        ? 'top:3px;left:19px;background:#fff'
        : 'top:2px;left:2px;background:var(--ink-faint)')} />
    </button>
  );
}

export const WA_ALERTS_LABEL = 'Send my risk alerts to me on WhatsApp — from TradeGuardX';
export const WA_MARKETING_LABEL = 'Send me TradeGuardX offers and news on WhatsApp';
const SMALL_PRINT = 'You’ll confirm by sending us one WhatsApp message. Reply STOP anytime to turn it off.';

/** The two tick-boxes (controlled). Both start unticked — the caller's state decides. */
export function WhatsappChoices({ value, onChange }) {
  return (
    <div style={sx('display:grid;gap:8px')}>
      <CheckRow checked={Boolean(value.alerts)} onChange={(v) => onChange({ ...value, alerts: v })} label={WA_ALERTS_LABEL} />
      <CheckRow checked={Boolean(value.marketing)} onChange={(v) => onChange({ ...value, marketing: v })} label={WA_MARKETING_LABEL} />
      <p style={sx('margin:2px 2px 0;font-size:11.5px;line-height:1.5;color:var(--ink-3)')}>{SMALL_PRINT}</p>
    </div>
  );
}

/** "Waiting for your WhatsApp message…" with the code to copy and a manual fallback. */
export function WhatsappWaiting({ pending }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!pending) return null;
  const number = numberFromLink(pending.link);
  const message = messageFromLink(pending.link, pending.code);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard blocked: the code is on screen to type */ }
  };
  return (
    <div role="status" style={sx('padding:13px 14px;border:1px solid var(--line);border-radius:12px;background:var(--surface-2)')}>
      <div style={sx('display:flex;align-items:center;gap:9px')}>
        <span aria-hidden className="animate-pulse" style={sx('flex:none;width:8px;height:8px;border-radius:50%;background:var(--amber)')} />
        <span style={sx('font-size:13px;font-weight:600;color:var(--ink)')}>Waiting for your WhatsApp message…</span>
      </div>
      <div style={sx('margin-top:10px;display:flex;align-items:center;gap:8px;flex-wrap:wrap')}>
        <span style={sx('font-size:12px;color:var(--ink-3)')}>Your code</span>
        <code style={sx("padding:5px 9px;border-radius:8px;border:1px solid var(--line);background:var(--surface);font:600 13px/1 'JetBrains Mono',monospace;letter-spacing:.06em;color:var(--ink)")}>{pending.code}</code>
        <button type="button" onClick={copy} style={sx('padding:5px 10px;border:1px solid var(--line-strong, var(--line));border-radius:8px;background:transparent;color:var(--ink-2);font-size:12px;font-weight:600')}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <p style={sx('margin:10px 0 0;font-size:12px;line-height:1.55;color:var(--ink-3);overflow-wrap:anywhere')}>
        Didn’t open? Send <strong style={sx('color:var(--ink-2)')}>{message}</strong>{number ? <> to <strong style={sx('color:var(--ink-2)')}>{number}</strong></> : null} on WhatsApp.
      </p>
      <a
        href={pending.link}
        target="_blank"
        rel="noopener noreferrer"
        style={sx('display:inline-block;margin-top:10px;font-size:12.5px;font-weight:600;color:var(--mint);text-decoration:underline;text-underline-offset:3px')}
      >
        Open WhatsApp
      </a>
    </div>
  );
}

function SuccessLine({ alerts }) {
  return (
    <div role="status" style={sx('display:flex;align-items:center;gap:10px;padding:12px 14px;border:1px solid var(--mint-line);border-radius:12px;background:var(--mint-tint)')}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--mint)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7" /></svg>
      <span style={sx('font-size:13px;font-weight:600;color:var(--ink)')}>{alerts === false ? 'WhatsApp is on' : 'WhatsApp alerts are on'}</span>
    </div>
  );
}

const PRIMARY_BTN = 'padding:11px 16px;border:0;border-radius:11px;background:var(--mint-solid);color:var(--on-mint);font-size:13px;font-weight:700';
const GHOST_BTN = 'padding:9px 13px;border:1px solid var(--line-strong, var(--line));border-radius:9px;background:transparent;color:var(--ink-2);font-size:12.5px;font-weight:600';
const DANGER_BTN = 'padding:9px 13px;border:1px solid var(--red-line);border-radius:9px;background:transparent;color:var(--red);font-size:12.5px;font-weight:600';

/* ───────────────────────── phone-prompt step ───────────────────────── */

/**
 * The confirm step inside the phone prompt, shown after the number is saved
 * when at least one WhatsApp box was ticked. `wa` is a useWhatsapp() result.
 */
export function WhatsappConfirmStep({ wa, choices, onDone }) {
  const done = wa.phase === 'done';
  return (
    <div style={sx('display:grid;gap:12px')}>
      {done ? (
        <SuccessLine alerts={choices.alerts} />
      ) : wa.phase === 'waiting' ? (
        <WhatsappWaiting pending={wa.pending} />
      ) : (
        <>
          {wa.phase === 'expired' && (
            <p role="alert" style={sx('margin:0;font-size:12.5px;color:var(--amber)')}>That code ran out. Press the button to get a new one.</p>
          )}
          <button type="button" disabled={wa.phase === 'starting'} onClick={() => wa.connect(choices)} style={sx(PRIMARY_BTN, 'width:100%')}>
            {wa.phase === 'starting' ? 'Opening WhatsApp…' : 'Confirm on WhatsApp'}
          </button>
        </>
      )}
      {wa.error && <p role="alert" style={sx('margin:0;font-size:12.5px;color:var(--red)')}>{wa.error}</p>}
      <button type="button" onClick={onDone} style={sx(done ? PRIMARY_BTN : GHOST_BTN, 'width:100%')}>
        {done ? 'Done' : 'Skip for now'}
      </button>
    </div>
  );
}

/* ───────────────────────── Alerts page card ───────────────────────── */

const CHIP = "font:600 9.5px/1 'JetBrains Mono',monospace;letter-spacing:.12em;text-transform:uppercase;padding:4px 8px;border-radius:999px";
const CHIPS = {
  off: [CHIP + ';background:var(--surface-3);color:var(--ink-3)', 'Off'],
  pending: [CHIP + ';background:var(--amber-tint);color:var(--amber)', 'Waiting for your message'],
  active: [CHIP + ';background:var(--mint-tint);color:var(--mint)', 'On'],
  stopped: [CHIP + ';background:var(--amber-tint);color:var(--amber)', 'Stopped'],
};

function WhatsappIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3.5 20.5l1.3-4.1A8.5 8.5 0 1112 20.5a8.4 8.4 0 01-4.3-1.2z" />
      <path d="M9 8.8c0 3 2.3 5.6 5.4 6.1l1.1-1.3-1.9-.9-.8.8c-1-.4-2-1.4-2.4-2.4l.8-.8-.9-1.9z" />
    </svg>
  );
}

function SwitchRow({ label, note, on, onClick, disabled }) {
  return (
    <div style={sx('display:flex;align-items:center;gap:12px;padding:10px 0;border-top:1px solid var(--line)')}>
      <div style={sx('flex:1;min-width:0')}>
        <div style={sx('font-size:13px;font-weight:600;color:var(--ink)')}>{label}</div>
        <div style={sx('margin-top:2px;font-size:12px;line-height:1.45;color:var(--ink-3)')}>{note}</div>
      </div>
      <Switch on={on} label={label} onClick={onClick} disabled={disabled} />
    </div>
  );
}

/**
 * The WhatsApp row on the Alerts page. Renders nothing until GET /me says
 * WhatsApp is set up (and nothing at all if it isn't).
 */
export function WhatsappCard({ accessToken }) {
  const wa = useWhatsapp({ accessToken });
  const [choices, setChoices] = useState({ alerts: false, marketing: false });
  const [note, setNote] = useState(null); // { ok, text } after a test send

  if (!wa.available) return null;
  const me = wa.me;
  let status = me.status ?? 'off';
  if (wa.phase === 'done') status = 'active';
  else if (wa.phase === 'waiting' || wa.phase === 'starting') status = 'pending';
  else if (status === 'pending') status = 'off'; // code ran out or was never followed up
  const [chipStyle, chipText] = CHIPS[status] ?? CHIPS.off;
  const active = status === 'active';

  const runTest = async () => { setNote(null); setNote(await wa.test()); };

  return (
    <div style={sx('padding:18px 21px;border-bottom:1px solid var(--line)')}>
      <div style={sx('display:flex;align-items:flex-start;gap:14px')}>
        <span style={sx('flex:none;width:34px;height:34px;border-radius:10px;background:var(--surface-2);border:1px solid var(--line);display:grid;place-items:center;color:var(--mint)')}>
          <WhatsappIcon />
        </span>
        <div style={sx('flex:1;min-width:0')}>
          <div style={sx('display:flex;align-items:center;gap:9px;flex-wrap:wrap')}>
            <span style={sx('font-size:14px;font-weight:600')}>WhatsApp</span>
            <span style={sx(chipStyle)}>{chipText}</span>
          </div>
          <p style={sx('margin:5px 0 0;font-size:12.5px;line-height:1.55;color:var(--ink-2);max-width:62ch')}>
            {active
              ? <>Messages go to {me.phone ? <strong>{me.phone}</strong> : 'your WhatsApp number'}. Only serious risk alerts — a limit hit, a lockout, a key problem.</>
              : status === 'stopped'
                ? 'You replied STOP, so we stopped all WhatsApp messages. Send START to us on WhatsApp, or confirm again below.'
                : 'Serious risk alerts on WhatsApp — a limit hit, a lockout, a key problem. You turn it on by sending us one message.'}
          </p>
        </div>
      </div>

      {/* Indented under the title on wider screens; full width on a phone. */}
      <div className="mt-3 sm:ml-12">
        {active ? (
          <>
            <SwitchRow
              label="Risk alerts"
              note="When a rule breaks or your account is locked."
              on={Boolean(me.alerts)}
              disabled={wa.busy}
              onClick={() => wa.update({ alerts: !me.alerts })}
            />
            <SwitchRow
              label="Offers and news"
              note="Now and then. Turn off anytime."
              on={Boolean(me.marketing)}
              disabled={wa.busy}
              onClick={() => wa.update({ marketing: !me.marketing })}
            />
            <div style={sx('display:flex;gap:8px;flex-wrap:wrap;padding-top:12px;border-top:1px solid var(--line)')}>
              <button type="button" disabled={wa.busy} onClick={runTest} style={sx(GHOST_BTN)}>Send test message</button>
              <button type="button" disabled={wa.busy} onClick={wa.disconnect} style={sx(DANGER_BTN)}>Disconnect</button>
            </div>
            {note && (
              <p role={note.ok ? 'status' : 'alert'} style={sx('margin:8px 0 0;font-size:12px', { color: note.ok ? 'var(--mint)' : 'var(--amber)' })}>{note.text}</p>
            )}
            {wa.phase === 'done' && <div style={sx('margin-top:10px')}><SuccessLine alerts={me.alerts} /></div>}
          </>
        ) : status === 'pending' ? (
          <div style={sx('display:grid;gap:10px')}>
            {wa.phase === 'starting'
              ? <p style={sx('margin:0;font-size:12.5px;color:var(--ink-3)')}>Opening WhatsApp…</p>
              : <WhatsappWaiting pending={wa.pending} />}
            <div><button type="button" disabled={wa.busy} onClick={wa.disconnect} style={sx(GHOST_BTN)}>Cancel</button></div>
          </div>
        ) : (
          <div style={sx('display:grid;gap:10px')}>
            {wa.phase === 'expired' && (
              <p role="alert" style={sx('margin:0;font-size:12.5px;color:var(--amber)')}>That code ran out. Confirm again to get a new one.</p>
            )}
            <WhatsappChoices value={choices} onChange={setChoices} />
            <div style={sx('display:flex;gap:8px;flex-wrap:wrap')}>
              <button type="button" onClick={() => wa.connect(choices)} style={sx(PRIMARY_BTN)}>Confirm on WhatsApp</button>
              {status === 'stopped' && (
                <button type="button" disabled={wa.busy} onClick={wa.disconnect} style={sx(GHOST_BTN)}>Disconnect</button>
              )}
            </div>
          </div>
        )}
        {wa.error && <p role="alert" style={sx('margin:8px 0 0;font-size:12px;color:var(--red)')}>{wa.error}</p>}
      </div>
    </div>
  );
}

export default WhatsappCard;
