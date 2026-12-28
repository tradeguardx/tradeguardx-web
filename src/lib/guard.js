import { formatResumes } from '../components/dashboard/shell/format';

/**
 * Guard state — the single derived answer to "am I protected?"
 *
 * Every screen reads this; nothing recomputes it locally. Pure functions over
 * the API shapes we already have (trading account row, exchange connection
 * summary, rules bundle, notification settings). No new endpoints.
 *
 *   enforcementOf  what CAN act on the account, independent of any lock
 *     'armed'        trading-scope key verified AND ≥1 rule on AND setup complete
 *     'watching'     key present but read-only — we see fills, cannot act
 *     'unprotected'  no key, or no rules on, or setup incomplete
 *     'loading'      the account's connection/rules have not been fetched yet
 *
 *   guardOf        = lockActive ? 'locked' : enforcementOf
 *
 * `loading` exists because the absence of data and the absence of a key look
 * identical in these shapes: both are `connection: null`. Without it, every
 * screen asserted "No key with trading scope" for the half-second before the
 * first fetch landed, which is the most alarming thing the product can say
 * and it was saying it to people who were fully protected. Callers pass
 * `loaded` through; anything derived while false is neutral, never a verdict.
 *
 * Gap resolution (first unmet wins) drives the band body, its CTA and the
 * Overview next action. Alerts are gap 5: they do not lower enforcement —
 * the engine still closes positions — but a breach would be silent.
 */
import { usesDeltaSignIn } from './deltaSignIn';

export const ENFORCEMENT = { ARMED: 'armed', WATCHING: 'watching', UNPROTECTED: 'unprotected', LOADING: 'loading' };
export const GUARD = { ...ENFORCEMENT, LOCKED: 'locked' };

/** True while this account's guard state is still unknown. */
export function isLoadingGuard(guard) {
  return guard === GUARD.LOADING;
}

/**
 * Is the account's setup complete enough to size limits and connect?
 * A venue is always required. A sizing balance is only required for
 * *funded* (prop-firm) accounts — that is the only kind the add-account
 * form collects one for; live exchange accounts (Delta) take their balance
 * from the exchange itself.
 */
export function setupCompleteOf(account) {
  if (!account) return false;
  const venue = typeof account.propFirmSlug === 'string' && account.propFirmSlug.trim().length > 0;
  if (!venue) return false;
  if (account.equityMode !== 'funded') return true;
  const size = Number(account.accountSize);
  return Number.isFinite(size) && size > 0;
}

/** Active kill-switch / cooldown lock end, or null. */
export function lockUntilOf(account, now = Date.now()) {
  const iso = account?.cooldownUntil ?? account?.cooldown_until ?? null;
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) && t > now ? t : null;
}

export function enabledRuleCount(bundle) {
  const instances = bundle?.instances ?? bundle?.rules ?? [];
  return instances.filter((r) => r?.enabled !== false).length;
}

export function totalRuleCount(bundle) {
  return (bundle?.templates ?? []).length || (bundle?.instances ?? bundle?.rules ?? []).length;
}

export function hasAlertChannel(settings) {
  if (!settings) return false;
  return Boolean(
    settings.telegramConnected ||
      settings.emailNotificationsEnabled ||
      (settings.mobileNotificationsEnabled && settings.phone),
  );
}

/**
 * Ordered gaps. Each is { key, title, body, cta, to }. `to` is a dashboard
 * route the CTA navigates to. Returns [] when nothing is missing.
 */
