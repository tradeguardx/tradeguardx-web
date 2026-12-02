import { useEffect, useRef, useState } from 'react';
import { CODE_LENGTH, messageFromLink, numberFromLink, toMs, useWhatsapp } from '../../hooks/useWhatsapp';
import PhoneInput from '../common/LazyPhoneInput';
import { sx } from './shell/sx';

/**
 * WhatsApp opt-in — shared by the first-time phone prompt and the Alerts page.
 *
 * Consent is a 6-digit code. The user picks what they want (risk alerts
 * ticked by default, offers unticked), we send a code to their WhatsApp
 * number (POST /me/otp/send), they type it here (POST /me/otp/verify) and
 * WhatsApp is on. If the code never arrives, a small link falls back to the
 * older flow: WhatsApp opens with "Confirm TGX-XXXXXX" ready to send, and we
 * poll GET /me until our webhook sees it.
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

/**
 * "+919770239258" → "+91 97702 39258". Deliberately tiny (no phone library
 * here: this card loads on the Alerts page and must stay light). India gets
 * its usual 5+5 split; other numbers get "+<code> <rest>".
 */
export function displayPhone(e164) {
  if (typeof e164 !== 'string') return '';
  const d = e164.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  if (!d) return e164;
  const cc = d.length > 11 ? d.slice(0, d.length - 10) : d.slice(0, Math.max(1, d.length - 9));
  return `+${cc} ${d.slice(cc.length)}`;
}

/** What the connected card says it sends, from the two switches. */
export function cardWhat(me) {
  if (me?.alerts && me?.marketing) return 'Serious risk alerts — a limit hit, a lockout, a key problem — and occasional offers.';
  if (me?.alerts) return 'Only serious risk alerts — a limit hit, a lockout, a key problem.';
  if (me?.marketing) return 'Only occasional offers and news. Turn on risk alerts below to hear when a rule breaks.';
  return 'Both switches are off, so nothing is sent. Turn one on below.';
}

/** One box for both (owner, 2 Dec 2026). Must name offers plainly: it is the marketing consent too. */
export const WA_OPTIN_LABEL = 'Send me TradeGuardX risk alerts and occasional offers on WhatsApp';
export const WA_ALERTS_LABEL = WA_OPTIN_LABEL;
export const WA_MARKETING_LABEL = WA_OPTIN_LABEL;
const SMALL_PRINT = 'We’ll send a 6-digit code to your WhatsApp to confirm. You can turn offers off any time in Alerts, or reply STOP to turn everything off.';

/** The single opt-in box (controlled): alerts + offers together, ticked by default. Settings keep separate switches. */
export function WhatsappChoices({ value, onChange }) {
  return (
    <div style={sx('display:grid;gap:8px')}>
      <CheckRow
        checked={Boolean(value.alerts || value.marketing)}
        onChange={(v) => onChange({ ...value, alerts: v, marketing: v })}
        label={WA_OPTIN_LABEL}
      />
      <p style={sx('margin:2px 2px 0;font-size:11.5px;line-height:1.5;color:var(--ink-3)')}>{SMALL_PRINT}</p>
    </div>
  );
}

/**
 * Fallback flow ("send us a WhatsApp message"): "Waiting for your WhatsApp
 * message…" with the code to copy and a manual link.
 */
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
      <span style={sx('font-size:13px;font-weight:600;color:var(--ink)')}>{alerts === false ? 'WhatsApp is on' : 'WhatsApp alerts are on'} ✓</span>
    </div>
  );
}

const PRIMARY_BTN = 'padding:11px 16px;border:0;border-radius:11px;background:var(--mint-solid);color:var(--on-mint);font-size:13px;font-weight:700';
const GHOST_BTN = 'padding:9px 13px;border:1px solid var(--line-strong, var(--line));border-radius:9px;background:transparent;color:var(--ink-2);font-size:12.5px;font-weight:600';
const DANGER_BTN = 'padding:9px 13px;border:1px solid var(--red-line);border-radius:9px;background:transparent;color:var(--red);font-size:12.5px;font-weight:600';


