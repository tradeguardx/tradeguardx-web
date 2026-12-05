/**
 * "Lock now, keep this trade" (owner, 5 Dec 2026): the kill switch is on from
 * the press and ends at press + hours; the open trade keeps running. Stored
 * as pending_lock_* on the account.
 */

/** When it ends: press + hours (older API rows carry no endsAt). */
export function pendingEndsAt(pending) {
  if (!pending) return null;
  if (pending.endsAt) return new Date(pending.endsAt).getTime();
  const t = new Date(pending.requestedAt).getTime();
  return Number.isFinite(t) ? t + Number(pending.hours) * 3_600_000 : null;
}

/** The kept-trade kill switch, or null once its timer has run out. */
export function activePending(pending, now = Date.now()) {
  const end = pendingEndsAt(pending);
  return end != null && end > now ? pending : null;
}
