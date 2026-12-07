import { Link } from 'react-router-dom';
import { sx } from './sx';

/**
 * A locked page: rendered underneath, blurred and out of reach, with one card
 * that says why and where to go (lifecycle spec, reference/03_lock-overlay).
 *
 * The page stays visible on purpose — it shows what switches back on, which
 * a blank wall never did. `inert` takes it out of the tab order and the
 * pointer, so focus can only land on the card; the browser's back button is
 * untouched.
 *
 * This replaces UpgradeWall, which covered EVERY page for any lapsed user,
 * Trades and Tax included — the two the spec keeps readable in every state.
 *
 * The card (owner, 8 Dec 2026: "beautify this card"): mint glow like the plan
 * panel, an optional eyebrow, and — when the lock is about unfinished setup —
 * the steps left, so "Finish setup" says what finishing means.
 *   lock.eyebrow  short label above the title ("Almost there")
 *   lock.steps    [{ label, done? }] — the first not-done step is "now"
 *   lock.note     one quiet line under the button ("About a minute")
 */
export default function LifecycleLock({ lock, from, children }) {
  /* Every lock CTA carries where they were (spec §1.3), so paying or
     finishing setup can bring them back. TODO: Plan & billing and
     onboarding do not read `return` yet. */
  const to = from ? `${lock.to}?return=${encodeURIComponent(from)}` : lock.to;
  const steps = Array.isArray(lock.steps) ? lock.steps : [];
  const now = steps.findIndex((s) => !s.done);
  return (
    /* At least one screen tall, so the card centres on what is visible even
       when the page underneath is short. */
    <div style={sx('position:relative;min-height:calc(100vh - 140px)')}>
      <div inert aria-hidden="true" style={sx('filter:blur(6px);pointer-events:none;user-select:none;max-height:calc(100vh - 140px);overflow:hidden')}>
        {children}
      </div>
      <div style={sx('position:absolute;inset:0;z-index:20;background:color-mix(in srgb,var(--bg) 62%,transparent)')}>
        <div style={sx('display:grid;place-items:center;height:100%;max-height:calc(100vh - 140px);padding:24px 16px')}>
          <div
            role="dialog"
            aria-modal="false"
            aria-labelledby="tgx-lock-title"
            data-lock-card
            style={sx('position:relative;overflow:hidden;width:100%;max-width:440px;padding:28px 26px 24px;border-radius:24px;background:var(--surface);color:var(--ink);text-align:center;animation:tgxSlide .25s ease-out both', { boxShadow: 'inset 0 0 0 1px var(--mint-line),var(--glow-mint),var(--shadow-card)' })}
          >
            {/* The same soft light the plan panel has. */}
            <div aria-hidden style={sx('position:absolute;width:380px;height:380px;left:50%;top:-250px;transform:translateX(-50%);border-radius:50%;pointer-events:none', { background: 'radial-gradient(circle,color-mix(in srgb, var(--mint-solid) 20%, transparent),transparent 66%)' })} />
            <div style={sx('position:relative')}>
              <span style={sx('margin:0 auto;display:grid;place-items:center;width:58px;height:58px;border-radius:18px;background:var(--mint-tint);color:var(--mint)', { boxShadow: 'inset 0 0 0 1px var(--mint-line),0 0 0 6px color-mix(in srgb, var(--mint-solid) 7%, transparent)' })}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="5" y="11" width="14" height="10" rx="2.5" /><path d="M8 11V8a4 4 0 018 0v3" /><path d="M12 15v2" /></svg>
              </span>

              {lock.eyebrow && (
                <div style={sx("margin-top:16px;font:600 10.5px/1 'JetBrains Mono',monospace;letter-spacing:.18em;text-transform:uppercase;color:var(--mint)")}>{lock.eyebrow}</div>
              )}
              <div id="tgx-lock-title" style={sx(`margin-top:${lock.eyebrow ? 9 : 16}px;font:600 21px/1.22 'Space Grotesk',sans-serif;letter-spacing:-.025em;text-wrap:balance`)}>{lock.title}</div>
              {lock.body && (
                <p style={sx('margin:8px auto 0;max-width:34ch;font-size:13.5px;line-height:1.55;color:var(--ink-2);text-wrap:pretty')}>{lock.body}</p>
              )}

              {steps.length > 0 && (
                <ol aria-label="What is left" style={sx('list-style:none;margin:18px 0 0;padding:6px;display:grid;gap:2px;border-radius:14px;background:var(--surface-2);text-align:left', { boxShadow: 'inset 0 0 0 1px var(--line)' })}>
                  {steps.map((s, i) => {
                    const done = Boolean(s.done);
                    const current = i === now;
                    return (
                      <li
                        key={s.label}
                        aria-current={current ? 'step' : undefined}
                        style={sx('display:flex;align-items:center;gap:11px;padding:9px 10px;border-radius:10px;font-size:13px', {
                          background: current ? 'var(--surface)' : 'transparent',
                          boxShadow: current ? 'inset 0 0 0 1px var(--mint-line)' : 'none',
                          color: done ? 'var(--ink-3)' : current ? 'var(--ink)' : 'var(--ink-2)',
                          fontWeight: current ? 700 : 500,
                        })}
                      >
                        <span aria-hidden style={sx("flex:none;display:grid;place-items:center;width:22px;height:22px;border-radius:50%;font:700 11px/1 'JetBrains Mono',monospace", {
                          background: done ? 'var(--mint-tint)' : current ? 'var(--mint-solid)' : 'transparent',
                          color: done ? 'var(--mint)' : current ? 'var(--on-mint)' : 'var(--ink-3)',
                          boxShadow: done || current ? 'none' : 'inset 0 0 0 1.5px var(--line-strong)',
                        })}
                        >
                          {done ? (
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                          ) : i + 1}
                        </span>
                        <span style={sx('flex:1;min-width:0', { textDecoration: done ? 'line-through' : 'none' })}>{s.label}</span>
                        {current && <span style={sx("flex:none;font:600 9.5px/1 'JetBrains Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--mint)")}>Next</span>}
                      </li>
                    );
                  })}
                </ol>
              )}

              <Link
                to={to}
                className="bs-cta"
                style={sx('display:flex;align-items:center;justify-content:center;gap:8px;margin-top:18px;width:100%;min-height:48px;padding:13px 18px;border:0;border-radius:13px;background:var(--mint-solid);color:var(--on-mint);font-size:14px;font-weight:800;text-decoration:none;box-sizing:border-box', { boxShadow: 'var(--glow-mint)' })}
              >
                {lock.cta}
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </Link>
              {lock.note && (
                <p style={sx('margin:10px 0 0;font-size:11.5px;line-height:1.45;color:var(--ink-faint)')}>{lock.note}</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