export function gapsOf({ account, connection, rules, notifications, entitled = true, mandate = true, trialSpent = false, untilFirstLock = false, loaded = true }) {
  // Copy verbatim from the reference's gapOf(). Read-only is not a gap here —
  // it is the 'watching' state, with its own band copy (see describeGuard).
  //
  // Nothing is a gap until the data is in: a pending fetch is not a missing
  // key, and saying so turned every login into a false alarm.
  if (!loaded) return [];
  const gaps = [];
  if (!setupCompleteOf(account)) {
    gaps.push({
      key: 'setup',
      short: 'account unfinished',
      title: 'This account is not set up yet',
      body: 'Pick the venue and tell us the balance to size limits against — every limit is a percentage of it, so nothing can be computed until it is set.',
      cta: 'Finish setup',
      to: '/dashboard/account/trading',
    });
  }
  const hasKey = connection && connection.status === 'active';
  // A key that WAS connected and the exchange now refuses (revoked, deleted,
  // expired) is not "no key": say what happened. 8 Nov 2026: a revoked demo key
  // read "No key with trading scope" over a trade we could no longer see.
  const keyRejected = connection && (connection.status === 'failed' || connection.status === 'revoked');
  /* Delta India signs in on Delta's page: no "key" in any of these words. */
  const signIn = usesDeltaSignIn(account?.propFirmSlug, connection);
  if (keyRejected && signIn) {
    gaps.push({
      key: 'key',
      short: 'sign-in stopped working',
      title: 'Your Delta sign-in stopped working',
      body: 'Delta no longer accepts the sign-in, so we have stopped watching this account: trades you open now are not protected, and we cannot see them close. Sign in with Delta again to switch the guard back on.',
      sub: 'The engine can no longer act on this account. Sign in with Delta again and it can cancel orders and close positions for you.',
      cta: 'Sign in again',
      action: 'Sign in again',
      to: '/dashboard/connect',
    });
  } else if (keyRejected) {
    gaps.push({
      key: 'key',
      short: 'key rejected',
      title: 'Your API key was rejected',
      body: 'The exchange refused your key, so it was revoked, deleted or has expired. We have stopped watching this account: trades you open now are not protected, and we cannot see them close. Connect a new key to switch the guard back on.',
      cta: 'Reconnect the key',
      to: '/dashboard/connect',
    });
  } else if (!hasKey && signIn) {
    gaps.push({
      key: 'key',
      short: 'Delta not connected',
      title: 'Delta is not connected',
      body: 'Sign in with Delta and the engine can cancel orders and close positions for you. Until then nothing acts on your rules.',
      sub: 'The engine cannot act on this account yet. Sign in with Delta and it can cancel orders and close positions for you.',
      cta: 'Connect Delta',
      action: 'Connect Delta',
      to: '/dashboard/connect',
    });
  } else if (!hasKey) {
    gaps.push({
      key: 'key',
      short: 'no trading key',
      title: 'No key with trading scope',
      body: 'Connect a key with trading scope and the engine can cancel orders and close positions for you. Until then nothing acts on your rules.',
      cta: 'Connect the key',
      to: '/dashboard/connect',
    });
  }
  /*
   * BILLING IS A GAP LIKE ANY OTHER.
   *
   * The engine will not arm without an entitlement, so a user with an account,
   * a live key and five rules switched on is protected by exactly nothing —
   * and every line on this list used to tell them they were done. The rules
   * gap below even promised "switch on a rule and the guard arms itself",
   * which for an unentitled user was simply false.
   *
   * It sits third on purpose: after the key, because that is the first point
   * the ask is worth anything (their balance is read from the key, so the
   * price screen can name their own daily limit), and before rules, because
   * writing rules nothing will enforce is the most disheartening way to spend
   * ten minutes in this product.
   *
   * `entitled` defaults true so a caller that has not loaded a subscription
   * yet cannot flash "you have not paid" at someone who has — the same
   * fail-open rule the key and rules gaps follow.
   */
  /*
   * TWO DIFFERENT PEOPLE, ONE STEP.
   *
   * `entitled` is "has access right now". `mandate` is "has a payment method
   * attached". For a mandate-first signup they always agree. They come apart
   * for the users who signed up under the old no-card trial: protected today,
   * nothing attached, and the guard goes quiet on the day it lapses.
   *
   * Reading only `entitled` ticked this step as done for them and then said
   * nothing until the protection was already gone. They are asked, and they
   * are NOT blocked — the trial they were given still runs to its end.
   */
  if (!entitled || !mandate) {
    gaps.push(
      entitled
        ? {
            key: 'billing',
            // Access is live (trial), so the engine IS enforcing: a nudge,
            // not a missing step. Live guard keeps the limits bar for it.
            guarding: true,
            short: 'no payment method',
            /* The connect trial ends at the first rule lock, not on a day
               (owner, 29 Dec 2026: "we are saying 3 days but its not true"). */
            title: untilFirstLock ? 'Free trial: until your first lock' : 'No payment method on your trial',
            body: untilFirstLock
              ? 'Your guard is running. The free trial ends the first time a rule locks your account, or after 3 days if none does. That lock runs in full. Choose a plan and your guard stays on after it.'
              : 'Your guard is running, and on the day your trial ends it stops — there is nothing attached to keep it going. Add one now and you keep every day you have left.',
            cta: untilFirstLock ? 'See plans' : 'Set up billing',
            to: '/dashboard/activate',
          }
        : trialSpent
          ? {
              /*
               * THEY HAVE ALREADY HAD THE FREE WEEK.
               *
               * The offer below is a promise the checkout will not keep:
               * `trialDaysForUser` returns 0 for a spent trial, so "the first
               * 7 days are free and nothing is charged today" was shown to
               * someone who would be debited in full the moment they pressed
               * it. It is also the wrong thing to say to a person who has
               * used the product for a week and watched it stop.
               */
              key: 'billing',
              short: 'trial ended',
              title: 'Your free trial has ended',
              body: 'Nothing is enforcing your rules any more. Choose a plan to switch the guard back on.',
              cta: 'See plans',
              to: '/dashboard/activate',
            }
          : {
            key: 'billing',
            short: 'guard not switched on',
            title: 'Your guard is not switched on',
            body: 'Rules are written down but nothing enforces them until the guard is on. Start your free trial, or choose Pro.',
            cta: 'Choose a plan',
            to: '/dashboard/activate',
          },
    );
  }
  if (enabledRuleCount(rules) === 0) {
    gaps.push({
      key: 'rules',
      short: 'no rules on',
      title: 'No rules are switched on',
      body: entitled
        ? `${signIn ? 'Delta is' : 'Your key is'} connected and verified — there is simply nothing for the engine to enforce. Switch on a rule and the guard arms itself.`
        : 'Nothing is enforced yet. Switch on a rule here, and switch the guard on to make it act.',
      ...(signIn ? { sub: 'Delta is connected and verified. There is simply no rule for the engine to enforce — switch one on and the guard arms itself.' } : {}),
      cta: 'Choose rules',
      to: '/dashboard/rules',
    });
  }
  if (!hasAlertChannel(notifications)) {
    gaps.push({
      key: 'alerts',
      short: 'no alert channel',
      title: 'No alert channel connected',
      body: 'The guard would act without telling you. Connect Telegram or email so a breach is never silent.',
      cta: 'Set up alerts',
      to: '/dashboard/alerts',
    });
  }
  return gaps;
}

