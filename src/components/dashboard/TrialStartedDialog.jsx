import { useEffect } from 'react';
import { sx } from './shell/sx';
import { Icon as OvIcon } from './overview/OverviewParts';

/**
 * "Your free trial has started" (owner, 29 Dec 2026).
 *
 * The connect trial starts by itself the moment an exchange connects, and it
 * ends at the FIRST RULE LOCK or after a few days, whichever comes first. A
 * line in a banner was easy to miss, and a trader who reads "free trial" as
 * "three free days" feels cheated when the first lock ends it. So this is said
 * once, in a popup, in three short points, before they set their rules.
 *
 * `endsText` is the date the trial ends if no rule locks them ("Fri 1 Jan at
 * 00:09 IST"), or null when it is not known yet.
 */
const ROWS = (endsText, days) => [
  { icon: 'shield', title: 'Free from now, no card', text: 'Every rule works in full.' },
  { icon: 'lock', title: 'Ends at your first lock', text: 'The first time a rule locks your account, that lock runs in full and the free trial ends with it.' },
  { icon: 'clock', title: endsText ? `Or ${endsText}` : `Or after ${days} days`, text: 'If no rule has locked you by then.' },
];

export default function TrialStartedDialog({ endsText = null, days = 3, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  /* Rendered in place, not in a portal: the dashboard's colours are defined on
     the dashboard shell, and a card on <body> had no background at all. */
  return (
    <div data-trial-started="1" style={sx('position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;padding:16px')}>
      <button type="button" aria-label="Close" onClick={onClose} style={sx('position:absolute;inset:0;border:0;background:rgba(15,23,42,.55);backdrop-filter:blur(3px);cursor:default')} />
      <div role="dialog" aria-modal="true" aria-labelledby="trial-started-title"
        style={sx('position:relative;width:100%;max-width:420px;max-height:calc(100dvh - 32px);overflow-y:auto;border:1px solid var(--line);border-radius:18px;background:var(--surface);box-shadow:0 30px 80px rgba(15,23,42,.28)')}>
        <div style={sx('padding:26px 24px 6px;text-align:center;background:radial-gradient(120% 90% at 50% 0%, var(--mint-tint), transparent 72%)')}>
          <span style={sx('display:inline-grid;place-items:center;width:56px;height:56px;border-radius:16px;background:var(--mint-solid);color:#fff')}>
            <OvIcon name="shield" size={28} stroke={2.2} />
          </span>
          <h2 id="trial-started-title" style={sx("margin:14px 0 0;font:700 21px/1.25 'Space Grotesk',sans-serif;letter-spacing:-.02em;color:var(--ink)")}>Your free trial has started</h2>
          <p style={sx('margin:6px 0 0;font-size:13.5px;line-height:1.5;color:var(--ink-2)')}>Your guard is on. Here is how the trial works.</p>
        </div>

        <ul style={sx('list-style:none;margin:0;padding:14px 24px 4px;display:grid;gap:13px')}>
          {ROWS(endsText, days).map((r) => (
            <li key={r.title} style={sx('display:flex;gap:12px;align-items:flex-start')}>
              <span style={sx('flex:none;display:grid;place-items:center;width:30px;height:30px;border-radius:9px;background:var(--mint-tint);color:var(--mint)')}>
                <OvIcon name={r.icon} size={15} stroke={2.2} />
              </span>
              <span style={sx('min-width:0')}>
                <span style={sx('display:block;font-size:14px;font-weight:700;color:var(--ink)')}>{r.title}</span>
                <span style={sx('display:block;margin-top:2px;font-size:13px;line-height:1.5;color:var(--ink-2)')}>{r.text}</span>
              </span>
            </li>
          ))}
        </ul>

        <div style={sx('padding:14px 24px 22px')}>
          <p style={sx('margin:0 0 14px;padding:10px 12px;border-radius:10px;background:var(--surface-2);font-size:12.5px;line-height:1.5;color:var(--ink-2)')}>
            After the trial, choose a plan to keep your guard on. Your rules stay saved.
          </p>
          <button type="button" autoFocus onClick={onClose} style={sx('width:100%;padding:13px 16px;border:0;border-radius:11px;background:var(--mint-solid);color:#fff;font-size:14.5px;font-weight:700;cursor:pointer')}>
            Got it, set my rules
          </button>
        </div>
      </div>
    </div>
  );
}
