import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTradingAccounts } from '../context/TradingAccountContext';
import { useGuard } from '../context/GuardContext';
import { useToast } from '../components/common/ToastProvider';
import { finishDeltaCallback } from '../api/deltaApi';
import {
  DELTA_ERRORS,
  beginDeltaConnect,
  clearDeltaFlow,
  deltaErrorKind,
  deltaErrorMessage,
  loadDeltaFlow,
} from '../lib/delta';
import { sx } from '../components/dashboard/shell/sx';
import { openSupport } from '../components/support/supportBus';

/*
 * /oauth/delta/callback (Delta OAuth partner flow, 22 Dec 2026).
 *
 * Delta sends the trader back here with ?code= (and &state=). The code is
 * short-lived and single-use, so it is posted at once, and once: the request
 * is shared per code (StrictMode runs effects twice). Delta's grant covers one
 * account, so there is no picker — a success lands straight back in setup.
 *
 * "Success" is only claimed when user-service says the account can actually
 * be enforced. A sign-in that connected nothing says so and offers the API
 * key, rather than toasting "we can close positions" over a dead connection.
 */

/** Send the trader to the key form of the same connect surface. */
const withKeyMode = (path) => `${path}${path.includes('?') ? '&' : '?'}delta=key`;

/* One request per code, across StrictMode's double effects and remounts. */
const inflight = new Map();
function postOnce(code, run) {
  if (!inflight.has(code)) inflight.set(code, run());
  return inflight.get(code);
}

function readArrival(search) {
  const params = new URLSearchParams(search);
  const code = params.get('code');
  if (params.get('error')) return { phase: 'error', error: { kind: 'denied' }, post: null };
  if (!code) return { phase: 'error', error: { kind: 'missing' }, post: null };
  const state = params.get('state') || loadDeltaFlow()?.state;
  if (!state) return { phase: 'error', error: { kind: 'state' }, post: null };
  return { phase: 'working', error: null, post: { code, state } };
}

const primary = (on) => sx('padding:11px 16px;border-radius:10px;font-size:13px;font-weight:700', { border: `1px solid ${on ? 'var(--ink)' : 'var(--surface-3)'}`, background: on ? 'var(--ink)' : 'var(--surface-3)', color: on ? 'var(--surface)' : 'var(--ink-3)', cursor: on ? 'pointer' : 'default' });

