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
 * The popup asks at most once a day per account (owner, 10 Dec 2026). Once
 * ever was too few: the people it is for leave and come back a day later
 * from a reminder email, still stuck, and never saw it again. It only shows
 * while the account is not connected, so it stops by itself.
 */
const POPUP_EVERY_MS = 20 * 60 * 60 * 1000;
export function popupNotShownYet(accountId, now = Date.now()) {
  if (!accountId) return false;
  try {
    const prev = Number(localStorage.getItem(`tgx-swm-popup:${accountId}`));
    return !prev || now - prev > POPUP_EVERY_MS;
  } catch {
    return false;
  }
}

export function markPopupShown(accountId) {
  try { localStorage.setItem(`tgx-swm-popup:${accountId}`, String(Date.now())); } catch { /* private mode */ }
}
