import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import AppLoader from './AppLoader';

/*
 * Delta's sign-in can come back to a browser where the trader is not signed
 * in to TradeGuardX (Delta's page opened outside the in-app browser they
 * started in, a cleared session). The return page then bounces to /login, and
 * the login page sent them on without Delta's one-time ?code=, so the
 * connection never finished (25 Dec 2026). Keep the whole return address for a
 * few minutes and resume it once they are signed in, by email or by Google
 * (Google lands on /dashboard, and its own ?code= would clash with Delta's, so
 * the address cannot ride through Google's redirect).
 */
const KEY = 'tgx_pending_delta_return';
const TTL_MS = 10 * 60_000;
const DELTA_RETURN = /^\/dashboard\/connect\/delta\/callback$/;

export function savePendingDeltaReturn(location, now = Date.now()) {
  if (!DELTA_RETURN.test(location.pathname) || !location.search) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ to: `${location.pathname}${location.search}`, at: now }));
  } catch { /* storage blocked: nothing to resume */ }
}

/** The saved return, if any and fresh. Read-only: cleared by clearPendingDeltaReturn. */
export function peekPendingDeltaReturn(now = Date.now()) {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const { to, at } = JSON.parse(raw);
    if (typeof to !== 'string' || !to.startsWith('/dashboard/connect/delta/callback?')) return null;
    return now - Number(at) < TTL_MS ? to : null;
  } catch {
    return null;
  }
}

export function clearPendingDeltaReturn() {
  try { localStorage.removeItem(KEY); } catch { /* noop */ }
}

export default function ProtectedRoute({ children }) {
  const { user, authReady } = useAuth();
  const location = useLocation();

  if (!authReady) {
    return <AppLoader />;
  }

  if (!user) {
    savePendingDeltaReturn(location);
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Signed in now. On a Delta return that carries its code: that one wins and
  // anything saved is spent. Anywhere else: resume a saved, fresh return.
  if (DELTA_RETURN.test(location.pathname) && location.search) {
    clearPendingDeltaReturn();
  } else {
    const resume = peekPendingDeltaReturn();
    if (resume) return <Navigate to={resume} replace />;
    if (resume === null) clearPendingDeltaReturn();
  }

  return children;
}
