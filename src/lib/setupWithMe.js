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
