import { useCallback, useEffect, useRef, useState } from 'react';
import ThemedPortal from '../common/ThemedPortal';
import { useLocation } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { getMyWhatsapp } from '../../api/whatsappApi';
import { fetchNotificationSettings } from '../../api/notificationsApi';
import { trackCtaClick } from '../../lib/analytics';
import { WhatsappCard } from './WhatsappOptIn';
import { SKIP_PATHS, askedToday, dayOf, shouldAskWhatsapp } from './whatsappPromptGate';

/**
 * "Get your risk alerts on WhatsApp" — a daily popup for users who have not
 * turned WhatsApp on (owner, 2 Dec 2026, "like we have done for reviews").
 *
 * WHO: WhatsApp is available, not active, not stopped (STOP is final), and
 * they have already been through the first-time number prompt.
 * WHEN: DELAY_MS after landing in the dashboard; never on setup, billing,
 * review or Alerts; never over another dialog (waits and retries).
 * HOW OFTEN: once a calendar day, and never on a day the review popup was
 * shown, so nobody gets two popups in a day. "Don't ask again" stops it.
 * Per user, per browser (localStorage); connecting stops it everywhere.
 *
 * The body is the same WhatsappCard as the Alerts page: one box, number,
 * Send code, 6-digit code.
 */
const DELAY_MS = 15_000; // after the review popup's 8 s, so it decides first
const RETRY_MS = 20_000;
const MAX_RETRIES = 3;

const keyFor = (userId) => `tgx_whatsapp_prompt_v1:${userId}`;
const reviewKeyFor = (userId) => `tgx_review_prompt_v1:${userId}`;
function readJson(key) {
  try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch { return {}; }
}
function writeMemo(userId, memo) {
  try { localStorage.setItem(keyFor(userId), JSON.stringify(memo)); } catch { /* best-effort */ }
}
const track = (k) => { try { trackCtaClick(k); } catch { /* best-effort */ } };
const otherDialogOpen = () => Boolean(document.querySelector('[role="dialog"], [aria-modal="true"]'));