export function enforcementOf({ account, connection, rules, loaded = true, entitled = true }) {
  if (!loaded) return ENFORCEMENT.LOADING;
  if (!setupCompleteOf(account)) return ENFORCEMENT.UNPROTECTED;
  if (!connection || connection.status !== 'active') return ENFORCEMENT.UNPROTECTED;
  if (enabledRuleCount(rules) === 0) return ENFORCEMENT.UNPROTECTED;
  /*
   * ENTITLEMENT, BEFORE CAPABILITY.
   *
   * The engine stopped acting for accounts whose plan has lapsed — it has no
   * agreement to place a close order on them. This screen has to agree with
   * it. A dashboard reading ARMED over an engine that will not act is the most
   * dangerous state this product can produce: someone sizes a position
   * believing a killswitch is behind it.
   *
   * WATCHING is the honest word for it, and it is already the word for a
   * read-only key: data still flows, alerts still arrive, nothing intervenes.
   * Checked BEFORE capability so the copy can say "your plan lapsed" rather
   * than sending someone to replace a key that works perfectly.
   *
   * Defaults to true, so an account whose plan is not loaded yet is never
   * shown as unprotected on a guess.
   */
  if (entitled === false) return ENFORCEMENT.WATCHING;
  if (connection.enforcementCapable === false) return ENFORCEMENT.WATCHING;
  return ENFORCEMENT.ARMED;
}

/**
 * Can a manual lockout actually hold? It needs an account that is set up and
 * a key that can ACT — nothing else. Rules are the automatic side of the
 * product; a lockout is the user deciding to stop, and the engine's cooldown
 * watchdog closes anything opened during it whether or not a single rule is
 * switched on. Gating this on `enforcement === 'armed'` told someone who
 * wanted to lock themselves out to go configure a rule first, which is both
 * wrong and exactly the wrong moment to ask for configuration.
 */
export function canLockOutOf({ account, connection, loaded = true }) {
  if (!loaded) return false;
  if (!setupCompleteOf(account)) return false;
  if (!connection || connection.status !== 'active') return false;
  return connection.enforcementCapable !== false;
}

export function guardOf(input, now = Date.now()) {
  // A live lock is read off the account row, which arrives with the account
  // list — so it is still authoritative before the guard fetch lands.
  return lockUntilOf(input.account, now) ? GUARD.LOCKED : enforcementOf(input);
}

/**
 * Pill, band and hero copy per guard state — transcribed from the reference's
 * guardFor(). `label` is the account-row word (stateOf), `pill` the header word.
 */
