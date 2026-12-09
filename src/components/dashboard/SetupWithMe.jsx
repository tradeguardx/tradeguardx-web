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

/** The card. `returning` = they have been on this step before and left. */
export default function SetupWithMe({ venueName, userId, returning = false, source = 'key_step' }) {
  if (!FOUNDER_WHATSAPP_CONFIGURED) return null;
  const href = founderWhatsAppUrl(setupWithMeMessage({ venueName, userId }));
  const title = returning ? 'Still not connected? Let’s do it together.' : 'Rather do it together?';
  const body = venueName
    ? `I’ll set up ${venueName} with you on WhatsApp, screen by screen. About 5 minutes.`
    : 'I’ll set it up with you on WhatsApp, screen by screen. About 5 minutes.';
  return (
    <aside
      data-setup-with-me={returning ? 'returning' : 'card'}
      style={sx(
        'display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:16px 18px;border-radius:16px',
        returning
          ? { margin: '0 0 16px', border: '1px solid rgba(37,211,102,.45)', background: 'rgba(37,211,102,.08)' }
          : { margin: '14px 0 0', border: '1px solid var(--line)', background: 'var(--surface-2)' },
      )}
    >
      <span style={sx('flex:1 1 300px;min-width:0;display:flex;align-items:flex-start;gap:12px')}>
        <span aria-hidden style={sx('flex:none;display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:rgba(37,211,102,.14);color:#25D366')}>{WA_ICON}</span>
        <span style={sx('flex:1;min-width:0')}>
          <span style={sx('display:block;font-size:14px;font-weight:700;line-height:1.35;color:var(--ink)')}>{title}</span>
          <span style={sx('display:block;margin-top:3px;font-size:12.5px;line-height:1.5;color:var(--ink-3)')}>{body} From the founder, not a bot.</span>
        </span>
      </span>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => trackCtaClick(`setup_with_me_${source}${returning ? '_returning' : ''}`)}
        className="swm-btn"
        style={sx('flex:none;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:10px 18px;border-radius:12px;background:#25D366;color:#fff;font-size:13.5px;font-weight:800;text-decoration:none;white-space:nowrap')}
      >
        {WA_ICON}
        Set it up with me
      </a>
    </aside>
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
