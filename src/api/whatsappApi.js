import { ApiError, apiDelete, apiGet, apiPatch, apiPost } from './httpClient';
import { WHATSAPP_API_BASE_URL } from './config';

/**
 * WhatsApp service — the signed-in user's own WhatsApp settings.
 *
 * Consent works by the user messaging us first: connect returns a wa.me link
 * with a one-time code ("Confirm TGX-XXXXXX"), the user sends it, and the
 * service turns WhatsApp on for the number the message came from. Until then
 * the status is `pending` and the web polls GET /me.
 *
 * Every response is `{ success, data }` or `{ success: false, error: { code } }`.
 * The service can be live before our WhatsApp number is set up: then GET /me
 * says `configured: false`, or a call answers 503 WHATSAPP_NOT_CONFIGURED, and
 * the web hides WhatsApp entirely.
 */

const NOT_CONFIGURED = 'WHATSAPP_NOT_CONFIGURED';

function unwrap(payload) {
  if (payload?.success && payload.data !== undefined) return payload.data;
  return payload;
}

function opts(accessToken, signal) {
  if (!accessToken) throw new Error('Missing access token');
  return { baseUrl: WHATSAPP_API_BASE_URL, signal, headers: { Authorization: `Bearer ${accessToken}` } };
}

/** The `error.code` of a failed call, e.g. "TOO_SOON"; null when there is none. */
export function whatsappErrorCode(err) {
  return err?.details?.error?.code ?? null;
}

/** True when the failure means "WhatsApp isn't set up on our side yet". */
export function isWhatsappNotConfigured(err) {
  return err instanceof ApiError && err.status === 503 && whatsappErrorCode(err) === NOT_CONFIGURED;
}

/**
 * GET /me → { configured, status: off|pending|active|stopped, phone, alerts,
 * marketing, pending: {code, link, expiresAt}|null, confirmedAt }.
 * A 503 WHATSAPP_NOT_CONFIGURED comes back as `{ configured: false }` so the
 * caller has one shape to check.
 */
export async function getMyWhatsapp({ accessToken, signal } = {}) {
  try {
    return unwrap(await apiGet('/me', opts(accessToken, signal)));
  } catch (err) {
    if (isWhatsappNotConfigured(err)) return { configured: false };
    throw err;
  }
}

/** POST /me/connect → { code, link, expiresAt }. 400 NOTHING_SELECTED, 503 WHATSAPP_NOT_CONFIGURED. */
export async function connectWhatsapp({ accessToken, alerts, marketing, signal } = {}) {
  const body = { alerts: Boolean(alerts), marketing: Boolean(marketing) };
  return unwrap(await apiPost('/me/connect', body, opts(accessToken, signal)));
}

/** PATCH /me with { alerts?, marketing? } → same shape as GET /me. 409 NOT_CONNECTED. */
export async function updateWhatsapp({ accessToken, alerts, marketing, signal } = {}) {
  const body = {};
  if (alerts !== undefined) body.alerts = Boolean(alerts);
  if (marketing !== undefined) body.marketing = Boolean(marketing);
  return unwrap(await apiPatch('/me', body, opts(accessToken, signal)));
}

/** DELETE /me → { status: "off" }. */
export async function disconnectWhatsapp({ accessToken, signal } = {}) {
  return unwrap(await apiDelete('/me', opts(accessToken, signal)));
}

/** POST /me/test → { sent: true }. 409 NOT_ACTIVE, 429 TOO_SOON (within 60 s). */
export async function sendWhatsappTest({ accessToken, signal } = {}) {
  return unwrap(await apiPost('/me/test', {}, opts(accessToken, signal)));
}