export default function DeltaCallbackPage() {
  const { session } = useAuth();
  const accessToken = session?.access_token;
  const { setSelectedTradingAccountId, refreshTradingAccounts } = useTradingAccounts();
  const { refresh } = useGuard();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [init] = useState(() => readArrival(location.search));
  const [phase, setPhase] = useState(init.phase); // working | error
  const [error, setError] = useState(init.error); // { kind, message? }
  const [restarting, setRestarting] = useState(false);
  const started = useRef(false);
  const flowRef = useRef(loadDeltaFlow());

  useEffect(() => {
    const post = init.post;
    if (!post || !accessToken || started.current) return;
    started.current = true;
    postOnce(post.code, () => finishDeltaCallback({ accessToken, code: post.code, state: post.state }))
      .then(async (d) => {
        const returnTo = flowRef.current?.returnTo ?? '/dashboard/connect';
        if (d?.tradingAccountId) setSelectedTradingAccountId?.(d.tradingAccountId);
        if (!d?.connected) {
          // Delta signed them in, but there is nothing on the account we can
          // enforce with. Keep the flow (for the key button) and say so.
          setError({ kind: 'notenforceable' });
          setPhase('error');
          return;
        }
        clearDeltaFlow();
        await refreshTradingAccounts?.();
        await refresh?.();
        if (d.enforcementReady) {
          toast.success('Delta connected', 'Your Delta Exchange account is connected. We can close positions on it now.');
        } else {
          // Connected, but the grant cannot close positions (e.g. trading was
          // not allowed). The dashboard already shows "Not protected"; the
          // toast must not contradict it.
          toast.info('Delta connected, but not protected', 'Delta did not allow trading, so we cannot close positions yet. Connect again and allow trading.');
        }
        /* Back into setup: say so, so setup opens on the revenge score rather
           than its first undone step (the score counts as done once the key
           is in, so a fresh load jumped straight to the plan; 27 Dec 2026). */
        navigate(/setup/.test(returnTo) ? `${returnTo}${returnTo.includes('?') ? '&' : '?'}connected=1` : returnTo, { replace: true });
      })
      .catch((e) => {
        setError({ kind: deltaErrorKind(e), message: deltaErrorMessage(e) });
        setPhase('error');
      });
  }, [accessToken, init.post, navigate, refresh, refreshTradingAccounts, setSelectedTradingAccountId, toast]);

  const retry = async () => {
    const flow = flowRef.current;
    if (!flow?.accountId) { navigate('/dashboard/connect', { replace: true }); return; }
    setRestarting(true);
    try {
      await beginDeltaConnect({ accessToken, accountId: flow.accountId, returnTo: flow.returnTo });
    } catch {
      setRestarting(false);
      navigate('/dashboard/connect', { replace: true });
    }
  };

  const copy = DELTA_ERRORS[error?.kind] ?? DELTA_ERRORS.missing;
  const body = error?.kind === 'other' ? error.message : copy.body;
  /* Where Delta's sign-in cannot be used, the way forward is the API key. */
  const keyFirst = error?.kind === 'notenforceable' || error?.kind === 'notopen';
  const useKey = () => {
    const returnTo = flowRef.current?.returnTo ?? '/dashboard/connect';
    clearDeltaFlow();
    navigate(withKeyMode(returnTo), { replace: true });
  };

  return (
    /* At the top of the page, not centred in a screen-tall box: inside the
       dashboard that put the card below the fold on a phone, under the tab
       bar (owner, 26 Dec 2026). */
    <div style={sx('display:grid;justify-items:center;padding:8px 0 24px')}>
      <div role={phase === 'error' ? 'alert' : 'status'} style={sx('width:100%;max-width:460px;padding:22px 22px;border:1px solid var(--line);border-radius:18px;background:var(--surface);box-shadow:var(--shadow-card)')}>
        {phase === 'working' ? (
          <>
            <h1 style={sx("margin:0;font:600 20px/1.3 'Space Grotesk',sans-serif;color:var(--ink)")}>Connecting Delta…</h1>
            <p style={sx('margin:8px 0 0;font-size:13px;line-height:1.6;color:var(--ink-2)')}>Finishing your sign-in with Delta. This takes a moment — don&rsquo;t close the tab.</p>
          </>
        ) : (
          <>
            <h1 style={sx("margin:0;font:600 20px/1.3 'Space Grotesk',sans-serif;color:var(--ink)")}>{copy.title}</h1>
            <p style={sx('margin:8px 0 0;font-size:13px;line-height:1.6;color:var(--ink-2)')}>{body}</p>
            <div style={sx('display:flex;gap:10px;flex-wrap:wrap;margin-top:18px')}>
              {error?.kind === 'inuse' ? (
                <button type="button" onClick={() => openSupport('My Delta account says it is already on another TradeGuardX login. Please help me move it to this one.')} style={primary(true)}>Get help</button>
              ) : keyFirst ? (
                <button type="button" onClick={useKey} style={primary(true)}>Connect with an API key</button>
              ) : (
                <button type="button" onClick={retry} disabled={restarting} style={primary(!restarting)}>
                  {restarting ? 'Opening Delta…' : 'Try again'}
                </button>
              )}
              <button type="button" onClick={() => navigate('/dashboard/connect', { replace: true })} style={sx('padding:11px 16px;border:1px solid var(--line-strong);border-radius:10px;background:var(--surface);color:var(--ink);font-size:13px;font-weight:700;cursor:pointer')}>
                Back to setup
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
