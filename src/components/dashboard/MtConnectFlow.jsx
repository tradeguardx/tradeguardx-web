import { useCallback, useEffect, useRef, useState } from 'react';
import { getMtConnectStatus, relinkMt, searchMtServers, startMtConnect } from '../../api/exchangeCredentialsApi';
import { Link } from 'react-router-dom';
import { sx } from './shell/sx';

/**
 * Connect a MetaTrader 4/5 account (MT_SPEC.md §2, owner decisions 28 Nov 2026).
 *
 *   1. Here: MT4 or MT5, and the broker SERVER name.
 *   2. MetaApi's own secure page (new tab): the trader types login + password.
 *      We never see the password — that is the trust line on this screen.
 *   3. Back here: MetaApi has no "return to" link, so this page polls our
 *      status endpoint until the account is connected, and shows each stage.
 *
 * The pending connection is remembered per account in sessionStorage, so a
 * reload or a tab switch on a phone picks up where it was.
 *
 * Errors come from the server already worded for the trader (wrong server with
 * suggestions, wrong password, one-time-password login on, plan required, too
 * many attempts). Server suggestions are tappable.
 */

/*
 * Both platforms offered (owner, 28 Nov 2026 — reversed an MT5-first plan the
 * same day). The switch stays so MT4 can be hidden again without code
 * changes; user-service has the matching MT_ALLOW_MT4.
 */
export const MT4_ENABLED = true;

const POLL_MS = 4000;
const POLL_GIVE_UP_MS = 20 * 60_000;
const storeKey = (accountId) => `tgx.mt.pending.${accountId}`;
/* Event-time clock, kept outside the component (never read during render). */
const nowMs = () => Date.now();

