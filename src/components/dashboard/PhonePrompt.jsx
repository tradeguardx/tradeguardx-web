import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../common/ToastProvider';
import { fetchNotificationSettings, updateNotificationSettings } from '../../api/notificationsApi';
import PhoneInput from '../common/LazyPhoneInput';
import { WhatsappChoices, WhatsappConfirmStep } from './WhatsappOptIn';
import { useWhatsapp } from '../../hooks/useWhatsapp';
import { isTouchDevice, scrollPageTop } from '../../lib/scrollTop';

/**
 * First-time mobile-number prompt.
 *
 * Shows once, the first time a signed-in user lands on the dashboard without a
 * phone on file. "Once" is enforced server-side via profiles.phone_prompted_at
 * (set on submit AND on dismiss), so it survives refreshes and doesn't re-nag on
 * a second device — a localStorage flag would fail both. We still keep a
 * per-session guard so it can't flash twice within one page life.
 *
 * It is intentionally skippable ("Maybe later"): a hard gate on a phone number
 * right after signup is a great way to lose a just-activated user.
 *
 * The dialog UI (PhonePromptDialog) is a pure presentational component so it can
 * be previewed and styled in isolation; PhonePrompt is the data/gating shell.
 */

/* ───────────────────────── presentational dialog ───────────────────────── */

/**
 * `phone` is E.164 and `phoneValid` whether it is a real number in its
 * country — PhoneInput works both out, so this dialog no longer assumes India.
 */
/** "UAE"-style display name for the error line; null when unknown. */
function countryName(code) {
  if (!code) return null;
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? null;
  } catch {
    return null;
  }
}

/**
 * `whatsapp` — when WhatsApp is set up: `{ value, onChange }` for the two
 * tick-boxes, which then replace the generic "alerts on this number" row.
 * `confirmStep` — when set, the dialog shows it instead of the number form
 * (the WhatsApp code step after the number is saved), under `confirmTitle`.
 */
