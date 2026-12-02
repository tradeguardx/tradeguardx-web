import { ApiError, apiDelete, apiGet, apiPatch, apiPost } from './httpClient';
import { WHATSAPP_API_BASE_URL } from './config';

/**
 * WhatsApp service — the signed-in user's own WhatsApp settings.
 *
 * Consent is a one-time code: POST /me/otp/send sends a 6-digit code to the
 * user's WhatsApp number, and POST /me/otp/verify with that code turns
 * WhatsApp on. The older flow (POST /me/connect: the user messages us
 * "Confirm TGX-XXXXXX" from WhatsApp while the web polls GET /me) still works
 * and is kept as a fallback for when the code never arrives.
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

/** `error.retryAfter` (seconds) of a 429, else null. */
export function whatsappRetryAfter(err) {
  const n = Number(err?.details?.error?.retryAfter);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** `error.attemptsLeft` of a 400 BAD_CODE, else null. */
export function whatsappAttemptsLeft(err) {
  const n = Number(err?.details?.error?.attemptsLeft);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** True when the failure means "WhatsApp isn't set up on our side yet". */
export function isWhatsappNotConfigured(err) {
  return err instanceof ApiError && err.status === 503 && whatsappErrorCode(err) === NOT_CONFIGURED;
}

/**
 * GET /me → { configured, status: off|pending|active|stopped, phone, alerts,
 * marketing, pending: {code, link, expiresAt}|null,
 * otp: {phone, expiresAt, undeliverable}|null, confirmedAt }.
 * `otp.undeliverable` is true when WhatsApp told us the number isn't on it.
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

/**
 * POST /me/otp/send → { sentTo, expiresAt, resendAfter }.
 * 400 BAD_PHONE | NOTHING_SELECTED, 429 TOO_SOON (error.retryAfter seconds),
 * 502 SEND_FAILED, 503 WHATSAPP_NOT_CONFIGURED.
 */
export async function sendWhatsappOtp({ accessToken, phone, alerts, marketing, signal } = {}) {
  const body = { phone, alerts: Boolean(alerts), marketing: Boolean(marketing) };
  return unwrap(await apiPost('/me/otp/send', body, opts(accessToken, signal)));
}

/**
 * POST /me/otp/verify { code } → same shape as GET /me (status "active").
 * 400 BAD_CODE (error.attemptsLeft), 409 NO_CODE, 410 CODE_EXPIRED,
 * 429 TOO_MANY_ATTEMPTS.
 */
export async function verifyWhatsappOtp({ accessToken, code, signal } = {}) {
  return unwrap(await apiPost('/me/otp/verify', { code: String(code) }, opts(accessToken, signal)));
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