const LINK_BTN = 'padding:0;border:0;background:transparent;color:var(--ink-2);font-size:12.5px;font-weight:600;text-decoration:underline;text-underline-offset:3px';

/**
 * Seconds left until `at` (ISO / ms), ticking once a second; 0 when past or
 * unknown. The clock is read once at mount, so callers key the component on
 * `at` to restart it for a fresh send.
 */
function useSecondsLeft(at) {
  const target = toMs(at);
  const [now, setNow] = useState(() => Date.now());
  const left = target == null ? 0 : Math.max(0, Math.ceil((target - now) / 1000));
  const running = left > 0;
  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);
  return left;
}

/** "Resend code", held back with a countdown until `at`. */
function ResendButton({ at, disabled, onClick }) {
  const wait = useSecondsLeft(at);
  const off = disabled || wait > 0;
  return (
    <button type="button" disabled={off} onClick={onClick} style={sx(LINK_BTN, off ? 'opacity:.55;text-decoration:none' : '')}>
      {wait > 0 ? `Resend code in ${mmss(wait)}` : 'Resend code'}
    </button>
  );
}

function mmss(s) {
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

function Alert({ children, tone = 'red' }) {
  return <p role="alert" style={sx('margin:0;font-size:12.5px;line-height:1.5', { color: `var(--${tone})` })}>{children}</p>;
}

/** "We couldn't reach +91… on WhatsApp." */
function UndeliverableLine({ phone }) {
  return (
    <Alert tone="amber">
      We couldn’t reach {phone ? <strong style={sx('color:var(--ink)')}>{displayPhone(phone)}</strong> : 'that number'} on WhatsApp. Check the number or use another.
    </Alert>
  );
}

/**
 * The code step: one 6-digit field (submits itself on the 6th digit), Verify,
 * Resend (after a countdown), Change number, and the "message us" fallback.
 */
export function WhatsappCodeEntry({ wa, choices, onChangeNumber }) {
  const [code, setCode] = useState('');
  const inputRef = useRef(null);
  const verifying = wa.phase === 'verifying';
  const sending = wa.phase === 'sending';

  useEffect(() => { inputRef.current?.focus(); }, []);

  const submit = async (value) => {
    if (verifying) return;
    const ok = await wa.verify(value);
    if (!ok) {
      setCode('');
      inputRef.current?.focus();
    }
  };

  const onType = (e) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH);
    setCode(digits);
    if (digits.length === CODE_LENGTH) void submit(digits);
  };

  const resend = async () => {
    setCode('');
    await wa.resend();
  };

  return (
    <div style={sx('display:grid;gap:10px')}>
      {sending ? (
        <p role="status" style={sx('margin:0;font-size:13px;line-height:1.5;color:var(--ink-2)')}>Sending your code…</p>
      ) : (
        <p style={sx('margin:0;font-size:13px;line-height:1.55;color:var(--ink-2);overflow-wrap:anywhere')}>
          We sent a 6-digit code to your WhatsApp{wa.otp?.sentTo ? <> <strong style={sx('color:var(--ink)')}>{displayPhone(wa.otp.sentTo)}</strong></> : null}. Enter it here.
        </p>
      )}
      <div style={sx('display:flex;gap:8px;flex-wrap:wrap')}>
        <input
          ref={inputRef}
          value={code}
          onChange={onType}
          onKeyDown={(e) => { if (e.key === 'Enter') void submit(code); }}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={CODE_LENGTH}
          placeholder="••••••"
          aria-label="6-digit code"
          aria-invalid={Boolean(wa.codeError)}
          disabled={verifying}
          style={sx("flex:1 1 150px;min-width:0;padding:11px 13px;border:1px solid;border-radius:11px;background:var(--surface-2);color:var(--ink);font:600 18px/1.2 'JetBrains Mono',monospace;letter-spacing:.35em", {
            borderColor: wa.codeError ? 'var(--red-line)' : 'var(--line-strong, var(--line))',
          })}
        />
        <button type="button" disabled={verifying || sending} onClick={() => submit(code)} style={sx(PRIMARY_BTN, 'flex:none', verifying ? 'opacity:.7' : '')}>
          {verifying ? 'Checking…' : 'Verify'}
        </button>
      </div>
      {wa.codeError && <Alert>{wa.codeError}</Alert>}
      <div style={sx('display:flex;gap:16px;flex-wrap:wrap;align-items:center')}>
        <ResendButton key={String(wa.otp?.resendAfter ?? '')} at={wa.otp?.resendAfter} disabled={sending || verifying} onClick={resend} />
        <button type="button" disabled={verifying} onClick={onChangeNumber} style={sx(LINK_BTN)}>Change number</button>
      </div>
      <button type="button" onClick={() => wa.connect(choices)} style={sx(LINK_BTN, 'justify-self:start;text-align:left;font-weight:500;color:var(--ink-3);font-size:12px')}>
        Didn’t get a code? Send us a WhatsApp message instead
      </button>
    </div>
  );
}

