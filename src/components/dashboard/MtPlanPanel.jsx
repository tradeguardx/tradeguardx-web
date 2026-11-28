import { useState } from 'react';
import { Link } from 'react-router-dom';
import { openBillingPortal } from '../../api/paymentsApi';
import { MtPlanPicker } from './MtConnectFlow';
import { getUserZone } from '../../lib/userZone';
import { sx } from './shell/sx';

/**
 * A MetaTrader account's plan, for Overview and Plan & billing (owner,
 * 28 Nov 2026: pay first, then connect; MT shows MT pricing only).
 *
 * Each MT account is its own seat (user-service `mtSeat`), never the crypto
 * plan. No seat → the MT prices. Paid → what it is, when it renews or ends,
 * the next step (connect) and the Dodo portal to manage or cancel.
 */

function day(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: getUserZone() });
}

export default function MtPlanPanel({ account, accessToken, connected = false }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const seat = account?.mtSeat ?? null;
  const card = sx('border:1px solid var(--line);border-radius:14px;background:var(--surface);padding:16px 18px');
  const name = account?.name || 'this account';

  if (!seat || seat.state === 'none' || seat.state === 'ended') {
    const ended = seat?.state === 'ended';
    return (
      <div style={card}>
        {ended && (
          <p role="status" style={sx('margin:0 0 12px;font-size:12.5px;color:var(--red)')}>
            The plan for {name} ended{day(seat.periodEnd) ? ` on ${day(seat.periodEnd)}` : ''}. Nothing is protecting it. Your rules are saved.
          </p>
        )}
        <MtPlanPicker accountId={account?.id} accessToken={accessToken} />
      </div>
    );
  }

  const until = day(seat.periodEnd);
  const what = seat.state === 'pass'
    ? { title: '3-day pass', sub: until ? `Ends ${until}` : 'The 3 days start when MetaTrader connects' }
    : seat.state === 'ending'
      ? { title: 'MetaTrader plan · cancelled', sub: until ? `Protected until ${until}, then the guard switches off on this account` : 'Protected to the end of the period' }
      : { title: 'MetaTrader plan · active', sub: until ? `Renews ${until}` : 'Active' };

  const manage = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await openBillingPortal({ accessToken });
      const url = r?.url ?? r?.portalUrl ?? r?.link;
      if (url) window.location.assign(url);
      else setErr('Could not open billing. Try again.');
    } catch (e) {
      setErr(e?.message || 'Could not open billing. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={card}>
      <div style={sx('display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap')}>
        <div>
          <div style={sx('font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3)')}>{name}</div>
          <div style={sx('margin-top:4px;font-size:15px;font-weight:700;color:var(--ink)')}>{what.title}</div>
          <div style={sx('margin-top:2px;font-size:12.5px;color:var(--ink-2)')}>{what.sub}</div>
        </div>
        <div style={sx('display:flex;gap:8px;flex-wrap:wrap')}>
          {!connected && (
            <Link to="/dashboard/connect" style={sx('padding:10px 14px;border-radius:10px;background:var(--ink);color:var(--surface);font-size:13px;font-weight:700;text-decoration:none')}>Connect MetaTrader</Link>
          )}
          {seat.state !== 'pass' && (
            <button type="button" onClick={manage} disabled={busy} style={sx('padding:9px 13px;border:1px solid var(--line-strong);border-radius:9px;background:var(--surface-2);color:var(--ink);font-size:12.5px;font-weight:700;cursor:pointer')}>
              {busy ? 'Opening…' : 'Manage or cancel'}
            </button>
          )}
        </div>
      </div>
      {err && <p role="alert" style={sx('margin:8px 0 0;font-size:12px;color:var(--red)')}>{err}</p>}
    </div>
  );
}