/**
 * Which rule locked the account, and why the clock reads what it does — one
 * table for every screen (Overview's hero and Live guard's panel read it).
 * Keys are trading_accounts.cooldown_reason. A max-trades lock runs to the
 * next daily reset, so "6h 51m" looks like an arbitrary penalty unless the
 * screen says it is the rest of the day.
 */
export const RULE_LOCKS = {
  max_trades_day: { name: 'Max trades per day', why: 'You used the day\u2019s trades. Not a fixed penalty — the rest of the day.', daily: true },
  daily_loss: { name: 'Daily loss protection', why: 'You hit the day\u2019s loss limit. Not a fixed penalty — the rest of the day.', daily: true },
  daily_target: { name: 'Daily profit target', why: 'Target booked and flat, so the day locks to keep the gain.', daily: true },
  profit_lock: { name: 'Profit lock', why: 'Profit fell back to the amount you locked in, so the day ends there.', daily: true },
  consecutive_losses: { name: 'Break after losses in a row', why: 'A losing streak tripped the cooldown. This one is a fixed window.', daily: false },
};

/** The second line under "Not protected", per gap. See describeGuard. */
const SUB_FOR_GAP = {
  setup: 'This account is missing details the engine needs before it can size a limit. Finish it and the guard can be armed.',
  key: 'The engine has no key with permission to act. Connect one with trading scope and it can cancel orders and close positions for you.',
  billing: 'Enforcement needs an active plan. Your rules stay exactly as you left them until one is on.',
  rules: 'Your key is connected and verified. There is simply no rule for the engine to enforce — switch one on and the guard arms itself.',
  alerts: 'The guard acts either way. Without a channel it just will not be able to tell you when it does.',
};