export function PhonePromptDialog({ phone, phoneValid, onPhoneChange, optIn, onOptInChange, error, saving, onSave, onDismiss, whatsapp = null, confirmStep = null, confirmTitle = 'Check your WhatsApp' }) {
  const reduce = useReducedMotion();

  // A phone "buzz": a quick shake burst, then a pause, on a loop. Held still for
  // reduced-motion users.
  const buzz = reduce
    ? {}
    : {
        rotate: [0, -7, 7, -7, 7, -4, 4, 0],
        x: [0, -1.5, 1.5, -1.5, 1.5, -1, 1, 0],
        transition: { duration: 0.55, ease: 'easeInOut', repeat: Infinity, repeatDelay: 1.6 },
      };

  return (
    <motion.div
      className="fixed inset-0 z-[75] flex items-end justify-center px-4 pb-4 sm:items-center sm:pb-0"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      {/* scrim — click to dismiss (counts as "maybe later") */}
      <button type="button" aria-label="Close" onClick={onDismiss} className="absolute inset-0 bg-black/65 backdrop-blur-sm" />

      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="phone-prompt-title"
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.98 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        // Scrolls rather than clips: the country list opens in flow and can
        // push a short phone's card past the bottom of the screen.
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-[400px] overflow-y-auto overflow-x-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--line)',
        }}
      >
        {/* accent header band with the live alert preview */}
        <div
          className="relative px-6 pt-6 pb-5"
          style={{ background: 'radial-gradient(120% 90% at 50% 0%, var(--mint-tint), transparent 70%)' }}
        >
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss"
            className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-3)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          {/* a vibrating mobile icon with a live "ping" dot — signals phone alerts */}
          <motion.div
            className="relative mx-auto flex h-16 w-16 items-center justify-center"
            animate={buzz}
            style={{ transformOrigin: 'center' }}
          >
            <div
              className="relative flex h-full w-full items-center justify-center rounded-2xl"
              style={
                confirmStep
                  ? { backgroundColor: 'rgba(37, 211, 102, 0.12)', border: '1px solid rgba(37, 211, 102, 0.35)' }
                  : { backgroundColor: 'var(--mint-tint)', border: '1px solid var(--mint-line)' }
              }
            >
              {confirmStep ? (
                // The code is waiting in WhatsApp: show its mark, so "where do I look?" answers itself.
                <svg className="h-8 w-8" viewBox="0 0 24 24" fill="#25D366" aria-hidden data-testid="whatsapp-mark">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
                </svg>
              ) : (
                <svg className="h-8 w-8" fill="none" stroke="var(--mint-solid)" strokeWidth="1.8" viewBox="0 0 24 24" aria-hidden>
                  <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
                  <path strokeLinecap="round" d="M10.5 18.5h3" />
                </svg>
              )}
              {/* notification dot, animated */}
              <span className="absolute -right-1 -top-1 flex h-4 w-4">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ backgroundColor: confirmStep ? '#25D366' : 'var(--mint-solid)' }} />
                <span className="relative inline-flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold " style={confirmStep ? { backgroundColor: '#25D366', color: '#fff' } : { backgroundColor: 'var(--mint-solid)', color: 'var(--on-mint)' }}>1</span>
              </span>
            </div>
            {/* buzz waves — two arcs that pulse out as the phone shakes */}
            {!reduce && (
              <>
                <motion.span
                  aria-hidden
                  className="pointer-events-none absolute h-20 w-20 rounded-full border"
                  style={{ borderColor: 'var(--mint-line)' }}
                  animate={{ scale: [0.8, 1.15], opacity: [0.5, 0] }}
                  transition={{ duration: 1.1, ease: 'easeOut', repeat: Infinity, repeatDelay: 1.1 }}
                />
                <motion.span
                  aria-hidden
                  className="pointer-events-none absolute h-24 w-24 rounded-full border"
                  style={{ borderColor: 'color-mix(in srgb, var(--mint-solid) 22%, transparent)' }}
                  animate={{ scale: [0.8, 1.2], opacity: [0.35, 0] }}
                  transition={{ duration: 1.1, ease: 'easeOut', repeat: Infinity, repeatDelay: 1.1, delay: 0.15 }}
                />
              </>
            )}
          </motion.div>
        </div>

        {confirmStep ? (
          <div className="px-6 pb-6 pt-1 sm:px-7">
            <h2 id="phone-prompt-title" className="mb-3 font-display text-[22px] font-bold leading-tight" style={{ color: 'var(--ink)' }}>
              {confirmTitle}
            </h2>
            {confirmStep}
          </div>
        ) : (
        <div className="px-6 pb-6 pt-1 sm:px-7">
          <h2 id="phone-prompt-title" className="font-display text-[22px] font-bold leading-tight" style={{ color: 'var(--ink)' }}>
            Get alerts on your phone
          </h2>
          <p className="mt-1.5 text-[14px] leading-relaxed" style={{ color: 'var(--ink-3)' }}>
            We&rsquo;ll message you the instant a rule breaks — even when you&rsquo;re away from the screen. No screen-watching required.
          </p>

          {/* country picker (defaults to where they are) + national number */}
          <div className="mt-5">
            <PhoneInput
              id="phone-prompt-input"
              variant="prompt"
              label="Mobile number"
              value={phone}
              onChange={onPhoneChange}
              invalid={Boolean(error)}
              // Not on touch: the keyboard would cover the card and scroll the page.
              autoFocus={!isTouchDevice()}
              onEnter={() => { if (!saving) onSave(); }}
            />
          </div>
          {error && <p className="mt-1.5 text-[13px] text-[var(--red)]">{error}</p>}

          {whatsapp ? (
            <div className="mt-3">
              <WhatsappChoices value={whatsapp.value} onChange={whatsapp.onChange} />
            </div>
          ) : (
          /* opt-in — the whole row is the toggle, highlights when on */
          <button
            type="button"
            onClick={() => onOptInChange(!optIn)}
            className="mt-3 flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors"
            style={{
              borderColor: optIn ? 'var(--mint-line)' : 'var(--line)',
              backgroundColor: optIn ? 'var(--mint-tint)' : 'transparent',
            }}
          >
            <span
              className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors"
              style={{
                borderColor: optIn ? 'var(--mint-solid)' : 'var(--line-input)',
                backgroundColor: optIn ? 'var(--mint-solid)' : 'transparent',
              }}
            >
              {optIn && (
                <svg className="h-3 w-3" fill="none" stroke="var(--on-mint)" strokeWidth="3.5" viewBox="0 0 24 24" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              )}
            </span>
            <span className="text-[13.5px] leading-snug" style={{ color: 'var(--ink-2)' }}>
              Send me risk alerts on this number
              <span className="mt-0.5 block text-[12px]" style={{ color: 'var(--ink-3)' }}>
                Only alerts when a rule fires or the kill switch runs. No marketing.
              </span>
            </span>
          </button>
          )}

          <div className="mt-5 flex items-center gap-2">
            <button
              type="button"
              onClick={onDismiss}
              disabled={saving}
              className="rounded-xl px-4 py-3 text-sm font-semibold transition-colors disabled:opacity-50"
              style={{ color: 'var(--ink-3)' }}
            >
              Maybe later
            </button>
            <button
              type="button"
              onClick={onSave}
              /* Always pressable. A greyed-out button over an empty field read
                 as broken — nobody could tell what it was waiting for. Pressing
                 it now says exactly what is missing, under the field. */
              disabled={saving}
              className="flex-1 rounded-xl bg-[var(--mint-solid)] px-5 py-3 text-sm font-bold text-[var(--on-mint)] transition-all hover:scale-[1.01] disabled:cursor-wait disabled:opacity-60 disabled:hover:scale-100"
            >
              {saving ? 'Saving…' : 'Save & get alerts'}
            </button>
          </div>

          <p className="mt-3.5 flex items-center justify-center gap-1.5 text-[11.5px]" style={{ color: 'var(--ink-3)' }}>
            <svg className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
            We never call you or share your number.
          </p>
        </div>
        )}
      </motion.div>
    </motion.div>
  );
}