/* ───────────────────────── phone-prompt step ───────────────────────── */

/**
 * The WhatsApp step inside the phone prompt, shown after the number is saved
 * when at least one WhatsApp box was ticked. The code is already on its way
 * (PhonePrompt calls wa.sendCode on save). `wa` is a useWhatsapp() result.
 */
export function WhatsappConfirmStep({ wa, choices, phone, onDone, onChangeNumber }) {
  const done = wa.phase === 'done';
  const inCode = wa.phase === 'code' || wa.phase === 'verifying' || wa.phase === 'sending';
  const fallback = wa.phase === 'waiting' || wa.phase === 'starting';
  return (
    <div style={sx('display:grid;gap:12px')}>
      {done ? (
        <SuccessLine alerts={choices.alerts} />
      ) : inCode ? (
        <WhatsappCodeEntry wa={wa} choices={choices} onChangeNumber={onChangeNumber} />
      ) : fallback ? (
        wa.phase === 'starting'
          ? <p role="status" style={sx('margin:0;font-size:12.5px;color:var(--ink-3)')}>Opening WhatsApp…</p>
          : <WhatsappWaiting pending={wa.pending} />
      ) : (
        <>
          {wa.undeliverable != null && <UndeliverableLine phone={wa.undeliverable || phone} />}
          {wa.phase === 'expired' && <Alert tone="amber">That message code ran out. Send a new code instead.</Alert>}
          <button type="button" onClick={() => wa.sendCode({ phone, ...choices })} style={sx(PRIMARY_BTN, 'width:100%')}>
            Send code
          </button>
          <button type="button" onClick={onChangeNumber} style={sx(LINK_BTN, 'justify-self:start')}>Change number</button>
        </>
      )}
      {wa.error && <Alert>{wa.error}</Alert>}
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
  code: [CHIP + ';background:var(--amber-tint);color:var(--amber)', 'Waiting for code'],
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
 *
 * `savedPhone` — the number from notification settings, used to prefill the
 * WhatsApp number field when WhatsApp itself has none yet.
 */
/**
 * `bare`: no header row, border or padding — for hosting inside a dialog
 * (WhatsappPrompt) that has its own title. `onConnected` fires once when the
 * code is verified.
 */
export function WhatsappCard({ accessToken, savedPhone = null, bare = false, onConnected = null }) {
  const wa = useWhatsapp({ accessToken });
  const [choices, setChoices] = useState({ alerts: true, marketing: true });
  const [note, setNote] = useState(null); // { ok, text } after a test send
  // null until the user edits the field: until then it shows the best known number.
  const [draft, setDraft] = useState(null); // { phone, valid, empty }
  const [phoneErr, setPhoneErr] = useState('');
  const connectedRef = useRef(false);
  useEffect(() => {
    if (wa.phase === 'done' && !connectedRef.current) {
      connectedRef.current = true;
      onConnected?.();
    }
  }, [wa.phase, onConnected]);

  if (!wa.available) return null;
  const me = wa.me;
  let status = me.status ?? 'off';
  if (wa.phase === 'done') status = 'active';
  else if (['sending', 'code', 'verifying'].includes(wa.phase)) status = 'code';
  else if (wa.phase === 'waiting' || wa.phase === 'starting') status = 'pending';
  else if (status === 'pending') status = 'off'; // code ran out or was never followed up
  const [chipStyle, chipText] = CHIPS[status] ?? CHIPS.off;
  const active = status === 'active';

  const phone = draft ? draft.phone : (me.otp?.phone || me.phone || savedPhone || '');
  const sendCode = () => {
    if (draft && !draft.empty && !draft.valid) {
      setPhoneErr('That isn’t a complete number for the selected country — check the digits.');
      return;
    }
    setPhoneErr('');
    void wa.sendCode({ phone: draft?.empty ? '' : phone, ...choices });
  };

  const runTest = async () => { setNote(null); setNote(await wa.test()); };

  return (
    <div style={bare ? undefined : sx('padding:18px 21px;border-bottom:1px solid var(--line)')}>
      {!bare && (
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
              ? <>Messages go to {me.phone ? <strong>{displayPhone(me.phone)}</strong> : 'your WhatsApp number'}. {cardWhat(me)}</>
              : status === 'stopped'
                ? 'You replied STOP, so we stopped all WhatsApp messages. Send START to us on WhatsApp, or turn it on again below.'
                : 'Serious risk alerts on WhatsApp — a limit hit, a lockout, a key problem. We send a code to your WhatsApp to turn it on.'}
          </p>
        </div>
      </div>
      )}

      {/* Indented under the title on wider screens; full width on a phone. */}
      <div className={bare ? undefined : 'mt-3 sm:ml-12'}>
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
        ) : status === 'code' ? (
          <WhatsappCodeEntry wa={wa} choices={choices} onChangeNumber={wa.changeNumber} />
        ) : status === 'pending' ? (
          <div style={sx('display:grid;gap:10px')}>
            {wa.phase === 'starting'
              ? <p style={sx('margin:0;font-size:12.5px;color:var(--ink-3)')}>Opening WhatsApp…</p>
              : <WhatsappWaiting pending={wa.pending} />}
            <div><button type="button" disabled={wa.busy} onClick={wa.disconnect} style={sx(GHOST_BTN)}>Cancel</button></div>
          </div>
        ) : (
          <div style={sx('display:grid;gap:10px')}>
            {wa.undeliverable != null && <UndeliverableLine phone={wa.undeliverable || phone} />}
            {wa.phase === 'expired' && <Alert tone="amber">That message code ran out. Send a code instead.</Alert>}
            <WhatsappChoices value={choices} onChange={setChoices} />
            <div>
              <div style={sx("margin-bottom:7px;font:600 10px/1 'JetBrains Mono',monospace;letter-spacing:.1em;text-transform:uppercase;color:var(--ink-3)")}>WhatsApp number</div>
              <PhoneInput
                variant="settings"
                label="WhatsApp number"
                value={phone}
                invalid={Boolean(phoneErr)}
                onChange={(e164, { valid, empty }) => { setDraft({ phone: e164, valid, empty: Boolean(empty) }); setPhoneErr(''); }}
                onEnter={sendCode}
              />
              {phoneErr && <div style={sx('margin-top:6px')}><Alert>{phoneErr}</Alert></div>}
            </div>
            <div style={sx('display:flex;gap:8px;flex-wrap:wrap')}>
              <button type="button" onClick={sendCode} style={sx(PRIMARY_BTN)}>Send code</button>
              {status === 'stopped' && (
                <button type="button" disabled={wa.busy} onClick={wa.disconnect} style={sx(GHOST_BTN)}>Disconnect</button>
              )}
            </div>
          </div>
        )}
        {wa.error && <div style={sx('margin-top:8px')}><Alert>{wa.error}</Alert></div>}
      </div>
    </div>
  );
}

export default WhatsappCard;
