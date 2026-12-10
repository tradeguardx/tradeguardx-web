import { FOUNDER_WHATSAPP } from '../config/contact';

/** The message typed into WhatsApp by "Set it up with me" (components/dashboard/SetupWithMe.jsx). */
export function setupWithMeRef(userId) {
  return userId ? String(userId).slice(0, 8) : null;
}

export function setupWithMeMessage({ venueName, userId, errorTitle }) {
  const ref = setupWithMeRef(userId);
  const where = venueName ? `connecting ${venueName}` : 'setting up';
  const what = errorTitle
    ? `Hi, I got "${errorTitle}" while ${where} on TradeGuardX. Can you help?`
    : `Hi, I'd like help ${where} to TradeGuardX.`;
  return ref ? `${what} (ref: ${ref})` : what;
}

/** "Came back": this account's key step was first seen 10+ minutes ago. */
export function keyStepSeenLongAgo(storageKey, now = Date.now()) {
  if (!storageKey) return false;
  try {
    const prev = Number(localStorage.getItem(storageKey) || 0);
    return Boolean(prev) && now - prev > 10 * 60 * 1000;
  } catch {
    return false;
  }
}

/**
 * On a computer, wa.me opens WhatsApp Web, which first wants a QR login from
 * the phone. Most people stop there (owner, 10 Dec 2026). So on a computer the
 * button shows a QR code instead: scanned with the phone's camera it opens the
 * chat on the phone with the message typed. "Open WhatsApp on this computer"
 * stays for people who have the desktop app.
 */
export function isComputer() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

/** "+91 88202 85150" for an Indian number, "+<digits>" otherwise. */
export function displayWhatsAppNumber(digits = FOUNDER_WHATSAPP) {
  const d = String(digits).replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  return `+${d}`;
}
