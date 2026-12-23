import { useEffect, useRef, useState } from 'react';
import { FOUNDER_WHATSAPP_CONFIGURED, founderWhatsAppUrl } from '../../lib/founderContact';
import { trackCtaClick } from '../../lib/analytics';
import { sx } from './shell/sx';
import { displayWhatsAppNumber, isComputer, setupWithMeMessage } from '../../lib/setupWithMe';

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


/** The QR, drawn as an SVG on white (scanners need the contrast in dark mode too). */
function WhatsAppQr({ value, size = 184 }) {
  const [cells, setCells] = useState(null);
  useEffect(() => {
    let live = true;
    import('qrcode-generator')
      .then(({ default: qrcode }) => {
        const qr = qrcode(0, 'M');
        qr.addData(value);
        qr.make();
        const n = qr.getModuleCount();
        const dark = [];
        for (let r = 0; r < n; r += 1) for (let c = 0; c < n; c += 1) if (qr.isDark(r, c)) dark.push(`M${c} ${r}h1v1h-1z`);
        if (live) setCells({ n, d: dark.join('') });
      })
      .catch(() => { if (live) setCells(false); });
    return () => { live = false; };
  }, [value]);
  const box = sx('display:grid;place-items:center;margin:16px auto 0;padding:12px;border-radius:16px;background:#fff;border:1px solid rgba(0,0,0,.08)', { width: size + 24, height: size + 24 });
  if (cells === false) return null;
  if (!cells) return <div aria-hidden style={box} />;
  return (
    <div style={box}>
      <svg role="img" aria-label="QR code that opens WhatsApp on your phone" width={size} height={size} viewBox={`-2 -2 ${cells.n + 4} ${cells.n + 4}`} shapeRendering="crispEdges">
        <rect x="-2" y="-2" width={cells.n + 4} height={cells.n + 4} fill="#fff" />
        <path d={cells.d} fill="#111" />
      </svg>
    </div>
  );
}

/** The card. `returning` = they have been on this step before and left. */
export default function SetupWithMe({ venueName, userId, returning = false, source = 'key_step', body: bodyOverride = '' }) {
  const [qrOpen, setQrOpen] = useState(false);
  if (!FOUNDER_WHATSAPP_CONFIGURED) return null;
  const href = founderWhatsAppUrl(setupWithMeMessage({ venueName, userId }));
  /* One look for everyone, at the top of the step (owner, 10 Dec 2026: "this
     is better, keep like this for crypto also"). `returning` now only tells
     the analytics apart. */
  const title = 'Let’s finish this together';
  /* `body` lets a step with nothing to walk through (Delta sign-in: one
     press, half a minute) say something true instead of "about 5 minutes". */
  const body = bodyOverride || `We’ll walk you through connecting ${venueName || 'your account'} on WhatsApp. Free, about 5 minutes, and a real person replies.`;
  return (
    <aside
      data-setup-with-me={returning ? 'returning' : 'card'}
      style={sx(
        'display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:16px 18px;border-radius:16px',
        { margin: '0 0 16px', border: '1px solid rgba(37,211,102,.45)', background: 'rgba(37,211,102,.08)' },
      )}
    >
      <span style={sx('flex:1 1 300px;min-width:0;display:flex;align-items:flex-start;gap:12px')}>
        <span aria-hidden style={sx('flex:none;display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:rgba(37,211,102,.14);color:#25D366')}>{WA_ICON}</span>
        <span style={sx('flex:1;min-width:0')}>
          <span style={sx('display:block;font-size:14px;font-weight:700;line-height:1.35;color:var(--ink)')}>{title}</span>
          <span style={sx('display:block;margin-top:3px;font-size:12.5px;line-height:1.5;color:var(--ink-3)')}>{body}</span>
        </span>
      </span>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          trackCtaClick(`setup_with_me_${source}${returning ? '_returning' : ''}`);
          if (isComputer()) { e.preventDefault(); setQrOpen(true); }
        }}
        className="swm-btn"
        style={sx('flex:none;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:10px 18px;border-radius:12px;background:#25D366;color:#fff;font-size:13.5px;font-weight:800;text-decoration:none;white-space:nowrap')}
      >
        {WA_ICON}
        Help me on WhatsApp
      </a>
      {qrOpen && <SetupWithMePopup venueName={venueName} userId={userId} initialStep="qr" onClose={() => setQrOpen(false)} />}
    </aside>
  );
}

/** One line under a failed connection: send me the exact error. */
export function SetupWithMeOnError({ venueName, userId, errorTitle }) {
  const [qrOpen, setQrOpen] = useState(false);
  if (!FOUNDER_WHATSAPP_CONFIGURED) return null;
  const href = founderWhatsAppUrl(setupWithMeMessage({ venueName, userId, errorTitle }));
  return (
    <>
    <p data-setup-with-me="error" style={sx('margin:10px 0 0;font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>
      This is usually one setting.{' '}
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          trackCtaClick('setup_with_me_error');
          if (isComputer()) { e.preventDefault(); setQrOpen(true); }
        }}
        style={sx('font-weight:700;color:#1faa53;text-decoration:none;white-space:nowrap')}
      >
        Send me this on WhatsApp →
      </a>{' '}
      and I’ll tell you what to change.
    </p>
    {qrOpen && <SetupWithMePopup venueName={venueName} userId={userId} errorTitle={errorTitle} initialStep="qr" onClose={() => setQrOpen(false)} />}
    </>
  );
}

/**
 * The popup version (owner, 10 Dec 2026): the same offer, asked once, as a
 * question. "No thanks" closes it and leaves the key step exactly as it was,
 * card included. When it opens is the caller's call (ConnectKeyFlow).
 */
export function SetupWithMePopup({ venueName, userId, errorTitle, returning = false, isMt = false, initialStep = 'ask', onClose }) {
  const yesRef = useRef(null);
  const [step, setStep] = useState(initialStep);
  useEffect(() => {
    yesRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (!FOUNDER_WHATSAPP_CONFIGURED) return null;
  const href = founderWhatsAppUrl(setupWithMeMessage({ venueName, userId, errorTitle }));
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
          {step === 'qr' ? 'Scan to chat on your phone' : 'Let’s finish this together'}
        </h2>
        {step === 'qr' ? (
          <>
            <p style={sx('margin:8px auto 0;max-width:34ch;font-size:13.5px;line-height:1.55;color:var(--ink-3)')}>
              Point your phone’s camera at this code. WhatsApp opens with your message ready: just press send.
            </p>
            <WhatsAppQr value={href} />
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackCtaClick('setup_with_me_open_on_computer')}
              style={sx('margin-top:18px;display:flex;align-items:center;justify-content:center;gap:9px;min-height:46px;padding:11px 18px;border-radius:13px;border:1px solid rgba(37,211,102,.55);background:rgba(37,211,102,.08);color:#1faa53;font-size:14px;font-weight:800;text-decoration:none')}
            >
              {WA_ICON}
              Open WhatsApp on this computer
            </a>
            <p style={sx('margin:12px 0 0;font-size:12.5px;line-height:1.5;color:var(--ink-3)')}>
              Or message us at <span style={sx('font-weight:700;color:var(--ink-2);white-space:nowrap')}>{displayWhatsAppNumber()}</span>
            </p>
          </>
        ) : (
          <>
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
          onClick={(e) => {
            trackCtaClick(`setup_with_me_popup${returning ? '_returning' : ''}`);
            if (isComputer()) { e.preventDefault(); setStep('qr'); return; }
            onClose();
          }}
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
          </>
        )}
      </div>
    </div>
  );
}