function loadPending(accountId) {
  try {
    const raw = sessionStorage.getItem(storeKey(accountId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function savePending(accountId, v) {
  try {
    if (v) sessionStorage.setItem(storeKey(accountId), JSON.stringify(v));
    else sessionStorage.removeItem(storeKey(accountId));
  } catch {
    /* private mode: state lives in memory only */
  }
}


export default function MtConnectFlow({ accountId, accessToken, onConnected, disabled = false, note = null }) {
  const pending0 = loadPending(accountId);
  const [platform, setPlatform] = useState(MT4_ENABLED ? (pending0?.platform ?? 'mt5') : 'mt5');
  const [server, setServer] = useState(pending0?.server ?? '');
  const [pending, setPending] = useState(pending0); // { metaApiAccountId, link, platform, server, startedAt }
  const [phase, setPhase] = useState(pending0 ? 'awaiting_password' : 'form');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null); // { message, suggestions? , code? }
  const timer = useRef(null);
  const alive = useRef(true);
  /* Server-name suggestions from MetaApi's broker catalogue, as the trader types. */
  const [suggestions, setSuggestions] = useState([]);
  useEffect(() => {
    const q = server.trim();
    if (q.length < 2 || !accessToken) return undefined;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      searchMtServers({ accessToken, accountId, platform, q, signal: ctrl.signal })
        .then((list) => setSuggestions(list.some((x) => x.server === q) && list.length === 1 ? [] : list))
        .catch(() => {});
    }, 300);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [server, platform, accessToken, accountId]);
  /* poll re-schedules itself; through a ref so the callback need not name itself. */
  const pollRef = useRef(null);

  // Set true on (re)mount too: StrictMode mounts twice, and a cleanup-only
  // effect left alive=false for good, so polling stopped after one tick.
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; clearTimeout(timer.current); };
  }, []);

  /*
   * MetaApi's secure page sits INSIDE this page (owner, 28 Nov 2026). In a
   * new tab it ended on "configured successfully" with no way back — MetaApi
   * has no return URL — so people were stranded there. Framed, the trader
   * never leaves us: the frame closes by itself once the status check sees
   * the password saved. The password still goes to MetaApi, not to us. A
   * new-tab link stays as the fallback.
   */
  const [embedOpen, setEmbedOpen] = useState(Boolean(pending0));
  const openLink = () => {
    setEmbedOpen(true);
  };

  const poll = useCallback(async (p) => {
    if (!alive.current || !p) return;
    if (nowMs() - (p.startedAt ?? nowMs()) > POLL_GIVE_UP_MS) {
      setPhase('form');
      setError({ message: 'That took too long. Start again — it only takes a minute.' });
      savePending(accountId, null);
      setPending(null);
      return;
    }
    try {
      const s = await getMtConnectStatus({ accessToken, accountId, metaApiAccountId: p.metaApiAccountId });
      if (!alive.current) return;
      if (s.state === 'connected') {
        setPhase('connected');
        savePending(accountId, null);
        setPending(null);
        onConnected?.(s.connection);
        return;
      }
      if (s.state === 'broker_login_failed' || s.state === 'failed') {
        setPhase(s.state);
        setError({ message: s.message });
        return;
      }
      setPhase(s.state);
    } catch (e) {
      if (!alive.current) return;
      if (e?.status === 404) {
        savePending(accountId, null);
        setPending(null);
        setPhase('form');
        return;
      }
      /* transient: keep polling */
    }
    timer.current = setTimeout(() => pollRef.current?.(p), POLL_MS);
  }, [accessToken, accountId, onConnected]);
  useEffect(() => { pollRef.current = poll; }, [poll]);

  // Resume a connection started before a reload.
  useEffect(() => {
    if (!pending0) return undefined;
    const t = setTimeout(() => pollRef.current?.(pending0), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = async (transactionId) => {
    setBusy(true);
    setError(null);
    try {
      const r = await startMtConnect({ accessToken, accountId, platform, server: server.trim(), transactionId });
      if (r.state === 'resuming') {
        // A reconnect: MetaApi still holds the login, so its paused terminal
        // restarts. No password page, no new-account cost (user-service).
        const p = { metaApiAccountId: r.metaApiAccountId, link: null, resumed: true, platform, server: server.trim(), startedAt: nowMs() };
        savePending(accountId, p);
        setPending(p);
        setPhase('starting');
        clearTimeout(timer.current);
        timer.current = setTimeout(() => poll(p), POLL_MS);
        return;
      }
      if (r.state === 'detecting') {
        // MetaApi is still reading the broker's settings: same request again shortly.
        setPhase('detecting');
        timer.current = setTimeout(() => start(r.transactionId), Math.min(Math.max(r.retryAfterSec, 3), 60) * 1000);
        return;
      }
      const p = { metaApiAccountId: r.metaApiAccountId, link: r.configurationLink, platform, server: server.trim(), startedAt: nowMs() };
      savePending(accountId, p);
      setPending(p);
      setPhase('awaiting_password');
      openLink();
      clearTimeout(timer.current);
      timer.current = setTimeout(() => poll(p), POLL_MS);
    } catch (e) {
      setPhase('form');
      setError({ message: e?.message || 'Could not start the connection. Try again.', code: e?.details?.error?.code, suggestions: e?.details?.error?.suggestions });
    } finally {
      setBusy(false);
    }
  };

  const onConnect = () => {
    if (busy || disabled || !server.trim()) return;
    start(undefined);
  };

  const onReenter = async () => {
    if (!pending) return;
    setBusy(true);
    setError(null);
    try {
      const r = await relinkMt({ accessToken, accountId, metaApiAccountId: pending.metaApiAccountId });
      const p = { ...pending, link: r.configurationLink, resumed: false, startedAt: nowMs() };
      savePending(accountId, p);
      setPending(p);
      setPhase('awaiting_password');
      openLink();
      clearTimeout(timer.current);
      timer.current = setTimeout(() => poll(p), POLL_MS);
    } catch (e) {
      setError({ message: e?.message || 'Could not open the secure page. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    clearTimeout(timer.current);
    savePending(accountId, null);
    setPending(null);
    setPhase('form');
    setError(null);
  };

  const card = sx('border:1px solid var(--line);border-radius:14px;background:var(--surface);padding:16px 18px');
  const label = sx('display:block;font-size:11.5px;font-weight:600;color:var(--ink-2);margin-bottom:6px');
  const input = sx("width:100%;padding:11px 13px;border-radius:10px;background:var(--surface-2);color:var(--ink);border:1px solid var(--line-strong);font:400 13px/1.3 'JetBrains Mono',monospace");
  const primary = (on) => sx('padding:11px 16px;border-radius:10px;font-size:13px;font-weight:700', { border: `1px solid ${on ? 'var(--ink)' : 'var(--surface-3)'}`, background: on ? 'var(--ink)' : 'var(--surface-3)', color: on ? 'var(--surface)' : 'var(--ink-3)', cursor: on ? 'pointer' : 'default' });
  const ghost = sx('padding:9px 13px;border:1px solid var(--line-strong);border-radius:9px;background:var(--surface-2);color:var(--ink);font-size:12.5px;font-weight:700;cursor:pointer');

  if (phase === 'connected') {
    return (
      <div style={sx(card, { border: '1px solid var(--mint-line)', background: 'var(--mint-tint)' })}>
        <div style={sx('font-size:14px;font-weight:700;color:var(--mint)')}>Connected — protection is on</div>
        <p style={sx('margin:6px 0 0;font-size:12.5px;color:var(--ink-2)')}>We are watching this MetaTrader account live, on every device you trade from.</p>
      </div>
    );
  }

  /* The same step cards as every other venue's connect step (ConnectKeyFlow):
     one card per step, the current one outlined, finished ones ticked. */
  const atStep = !pending && phase !== 'detecting' ? 1 : phase === 'starting' ? 3 : 2;
  const stepCard = (n, title, body) => {
    const open = atStep === n;
    const done = atStep > n;
    return (
      <div key={n} style={sx(
        'border-radius:15px;overflow:hidden',
        open
          ? { border: '1.5px solid var(--ink)', background: 'var(--surface)', boxShadow: 'var(--shadow-card)' }
          : done
            ? { border: '1px solid var(--mint-line)', background: 'var(--surface)' }
            : { border: '1px solid var(--line)', background: 'var(--surface-2)' },
      )}>
        <div className="cx-head" aria-current={open ? 'step' : undefined}>
          <span className="cx-step__n" style={sx("flex:none;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font:600 12.5px/1 'Space Grotesk',sans-serif", {
            background: done ? 'var(--mint-solid)' : open ? 'var(--ink)' : 'var(--surface-3)',
            color: done ? 'var(--on-mint)' : open ? 'var(--surface)' : 'var(--ink-3)',
            boxShadow: open && !done ? '0 0 0 4px var(--mint-tint)' : 'none',
          })}>{done ? '✓' : n}</span>
          <span style={sx('flex:1;min-width:0;font-size:14.5px;font-weight:600;letter-spacing:-.005em', done ? { color: 'var(--ink-3)' } : {})}>{title}</span>
          {done && <span style={sx('flex:none;font-size:11.5px;font-weight:700;color:var(--mint)')}>Done</span>}
        </div>
        {open && <div className="cx-body">{body}</div>}
      </div>
    );
  };

  return (
    <div style={sx('display:flex;flex-direction:column;gap:9px')}>
      {stepCard(1, 'Choose your platform and broker server', (
        <>
          {note}
          {MT4_ENABLED && (<>
          <span style={sx(label, 'margin-top:12px')}>Platform</span>
          <div style={sx('display:flex;gap:8px;margin-bottom:14px')}>
            {['mt5', 'mt4'].map((p) => (
              <button key={p} type="button" onClick={() => setPlatform(p)} disabled={disabled}
                style={sx('flex:1;padding:10px 12px;border-radius:10px;font-size:13px;font-weight:700;cursor:pointer', platform === p ? { border: '1.5px solid var(--ink)', background: 'var(--surface-2)', color: 'var(--ink)' } : { border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--ink-3)' })}>
                {p.toUpperCase()}
              </button>
            ))}
          </div>
          </>)}
          <label htmlFor="mt-server" style={label}>Broker server</label>
          <input id="mt-server" value={server} onChange={(e) => setServer(e.target.value)} disabled={disabled} autoComplete="off" spellCheck={false} placeholder="Type your broker, e.g. Exness, IC Markets, XM" style={input} />
          {suggestions.length > 0 && server.trim().length >= 2 && (
            <ul role="listbox" aria-label="Matching servers" style={sx('list-style:none;margin:6px 0 0;padding:4px;max-height:220px;overflow:auto;border:1px solid var(--line-strong);border-radius:10px;background:var(--surface)')}>
              {suggestions.map((s) => (
                <li key={s.server}>
                  <button type="button" role="option" aria-selected={s.server === server} onClick={() => { setServer(s.server); setSuggestions([]); }}
                    style={sx('display:flex;justify-content:space-between;gap:10px;width:100%;padding:8px 10px;border:0;border-radius:7px;background:transparent;cursor:pointer;text-align:left;color:var(--ink)')}>
                    <span style={sx("font:500 13px 'JetBrains Mono',monospace")}>{s.server}</span>
                    <span style={sx('font-size:11.5px;color:var(--ink-3)')}>{s.broker}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p style={sx('margin:7px 0 0;font-size:12px;line-height:1.55;color:var(--ink-3)')}>
            Pick it from the list as you type, or copy it exactly as MetaTrader shows it on the login screen.
          </p>
          <div style={sx('margin-top:14px')}>
            <button type="button" onClick={onConnect} disabled={busy || disabled || !server.trim()} style={primary(!busy && !disabled && !!server.trim())}>
              {busy ? 'Starting…' : 'Connect with MetaTrader →'}
            </button>
          </div>
        </>
      ))}

      {stepCard(2, 'Log in on MetaApi’s secure page', (
        <>
          <p style={sx('margin:0;font-size:12.5px;line-height:1.6;color:var(--ink-2);max-width:74ch')}>
            Enter your account number and <strong>trading password</strong> on MetaApi&rsquo;s secure page, our connection partner. <strong>TradeGuardX never sees your password.</strong> Use the trading (master) password, not the investor one — that can only read, so we could not close a trade.
          </p>
          {phase === 'detecting' && (
            <p style={sx('margin:12px 0 0;font-size:12.5px;color:var(--ink-2)')}>Reading your broker&rsquo;s settings…</p>
          )}
          {phase === 'awaiting_password' && embedOpen && pending?.link && (
            <div style={sx('margin-top:14px;border:1px solid var(--line-strong);border-radius:12px;overflow:hidden;background:#fff')}>
              <div style={sx('display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid var(--line);background:var(--surface-2);font-size:11.5px;color:var(--ink-2)')}>
                <span><span aria-hidden>🔒</span> Secure page by MetaApi · <span style={sx("font:500 11.5px 'JetBrains Mono',monospace")}>app.metaapi.cloud</span></span>
                <a href={pending.link} target="_blank" rel="noreferrer noopener" style={sx('color:var(--ink-2);font-weight:700')}>Open in a new tab</a>
              </div>
              <iframe title="MetaApi secure login" src={pending.link} referrerPolicy="no-referrer" style={sx('display:block;width:100%;height:680px;border:0')} />
            </div>
          )}
          {phase === 'awaiting_password' && (
            <p style={sx('margin:12px 0 0;font-size:12px;line-height:1.55;color:var(--ink-3)')}>Enter your login on the secure page above. This moves on by itself once it is saved.</p>
          )}
          <div style={sx('display:flex;flex-wrap:wrap;gap:8px;margin-top:12px')}>
            {phase === 'awaiting_password' && !embedOpen && (
              <button type="button" onClick={() => setEmbedOpen(true)} style={ghost}>Show secure page</button>
            )}
            {phase === 'broker_login_failed' && (
              <button type="button" onClick={onReenter} disabled={busy} style={primary(!busy)}>{busy ? 'Opening…' : 'Enter login again'}</button>
            )}
            {pending && <button type="button" onClick={reset} style={ghost}>Start over</button>}
          </div>
        </>
      ))}

      {stepCard(3, 'Connecting to your broker', (
        <>
          {pending?.resumed ? (
            <p style={sx('margin:0;font-size:12.5px;line-height:1.6;color:var(--ink-2)')}>
              Reconnecting with your saved login — usually about a minute. Changed your password, or want a different account?{' '}
              <button type="button" onClick={onReenter} disabled={busy} style={sx('padding:0;border:0;background:none;color:var(--ink);font-weight:700;text-decoration:underline;cursor:pointer')}>Enter a login</button>
            </p>
          ) : (
            <p style={sx('margin:0;font-size:12.5px;line-height:1.6;color:var(--ink-2)')}>
              Your login is saved. MetaApi is starting a secure MetaTrader terminal for you and logging in to your broker. <strong>The first time can take up to 10 minutes.</strong> You can leave this page — protection switches on by itself the moment it connects.
            </p>
          )}
          <div style={sx('margin-top:12px')}><button type="button" onClick={reset} style={ghost}>Start over</button></div>
        </>
      ))}

      {error?.code === 'MT_SEAT_REQUIRED' && (
        /* Pay first: the plan step of setup comes before this one. */
        <div role="alert" style={sx('padding:12px 14px;border:1px solid var(--line-strong);border-radius:10px;background:var(--surface-2);font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>
          This MetaTrader account needs a plan before it can connect. <Link to="/dashboard/setup" style={sx('color:var(--ink);font-weight:700')}>Choose a plan</Link>
        </div>
      )}

      {error && error.code !== 'MT_SEAT_REQUIRED' && (
        <div role="alert" style={sx('padding:12px 14px;border:1px solid var(--red-line);border-radius:10px;background:var(--red-tint);font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>
          {error.message}
          {error.suggestions?.length ? (
            <div style={sx('display:flex;flex-wrap:wrap;gap:6px;margin-top:8px')}>
              {error.suggestions.map((s) => (
                <button key={s} type="button" onClick={() => { setServer(s); setError(null); }} style={sx("padding:5px 9px;border:1px solid var(--line-strong);border-radius:7px;background:var(--surface);font:500 12px 'JetBrains Mono',monospace;cursor:pointer")}>{s}</button>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
