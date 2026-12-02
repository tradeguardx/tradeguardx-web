/**
 * Who sees the daily WhatsApp popup, and when. Pure, so it is tested on its
 * own (WhatsappPrompt.test.jsx). See WhatsappPrompt.jsx for the reasoning.
 */
import { dayOf } from './reviewPromptGate';

export { dayOf };
// Never on top of setup, billing, the review page, or the Alerts page (the
// WhatsApp card is already there).
export const SKIP_PATHS = ['/dashboard/setup', '/dashboard/review', '/dashboard/account/billing', '/dashboard/alerts'];

export const askedToday = (memo, now) => memo.lastDay === dayOf(now);

export function shouldAskWhatsapp({ wa, settings, memo, reviewMemo, now, pathname }) {
  // Only once the service answers that WhatsApp is available for them.
  if (!wa || wa.configured !== true) return false;
  // Already on, or they said STOP (never nag someone who opted out).
  if (wa.status === 'active' || wa.status === 'stopped') return false;
  // A code is out right now: they are mid-way through on another screen.
  if (wa.otp && !wa.otp.undeliverable && Date.parse(wa.otp.expiresAt) > now) return false;
  // First visit is the number prompt's job; start the day after it.
  if (!settings || !settings.phonePrompted) return false;
  if (SKIP_PATHS.some((p) => pathname.startsWith(p))) return false;
  if (memo.never) return false;
  if (askedToday(memo, now)) return false;
  // One popup a day at most: not on a day the review popup was shown.
  if (reviewMemo && reviewMemo.lastDay === dayOf(now)) return false;
  return true;
}
