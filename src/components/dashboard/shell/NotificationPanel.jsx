import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { useTradingAccounts } from '../../../context/TradingAccountContext';
import { useGuard } from '../../../context/GuardContext';
import { fetchBreaches, acknowledgeBreaches } from '../../../api/breachesApi';
import { sx } from './sx';
import { dayKey, getUserZone } from '../../../lib/userZone';
import { symbolsInText } from '../../../lib/labels';
import { notifView } from '../../../lib/notifView';
import { ruleNameOf } from '../../../lib/lifecycle';
import { IconDot } from '../overview/OverviewParts';

/**
 * The bell. A toast is a moment; this is the record — every rule fire and
 * enforcement event across the user's accounts, newest first, unread ones
 * marked until opened. Reads the same /breaches endpoint as the toast and
 * acknowledges through the same call, so the badge, the toast and this list
 * never disagree.
 */
const LIMIT = 40;
const POLL_MS = 60_000;

function when(iso) {
  try {
    const d = new Date(iso);
    // "Same day" on the user's calendar, not the device's: the two differ
    // whenever the profile zone is not where the laptop is.
    const sameDay = dayKey(d) === dayKey(new Date());
    return d.toLocaleString('en-GB', { ...(sameDay ? {} : { day: 'numeric', month: 'short' }), hour: '2-digit', minute: '2-digit', hour12: false, timeZone: getUserZone() });
  } catch { return ''; }
}
function ruleName(b) {
  return ruleNameOf(b.ruleSlug || b.breachType);
}
function toneOf(b) {
  const s = String(b.severity || '').toLowerCase();
  if (s === 'critical' || s === 'high') return 'red';
  if (s === 'warning' || s === 'medium') return 'amber';
  return 'mint';
}

