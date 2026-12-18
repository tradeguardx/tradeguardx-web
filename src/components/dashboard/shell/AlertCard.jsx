import { sx } from './sx';
import { symbolsInText } from '../../../lib/labels';
import { IconDot, TONE } from '../overview/OverviewParts';
import { alertBody } from '../../../lib/alertView';

/**
 * The alert card the toast shows (BreachToast owns timing, position and what
 * the buttons do). Separate so every alert type can be seen side by side.
 *
 * Colours come from the dashboard's TONE set, never var(--amber): the theme
 * maps --amber to the accent, so a warning kicker came out green.
 *
 * view: lib/alertView.js. running: the countdown bar is moving.
 */
export default function AlertCard({ view, time, message, running = true, durationMs = 9000, onGo, onShare, onDismiss }) {
  const t = TONE[view.tone] ?? TONE.neutral;
  const BTN = 'display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:38px;padding:8px 14px;white-space:nowrap;border-radius:11px;font-size:13px;font-weight:700;cursor:pointer';
  return (
    <div style={sx('position:relative;border-radius:18px;background:var(--surface);box-shadow:var(--shadow-pop);overflow:hidden', { border: `1px solid ${t.line}` })}>
      {/* A wash of the alert's colour behind the top of the card: tells red
          from green before a word is read. */}
      <div aria-hidden style={sx('position:absolute;inset:0 0 auto 0;height:96px;pointer-events:none', { background: `linear-gradient(180deg, ${t.tint}, transparent)` })} />
      {/* Time left, as a bar that runs down. */}
      <div aria-hidden style={sx('position:relative;height:3px')}>
        <div key={running ? 'run' : 'held'} className="tgx-toast__bar" style={sx('height:100%;transform-origin:left', { background: t.solid, animation: running ? `tgxToastBar ${durationMs}ms linear forwards` : 'none' })} />
      </div>
      <div style={sx('position:relative;display:flex;align-items:flex-start;gap:13px;padding:16px 16px 16px')}>
        <IconDot name={view.icon} tone={view.tone} size={40} />
        <div style={sx('flex:1;min-width:0')}>
          <div style={sx('display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-height:22px;padding-right:30px')}>
            <span style={sx("display:inline-flex;align-items:center;gap:6px;padding:3px 9px 3px 7px;border-radius:999px;font:700 10.5px/1.2 Manrope,sans-serif;letter-spacing:.07em;text-transform:uppercase", { background: t.tint, color: t.fg })}>
              <span aria-hidden style={sx('width:6px;height:6px;border-radius:50%', { background: t.solid })} />
              {view.kicker}
            </span>
            {time && <span style={sx('font-size:11.5px;color:var(--ink-faint);font-variant-numeric:tabular-nums')}>{time}</span>}
          </div>
          <div style={sx("margin-top:7px;font:600 16px/1.3 'Space Grotesk',sans-serif;letter-spacing:-.015em;color:var(--ink);text-wrap:balance")}>{view.headline}</div>
          {message && (
            <p style={sx('margin:5px 0 0;font-size:13px;line-height:1.55;color:var(--ink-2);display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden')}>{symbolsInText(alertBody(message, view))}</p>
          )}
          <div style={sx('display:flex;gap:8px;margin-top:13px;flex-wrap:wrap')}>
            <button type="button" onClick={onGo} style={sx(BTN, 'border:0;background:var(--ink);color:var(--surface)')}>
              {view.go.label}
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </button>
            {onShare && (
              <button type="button" onClick={onShare} style={sx(BTN, 'border:1px solid var(--mint-line);background:var(--mint-tint);color:var(--mint)')}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 15V3M7 8l5-5 5 5" /><path d="M5 13v6h14v-6" /></svg>
                {view.tone === 'mint' ? 'Share this win' : 'Share this save'}
              </button>
            )}
          </div>
        </div>
        <button type="button" onClick={onDismiss} aria-label="Dismiss" style={sx('position:absolute;top:10px;right:10px;display:grid;place-items:center;width:30px;height:30px;border:0;border-radius:9px;background:transparent;color:var(--ink-3);cursor:pointer')}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
    </div>
  );
}
