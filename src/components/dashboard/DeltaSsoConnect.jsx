import { useState } from 'react';
import {
  DELTA_CONSENT_INLINE,
  DELTA_TRUST_CHIPS,
  beginDeltaConnect,
  deltaErrorMessage,
  deltaReturnTo,
} from '../../lib/delta';
import { useIsMobile } from '../../hooks/useIsMobile';
import VenueMark from './VenueMark';
import { sx } from './shell/sx';

/** Delta's brand orange, for the branded sign-in button (matches VenueMark). */
const DELTA_ORANGE = '#FD7D02';

/*
 * Delta Exchange connect by SSO (Delta OAuth partner flow, 22 Dec 2026).
 *
 *   1. Here: one press on "Connect to Delta Exchange" (the press is the consent).
 *   2. Delta's own page: sign in, press Confirm, allow trading access.
 *   3. Back on /oauth/delta/callback: the connection is made, then the
 *      normal connected state — the same "key is in place" card every key
 *      venue shows, because the connection is stored as an ordinary credential.
 *
 * No API key fields, no IP whitelisting: there is nothing to make or paste.
 * The key form stays one click away ("Use an API key instead").
 */

/** The Delta mark in a white tile, so the colour logo stays legible on the orange button. */
function DeltaGlyph() {
  return (
    <span aria-hidden style={sx('flex:none;display:grid;place-items:center;width:22px;height:22px;border-radius:6px;background:#fff')}>
      <img src="/brokers/delta-exchange.svg" alt="" style={sx('width:15px;height:15px;object-fit:contain')} />
    </span>
  );
}

const WHAT_HAPPENS = [
  'Delta opens its own sign-in page',
  'Sign in, then allow trading for TradeGuardX',
  'You land back here, connected',
];

/* The question before the press is "what happens when I click this?". On a
   wide card it is answered in the space that was empty. */
function WhatHappens() {
  return (
    <aside aria-label="What happens" style={sx('margin-top:16px;padding:2px 0 2px 22px;border-left:1px solid var(--line)')}>
      <p style={sx("margin:0 0 12px;font:700 11px Manrope,sans-serif;letter-spacing:.07em;text-transform:uppercase;color:var(--ink-3)")}>What happens</p>
      <ol style={sx('margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:12px')}>
        {WHAT_HAPPENS.map((t, i) => (
          <li key={t} style={sx('display:flex;align-items:flex-start;gap:10px;font-size:12.5px;line-height:1.45;color:var(--ink-2)')}>
            <span aria-hidden style={sx('flex:none;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:var(--surface-2);border:1px solid var(--line);font:700 11px/1 Manrope,sans-serif;color:var(--ink-2)')}>{i + 1}</span>
            {t}
          </li>
        ))}
      </ol>
    </aside>
  );
}

