import { apiPost } from './httpClient';

/*
 * Delta Exchange SSO connect (22 Dec 2026). The trader signs in on Delta's own
 * page; these calls never carry a password or an API key.
 *
 *   start    → { authorizeUrl, state }       (consent must be true, or 400)
 *   callback → { tradingAccountId, connected, enforcementReady, scope }
 *
 * There is no Delta status call: an SSO connection is stored as an ordinary
 * exchange credential, so the existing account/connection reads cover it.
 *
 * user-service wraps every answer in { success, data } (withHttpHandler);
 * errors arrive as ApiError with details.error.code.
 */

function unwrap(payload) {
  if (payload?.success && payload.data !== undefined) return payload.data;
  return payload;
}

const auth = (accessToken) => ({ headers: { Authorization: `Bearer ${accessToken}` } });

/** POST /trading-accounts/{accountId}/delta/start → { authorizeUrl, state } */
export async function startDeltaConnect({ accessToken, accountId, signal } = {}) {
  if (!accessToken || !accountId) throw new Error('Missing access token or accountId');
  const payload = await apiPost(
    `/trading-accounts/${encodeURIComponent(accountId)}/delta/start`,
    { consent: true },
    { signal, ...auth(accessToken) },
  );
  return unwrap(payload);
}

/** POST /oauth/delta/callback → { tradingAccountId, connected, enforcementReady, scope } */
export async function finishDeltaCallback({ accessToken, code, state, signal } = {}) {
  if (!accessToken) throw new Error('Missing access token');
  const payload = await apiPost('/oauth/delta/callback', { code, state }, { signal, ...auth(accessToken) });
  return unwrap(payload);
}
