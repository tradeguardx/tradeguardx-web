import { useEffect } from 'react';
import { sx } from './shell/sx';

/**
 * "You're all set. Your free trial is on" (owner, 29 Dec 2026).
 *
 * The connect trial starts by itself when an exchange connects, and it ends at
 * the FIRST RULE LOCK or after a few days, whichever comes first. A trader who
 * reads "free trial" as "three free days" feels cheated when the first lock
 * ends it, so it is said once, plainly, as the last thing in setup: after the
 * rules and alerts are done, on the way to the dashboard. (It first sat right
 * after connect; the owner moved it to the end.)
 *
 * Drawn as a short timeline, because that is what it is: now, when it ends,
 * what comes after.
 *
 * `endsText` is the date the trial ends if no rule locks them ("Fri 1 Jan at
 * 00:09 IST"), or null when it is not known yet.
 */
const steps = (endsText, days, hasRules) => [
  { when: 'Now', title: 'Free, no card', text: hasRules ? 'Every rule works in full.' : 'Turn on a rule on the Rules page and it works in full.' },
  {
    when: 'Trial ends',
    /* The morning after, not the moment of the lock (owner, 29 Dec 2026): the
       guard keeps working for the rest of that day. */
    title: 'The morning after your first lock',
    text: 'The first time a rule locks your account, your guard keeps working until the next morning.',
    chip: endsText ? `or ${endsText}, if no rule locks you` : `or after ${days} ${days === 1 ? 'day' : 'days'}, if no rule locks you`,
  },
  { when: 'After', title: 'Choose a plan to keep your guard on', text: 'Your rules stay saved.' },
];

export default function TrialStartedDialog({ endsText = null, days = 3, hasRules = true, onClose }) {
  /* One button, so it holds the focus: Tab stays on it instead of walking
     into the page behind, and Escape closes. */
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'Tab') { e.preventDefault(); document.getElementById('trial-started-go')?.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const rows = steps(endsText, days, hasRules);
  /* Rendered in place, not in a portal: the dashboard's colours are defined on
     the dashboard shell, and a card on <body> had no background at all. */
  return (
    <div data-trial-started="1" style={sx('position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;padding:16px')}>
      <div aria-hidden="true" onClick={onClose} style={sx('position:absolute;inset:0;background:rgba(15,23,42,.55);backdrop-filter:blur(3px)')} />
      <div role="dialog" aria-modal="true" aria-labelledby="trial-started-title"
        style={sx('position:relative;width:100%;max-width:430px;max-height:calc(100dvh - 32px);overflow-y:auto;border-radius:20px;background:var(--surface);box-shadow:0 30px 80px rgba(15,23,42,.30)')}>
        {/* A solid green top: this is good news, said like good news. */}
        <div style={sx('padding:26px 24px 22px;text-align:center;color:#fff;background:linear-gradient(160deg,#00b894,#00866e)')}>
          <span style={sx('display:inline-grid;place-items:center;width:52px;height:52px;border-radius:50%;background:rgba(255,255,255,.2);border:1.5px solid rgba(255,255,255,.55)')}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" /></svg>
          </span>
          <h2 id="trial-started-title" style={sx("margin:13px 0 0;font:700 23px/1.2 'Space Grotesk',sans-serif;letter-spacing:-.022em;color:#fff")}>You’re all set</h2>
          <p style={sx('margin:5px 0 0;font-size:14px;line-height:1.45;color:rgba(255,255,255,.92)')}>{hasRules ? 'Your guard is on and your free trial has started.' : 'Your free trial has started.'}</p>
        </div>

        <ol style={sx('list-style:none;margin:0;padding:20px 24px 4px')}>
          {rows.map((r, i) => {
            const last = i === rows.length - 1;
            return (
              <li key={r.when} style={sx('position:relative;display:flex;gap:14px', { paddingBottom: last ? 0 : 18 })}>
                {/* the line joining one dot to the next */}
                {!last && <span aria-hidden="true" style={sx('position:absolute;left:8px;top:20px;bottom:0;width:2px;background:var(--mint-line)')} />}
                <span aria-hidden="true" style={sx('flex:none;position:relative;margin-top:2px;width:18px;height:18px;border-radius:50%;display:grid;place-items:center', i === 0 ? { background: 'var(--mint-solid)' } : { background: 'var(--surface)', border: '2px solid var(--mint-solid)' })}>
                  {i === 0 && <span style={sx('width:6px;height:6px;border-radius:50%;background:#fff')} />}
                </span>
                <span style={sx('min-width:0')}>
                  <span style={sx("display:block;font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--mint)")}>{r.when}</span>
                  <span style={sx('display:block;margin-top:5px;font-size:15px;font-weight:700;line-height:1.3;color:var(--ink)')}>{r.title}</span>
                  <span style={sx('display:block;margin-top:2px;font-size:13px;line-height:1.5;color:var(--ink-2)')}>{r.text}</span>
                  {r.chip && <span style={sx('display:inline-block;margin-top:7px;padding:5px 9px;border-radius:8px;background:var(--surface-2);font-size:12px;font-weight:600;line-height:1.35;color:var(--ink-2)')}>{r.chip}</span>}
                </span>
              </li>
            );
          })}
        </ol>

        <div style={sx('padding:18px 24px 22px')}>
          <button id="trial-started-go" type="button" autoFocus onClick={onClose} style={sx('width:100%;padding:14px 16px;border:0;border-radius:12px;background:var(--ink);color:var(--surface);font-size:14.5px;font-weight:700;cursor:pointer')}>
            Go to my dashboard
          </button>
        </div>
      </div>
    </div>
  );
}
