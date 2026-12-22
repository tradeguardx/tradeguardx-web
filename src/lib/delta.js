import { startDeltaConnect } from '../api/deltaApi';

/**
 * Delta Exchange connect by sign-in (Delta OAuth partner flow, 22 Dec 2026).
 *
 * The trader signs in on Delta's own page with one press, instead of making a
 * key, whitelisting our IP and pasting a secret. The key form stays one click
 * away. The words and the small state the OAuth round trip needs live here.
 *
 *   authorize: https://www.delta.exchange/app/authorize
 *   token:     POST https://cdn.india.deltaex.org/v2/oauth/token  (server-side)
 *   scope:     read trade   (trade is needed so we can close positions)
 *   redirect:  https://tradeguardx.com/oauth/delta/callback  (prod)
 *              http://localhost:5173/oauth/delta/callback     (local)
 */

/**
 * Consent is the button press, not a separate tick box (owner, 22 Dec 2026).
 * Delta's own Account Access screen already lists the same permissions and
 * asks the trader to press Confirm, so a checkbox here asked the same question
 * twice and made "tick the box" step 1 of a three-step list. The press still
 * sends `consent: true`, and user-service still records when it happened.
 */
export const DELTA_CONSENT_INLINE =
  'By connecting, you agree that TradeGuardX will close your positions and cancel your orders on this account when you break a rule you set, or when you lock yourself out.';

/** The three things people actually worry about, answered at a glance. */
export const DELTA_TRUST_CHIPS = ['No API key', 'Can’t withdraw'];

/*
 * The round trip leaves our page, so what we need on the way back is kept in
 * sessionStorage: the OAuth `state`, which TradeGuardX account this is for, and
 * where to land after.
 */
const FLOW_KEY = 'tgx.delta.flow';

function read(key) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function write(key, value) {
  try {
    if (value == null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode: the URL's state still works */
  }
}

/** { state, accountId, returnTo, at } | null */
export const loadDeltaFlow = () => read(FLOW_KEY);
export const saveDeltaFlow = (v) => write(FLOW_KEY, v);
export function clearDeltaFlow() {
  write(FLOW_KEY, null);
}

/** Pull `state` out of the authorize URL the server built, so we can keep it. */
export function stateFromAuthorizeUrl(url) {
  try {
    return new URL(url).searchParams.get('state');
  } catch {
    return null;
  }
}

/** Where to land after connecting: back into setup if it started there, else the connect page. */
export function deltaReturnTo(pathname) {
  return String(pathname || '').startsWith('/dashboard/setup') ? '/dashboard/setup' : '/dashboard/connect';
}

/** The user-service error code on a failed call, upper case ('' when none). */
const codeOf = (err) => String(err?.details?.error?.code ?? err?.code ?? '').toUpperCase();

/** Plain words for every user-service Delta SSO error code. */
export const DELTA_ERROR_MESSAGES = {
  CONSENT_REQUIRED: 'Press Connect to Delta Exchange to start.',
  DELTA_STATE_INVALID: 'This sign-in link has expired. Start again.',
  DELTA_CODE_REFUSED: 'Delta did not accept the sign-in. It only lasts a short time. Start again.',
  NOT_DELTA_ACCOUNT: 'This TradeGuardX account is not set up for Delta. Add a Delta account first.',
  VALIDATION_ERROR: 'Something was missing from the request. Start again.',
  TRADING_ACCOUNT_NOT_FOUND: 'We could not find this TradeGuardX account. Refresh the page and try again.',
  DELTA_UNAVAILABLE: 'Delta is not answering right now. Nothing was changed. Try again in a few minutes.',
  DELTA_NOT_AVAILABLE: 'Delta sign-in is not open yet. Please check back soon.',
};

/* Failures that are ours, not Delta's — never blame Delta for them. */
const UNREACHABLE = 'We could not reach TradeGuardX. Check your connection and try again.';
const OUR_FAULT = 'Something went wrong on our side. Nothing was changed. Try again in a minute.';

/** One plain sentence for a failed Delta call. */
export function deltaErrorMessage(err) {
  const code = codeOf(err);
  if (DELTA_ERROR_MESSAGES[code]) return DELTA_ERROR_MESSAGES[code];
  const status = Number(err?.status);
  if (!status) return UNREACHABLE;
  if (status >= 500 || status === 404) return OUR_FAULT;
  // Anything else user-service refused (a running lock, a key it could not
  // verify): its own message already says why.
  return err?.details?.error?.message || err?.message || OUR_FAULT;
}

/**
 * Sort a failed callback into the screens we have. 'other' carries the
 * server's own sentence (deltaErrorMessage) rather than a canned one.
 */
export function deltaErrorKind(err) {
  const code = codeOf(err);
  if (code === 'DELTA_NOT_AVAILABLE') return 'notopen';
  if (/STATE/.test(code)) return 'state';
  if (/CODE/.test(code)) return 'code';
  if (code === 'DELTA_UNAVAILABLE') return 'unavailable';
  return 'other';
}

export const DELTA_ERRORS = {
  state: { title: 'This sign-in link has expired', body: 'It is too old, or it was opened in another tab. Start again and it takes a minute.' },
  code: { title: 'Delta’s sign-in timed out', body: 'The sign-in window ran out. Start again and it will go through.' },
  unavailable: { title: 'Delta is not answering right now', body: 'Delta may be down for maintenance. Nothing was changed. Try again in a few minutes.' },
  denied: { title: 'Delta was not connected', body: 'Access was not allowed on Delta’s page. Start again and press Confirm to connect.' },
  notopen: { title: 'Delta sign-in is not open yet', body: 'We are still finishing this with Delta. Nothing was changed. You can connect with an API key meanwhile.' },
  missing: { title: 'Nothing to finish here', body: 'We did not get an answer from Delta. Start again from the connect page.' },
  other: { title: 'Delta was not connected', body: '' },
  /* Delta signed the trader in, but the sign-in cannot close positions yet. */
  notenforceable: {
    title: 'Signed in, but not connected yet',
    body: 'Delta confirmed your account, but TradeGuardX cannot close positions through this sign-in yet, so nothing is protected. Nothing on your account was changed. Connect with an API key for now — it takes two minutes.',
  },
};

/**
 * Start the round trip: ask user-service for the authorize URL, keep `state`
 * for the way back, and leave for Delta. Shared by the connect panel and the
 * callback page's "Try again".
 */
export async function beginDeltaConnect({ accessToken, accountId, returnTo }) {
  const r = await startDeltaConnect({ accessToken, accountId });
  const url = r?.authorizeUrl;
  if (!url) throw new Error('Delta did not give us a sign-in link. Try again.');
  saveDeltaFlow({ state: r?.state ?? stateFromAuthorizeUrl(url), accountId, returnTo, at: Date.now() });
  window.location.assign(url);
}

/**
 * Delta sign-in is OFF for everyone on the live site until the owner's prod
 * test passes (22 Dec 2026). The server allowlist (DELTA_SIGNIN_USERS) is the
 * real gate; this only decides whether the button shows. Turn it on in a
 * browser with ?delta=sso on the connect page, off with ?delta=sso-off.
 */
export function deltaSsoEnabled() {
  try {
    const q = new URLSearchParams(window.location.search).get('delta');
    if (q === 'sso') window.localStorage.setItem('tgx_delta_sso', '1');
    if (q === 'sso-off') window.localStorage.removeItem('tgx_delta_sso');
    return window.localStorage.getItem('tgx_delta_sso') === '1';
  } catch {
    return false;
  }
}