/* ───────────────────────── data + gating shell ───────────────────────── */

export default function PhonePrompt() {
  const { user, session } = useAuth();
  const toast = useToast();
  const token = session?.access_token ?? null;
  // Depend on the id, not the object. AuthContext replaces `user` more than
  // once during bootstrap (session, then again once the subscription lands);
  // keying the effect on the object aborted the settings fetch on each swap
  // and started it over — a row of cancelled requests for one answer.
  const userId = user?.id ?? null;

  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState(''); // E.164 (partial while typing)
  const [phoneValid, setPhoneValid] = useState(false);
  const [phoneEmpty, setPhoneEmpty] = useState(true);
  const [phoneCountry, setPhoneCountry] = useState(null);
  const [optIn, setOptIn] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // WhatsApp: asked only while the dialog is open, and shown only once the
  // service says it is set up. One box for alerts + offers, ticked (owner,
  // 2 Dec 2026): the code the user then types back confirms it, and offers
  // can be switched off separately in Alerts.
  const [waChoices, setWaChoices] = useState({ alerts: true, marketing: true });
  const [step, setStep] = useState('phone'); // phone → whatsapp (only if a box was ticked)
  const wa = useWhatsapp({ accessToken: token, enabled: open });
  const showWa = wa.available && wa.me?.status !== 'active';
  // WhatsApp went away mid-step (503 NOT_CONFIGURED on send): the number
  // is saved, so just close rather than leave a button that can't work.
  const waGone = step === 'whatsapp' && !wa.loading && !wa.available;
  const waGoneToldRef = useRef(false);
  useEffect(() => {
    if (waGone && !waGoneToldRef.current) {
      waGoneToldRef.current = true;
      setOpen(false);
      toast.success('Number saved', 'WhatsApp isn’t ready yet. You can turn it on later in Alerts.');
    }
  }, [waGone, toast]);
  const decidedRef = useRef(false); // per-session guard against a double-check

  // Decide whether to show it: one settings read once we have a session.
  useEffect(() => {
    if (!token || !userId || decidedRef.current) return undefined;
    const controller = new AbortController();

    // Fetch the phone field's lazy chunk alongside the check, so the dialog
    // doesn't open on an empty slot while libphonenumber downloads.
    import('../common/PhoneInput').catch(() => {});

    /*
     * Retried, because "we already asked" and "we could not find out" used to
     * be the same outcome.
     *
     * This is a ONE-SHOT prompt on the load right after signup: once it is
     * dismissed or answered it never returns. So a single failed request on
     * that exact load lost the number permanently, silently, with nothing
     * logged — and a phone on mobile data is far likelier to drop one request
     * than a laptop on wifi. That is the difference between signing up on a
     * desktop and seeing this, and signing up on a phone and never seeing it.
     *
     * Two attempts, a second apart. Only a real answer from the server is
     * allowed to be a reason not to prompt.
     */
    (async () => {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const settings = await fetchNotificationSettings({ accessToken: token, signal: controller.signal });
          if (controller.signal.aborted) return;
          // Show only if they've never given a number AND we've never asked.
          if (settings && !settings.phone && !settings.phonePrompted) {
            decidedRef.current = true;
            setOpen(true);
          } else if (settings) {
            // A definite answer that says "no": stop asking for this session.
            decidedRef.current = true;
          }
          return;
        } catch {
          if (controller.signal.aborted) return;
          // Leave decidedRef alone — we still do not know, so a later render
          // with a fresh token is free to try again.
          if (attempt === 0) await new Promise((r) => setTimeout(r, 1000));
        }
      }
    })();

    return () => controller.abort();
  }, [token, userId]);

  // Mark the prompt as shown so it never returns, whichever way it closes.
  const markPrompted = async () => {
    try {
      await updateNotificationSettings({ accessToken: token, markPhonePrompted: true });
    } catch {
      // Best-effort; the per-session guard keeps it from re-flashing meanwhile.
    }
  };

  const dismiss = () => {
    if (saving) return;
    setOpen(false);
    // Back to the top of the page they landed on: on a phone the keyboard
    // pushed the page down behind the dialog.
    scrollPageTop();
    // The WhatsApp step comes after the save, which already marked it.
    if (step !== 'whatsapp') void markPrompted();
  };

  const onPhoneChange = (e164, { valid, empty, country }) => {
    setPhone(e164);
    setPhoneValid(valid);
    setPhoneEmpty(Boolean(empty));
    setPhoneCountry(country ?? null);
    if (error) setError('');
  };

  const save = async () => {
    // The button is always pressable, so this is where "not yet" is said.
    if (phoneEmpty) {
      setError('Enter your mobile number first.');
      return;
    }
    if (!phoneValid) {
      setError(`That doesn’t look like a complete ${countryName(phoneCountry) ?? ''} mobile number — check the digits.`.replace('  ', ' '));
      return;
    }
    setSaving(true);
    setError('');
    // With WhatsApp on offer, its alerts box replaces the generic opt-in row.
    const alertsOn = showWa ? waChoices.alerts : optIn;
    try {
      await updateNotificationSettings({
        accessToken: token,
        phone, // already E.164 — the server re-validates it
        mobileNotificationsEnabled: alertsOn,
        markPhonePrompted: true,
      });
      if (showWa && (waChoices.alerts || waChoices.marketing)) {
        // Not closed: the number they just typed is their WhatsApp number.
        // Send it a 6-digit code and ask for it on the next step.
        setSaving(false);
        setStep('whatsapp');
        void wa.sendCode({ phone, ...waChoices });
        return;
      }
      setOpen(false);
      scrollPageTop();
      if (showWa) {
        toast.success('Number saved', 'You can turn on WhatsApp alerts anytime in Alerts.');
        return;
      }
      toast.success('Number saved', optIn ? 'Mobile alerts are on.' : 'You can turn on mobile alerts anytime in Settings.');
    } catch (e) {
      setError(e?.message?.includes('valid') ? 'Enter a valid mobile number.' : 'Could not save. Try again.');
      setSaving(false);
    }
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <PhonePromptDialog
          phone={phone}
          phoneValid={phoneValid}
          onPhoneChange={onPhoneChange}
          optIn={optIn}
          onOptInChange={setOptIn}
          error={error}
          saving={saving}
          onSave={save}
          onDismiss={dismiss}
          whatsapp={showWa ? { value: waChoices, onChange: setWaChoices } : null}
          confirmStep={step === 'whatsapp'
            ? (
              <WhatsappConfirmStep
                wa={wa}
                choices={waChoices}
                phone={phone}
                onDone={() => { setOpen(false); scrollPageTop(); }}
                onChangeNumber={() => { wa.changeNumber(); setStep('phone'); }}
              />
            )
            : null}
          confirmTitle={wa.phase === 'done' ? 'You’re all set' : 'Check your WhatsApp'}
        />
      )}
    </AnimatePresence>,
    document.querySelector('[data-tgx]') ?? document.body,
  );
}
