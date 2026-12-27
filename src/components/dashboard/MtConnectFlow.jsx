import { useCallback, useEffect, useRef, useState } from 'react';
import { getMtConnectStatus, relinkMt, startMtConnect } from '../../api/exchangeCredentialsApi';
import { clearMtBrokerHint, peekMtBrokerHint } from '../../lib/mtBrokers';
import { Link } from 'react-router-dom';
import { sx } from './shell/sx';
import { SetupWithMeOnError } from './SetupWithMe';
import MtConnectedProof from './MtConnectedProof';
import MtBrokerServerPicker from './MtBrokerServerPicker';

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
/* How long MetaApi gets to set up the terminal before "Start over" is offered
   (owner, 28 Nov 2026). Polling carries on past it: it may still connect. */
const SETUP_WAIT_MS = 10 * 60_000;
/*
 * Each status check is one indexed row read in our database plus one MetaApi
 * call (owner, 28 Nov 2026: keep database load down). Every 4 s while the
 * password page is open or the terminal has just started, so the screen still
 * moves the moment it connects; every 10 s once MetaApi has been setting up
 * for 2 minutes; every 30 s while the tab is in the background.
 */
const SLOW_AFTER_MS = 2 * 60_000;
const SLOW_POLL_MS = 10_000;
const HIDDEN_POLL_MS = 30_000;
function pollDelay(p) {
  try { if (typeof document !== 'undefined' && document.hidden) return HIDDEN_POLL_MS; } catch { /* ignore */ }
  if (p?.startingAt && nowMs() - p.startingAt > SLOW_AFTER_MS) return SLOW_POLL_MS;
  return POLL_MS;
}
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
/*
 * The server picked before a "needs a plan" refusal (owner, 7 Dec 2026: pick
 * the server, Continue, see pricing). Kept per account so the trader comes
 * back from checkout to the same server and only has to press Continue.
 */
