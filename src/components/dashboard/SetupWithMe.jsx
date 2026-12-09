import { useEffect, useRef, useState } from 'react';
import { FOUNDER_WHATSAPP_CONFIGURED, founderWhatsAppUrl } from '../../lib/founderContact';
import { trackCtaClick } from '../../lib/analytics';
import { sx } from './shell/sx';
import { setupWithMeMessage } from '../../lib/setupWithMe';

/**
 * "Set it up with me on WhatsApp" — on the key step, where people stall
 * (owner, 10 Dec 2026).
 *
 * Of 87 signups in 30 days, 71 picked an exchange and only 23 came back with a
 * key; every key that was pasted connected. People are not failing the step,
 * they are leaving at it: the key is made on another site, often on another
 * device. At ~3 signups a day the founder can walk each one through it, so
 * the offer is a person, not another help article.
 *
 * The typed message carries a short ref (first 8 characters of the user id)
 * so the founder can find the person in admin ("Stuck at key") straight away.
 */
const WA_ICON = (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.2a9.8 9.8 0 00-8.4 14.8L2.2 21.8l4.9-1.3A9.8 9.8 0 1012 2.2zm0 17.9a8.1 8.1 0 01-4.1-1.1l-.3-.2-2.9.8.8-2.8-.2-.3A8.1 8.1 0 1112 20.1zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1-.7-.3-1.4-.7-2-1.3-.5-.5-.9-1.1-1.2-1.7-.1-.2 0-.4.1-.5l.4-.4.3-.5c.1-.2 0-.3 0-.5l-.7-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.6.6-.9 1.4-.9 2.2 0 .9.4 1.8.9 2.5 1 1.5 2.3 2.7 3.9 3.4.6.2 1.1.4 1.6.5.6.1 1.2.1 1.7 0 .5-.1 1.5-.6 1.7-1.2.2-.6.2-1 .1-1.2-.1-.1-.3-.2-.5-.3z" /></svg>
);

/**
 * A floating bar at the bottom of the key step (owner, 10 Dec 2026: "just
 * have stuck, we'll do it with you, floating at bottom"). One line and one
 * button, so it is in view wherever they are on the page without pushing the
 * steps down. The × hides it until they next open the step.
 */
export default function SetupWithMe({ venueName, userId, returning = false, source = 'key_step' }) {
  const [hidden, setHidden] = useState(false);
  if (!FOUNDER_WHATSAPP_CONFIGURED || hidden) return null;
  const href = founderWhatsAppUrl(setupWithMeMessage({ venueName, userId }));
  const title = returning ? 'Let’s finish this together' : 'Stuck? We’ll do it with you';
  return (
    <>
      {/* Room under the last step so the bar never covers its button. */}
      <div aria-hidden className="swm-float-spacer" style={sx('height:84px')} />
      <aside
        data-setup-with-me={returning ? 'returning' : 'card'}
        aria-label="Get help connecting"
        className="swm-float"
        style={sx('position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:55;display:flex;align-items:center;gap:12px;width:max-content;max-width:calc(100vw - 24px);padding:8px 8px 8px 12px;border-radius:999px;background:var(--surface-3);border:1px solid var(--line-strong);box-shadow:var(--shadow-pop);animation:tgxSlide .25s ease-out both')}
      >
        <span aria-hidden style={sx('flex:none;display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:rgba(37,211,102,.14);color:#25D366')}>{WA_ICON}</span>
        <span className="swm-float-title" style={sx('flex:1;min-width:0;font-size:14px;font-weight:700;line-height:1.3;color:var(--ink)')}>{title}</span>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackCtaClick(`setup_with_me_${source}${returning ? '_returning' : ''}`)}
          style={sx('flex:none;display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:40px;padding:8px 16px;border-radius:999px;background:#25D366;color:#fff;font-size:13.5px;font-weight:800;text-decoration:none;white-space:nowrap')}
        >
          {WA_ICON}
          <span className="swm-float-long">Help me on WhatsApp</span>
          <span className="swm-float-short">WhatsApp</span>
        </a>
        <button
          type="button"
          aria-label="Hide"
          onClick={() => { trackCtaClick('setup_with_me_float_dismiss'); setHidden(true); }}
          style={sx('flex:none;width:30px;height:30px;display:grid;place-items:center;border:0;border-radius:50%;background:transparent;color:var(--ink-3);cursor:pointer')}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </aside>
    </>
  );
}

