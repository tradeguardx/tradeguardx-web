/**
 * The Supabase client, loaded on demand (4 Dec 2026).
 *
 * @supabase/supabase-js is ~750 KB of source (auth, postgrest, storage,
 * realtime) and every public page used to download it inside main-*.js just
 * to learn that a visitor is signed out. A visitor with no stored session IS
 * signed out, so AuthContext says so at once and the client loads in the
 * background; anyone with a session, or on an auth or dashboard page, starts
 * it immediately (main.jsx kicks it off before the first render).
 *
 * `loadSupabase()` starts the download once and resolves with the client.
 * `whenSupabaseLoaded()` resolves with the same client WITHOUT starting it, so
 * AuthContext can attach its listener whoever triggers the load (the idle
 * timer, or a sign-in button pressed first).
 */
let resolveClient;
const clientReady = new Promise((resolve) => { resolveClient = resolve; });
let started = false;

export function loadSupabase() {
  if (!started) {
    started = true;
    import('./supabaseClient').then(
      (m) => resolveClient(m.supabase),
      (err) => {
        started = false; // a later call retries
        // eslint-disable-next-line no-console
        console.warn('Supabase client failed to load', err);
      },
    );
  }
  return clientReady;
}

export function whenSupabaseLoaded() {
  return clientReady;
}

/** A Supabase session stored in this browser: the visitor is probably signed in. */
export function hasStoredSession() {
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i) ?? '';
      if (k.startsWith('sb-') && k.endsWith('-auth-token')) return true;
    }
  } catch {
    /* storage blocked: treat as signed out */
  }
  return false;
}

/* Pages that use auth on arrival, and the OAuth / email-link returns. */
const AUTH_PATHS = /^\/(dashboard|influencer|login|signup|forgot-password|reset-password|verify-email|review)(\/|$)/;

/** True when the client is needed right away rather than when the browser is idle. */
export function supabaseNeededNow(loc = typeof window !== 'undefined' ? window.location : null) {
  if (!loc) return true;
  if (hasStoredSession()) return true;
  if (AUTH_PATHS.test(loc.pathname)) return true;
  const back = `${loc.search}${loc.hash}`;
  return /access_token=|refresh_token=|[?&]code=|error_description=|type=recovery/.test(back);
}
