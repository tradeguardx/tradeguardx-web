import { useState } from 'react';
import {
  DELTA_CONSENT_INLINE,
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
 *      connect page's one "Connected" card (ConnectKeyPage, viaSignIn).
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
  'You sign in there and allow trading',
  'You land back here, connected',
];

/* What someone handing over trading access wants to know before the press. */
const GOOD_TO_KNOW = [
  'No API key to make or paste',
  'Your Delta password stays with Delta',
  'We can’t withdraw your money',
];

const LABEL = "margin:0 0 12px;font:700 11px Manrope,sans-serif;letter-spacing:.07em;text-transform:uppercase;color:var(--ink-3)";
const ROW = 'display:flex;align-items:flex-start;gap:10px;font-size:13px;line-height:1.45;color:var(--ink-2)';

/**
 * Two panes, one job (redesign 23 Dec 2026).
 *
 *   left   the action: what this is, the one button, the consent line
 *   right  the answers: what happens after the press, and what we can't do
 *
 * The page or setup step above already says "Connect Delta", so the card does
 * not say it a third time: its title names the method, the button names the
 * action. On a phone the answers sit under the action.
 *
 * `again`  the account was connected and the connection stopped working.
 * `notice` one line saying so, shown above the button.
 */
export default function DeltaSsoConnectFlow({ accountId, accessToken, disabled = false, returnTo, onUseKey, again = false, notice = '' }) {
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
  const btn = sx('display:inline-flex;align-items:center;justify-content:center;gap:10px;border-radius:12px;white-space:nowrap;width:100%', {
    padding: phone ? '14px 12px' : '15px 24px',
    font: `700 ${phone ? 14 : 15}px/1 Manrope,sans-serif`,
    maxWidth: phone ? 'none' : 340,
  }, can
    ? { border: `1px solid ${DELTA_ORANGE}`, background: DELTA_ORANGE, color: '#fff', cursor: 'pointer', boxShadow: `0 2px 10px color-mix(in srgb, ${DELTA_ORANGE} 32%, transparent)` }
    : { border: '1px solid var(--line-strong)', background: 'var(--surface-3)', color: 'var(--ink-faint)', cursor: 'default' });

  return (
    <section
      data-delta-connect
      style={sx('border:1.5px solid var(--ink);border-radius:16px;background:var(--surface);box-shadow:var(--shadow-card);overflow:hidden;display:grid', {
        gridTemplateColumns: phone ? '1fr' : 'minmax(0,1.3fr) minmax(250px,1fr)',
      })}
    >
      {/* The action. Everything shares one left edge: mark, title, button, small print. */}
      <div style={sx({ padding: phone ? '20px 16px 18px' : '26px 28px 24px' })}>
        <VenueMark slug="delta_india" name="Delta" size={phone ? 38 : 44} radius={12} />
        <h3 style={sx("margin:14px 0 0;font:600 20px/1.2 'Space Grotesk',sans-serif;letter-spacing:-.02em;color:var(--ink)", { fontSize: phone ? 18 : 20 })}>
          {again ? 'Sign in with Delta again' : 'Sign in with Delta'}
        </h3>
        <p style={sx('margin:6px 0 0;font-size:13.5px;line-height:1.5;color:var(--ink-2)')}>One press, about half a minute. Nothing to create or paste.</p>

        {notice && (
          <div role="status" style={sx('margin-top:14px;padding:11px 13px;border:1px solid var(--red-line);border-radius:10px;background:var(--red-tint);font-size:12.5px;line-height:1.5;color:var(--ink-2)')}>{notice}</div>
        )}

        <div style={sx('margin-top:20px')}>
          <button type="button" onClick={onStart} disabled={!can} style={btn}>
            <DeltaGlyph />
            {busy ? 'Opening Delta…' : 'Connect to Delta Exchange'}
          </button>
        </div>

        {disabled && (
          <p style={sx('margin:10px 0 0;font-size:12px;color:var(--ink-3)')}>The connection can&rsquo;t be changed while a lock is running.</p>
        )}
        {error && (
          <div role="alert" style={sx('margin-top:12px;padding:12px 14px;border:1px solid var(--red-line);border-radius:10px;background:var(--red-tint);font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>{error}</div>
        )}

        <p style={sx('margin:14px 0 0;line-height:1.55;color:var(--ink-3);max-width:58ch', { fontSize: phone ? 11 : 11.5 })}>{DELTA_CONSENT_INLINE}</p>

        {onUseKey && (
          <p style={sx('margin:14px 0 0;font-size:12px;color:var(--ink-3)')}>
            Prefer an API key?{' '}
            <button type="button" onClick={onUseKey} style={sx('padding:0;border:0;background:none;color:var(--ink-2);font-size:12px;font-weight:700;text-decoration:underline;cursor:pointer')}>Use an API key instead</button>
          </p>
        )}
      </div>

      {/* The answers. Neutral, never mint: green means "done" in this product,
          and nothing is connected yet. */}
      <aside style={sx('background:var(--surface-2)', phone
        ? { padding: '18px 16px 20px', borderTop: '1px solid var(--line)' }
        : { padding: '26px 26px 24px', borderLeft: '1px solid var(--line)' })}>
        <p style={sx(LABEL)}>What happens</p>
        <ol style={sx('margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:11px')}>
          {WHAT_HAPPENS.map((t, i) => (
            <li key={t} style={sx(ROW)}>
              <span aria-hidden style={sx('flex:none;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:var(--surface);border:1px solid var(--line-strong);font:700 11px/1 Manrope,sans-serif;color:var(--ink-2)')}>{i + 1}</span>
              {t}
            </li>
          ))}
        </ol>
        <p style={sx(LABEL, { margin: '22px 0 12px' })}>Good to know</p>
        <ul style={sx('margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:11px')}>
          {GOOD_TO_KNOW.map((t) => (
            <li key={t} style={sx(ROW)}>
              <span aria-hidden style={sx('flex:none;display:grid;place-items:center;width:20px;height:20px;font-size:13px;font-weight:800;color:var(--ink-3)')}>✓</span>
              {t}
            </li>
          ))}
        </ul>
      </aside>
    </section>
  );
}