/** One line under a failed connection: send me the exact error. */
export function SetupWithMeOnError({ venueName, userId, errorTitle }) {
  if (!FOUNDER_WHATSAPP_CONFIGURED) return null;
  const href = founderWhatsAppUrl(setupWithMeMessage({ venueName, userId, errorTitle }));
  return (
    <p data-setup-with-me="error" style={sx('margin:10px 0 0;font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>
      This is usually one setting.{' '}
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => trackCtaClick('setup_with_me_error')}
        style={sx('font-weight:700;color:#1faa53;text-decoration:none;white-space:nowrap')}
      >
        Send me this on WhatsApp →
      </a>{' '}
      and I’ll tell you what to change.
    </p>
  );
}

/**
 * The popup version (owner, 10 Dec 2026): the same offer, asked once, as a
 * question. "No thanks" closes it and leaves the key step exactly as it was,
 * card included. When it opens is the caller's call (ConnectKeyFlow).
 */
export function SetupWithMePopup({ venueName, userId, returning = false, isMt = false, onClose }) {
  const yesRef = useRef(null);
  useEffect(() => {
    yesRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (!FOUNDER_WHATSAPP_CONFIGURED) return null;
  const href = founderWhatsAppUrl(setupWithMeMessage({ venueName, userId }));
  const where = venueName || 'your account';
  return (
    <div
      data-setup-with-me="popup"
      onClick={(e) => { if (e.target === e.currentTarget) { trackCtaClick('setup_with_me_popup_dismiss'); onClose(); } }}
      className="swm-overlay"
      style={sx('position:fixed;inset:0;z-index:200;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(8,10,14,.55);backdrop-filter:blur(3px);animation:tgxSlide .2s ease-out')}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="swm-title"
        className="swm-sheet"
        style={sx('position:relative;width:100%;max-width:420px;padding:26px 24px 20px;border-radius:22px;background:var(--surface);color:var(--ink);box-shadow:0 24px 60px rgba(0,0,0,.35);text-align:center')}
      >
        <button
          type="button"
          aria-label="Close"
          onClick={() => { trackCtaClick('setup_with_me_popup_dismiss'); onClose(); }}
          style={sx('position:absolute;top:12px;right:12px;width:32px;height:32px;display:grid;place-items:center;border:0;border-radius:50%;background:var(--surface-2);color:var(--ink-3);cursor:pointer')}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        <span aria-hidden style={sx('display:inline-grid;place-items:center;width:56px;height:56px;border-radius:50%;background:rgba(37,211,102,.14);color:#25D366')}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.2a9.8 9.8 0 00-8.4 14.8L2.2 21.8l4.9-1.3A9.8 9.8 0 1012 2.2zm0 17.9a8.1 8.1 0 01-4.1-1.1l-.3-.2-2.9.8.8-2.8-.2-.3A8.1 8.1 0 1112 20.1zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1-.7-.3-1.4-.7-2-1.3-.5-.5-.9-1.1-1.2-1.7-.1-.2 0-.4.1-.5l.4-.4.3-.5c.1-.2 0-.3 0-.5l-.7-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.6.6-.9 1.4-.9 2.2 0 .9.4 1.8.9 2.5 1 1.5 2.3 2.7 3.9 3.4.6.2 1.1.4 1.6.5.6.1 1.2.1 1.7 0 .5-.1 1.5-.6 1.7-1.2.2-.6.2-1 .1-1.2-.1-.1-.3-.2-.5-.3z" /></svg>
        </span>
        <h2 id="swm-title" style={sx("margin:14px 0 0;font:600 21px/1.25 'Space Grotesk',sans-serif;letter-spacing:-.02em;color:var(--ink)")}>
          {returning ? 'Welcome back. Let’s finish this together' : 'Let’s switch on your kill switch together'}
        </h2>
        <p style={sx('margin:8px auto 0;max-width:36ch;font-size:13.5px;line-height:1.55;color:var(--ink-3)')}>
          Most people get stuck on one small setting in {where}. Message us on WhatsApp and we’ll walk you through it, step by step.
        </p>
        <ul style={sx('margin:16px auto 0;padding:0;max-width:300px;list-style:none;text-align:left;display:grid;gap:8px')}>
          {[
            'Free, and done in about 5 minutes',
            'A real person replies, not a bot',
            isMt
              ? 'We never ask for your password: you log in on a secure page yourself'
              : 'We never ask for your key or secret: you paste them here yourself',
          ].map((t) => (
            <li key={t} style={sx('display:flex;align-items:flex-start;gap:9px;font-size:13px;line-height:1.45;color:var(--ink-2)')}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1faa53" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none', marginTop: 1 }} aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7" /></svg>
              {t}
            </li>
          ))}
        </ul>
        <a
          ref={yesRef}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => { trackCtaClick(`setup_with_me_popup${returning ? '_returning' : ''}`); onClose(); }}
          style={sx('margin-top:20px;display:flex;align-items:center;justify-content:center;gap:9px;min-height:48px;padding:12px 18px;border-radius:13px;background:#25D366;color:#fff;font-size:14.5px;font-weight:800;text-decoration:none')}
        >
          {WA_ICON}
          Yes, help me on WhatsApp
        </a>
        <button
          type="button"
          onClick={() => { trackCtaClick('setup_with_me_popup_dismiss'); onClose(); }}
          style={sx('margin-top:8px;width:100%;min-height:44px;padding:10px;border:0;border-radius:12px;background:transparent;color:var(--ink-3);font-size:13.5px;font-weight:600;cursor:pointer')}
        >
          I’ll do it myself
        </button>
      </div>
    </div>
  );
}