export default function DeltaSsoConnectFlow({ accountId, accessToken, disabled = false, returnTo, onUseKey }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const phone = useIsMobile();
  const can = !busy && !disabled && Boolean(accountId);

  const onStart = async () => {
    if (!can) return;
    setBusy(true);
    setError('');
    try {
      await beginDeltaConnect({ accessToken, accountId, returnTo: returnTo ?? deltaReturnTo(window.location.pathname) });
      // Leaving for Delta: stay busy so the button can't be pressed twice.
    } catch (e) {
      setError(deltaErrorMessage(e));
      setBusy(false);
    }
  };

  /* The label must never wrap mid-phrase ("Connect to Delta / Exchange" reads
     as a broken button), so on a phone it shrinks and stays on one line. */
  const btn = sx('display:inline-flex;align-items:center;justify-content:center;gap:10px;border-radius:12px;white-space:nowrap', {
    padding: phone ? '14px 12px' : '14px 26px',
    font: `700 ${phone ? 14 : 15}px/1 Manrope,sans-serif`,
    width: phone ? '100%' : 'auto',
  }, can
    ? { border: `1px solid ${DELTA_ORANGE}`, background: DELTA_ORANGE, color: '#fff', cursor: 'pointer', boxShadow: `0 2px 10px color-mix(in srgb, ${DELTA_ORANGE} 32%, transparent)` }
    : { border: '1px solid var(--line-strong)', background: 'var(--surface-3)', color: 'var(--ink-faint)', cursor: 'default' });

  const lede = 'Sign in on Delta’s own page and allow trading. About half a minute.';

  return (
    <section data-delta-connect style={sx('border:1.5px solid var(--ink);border-radius:16px;background:var(--surface);box-shadow:var(--shadow-card)', { padding: phone ? '18px 16px' : '22px 24px' })}>
      {/* On a phone the lede goes full width under the row: squeezed into the
          column beside the logo it wrapped to four short lines. */}
      <div style={sx('display:flex;align-items:center;gap:12px')}>
        <VenueMark slug="delta_india" name="Delta" size={phone ? 36 : 42} radius={phone ? 10 : 12} />
        <div style={sx('min-width:0')}>
          <h3 style={sx("margin:0;font:600 18px/1.25 'Space Grotesk',sans-serif;letter-spacing:-.015em;color:var(--ink)", { fontSize: phone ? 16.5 : 18 })}>Connect to Delta Exchange</h3>
          {!phone && <p style={sx('margin:5px 0 0;font-size:13px;line-height:1.5;color:var(--ink-2)')}>{lede}</p>}
        </div>
      </div>
      {phone && <p style={sx('margin:10px 0 0;font-size:13px;line-height:1.55;color:var(--ink-2)')}>{lede}</p>}

      {/* Desktop: the body sits in the title's column (mark 42 + gap 12), so
          chips, button and small print share one left edge with the heading. */}
      <div style={sx(phone ? '' : 'display:grid;grid-template-columns:minmax(0,1fr) minmax(220px,280px);gap:28px;align-items:start;padding-left:54px')}>
      <div style={sx('min-width:0')}>

      {/* The three things people actually worry about, answered at a glance.
          Neutral, never mint: in this product green means "done", and nothing
          is connected yet — green chips here read as three successes. */}
      <div style={sx('display:flex;flex-wrap:wrap;margin:16px 0 0', { gap: phone ? 6 : 8 })}>
        {DELTA_TRUST_CHIPS.map((t) => (
          <span key={t} style={sx("display:inline-flex;align-items:center;gap:6px;border-radius:999px;background:var(--surface-2);color:var(--ink-2);border:1px solid var(--line)", { font: `600 ${phone ? 11.5 : 12}px/1 Manrope,sans-serif`, padding: phone ? '6px 9px' : '7px 11px' })}>
            <span aria-hidden style={sx('color:var(--ink-faint)')}>✓</span>{t}
          </span>
        ))}
      </div>

      <div style={sx('margin-top:18px')}>
        <button type="button" onClick={onStart} disabled={!can} style={btn}>
          <DeltaGlyph />
          {busy ? 'Opening Delta…' : 'Connect to Delta Exchange'}
        </button>
      </div>

      <p style={sx('margin:11px 0 0;line-height:1.5;color:var(--ink-3);max-width:60ch', { fontSize: phone ? 11 : 11.5 })}>{DELTA_CONSENT_INLINE}</p>

      {disabled && (
        <p style={sx('margin:10px 0 0;font-size:12px;color:var(--ink-3)')}>The connection can&rsquo;t be changed while a lock is running.</p>
      )}
      {error && (
        <div role="alert" style={sx('margin-top:12px;padding:12px 14px;border:1px solid var(--red-line);border-radius:10px;background:var(--red-tint);font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>{error}</div>
      )}

      {onUseKey && (
        <p style={sx('margin:14px 0 0;font-size:12px;color:var(--ink-3)')}>
          Prefer an API key?{' '}
          <button type="button" onClick={onUseKey} style={sx('padding:0;border:0;background:none;color:var(--ink-2);font-size:12px;font-weight:700;text-decoration:underline;cursor:pointer')}>Use an API key instead</button>
        </p>
      )}
      </div>
      {!phone && <WhatHappens />}
      </div>
    </section>
  );
}