export default function WhatsappPrompt() {
  const { session, user } = useAuth();
  const token = session?.access_token;
  const userId = user?.id;
  const { pathname } = useLocation();
  const pathRef = useRef(pathname);
  useEffect(() => { pathRef.current = pathname; }, [pathname]);
  const [open, setOpen] = useState(false);
  const [savedPhone, setSavedPhone] = useState(null);
  const [connected, setConnected] = useState(false);
  const decided = useRef(false);

  useEffect(() => {
    if (!token || !userId || decided.current) return undefined;
    let cancelled = false;
    let timer;
    let tries = 0;
    const ctrl = new AbortController();
    let wa = null;
    let settings = null;

    const attempt = async () => {
      if (cancelled) return;
      const memo = readJson(keyFor(userId));
      if (memo.never || askedToday(memo, Date.now())) { decided.current = true; return; }
      try {
        if (!wa) wa = await getMyWhatsapp({ accessToken: token, signal: ctrl.signal });
        if (!settings) settings = await fetchNotificationSettings({ accessToken: token, signal: ctrl.signal });
      } catch { return; } // fail closed: no popup
      if (cancelled) return;
      const ok = shouldAskWhatsapp({
        wa, settings, memo, reviewMemo: readJson(reviewKeyFor(userId)), now: Date.now(), pathname: pathRef.current,
      });
      if (!ok) {
        // A skipped page only defers; anything else is final for this visit.
        if (!SKIP_PATHS.some((p) => pathRef.current.startsWith(p))) decided.current = true;
        else if (tries++ < MAX_RETRIES) timer = setTimeout(attempt, RETRY_MS);
        return;
      }
      if (otherDialogOpen()) {
        if (tries++ < MAX_RETRIES) timer = setTimeout(attempt, RETRY_MS);
        return;
      }
      decided.current = true;
      writeMemo(userId, { ...memo, lastDay: dayOf(Date.now()), count: (memo.count ?? 0) + 1 });
      setSavedPhone(settings?.phone ?? null);
      track('whatsapp_prompt_shown');
      setOpen(true);
    };

    timer = setTimeout(attempt, DELAY_MS);
    return () => { cancelled = true; clearTimeout(timer); ctrl.abort(); };
  }, [token, userId]);

  const close = useCallback((why) => {
    setOpen(false);
    if (why === 'never' && userId) writeMemo(userId, { ...readJson(keyFor(userId)), never: true });
    if (!connected) track(why === 'never' ? 'whatsapp_prompt_never' : 'whatsapp_prompt_later');
  }, [userId, connected]);

  const onConnected = useCallback(() => { setConnected(true); track('whatsapp_prompt_connected'); }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') close('later'); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  if (typeof document === 'undefined') return null;
  return (
    <ThemedPortal>
    <AnimatePresence>
      {open && (
        <WhatsappPromptDialog
          token={token}
          savedPhone={savedPhone}
          connected={connected}
          onConnected={onConnected}
          onLater={() => close('later')}
          onNever={() => close('never')}
        />
      )}
    </AnimatePresence>
    </ThemedPortal>
  );
}

const WA_PATH = 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z';

export function WhatsappPromptDialog({ token, savedPhone, connected, onConnected, onLater, onNever }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className="fixed inset-0 z-[75] flex items-end justify-center px-4 pb-4 sm:items-center sm:pb-0"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <button type="button" aria-label="Close" onClick={onLater} className="absolute inset-0 bg-black/65 backdrop-blur-sm" />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wa-prompt-title"
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-[440px] overflow-y-auto overflow-x-hidden rounded-2xl border shadow-2xl"
        style={{ background: 'var(--surface)', borderColor: 'var(--line)' }}
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.97 }}
        animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      >
        <div
          className="relative px-6 pb-2 pt-7 text-center"
          style={{ background: 'radial-gradient(120% 100% at 50% 0%, rgba(37,211,102,.14), transparent 70%)' }}
        >
          <button
            type="button"
            onClick={onLater}
            aria-label="Close"
            className="absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-3)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden><path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
          <motion.div
            className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-2xl"
            style={{ background: 'rgba(37,211,102,.12)', border: '1px solid rgba(37,211,102,.35)' }}
            animate={reduce ? undefined : { rotate: [0, -8, 8, -4, 0] }}
            transition={reduce ? undefined : { duration: 1, delay: 0.4, ease: 'easeInOut' }}
          >
            <svg className="h-7 w-7" viewBox="0 0 24 24" fill="#25D366" aria-hidden><path d={WA_PATH} /></svg>
          </motion.div>
          <h2 id="wa-prompt-title" className="mt-4 text-[20px] font-semibold tracking-tight" style={{ color: 'var(--ink)' }}>
            {connected ? 'WhatsApp alerts are on' : 'Get your risk alerts on WhatsApp'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-[34ch] text-[13px] leading-relaxed" style={{ color: 'var(--ink-2)' }}>
            {connected
              ? 'You’ll hear from us there the moment a rule breaks or your account locks.'
              : 'Know the moment a rule breaks or your account locks — even with the dashboard closed. Takes 20 seconds.'}
          </p>
        </div>
        <div className="px-6 pb-5 pt-3">
          <WhatsappCard accessToken={token} savedPhone={savedPhone} bare onConnected={onConnected} />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            {connected ? (
              <button
                type="button"
                onClick={onLater}
                className="w-full rounded-xl px-4 py-2.5 text-[13.5px] font-semibold"
                style={{ background: 'var(--mint-solid)', color: 'var(--on-mint)' }}
              >
                Done
              </button>
            ) : (
              <>
                <button type="button" onClick={onLater} className="rounded-lg px-2 py-1.5 text-[12.5px] font-medium" style={{ color: 'var(--ink-2)' }}>
                  Not now
                </button>
                <button type="button" onClick={onNever} className="rounded-lg px-2 py-1.5 text-[12px]" style={{ color: 'var(--ink-3)' }}>
                  Don’t ask again
                </button>
              </>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