export function describeGuard(guard, { on = 0, total = 0, gap = null, label = '', readOnly = false, entitled = true, lockReason = null, lockUntil = null, signIn = false } = {}) {
  switch (guard) {
    case GUARD.LOADING:
      // Deliberately says nothing about protection: we do not know yet, and a
      // guess in either direction is worse than a blank.
      return {
        pill: '', label: '', tone: 'neutral', pillNote: '',
        title: '', sub: '',
        showBand: false, bandTitle: '', bandBody: '', cta: '', to: '/dashboard/live', action: '',
        loading: true,
      };
    case GUARD.LOCKED: {
      // Who started it decides the copy (audit #2): Overview said "You armed
      // the manual killswitch yourself" for every lock, while Live guard said
      // "Locked by a rule". Same rule as Live: anything but 'manual' is a rule.
      const manual = lockReason === 'manual';
      const rule = manual ? null : RULE_LOCKS[lockReason] ?? null;
      const resumes = lockUntil ? `Trading resumes ${formatResumes(lockUntil)}.` : '';
      const title = manual
        ? 'Locked. You asked us to keep you out.'
        : rule ? `Locked by a rule: ${rule.name}.` : 'Locked by a rule.';
      const sub = manual
        ? 'You armed the manual killswitch yourself. It clears on its own when the clock runs out — there is no button here that ends it early.'
        : [rule?.why, resumes, 'It clears on its own — there is no button here that ends it early.'].filter(Boolean).join(' ');
      return {
        pill: 'Locked', label: 'Locked', tone: 'red', pillNote: 'no trading on this account',
        title,
        sub,
        showBand: true,
        bandTitle: 'This account cannot trade until the lockout expires',
        bandBody: readOnly
          ? 'Rule edits and key changes are blocked while the lock runs, so you cannot undo it. But the key on this account is read-only — we cannot close anything you open in the meantime. Treat this as a promise to yourself, not a barrier.'
          : `Anything opened while the lock runs is force-closed on sight. Rule edits and ${signIn ? 'connection' : 'key'} changes are blocked too, so the lock cannot be worked around.`,
        cta: 'See the countdown', to: '/dashboard/live', action: 'See countdown',
      };
    }
    case GUARD.ARMED:
      return {
        pill: 'Armed', label: 'Armed', tone: 'mint', pillNote: `${on} rules enforcing`,
        title: on === 1 ? `Armed. 1 of your ${total} rules is watching every fill.` : `Armed. ${on} of your ${total} rules are watching every fill.`,
        sub: `${signIn ? 'Delta is connected with trading access' : 'A trading-scope key is connected'} and the engine holds a live socket to ${label}. Break a rule and we cancel your orders, close your positions, then verify you are flat before we stop.`,
        showBand: false, bandTitle: '', bandBody: '', cta: '', to: '/dashboard/live', action: 'Manage',
      };
    case GUARD.WATCHING:
      // Same state, two causes, and the fix for one is useless for the other.
      if (entitled === false) {
        return {
          pill: 'Watching only', label: 'Watching only', tone: 'amber', pillNote: 'your plan has lapsed',
          title: 'Watching only. Your plan ended, so nothing is being enforced.',
          sub: 'Your trades and journal keep updating, and your rules are still here exactly as you left them. What has stopped is the acting: we will not cancel an order or close a position on this account while the plan is lapsed.',
          showBand: true,
          bandTitle: `The killswitch is off — this is not a ${signIn ? 'connection' : 'key'} problem`,
          bandBody: `${signIn ? 'Your Delta connection is fine.' : 'Your API key is fine.'} Enforcement needs an active plan, and this one has run out. Restart it and the guard arms again on the next fill — nothing needs reconnecting.`,
          cta: 'See plans', to: '/dashboard/account/billing', action: 'See plans',
        };
      }
      return {
        pill: 'Watching only', label: 'Watching only', tone: 'amber', pillNote: 'cannot close positions',
        title: 'Watching only. We can see a breach — we cannot stop it.',
        sub: 'The key on this account is read-only. Your rules are evaluated and you will get alerts, but the engine has no permission to cancel an order or close a position. Nothing is being enforced.',
        showBand: true,
        bandTitle: 'Read-only key — the killswitch is not live on this account',
        bandBody: 'This is the failure mode worth knowing about: everything looks normal, alerts still arrive, and nothing actually intervenes. Replace the key with one that has trading scope.',
        cta: 'Replace the key', to: '/dashboard/connect', action: 'Replace key',
      };
    default:
      return {
        pill: 'Not protected', label: 'Not protected', tone: 'red', pillNote: 'setup unfinished',
        title: gap
          ? `Not protected. ${gap.title.replace(/^The |^This /, '')}`
          : on > 0 ? `Not protected. Your ${on} rules exist, nothing enforces them.` : 'Not protected. No rules are switched on yet.',
        /*
         * NAME THE ONE THING THAT IS MISSING.
         *
         * This said "finish setup" whatever was wrong. Onboarding is four
         * steps now — exchange, account, key, billing — and rules come after
         * it, so a user who has finished all four and simply has no rule
         * switched on was told to go and finish a setup they had completed.
         * The generic line also claimed "your rules are written down" to
         * someone with none.
         */
        sub: gap?.sub ?? SUB_FOR_GAP[gap?.key] ?? 'Nothing is enforcing this account yet. Until that is sorted your rules are written down but nothing acts on them.',
        showBand: true,
        bandTitle: gap ? gap.title : 'Nothing is enforcing this account yet',
        bandBody: gap ? gap.body : 'Connect a key with trading scope and the engine can cancel orders and close positions for you. Until then nothing acts on your rules.',
        cta: gap ? gap.cta : 'Finish setup', to: gap ? gap.to : '/dashboard/account/trading',
        action: gap && gap.key === 'key' ? (gap.action ?? 'Connect key') : 'Finish setup',
      };
  }
}

/** Enforcement-accurate verb phrases. Branch on these; never write one copy for both. */
export function enforcementCopy(enforcement) {
  if (enforcement === ENFORCEMENT.ARMED) {
    return {
      action: 'we cancel your orders, close your positions, then verify you are flat',
      lossLimit: 'loss limit — guard closes everything',
    };
  }
  return {
    action: 'we alert you and log it — we cannot close anything',
    lossLimit: 'loss limit — we alert you, we cannot close',
  };
}

/**
 * Rule-lock state re-derived against the live clock. The API's `locked` /
 * `settling` flags are true at fetch time only; a lock that engages between
 * polls would otherwise still show the picker, and the change would be
 * refused with a 423 the user could not have predicted.
 */
export function ruleLockNow(rl, now = Date.now()) {
  if (!rl) return null;
  if (rl.mode === 'day') return { ...rl, settling: false, locked: Boolean(rl.locked && (!rl.lockedUntil || Date.parse(rl.lockedUntil) > now)) };
  const until = rl.lockedUntil ? Date.parse(rl.lockedUntil) : NaN;
  const at = rl.locksAt ? Date.parse(rl.locksAt) : NaN;
  const active = Number.isFinite(until) && now < until;
  return { ...rl, locked: Boolean(active && Number.isFinite(at) && now >= at), settling: Boolean(active && Number.isFinite(at) && now < at) };
}
