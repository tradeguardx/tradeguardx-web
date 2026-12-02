import { useEffect, useState } from 'react';
import {
  connectWhatsapp, disconnectWhatsapp, getMyWhatsapp, isWhatsappNotConfigured,
  sendWhatsappOtp, sendWhatsappTest, updateWhatsapp, verifyWhatsappOtp,
  whatsappAttemptsLeft, whatsappErrorCode, whatsappRetryAfter,
} from '../api/whatsappApi';

/**
 * Data + flow behind the WhatsApp opt-in (components/dashboard/WhatsappOptIn).
 * Kept apart from the components so fast refresh keeps working.
 */

export const POLL_MS = 3000;
/** While a code is out we re-read GET /me to learn if WhatsApp couldn't deliver it. */
export const OTP_POLL_MS = 5000;
export const CODE_LENGTH = 6;

/** expiresAt may arrive as ISO text, epoch ms or epoch seconds. */
export function toMs(expiresAt) {
  if (expiresAt == null) return null;
  if (typeof expiresAt === 'number') return expiresAt < 1e12 ? expiresAt * 1000 : expiresAt;
  const n = Date.parse(expiresAt);
  return Number.isNaN(n) ? null : n;
}

/** "+919876543210" from a wa.me (or api.whatsapp.com/send?phone=) link; null if none. */
export function numberFromLink(link) {
  try {
    const u = new URL(link);
    const digits = (u.searchParams.get('phone') || u.pathname).replace(/[^\d]/g, '');
    return digits ? `+${digits}` : null;
  } catch {
    return null;
  }
}

/** The message text the link pre-fills, else "Confirm <code>". */
export function messageFromLink(link, code) {
  try {
    const t = new URL(link).searchParams.get('text');
    if (t) return t;
  } catch { /* fall through */ }
  return `Confirm ${code}`;
}

function isMobileDevice() {
  return typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
}

/** "That code isn't right — 2 tries left". */
export function badCodeText(left) {
  if (left == null) return 'That code isn’t right. Check it and try again.';
  if (left <= 0) return 'That code isn’t right, and there are no tries left. Send a new code.';
  return `That code isn’t right — ${left} ${left === 1 ? 'try' : 'tries'} left.`;
}

/** A live code from GET /me (not undeliverable, not run out), else null. */
function liveOtp(r) {
  const o = r?.otp;
  if (!o || o.undeliverable || r.status === 'active') return null;
  if ((toMs(o.expiresAt) ?? Infinity) <= Date.now()) return null;
  return { sentTo: o.phone ?? null, expiresAt: o.expiresAt ?? null, resendAfter: null };
}

/**
 * Data + flow for one WhatsApp surface.
 *
 * Main path (6-digit code):  idle → sending → code ⇄ verifying → done.
 * Fallback (message us):     idle → starting → waiting → done, or → expired.
 *
 * `available` is true only once GET /me has answered `configured: true`.
 * `undeliverable` is the number WhatsApp said it couldn't reach, else null.
 */
