import { SUBSCRIPTION_API_BASE_URL } from './config';
import { apiGet, apiPost } from './httpClient';

/**
 * Current plan + limits (subscription-service).
 * Local: GET http://localhost:3001/subscriptions/me
 * Deployed: GET https://dev.api.tradeguardx.com/subscription/subscriptions/me
 */
export async function getCurrentSubscription({
  accessToken,
  signal,
  ensureFree = true,
} = {}) {
  if (!accessToken) {
    throw new Error('Missing access token for subscription');
  }

  const qs =
    ensureFree === false ? '?ensureFree=false' : '';

  const payload = await apiGet(`/subscriptions/me${qs}`, {
    baseUrl: SUBSCRIPTION_API_BASE_URL,
    signal,
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  return payload?.data;
}

/**
 * Start the free day (owner, 8 Dec 2026): POST /subscriptions/me/free-trial.
 * One per account; 409 FREE_TRIAL_USED after that. `onConnect`: setup starting
 * it by itself; the server refuses unless an exchange really is connected.
 */
export async function startFreeTrial({ accessToken, onConnect = false } = {}) {
  if (!accessToken) throw new Error('Missing access token for subscription');
  const payload = await apiPost('/subscriptions/me/free-trial', onConnect ? { onConnect: true } : {}, {
    baseUrl: SUBSCRIPTION_API_BASE_URL,
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return payload?.data;
}
