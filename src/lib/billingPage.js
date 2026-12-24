/**
 * Which Plan & billing page state a lifecycle case renders (lifecycle spec
 * §3.9 and each case's "Plan & billing" section).
 *
 *   s0 s2        setupEarly  the billing setup step; its CTA says "Continue setup"
 *   s3           setup       the billing setup step as it is
 *   t1 t6        trial       (no card: legacy, the existing "set up billing" card)
 *   tx           confirming  (no card: legacy, the same card)
 *   p            active
 *   pf           failed
 *   tc pc        cancelled
 *   te pe pg lf  ended       with endedFrom trial | pro | unpaid
 *   ac           comp
 *   xp           pass        a Trial Plan running: the plan picker, with its end
 *   xe           setup       a Trial Plan ended: the plan picker
 *   nr           unknown
 *
 * Null when the case is unknown (older API): the page falls back to its own
 * derivation, exactly as before.
 */
export function billingPageOf(life, { autoRenews = false, planState = null } = {}) {
  if (!life) return null;
  /*
   * A SETUP CASE IS NOT "NO PLAN".
   *
   * The shell puts anyone without an account (s0) or a connected key (s2)
   * into setup first, whatever they pay for. But this page is about the
   * subscription, and someone who is paying and deleted their accounts — or
   * is adding a new one — still has one: a renewal date, a card, a Cancel
   * button. Showing them the setup step instead would hide all of it while
   * the plan keeps renewing. So when the server reports a plan, the page
   * follows the plan.
   */
  const id = life.setup && planState && planState !== 'none' ? planState : life.id;
  switch (id) {
    case 's0':
    case 's2':
      return { page: 'setupEarly' };
    case 's3':
      return { page: 'setup' };
    case 't1':
    case 't6':
      return { page: autoRenews ? 'trial' : 'legacy' };
    case 'tx':
      return { page: autoRenews ? 'confirming' : 'legacy' };
    case 'p':
      return { page: 'active' };
    case 'pf':
      return { page: 'failed' };
    case 'tc':
      return { page: 'cancelled', trial: true };
    case 'pc':
      return { page: 'cancelled', trial: false };
    case 'te':
    case 'lf':
      return { page: 'ended', endedFrom: 'trial', legacyFree: life.id === 'lf' };
    case 'pe':
      return { page: 'ended', endedFrom: 'pro' };
    case 'pg':
      return { page: 'ended', endedFrom: 'unpaid' };
    case 'xp':
      return { page: 'pass' };
    case 'xe':
      return { page: 'setup' };
    case 'ac':
      return { page: 'comp' };
    case 'nr':
      return { page: 'unknown' };
    default:
      return null;
  }
}

/**
 * When a failed renewal was attempted: one billing period before the period
 * end the provider reports. Null when that is not a past date, so a date is
 * never guessed.
 */
export function failedAttemptAt(periodEnd, interval, now = Date.now()) {
  if (!periodEnd) return null;
  const end = new Date(periodEnd);
  if (Number.isNaN(end.getTime())) return null;
  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  const months = { monthly: 1, quarterly: 3, yearly: 12 }[interval] ?? 1;
  const at = new Date(end);
  at.setUTCMonth(at.getUTCMonth() - months);
  return at.getTime() <= nowMs ? at.toISOString() : null;
}