export default function NotificationPanel() {
  const { session } = useAuth();
  const { accounts } = useTradingAccounts();
  const { unreadBreaches, refresh } = useGuard();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  const accessToken = session?.access_token;
  const nameOf = (id) => accounts.find((a) => a.id === id)?.name || '';

  const load = useCallback(async (signal) => {
    if (!accessToken) return;
    try {
      const list = await fetchBreaches({ accessToken, limit: LIMIT, signal });
      if (!signal?.aborted) setItems(list || []);
    } catch { if (!signal?.aborted) setItems((cur) => cur ?? []); }
  }, [accessToken]);

  useEffect(() => {
    if (!open) return undefined;
    const ctrl = new AbortController();
    load(ctrl.signal);
    const id = setInterval(() => load(ctrl.signal), POLL_MS);
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { ctrl.abort(); clearInterval(id); document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open, load]);

  const openItem = async (b) => {
    setOpen(false);
    if (!b.acknowledgedAt) {
      setItems((cur) => (cur ?? []).map((x) => (x.id === b.id ? { ...x, acknowledgedAt: new Date().toISOString() } : x)));
      acknowledgeBreaches({ accessToken, ids: [b.id] }).then(() => refresh()).catch(() => {});
    }
    navigate(b.tradeUid ? `/dashboard/trades/${encodeURIComponent(b.tradeUid)}` : '/dashboard/live');
  };

  const markAll = async () => {
    setBusy(true);
    try {
      await acknowledgeBreaches({ accessToken, all: true });
      setItems((cur) => (cur ?? []).map((x) => (x.acknowledgedAt ? x : { ...x, acknowledgedAt: new Date().toISOString() })));
      await refresh();
    } catch { /* the badge will catch up on the next poll */ } finally { setBusy(false); }
  };

  return (
    <div ref={ref} style={sx('position:relative;flex:none')}>
      <button type="button" className="hdr-bell" aria-haspopup="dialog" aria-expanded={open} aria-label={unreadBreaches ? `${unreadBreaches} unread notifications` : 'Notifications'} onClick={() => setOpen((o) => !o)} style={sx('position:relative;display:grid;place-items:center;width:34px;height:34px;border:1px solid var(--line);border-radius:9px;background:var(--surface-2);color:var(--ink-3)', open ? { borderColor: 'var(--line-strong)', color: 'var(--ink)' } : {})}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4a5.2 5.2 0 00-5.2 5.2c0 5-2 6.3-2 6.3h14.4s-2-1.3-2-6.3A5.2 5.2 0 0012 4z" /><path d="M10.2 18.4a2 2 0 003.6 0" /></svg>
        {unreadBreaches > 0 && <span style={sx('position:absolute;top:6px;right:7px;width:6px;height:6px;border-radius:50%;background:var(--red-solid)')} />}
      </button>

      {open && (
        <div role="dialog" aria-label="Notifications" data-tgx-notifpanel="1" style={sx('position:absolute;top:calc(100% + 8px);right:0;z-index:60;width:400px;max-width:calc(100vw - 30px);border:1px solid var(--line);border-radius:18px;background:var(--surface);box-shadow:var(--shadow-pop);overflow:hidden;animation:tgxSlide .16s ease-out')}>
          <div style={sx('display:flex;align-items:center;gap:10px;padding:13px 16px;border-bottom:1px solid var(--line)')}>
            <span style={sx("font:600 14px/1.2 'Space Grotesk',sans-serif")}>Notifications</span>
            {unreadBreaches > 0 && <span style={sx("font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.06em;padding:4px 7px;border-radius:999px;background:var(--red-tint);color:var(--red)")}>{unreadBreaches} NEW</span>}
            <span style={{ flex: 1 }} />
            {unreadBreaches > 0 && <button type="button" disabled={busy} onClick={markAll} style={sx('padding:0;border:0;background:none;font-size:12px;font-weight:600;color:var(--ink-3);text-decoration:underline')}>{busy ? 'Marking…' : 'Mark all read'}</button>}
          </div>

          <div style={sx('max-height:min(60vh,520px);overflow-y:auto')}>
            {items === null ? (
              [0, 1, 2].map((i) => <div key={i} style={sx('height:64px;border-bottom:1px solid var(--line);background:var(--surface-2);animation:tgxPulse 1.4s ease-in-out infinite')} />)
            ) : items.length === 0 ? (
              <div style={sx('padding:34px 20px;text-align:center')}>
                <div style={sx('font-size:13.5px;font-weight:600')}>Nothing yet</div>
                <p style={sx('margin:6px auto 0;font-size:12.5px;line-height:1.55;color:var(--ink-3);max-width:34ch')}>Your trades and every time a rule fires or the guard acts land here, and stay.</p>
              </div>
            ) : items.map((b) => {
              /* Trades are a record, not something to act on: the bell's count
                 leaves them out, so they are not marked unread here either. */
              const unread = !b.acknowledgedAt && String(b.severity).toLowerCase() !== 'info'; const tone = toneOf(b); const acct = nameOf(b.tradingAccountId);
              const v = notifView(b);
              const trade = v.kind !== 'alert';
              /* Unread is a dot and a heavier title, not a tinted row: with a
                 day of trades every row was unread, so the whole panel went
                 green and the colour stopped meaning anything. Colour is kept
                 for what it says — a loss, a gain, a rule that fired. */
              return (
                <button key={b.id} type="button" className="ntf-row" onClick={() => openItem(b)} style={sx('width:100%;display:flex;align-items:flex-start;gap:12px;padding:12px 16px;border:0;border-bottom:1px solid var(--line);text-align:left;color:var(--ink);background:transparent')}>
                  <IconDot name={v.kind === 'closed' ? 'check' : v.kind === 'opened' ? 'trades' : tone === 'mint' ? 'bell' : 'alert'} tone={trade ? 'neutral' : tone} size={32} />
                  <span style={sx('flex:1;min-width:0')}>
                    <span style={sx('display:flex;align-items:baseline;gap:8px')}>
                      <span style={sx('flex:1;min-width:0;font-size:13.5px;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis', { fontWeight: unread ? 700 : 600 })}>{trade ? v.title : ruleName(b)}</span>
                      {v.amount && <span style={sx("flex:none;font:700 13.5px/1.35 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums", { color: v.amountTone === 'neutral' ? 'var(--ink)' : `var(--${v.amountTone})` })}>{v.amount}</span>}
                    </span>
                    {trade ? (
                      <span style={sx('display:block;margin-top:2px;font-size:12px;line-height:1.5;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis')}>{[acct, v.detail].filter(Boolean).join(' · ')}</span>
                    ) : (
                      <span style={sx('display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:2px;font-size:12.5px;line-height:1.5;color:var(--ink-2)')}>{acct ? `${acct} · ` : ''}{symbolsInText(b.message)}</span>
                    )}
                    <span style={sx('display:flex;align-items:center;gap:6px;margin-top:4px;font-size:11.5px;color:var(--ink-faint);font-variant-numeric:tabular-nums')}>
                      {unread && <span aria-label="Unread" style={sx('width:6px;height:6px;border-radius:50%;background:var(--mint-solid)')} />}
                      {when(b.createdAt)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div style={sx('display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 16px;background:var(--surface-2);border-top:1px solid var(--line)')}>
            <span style={sx('font-size:11.5px;color:var(--ink-3)')}>Trades and rule alerts, across all your accounts.</span>
            <Link to="/dashboard/alerts" onClick={() => setOpen(false)} style={sx('font-size:12px;font-weight:700;color:var(--mint);text-decoration:none;white-space:nowrap')}>Alert settings →</Link>
          </div>
        </div>
      )}
    </div>
  );
}