const chosenKey = (accountId) => `tgx_mt_chosen_server_v1:${accountId}`;
function loadChosen(accountId) {
  try {
    const raw = localStorage.getItem(chosenKey(accountId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function saveChosen(accountId, v) {
  try {
    if (v) localStorage.setItem(chosenKey(accountId), JSON.stringify(v));
    else localStorage.removeItem(chosenKey(accountId));
  } catch {
    /* private mode: they pick it again */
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


/*
 * `preview` (connect first, owner 4 Dec 2026): the account already connected
 * without a plan. `onPreview(preview)` is called when the login works and no
 * plan covers the account yet; the card then offers the plan
 * (`onChoosePlan`).
 */
/* freeTrialNext: connected and the free trial is still to be started (8 Dec
   2026), so the button after the proof names that step. */
export default function MtConnectFlow({ accountId, accessToken, onConnected, onPreview, onChoosePlan, onPreviewNext, preview: preview0 = null, disabled = false, note = null, freeTrialNext = false, userId = null }) {
  const [previewData, setPreviewData] = useState(preview0);
  const pending0 = loadPending(accountId);
  const [chosen0] = useState(() => loadChosen(accountId));
  const [platform, setPlatform] = useState(MT4_ENABLED ? (pending0?.platform ?? chosen0?.platform ?? 'mt5') : 'mt5');
  const [server, setServer] = useState(pending0?.server ?? chosen0?.server ?? '');
  /* A broker picked in the venue picker ("Exness") names the broker in the
     placeholder. It is not typed into the box: with no server list (owner,
     3 Dec 2026) the box must hold the exact server, never just a brand. */
  /* The broker picked on the first screen (owner, 5 Dec 2026: never ask
     twice). Kept until the account connects, so a reload or Back/Next
     still opens on that broker's servers. */
  const [brokerHint] = useState(() => peekMtBrokerHint());
  const [pending, setPending] = useState(pending0); // { metaApiAccountId, link, platform, server, startedAt }
  const [phase, setPhase] = useState(preview0 ? 'preview' : pending0 ? 'awaiting_password' : 'form');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null); // { message, suggestions? , code? }
  const timer = useRef(null);
  const alive = useRef(true);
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
        clearMtBrokerHint();
        saveChosen(accountId, null);
        setPhase('connected');
        savePending(accountId, null);
        setPending(null);
        onConnected?.(s.connection);
        return;
      }
      if (s.state === 'preview') {
        clearMtBrokerHint();
        // The login works; no plan yet, so the terminal is stopped again.
        setPreviewData(s.preview);
        setPhase('preview');
        savePending(accountId, null);
        setPending(null);
        onPreview?.(s.preview);
        return;
      }
      if (s.state === 'broker_login_failed' || s.state === 'failed') {
        setPhase(s.state);
        setError({ message: s.message });
        return;
      }
      if (s.state === 'starting' && !p.startingAt) {
        p.startingAt = nowMs();
        savePending(accountId, p);
        setPending({ ...p });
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
    timer.current = setTimeout(() => pollRef.current?.(p), pollDelay(p));
  }, [accessToken, accountId, onConnected, onPreview]);
  useEffect(() => { pollRef.current = poll; }, [poll]);

  // Back to the tab: check at once rather than waiting out the background delay.
  const pendingRef = useRef(pending);
  useEffect(() => { pendingRef.current = pending; }, [pending]);
  useEffect(() => {
    const onVisible = () => {
      if (document.hidden || !pendingRef.current || !timer.current) return;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => pollRef.current?.(pendingRef.current), 0);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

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
        const p = { metaApiAccountId: r.metaApiAccountId, link: null, resumed: true, platform, server: server.trim(), startedAt: nowMs(), startingAt: nowMs() };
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
      const code = e?.details?.error?.code;
      if (code === 'MT_SEAT_REQUIRED') {
        // This account needs its plan first: go straight to pricing with the
        // server remembered, instead of a refusal under the button (owner,
        // 7 Dec 2026). Back from checkout, Continue connects it.
        saveChosen(accountId, { platform, server: server.trim() });
        if (onChoosePlan) {
          onChoosePlan();
          return;
        }
      }
      setError({ message: e?.message || 'Could not start the connection. Try again.', code, suggestions: e?.details?.error?.suggestions });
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
      const p = { ...pending, link: r.configurationLink, resumed: false, startedAt: nowMs(), startingAt: null };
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

  const [clock, setClock] = useState(0);
  useEffect(() => {
    if (phase !== 'starting') return undefined;
    const tick = () => setClock(nowMs());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [phase]);
  const left = pending?.startingAt && clock ? Math.max(0, SETUP_WAIT_MS - (clock - pending.startingAt)) : SETUP_WAIT_MS;
  const overdue = left === 0;
  const mmss = `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}`;

  const reset = () => {
    clearTimeout(timer.current);
    savePending(accountId, null);
    setPending(null);
    setPhase('form');
    setError(null);
  };

  const card = sx('border:1px solid var(--line);border-radius:14px;background:var(--surface);padding:16px 18px');
  const primary = (on) => sx('padding:11px 16px;border-radius:10px;font-size:13px;font-weight:700', { border: `1px solid ${on ? 'var(--ink)' : 'var(--surface-3)'}`, background: on ? 'var(--ink)' : 'var(--surface-3)', color: on ? 'var(--surface)' : 'var(--ink-3)', cursor: on ? 'pointer' : 'default' });
  const ghost = sx('padding:9px 13px;border:1px solid var(--line-strong);border-radius:9px;background:var(--surface-2);color:var(--ink);font-size:12.5px;font-weight:700;cursor:pointer');

  if (phase === 'preview') {
    return (
      <MtConnectedProof
        preview={previewData}
        /* In setup the rules come before the plan (owner, 27 Dec 2026): the
           connected account leads on to them, not straight to pricing. */
        action={onPreviewNext ? (
          <button type="button" onClick={onPreviewNext} style={primary(true)}>Set your rules →</button>
        ) : onChoosePlan ? (
          <button type="button" onClick={onChoosePlan} style={primary(true)}>{freeTrialNext ? 'Start your free trial →' : 'Choose your plan →'}</button>
        ) : null}
      />
    );
  }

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

  /* Shown under the Connect button while on step 1 (owner, 5 Dec 2026: a
     refused Connect looked like nothing happened — the message was below
     steps 2 and 3), and at the bottom once a connection is under way. */
  const errorBox = (
    <>
      {error?.code === 'MT_SEAT_REQUIRED' && (
      /* Connect first is one free connection per person (4 Dec 2026): a
         second MetaTrader account, or connect-first switched off, needs
         its plan first. */
      <div role="alert" style={sx('padding:12px 14px;border:1px solid var(--amber-line, var(--line-strong));border-radius:10px;background:var(--amber-tint, var(--surface-2));font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>
        <strong style={sx('color:var(--ink)')}>Not connected yet.</strong> This MetaTrader account needs a plan before it can connect. {onChoosePlan ? (
          <button type="button" onClick={onChoosePlan} style={sx('padding:0;border:0;background:none;color:var(--ink);font-weight:700;text-decoration:underline;cursor:pointer')}>Choose a plan</button>
        ) : <Link to="/dashboard/setup" style={sx('color:var(--ink);font-weight:700')}>Choose a plan</Link>}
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
        {/* A failed MT5 login is the moment people give up (owner, 10 Dec 2026). */}
        <SetupWithMeOnError venueName="MetaTrader" userId={userId} errorTitle={String(error.message || 'Could not connect').slice(0, 90)} />
      </div>
    )}
    </>
  );

  return (
    <div style={sx('display:flex;flex-direction:column;gap:9px')}>
      {stepCard(1, 'Choose your platform and broker server', (
        <>
          {note}
          {/* Broker → MT5/MT4 → server, as cards and chips (owner, 4 Dec 2026). */}
          <MtBrokerServerPicker
            accessToken={accessToken}
            accountId={accountId}
            platform={platform}
            setPlatform={setPlatform}
            server={server}
            setServer={setServer}
            brokerHint={brokerHint}
            mt4Enabled={MT4_ENABLED}
            disabled={disabled}
          />
          <div style={sx('display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:16px')}>
            {/* "Continue", not "Connect" (owner, 7 Dec 2026): an account that
                needs its plan first goes on to pricing from here. */}
            <button type="button" onClick={onConnect} disabled={busy || disabled || !server.trim()} style={primary(!busy && !disabled && !!server.trim())}>
              {busy ? 'Starting…' : server.trim() ? `Continue with ${server.trim()} →` : 'Pick your server to continue'}
            </button>
            <span data-mt-trust style={sx('font-size:12px;line-height:1.5;color:var(--ink-3)')}>
              🔒 Your password goes to MetaApi, never to us · A trading password can&rsquo;t withdraw · Disconnect anytime
            </span>
          </div>
          {!pending && error && <div style={sx('margin-top:12px')}>{errorBox}</div>}
        </>
      ))}

      {stepCard(2, 'Log in on MetaApi’s secure page', (
        <>
          <p style={sx('margin:0;font-size:12.5px;line-height:1.6;color:var(--ink-2);max-width:74ch')}>
            Enter your account number and <strong>trading (master) password</strong> on MetaApi&rsquo;s secure page. We never see it. Not the investor password: that one can only read, so we couldn&rsquo;t close a trade for you.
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
          {!overdue ? (
            <div role="status" aria-live="polite">
              <div style={sx('display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap')}>
                <span style={sx('font-size:13.5px;font-weight:700;color:var(--ink)')}>MetaApi is setting things up for you. Please wait.</span>
                <span style={sx("font:700 20px/1 'JetBrains Mono',monospace;color:var(--ink);font-variant-numeric:tabular-nums")} aria-label={`${mmss} left`}>{mmss}</span>
              </div>
              <div aria-hidden style={sx('margin-top:10px;height:6px;border-radius:999px;background:var(--surface-3);overflow:hidden')}>
                <div style={sx('height:100%;border-radius:999px;background:var(--mint-solid);transition:width 1s linear', { width: `${Math.round(((SETUP_WAIT_MS - left) / SETUP_WAIT_MS) * 100)}%` })} />
              </div>
              <p style={sx('margin:10px 0 0;font-size:12.5px;line-height:1.6;color:var(--ink-2)')}>
                {pending?.resumed ? 'Reconnecting with your saved login.' : 'Your login is saved.'} MetaApi is starting a secure MetaTrader terminal and logging in to your broker — this can take up to 10 minutes. This page moves on by itself the moment it connects.
              </p>
            </div>
          ) : (
            <div role="alert">
              <p style={sx('margin:0;font-size:13.5px;font-weight:700;color:var(--ink)')}>This is taking longer than it should.</p>
              <p style={sx('margin:6px 0 0;font-size:12.5px;line-height:1.6;color:var(--ink-2)')}>
                Your broker has not answered MetaApi yet. Check the server name and your trading password, then start over. We are still trying in the background — if it connects, this page moves on by itself.
              </p>
              <div style={sx('display:flex;flex-wrap:wrap;gap:8px;margin-top:12px')}>
                <button type="button" onClick={reset} style={primary(true)}>Start over</button>
                <button type="button" onClick={onReenter} disabled={busy} style={ghost}>Enter login again</button>
              </div>
            </div>
          )}
        </>
      ))}

      {pending && errorBox}
    </div>
  );
}
