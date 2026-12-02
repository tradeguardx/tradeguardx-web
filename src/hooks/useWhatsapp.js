import { useEffect, useState } from 'react';
import {
  connectWhatsapp, disconnectWhatsapp, getMyWhatsapp, isWhatsappNotConfigured,
  sendWhatsappTest, updateWhatsapp, whatsappErrorCode,
} from '../api/whatsappApi';

/**
 * Data + flow behind the WhatsApp opt-in (components/dashboard/WhatsappOptIn).
 * Kept apart from the components so fast refresh keeps working.
 */

export const POLL_MS = 3000;

/** expiresAt may arrive as ISO text, epoch ms or epoch seconds. */
function toMs(expiresAt) {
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

/**
 * Data + flow for one WhatsApp surface.
 *
 * phase: idle → starting → waiting → done, or → expired. `available` is true
 * only once GET /me has answered `configured: true`.
 */
export function useWhatsapp({ accessToken, enabled = true }) {
  const [me, setMe] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notConfigured, setNotConfigured] = useState(false);
  const [phase, setPhase] = useState('idle');
  const [pending, setPending] = useState(null); // { code, link, expiresAt }
  const [error, setError] = useState('');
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
        // Reloaded the page mid-confirm: carry on waiting for the same code.
        if (r.status === 'pending' && r.pending && (toMs(r.pending.expiresAt) ?? Infinity) > Date.now()) {
          setPending(r.pending);
          setPhase('waiting');
        }
      })
      .catch(() => { /* unknown stays hidden (me stays null) */ })
      .finally(() => { if (!c.signal.aborted) setLoading(false); });
    return () => c.abort();
  }, [enabled, accessToken]);

  // Poll every 3 s while waiting; stop on active, on expiry, or on unmount.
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

  /**
   * Start the confirm flow. Must be called straight from a click: a blank tab
   * is opened before the request so the browser doesn't block it as a popup,
   * then pointed at the wa.me link once we have it.
   */
  const connect = async ({ alerts, marketing }) => {
    if (!alerts && !marketing) { setError('Pick at least one.'); return false; }
    setError('');
    setPhase('starting');
    let pre = null;
    try { pre = window.open('', '_blank'); } catch { pre = null; }
    try {
      const r = await connectWhatsapp({ accessToken, alerts, marketing });
      setPending(r);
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
      setMe((m) => (m ? { ...m, status: 'off', alerts: false, marketing: false, pending: null } : m));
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
  return { available, loading, me, phase, pending, error, busy, connect, update, disconnect, test, setPhase };
}