export function useWhatsapp({ accessToken, enabled = true }) {
  const [me, setMe] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notConfigured, setNotConfigured] = useState(false);
  const [phase, setPhase] = useState('idle');
  const [pending, setPending] = useState(null); // fallback: { code, link, expiresAt }
  const [otp, setOtp] = useState(null); // { sentTo, expiresAt, resendAfter }
  const [lastSend, setLastSend] = useState(null); // { phone, alerts, marketing } for "Resend"
  const [undeliverable, setUndeliverable] = useState(null);
  const [error, setError] = useState('');
  const [codeError, setCodeError] = useState('');
  const [busy, setBusy] = useState(false);

  // One read when enabled. State is set only in the promise callbacks.
  useEffect(() => {
    if (!enabled || !accessToken) return undefined;
    const c = new AbortController();
    getMyWhatsapp({ accessToken, signal: c.signal })
      .then((r) => {
        if (c.signal.aborted) return;
        if (!r || r.configured !== true) { setNotConfigured(true); return; }
        setMe(r);
        if (r.status === 'active') return;
        // Reloaded the page with a code out: carry on at the code step.
        const live = liveOtp(r);
        if (live) {
          setOtp(live);
          setPhase('code');
        } else if (r.otp?.undeliverable) {
          setUndeliverable(r.otp.phone ?? '');
        } else if (r.status === 'pending' && r.pending && (toMs(r.pending.expiresAt) ?? Infinity) > Date.now()) {
          // Mid-way through the "message us" fallback.
          setPending(r.pending);
          setPhase('waiting');
        }
      })
      .catch(() => { /* unknown stays hidden (me stays null) */ })
      .finally(() => { if (!c.signal.aborted) setLoading(false); });
    return () => c.abort();
  }, [enabled, accessToken]);

  // Fallback flow: poll every 3 s while waiting; stop on active, on expiry, or on unmount.
  useEffect(() => {
    if (phase !== 'waiting' || !pending) return undefined;
    let stopped = false;
    let timer = null;
    const expires = toMs(pending.expiresAt);
    const tick = async () => {
      if (stopped) return;
      if (expires != null && Date.now() >= expires) { setPhase('expired'); return; }
      try {
        const r = await getMyWhatsapp({ accessToken });
        if (stopped) return;
        if (r?.configured === false) { setNotConfigured(true); return; }
        if (r) setMe(r);
        if (r?.status === 'active') { setPhase('done'); setPending(null); return; }
      } catch { /* a dropped poll is not an answer; try again */ }
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    };
    timer = setTimeout(tick, POLL_MS);
    return () => { stopped = true; clearTimeout(timer); };
  }, [phase, pending, accessToken]);

  // Code step: re-read GET /me now and then, only to learn that WhatsApp
  // couldn't deliver the code (number not on WhatsApp). Stops once the code
  // has run out.
  const otpExpires = otp ? toMs(otp.expiresAt) : null;
  useEffect(() => {
    if (phase !== 'code') return undefined;
    let stopped = false;
    let timer = null;
    const tick = async () => {
      if (stopped) return;
      if (otpExpires != null && Date.now() >= otpExpires) {
        setCodeError('That code expired. Send a new one.');
        return;
      }
      try {
        const r = await getMyWhatsapp({ accessToken });
        if (stopped) return;
        if (r?.configured === false) { setNotConfigured(true); return; }
        if (r?.status === 'active') { setMe(r); setPhase('done'); setOtp(null); return; }
        if (r?.otp?.undeliverable) {
          setMe(r);
          setUndeliverable(r.otp.phone ?? '');
          setOtp(null);
          setCodeError('');
          setPhase('idle');
          return;
        }
        // Delivery failed on our side (billing, account, Meta) — not the
        // user's number. Say so plainly; Resend stays available.
        if (r?.otp?.sendFailed) {
          setCodeError('WhatsApp couldn’t send the code right now. Try again in a few minutes.');
          return;
        }
      } catch { /* try again */ }
      if (!stopped) timer = setTimeout(tick, OTP_POLL_MS);
    };
    timer = setTimeout(tick, OTP_POLL_MS);
    return () => { stopped = true; clearTimeout(timer); };
  }, [phase, otpExpires, accessToken]);

  /**
   * Send a 6-digit code to `phone` on WhatsApp. Resolves true when the code
   * step should show.
   */
  const sendCode = async ({ phone, alerts, marketing }) => {
    if (!alerts && !marketing) { setError('Pick at least one.'); return false; }
    if (!phone) { setError('Enter your WhatsApp number first.'); return false; }
    const prev = phase;
    setError('');
    setCodeError('');
    setUndeliverable(null);
    setLastSend({ phone, alerts, marketing });
    setPhase('sending');
    try {
      const r = await sendWhatsappOtp({ accessToken, phone, alerts, marketing });
      setOtp({ sentTo: r?.sentTo ?? phone, expiresAt: r?.expiresAt ?? null, resendAfter: r?.resendAfter ?? null });
      setMe((m) => (m ? { ...m, alerts: Boolean(alerts), marketing: Boolean(marketing) } : m));
      setPhase('code');
      return true;
    } catch (e) {
      const code = whatsappErrorCode(e);
      if (isWhatsappNotConfigured(e)) { setNotConfigured(true); setPhase('idle'); return false; }
      if (code === 'TOO_SOON') {
        // A code went out moments ago: let them enter it, and count down to a new one.
        const wait = whatsappRetryAfter(e) ?? 60;
        const resendAfter = new Date(Date.now() + wait * 1000).toISOString();
        setOtp((o) => ({ sentTo: o?.sentTo ?? phone, expiresAt: o?.expiresAt ?? null, resendAfter }));
        setPhase('code');
        if (prev === 'code') setCodeError(`Wait ${wait} seconds before asking for another code.`);
        return true;
      }
      setPhase(prev === 'code' ? 'code' : 'idle');
      const msg = code === 'NOTHING_SELECTED' ? 'Pick at least one.'
        : code === 'BAD_PHONE' ? 'That doesn’t look like a WhatsApp number. Check it and try again.'
          : code === 'SEND_FAILED' ? 'We couldn’t send the code. Check the number, or try again in a minute.'
            : 'Could not send the code. Try again.';
      if (prev === 'code') setCodeError(msg); else setError(msg);
      return false;
    }
  };

  const resend = () => (lastSend ? sendCode(lastSend) : Promise.resolve(false));

  /** Check the 6-digit code. Resolves true when WhatsApp is now on. */
  const verify = async (code) => {
    const digits = String(code ?? '').replace(/\D/g, '');
    if (digits.length !== CODE_LENGTH) { setCodeError('Enter the 6-digit code.'); return false; }
    setCodeError('');
    setPhase('verifying');
    try {
      const r = await verifyWhatsappOtp({ accessToken, code: digits });
      if (r?.configured === false) { setNotConfigured(true); return false; }
      setMe((m) => ({ ...(m ?? {}), ...(r ?? {}), status: 'active' }));
      setOtp(null);
      setPhase('done');
      return true;
    } catch (e) {
      setPhase('code');
      const c = whatsappErrorCode(e);
      if (isWhatsappNotConfigured(e)) setNotConfigured(true);
      else if (c === 'BAD_CODE') setCodeError(badCodeText(whatsappAttemptsLeft(e)));
      else if (c === 'CODE_EXPIRED') setCodeError('That code expired. Send a new one.');
      else if (c === 'TOO_MANY_ATTEMPTS') setCodeError('Too many wrong tries. Send a new code.');
      else if (c === 'NO_CODE') setCodeError('There’s no code waiting. Send a new one.');
      else setCodeError('Could not check the code. Try again.');
      return false;
    }
  };

  /** Back to the number + boxes (the "Change number" link). */
  const changeNumber = () => {
    setPhase('idle');
    setOtp(null);
    setCodeError('');
    setError('');
  };

  /**
   * Fallback: confirm by messaging us. Must be called straight from a click:
   * a blank tab is opened before the request so the browser doesn't block it
   * as a popup, then pointed at the wa.me link once we have it.
   */
  const connect = async ({ alerts, marketing }) => {
    if (!alerts && !marketing) { setError('Pick at least one.'); return false; }
    setError('');
    setCodeError('');
    setPhase('starting');
    let pre = null;
    try { pre = window.open('', '_blank'); } catch { pre = null; }
    try {
      const r = await connectWhatsapp({ accessToken, alerts, marketing });
      setPending(r);
      setOtp(null);
      setPhase('waiting');
      setMe((m) => (m ? { ...m, status: 'pending', alerts: Boolean(alerts), marketing: Boolean(marketing), pending: r } : m));
      if (pre && !pre.closed) {
        try { pre.opener = null; } catch { /* ignore */ }
        pre.location.href = r.link;
      } else if (isMobileDevice()) {
        window.location.href = r.link;
      }
      // Desktop with the popup blocked: the "Open WhatsApp" button in the
      // waiting panel is a plain link the user can press.
      return true;
    } catch (e) {
      try { pre?.close(); } catch { /* ignore */ }
      setPhase('idle');
      if (isWhatsappNotConfigured(e)) setNotConfigured(true);
      else if (whatsappErrorCode(e) === 'NOTHING_SELECTED') setError('Pick at least one.');
      else setError('Could not start. Try again.');
      return false;
    }
  };

  const update = async (patch) => {
    setBusy(true);
    setError('');
    try {
      const r = await updateWhatsapp({ accessToken, ...patch });
      if (r?.configured === false) setNotConfigured(true);
      else if (r) setMe(r);
    } catch (e) {
      if (isWhatsappNotConfigured(e)) setNotConfigured(true);
      else setError('Could not save. Try again.');
    } finally { setBusy(false); }
  };

  const disconnect = async () => {
    setBusy(true);
    setError('');
    try {
      await disconnectWhatsapp({ accessToken });
      setPhase('idle');
      setPending(null);
      setOtp(null);
      setMe((m) => (m ? { ...m, status: 'off', alerts: false, marketing: false, pending: null, otp: null } : m));
    } catch {
      setError('Could not turn it off. Try again.');
    } finally { setBusy(false); }
  };

  /** Returns a short line to show the user. */
  const test = async () => {
    setBusy(true);
    try {
      await sendWhatsappTest({ accessToken });
      return { ok: true, text: 'Test message sent. Check WhatsApp.' };
    } catch (e) {
      const code = whatsappErrorCode(e);
      if (code === 'TOO_SOON') return { ok: false, text: 'Wait a minute before sending another.' };
      if (code === 'NOT_ACTIVE') return { ok: false, text: 'WhatsApp is not on yet.' };
      return { ok: false, text: 'Could not send. Try again.' };
    } finally { setBusy(false); }
  };

  const available = enabled && !loading && !notConfigured && me?.configured === true;
  return {
    available, loading, me, phase, pending, otp, undeliverable, error, codeError, busy,
    sendCode, resend, verify, changeNumber, connect, update, disconnect, test, setPhase,
  };
}
