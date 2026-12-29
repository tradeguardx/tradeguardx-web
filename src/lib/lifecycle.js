/**
 * THE ACCOUNT LIFECYCLE, AS THE SHELL SHOWS IT.
 *
 * One rule above all: never say "protected" when the engine is not acting,
 * and never say "not protected" when it is. So this file never decides
 * protection. subscription-service does (lifecycleState.ts), and returns the
 * plan state and `protected` on /me; the risk engine is tested against the
 * same table. This file only turns that state into words, tones and locks.
 *
 * The strings are the lifecycle spec's (design handoff 10,
 * reference/01_states.data.js). Where the spec's copy names a fact the API
 * does not give us yet — the amount due, the card, the retry dates — the
 * sentence is cut back to what we know rather than filled with a guess.
 * Each such place is marked TODO(api).
 *
 * Setup states come FIRST, as in the spec's derivation (§2, first match
 * wins): no account → s0, a key never connected → s2, whatever the plan. A
 * cancelled trial on a fresh account with no key is s2, not tc — nothing can
 * be watched on it. s3 is a connected key with no plan yet (the server's
 * `none`). A key that was connected and has since failed (invalid, revoked)
 * is not setup: the plan state stands and the key problem shows as the
 * account's own condition (§5, scenario Q).
 */

import { getUserZone } from './userZone';

/** The engine is enforcing in these. Mirrors lifecycleState.ts PROTECTED. */
export const PROTECTED_STATES = ['t1', 't6', 'tc', 'tx', 'p', 'pc', 'ac', 'nr', 'xp', 'mp', 'mc'];

/** A key exists and nothing is enforced: the red, non-dismissible states. */
export const UNPROTECTED_STATES = ['pf', 'te', 'pe', 'pg', 'lf', 'xe', 'me'];

export const SETUP_STATES = ['s0', 's2', 's3', 'mn', 'ms', 'mk'];

const BILLING = '/dashboard/account/billing';
const ONBOARDING = '/dashboard/setup';

/** Route ids the spec locks, to the dashboard paths they cover. */
export const LOCK_ROUTES = {
  live: ['/dashboard/live'],
  journal: ['/dashboard/journal'],
  trades: ['/dashboard/trades'],
  tax: ['/dashboard/tax'],
  overview: ['/dashboard/overview'],
};

export function lockedRouteOf(pathname, locks) {
  for (const id of locks ?? []) {
    if ((LOCK_ROUTES[id] ?? []).some((p) => pathname === p || pathname.startsWith(`${p}/`))) return id;
  }
  return null;
}

/** Key statuses that mean a key WAS connected and is not working now.
 *  `revoked` is a disconnect (by the user, or the exchange killed the key);
 *  `failed` is the engine giving up on it; `invalid` is an older spelling. */
const FAILED_KEY = ['invalid', 'revoked', 'failed'];

/** 'none' (never connected) | 'ok' | 'failed', from the credentials status. */
export function keyStateOf(connection) {
  const st = connection?.status ?? null;
  if (st === 'active') return 'ok';
  if (FAILED_KEY.includes(st)) return 'failed';
  return 'none';
}

/**
 * Which of the spec's states this user is in, in the spec's order.
 *
 * Null while anything it depends on is unknown (plan state not loaded, or an
 * older API). The callers then leave the existing shell exactly as it was:
 * no lock, no red band, nothing claimed — an unloaded state must never read
 * as unprotected.
 */
export function lifecycleIdOf({ planState, accountsCount, keyState }) {
  if (!planState) return null;
  if (!accountsCount) return 's0';
  if (keyState === 'none') return 's2';
  /* No plan yet and no WORKING key: setup is not finished. A key connected
     once and since disconnected must not read "Key connected. Guard is off."
     With a plan, a dead key keeps the plan's case and the account's own key
     message says what to fix (§5, scenario Q). */
  if (planState === 'none' && keyState !== 'ok') return 's2';
  if (planState === 'none') return 's3';
  return planState;
}

/* ── MetaTrader: the account's plan is its own seat (owner, 28 Nov 2026) ──
 *
 * Pay first, then connect. The user's crypto plan never decides these, and
 * these never touch a crypto account. user-service sends `mtSeat` on each MT
 * account: active | ending | pass | ended | none.
 *
 *   mn  no seat, not connected → setup, connect step (connect first, 8 Dec 2026)
 *   ms  no seat, connected     → setup, plan step (free trial or a plan)
 *   mk  paid, not connected    → setup, connect step
 *   mp  paid and connected     → protected
 *   mc  connected, cancelled   → protected until the period end
 *   me  seat ended             → renew
 */
export function isMtAccount(account) {
  return account?.propFirmSlug === 'mt';
}

export function mtCovered(seat) {
  return seat?.state === 'active' || seat?.state === 'ending' || seat?.state === 'pass';
}

/** Null while the seat is unknown (older API): never a red verdict from that. */
export function mtLifecycleIdOf({ seat, keyState, preview = null }) {
  if (!seat) return null;
  /* Not connected yet: setup is the next thing, not money (owner, 8 Dec
     2026: "hasn't done any setup but it asks to choose a plan"). */
  if (seat.state === 'none') return keyState === 'ok' || preview ? 'ms' : 'mn';
  if (seat.state === 'ended') return 'me';
  if (keyState !== 'ok') return 'mk';
  return seat.state === 'ending' ? 'mc' : 'mp';
}

function day(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: getUserZone() });
}

const ENDED_FACTS = [
  ['Rules', 'Saved, not enforced', 'Exactly as you left them'],
  ['Trades', 'Kept', 'All history stays readable'],
  ['Tax history', 'Kept', 'Reports still download'],
];

const ENDED_LOCK_BODY = 'Your rules and entries are saved, not deleted. Subscribe and this switches back on.';

/**
 * Everything the shell needs for one state.
 *
 * @param {string|null} id     from lifecycleIdOf
 * @param {{ endsAt?: string|null, periodEnd?: string|null, autoRenews?: boolean, accountName?: string }} ctx
 *   endsAt     — /me `stateEndsAt`: end of the protected window (tc, pc, tx)
 *   periodEnd  — the subscription's period end; for pe, when it ended
 *   autoRenews — a card is on file for this trial. Without one (the old
 *                no-card trial) t1/t6 keep the existing "set up billing"
 *                prompt instead of the spec's charge notice: there is no
 *                charge coming, and saying there is would be false.
 *   accountName — the selected account, for "Nothing is watching {account}"
 *   keyState   — keyStateOf the selected account: s2 says "disconnected"
 *                rather than "not connected yet" when a key once worked
 *   price      — the plan's price for their billing period, "₹1,299". The
 *                list price: TODO(api) the provider's actual amount due,
 *                which differs only while a coupon applies. Sentences that
 *                need it drop the figure when it is unknown.
 */
export function lifecycleView(id, ctx = {}) {
  if (!id) return null;
  const until = day(ctx.endsAt);
  const price = ctx.price || null;
  const acct = ctx.accountName || 'Your account';
  const base = {
    id,
    protected: PROTECTED_STATES.includes(id),
    unprotected: UNPROTECTED_STATES.includes(id),
    setup: SETUP_STATES.includes(id),
    ended: false,
    endedFrom: null,
    /** Spec pill text and tone; null = keep the existing guard pill. */
    pill: null,
    tone: null,
    /** The line under the logo; null = keep the existing plan line. */
    plan: null,
    /** The spec's band; null = keep the existing band behaviour. */
    band: null,
    hero: null,
    locks: [],
    lock: null,
    ks: { enabled: true, tip: 'Lock yourself out for a few hours' },
    badges: {},
    rulesBadge: null,
    facts: null,
    dial: null,
    /** One line for the Overview; says what is and is not happening. */
    plainEnglish: null,
    /** Shown once on entering the state. */
    toast: null,
  };

  switch (id) {
    /* ── Setup ───────────────────────────────────────────────────────── */
    case 's0':
    case 's2':
      return {
        ...base,
        /* Five steps (27 Dec 2026): exchange, key, score, rules, plan. s2 is at the key, step 2. */
        pill: id === 's0' ? 'Set up · 0 of 5' : 'Not protected',
        /* Amber while the key has simply not been connected yet (a step to
           do). Red only for a key that worked and then stopped. */
        tone: id === 's0' ? 'neutral' : ctx.keyState === 'failed' ? 'red' : 'amber',
        plan: id === 's0' ? 'Setup · step 1 of 5' : 'Setup · step 2 of 5',
        band: id === 's0'
          ? { tone: 'neutral', title: 'Finish setup to switch your guard on.', body: 'About three minutes. Until then nothing is watching your trades.', cta: 'Continue setup', to: ONBOARDING }
          : ctx.keyState === 'failed'
            ? (ctx.signIn
              ? { tone: 'red', title: `${ctx.accountName || 'This account'}'s Delta sign-in stopped working.`, body: 'Sign in with Delta again to turn your rules into actions.', cta: 'Sign in again', to: ONBOARDING }
              : { tone: 'red', title: `${ctx.accountName || 'This account'}'s key is disconnected.`, body: 'Reconnect it to turn your rules into actions.', cta: 'Reconnect key', to: ONBOARDING })
            /* Amber: a step still to do, nothing broken. Red is the line above,
               a key that worked and stopped. */
            : { tone: 'amber', title: `Nothing is watching ${ctx.accountName || 'this account'} yet.`, body: ctx.signIn ? 'Sign in with Delta to turn your rules into actions.' : 'Connect the key to turn your rules into actions.', cta: ctx.signIn ? 'Connect Delta' : 'Connect key', to: ONBOARDING },
        locks: ['live', 'journal', 'trades', 'tax'],
        lock: {
          eyebrow: id === 's0' ? 'Let’s get you set up' : ctx.keyState === 'failed' ? (ctx.signIn ? 'Delta disconnected' : 'Key disconnected') : 'Almost there',
          title: id === 's0' ? 'Add your account to see this'
            : ctx.signIn ? (ctx.keyState === 'failed' ? 'Sign in with Delta again to see this' : 'Connect Delta to see this')
              : ctx.keyState === 'failed' ? 'Reconnect your key to see this' : 'Connect your key to see this',
          body: id === 's0'
            ? 'This page fills in from your exchange. Finish setup and it comes alive.'
            : 'Nothing can show here until we can read your exchange.',
          /* What is left (owner, 8 Dec 2026: every setup card shows it). */
          steps: [
            { label: 'Add your trading account', done: id !== 's0' },
            { label: ctx.signIn ? (ctx.keyState === 'failed' ? 'Sign in with Delta again' : 'Connect your Delta account') : ctx.keyState === 'failed' ? 'Reconnect your exchange key' : 'Connect your exchange key' },
            { label: 'See your revenge score' },
            { label: ctx.freeTrial ? 'Start your free trial' : 'Choose a plan' },
          ],
          note: id === 's0' ? 'About three minutes' : ctx.signIn ? 'About half a minute' : 'About two minutes on a laptop',
          /* s2 is "no key yet", plan or not (a cancelled trial can be here):
             setup opens at the first undone step, the key (it comes before the plan). */
          cta: id === 's0' ? 'Continue setup' : ctx.signIn ? (ctx.keyState === 'failed' ? 'Sign in again' : 'Connect Delta') : 'Connect key',
          // Setup CTAs go to onboarding, which opens at the case's step.
          to: ONBOARDING,
        },
        ks: { enabled: false, tip: ctx.signIn ? 'Works once Delta is connected' : 'Works once your key is connected' },
        badges: id === 's2' ? { connect: '!' } : {},
        rulesBadge: 'DRAFT',
        facts: [['Rules', 'Draft', 'Nothing enforced yet'], ['Key', ctx.keyState === 'failed' ? 'Disconnected' : 'Not connected', 'Needed to act on trades'], ['Guard', 'Off', 'Switches on with your trial']],
        dial: { label: 'guard off · finish setup' },
        plainEnglish: 'Until setup is finished we are not watching or closing anything. Your rules are saved as a draft.',
        toast: id === 's0' ? 'Welcome. Three minutes to your first protected trade.' : null,
      };
    case 's3':
      return {
        ...base,
        pill: 'Guard off',
        tone: 'amber',
        plan: 'Setup · step 5 of 5',
        band: { tone: 'amber', title: ctx.signIn ? 'Delta connected. Guard is off.' : 'Key connected. Guard is off.', body: ctx.freeTrial ? 'Start your free trial or choose Pro to switch it on.' : 'Choose a plan to switch it on.', cta: ctx.freeTrial ? 'Start free trial' : 'Choose a plan', to: ONBOARDING },
        /* Never paid: everything but setup, the revenge report (the reason
           to start), rules as drafts, and the account pages waits for the
           trial. */
        locks: ['live', 'journal', 'trades', 'tax', 'overview'],
        lock: {
          eyebrow: 'One step left',
          title: ctx.freeTrial ? 'Starts with your free trial' : 'Starts with your plan',
          body: `${ctx.signIn ? 'Delta is' : 'Your key is'} connected and history is filling in. This switches on the moment protection does.`,
          steps: [
            { label: 'Add your trading account', done: true },
            { label: ctx.signIn ? 'Connect your Delta account' : 'Connect your exchange key', done: true },
            { label: ctx.freeTrial ? 'Start your free trial' : 'Choose a plan' },
          ],
          cta: ctx.freeTrial ? 'Start free trial' : 'Choose a plan',
          note: ctx.freeTrial ? 'Up to 3 days, everything on · no card' : null,
          to: ONBOARDING,
        },
        ks: { enabled: false, tip: 'Starts with your plan' },
        rulesBadge: 'DRAFT',
        facts: [['Rules', 'Draft', 'Nothing enforced yet'], [ctx.signIn ? 'Delta' : 'Key', 'Connected', 'Needed to act on trades'], ['Guard', 'Off', 'Switches on with your trial']],
        dial: { label: 'guard off · finish setup' },
        plainEnglish: 'Until setup is finished we are not watching or closing anything. Your rules are saved as a draft.',
      };

    /* ── Trial ───────────────────────────────────────────────────────── */
    case 't1':
      return { ...base, toast: `Guard on. ${acct} is protected.` };
    case 't6':
      return {
        ...base,
        // TODO(api): the card ("… to Visa •••• 4242").
        band: ctx.autoRenews && until
          ? {
              tone: 'neutral',
              // Hidden for the rest of the day once dismissed; back tomorrow.
              dismissible: true,
              dismissDays: 1,
              title: `Your trial ends ${until}.`,
              body: price
                ? `We’ll charge ${price}. Nothing to do if you’re staying.`
                : 'We’ll take your first payment then. Nothing to do if you’re staying.',
              cta: 'Manage plan',
              to: BILLING,
            }
          : until
          ? {
              /* The free day (8 Dec 2026): no card, so it simply ends. Say
                 when, once a day, with the way to keep the guard on. */
              tone: 'neutral',
              dismissible: true,
              dismissDays: 1,
              title: `Your free trial ends ${until}.`,
              body: 'After that your guard switches off until you choose a plan. Your rules carry over.',
              cta: 'Choose a plan',
              to: BILLING,
            }
          : null,
      };
    case 'tc':
      return {
        ...base,
        pill: until ? `Protected · until ${until}` : 'Protected',
        tone: 'amber',
        plan: until ? `Trial ends ${until}` : 'Trial cancelled',
        band: {
          tone: 'amber',
          title: 'Trial cancelled. You won’t be charged.',
          body: until
            ? `Full protection until ${until}. After that your guard switches off.`
            : 'Full protection to the end of the trial. After that your guard switches off.',
          cta: 'Resume trial',
          to: BILLING,
        },
        hero: {
          title: until ? `Protected until ${until}.` : 'Protected to the end of your trial.',
          sub: 'After that your guard switches off on every account. Your rules and history are kept.',
        },
        toast: 'Trial cancelled. You won’t be charged.',
        accountSuffix: until ? `until ${until}` : null,
      };
    case 'tx':
      /* The spec's tx is a card trial waiting on its first charge. The old
         no-card trial lands here too — the engine graces any trial for 3
         days — but no payment is coming, so "confirming your payment" would
         be false. Same protection, its own true sentence, and a prompt. */
      if (!ctx.autoRenews) {
        return {
          ...base,
          pill: until ? `Protected · until ${until}` : 'Protected',
          tone: 'amber',
          plan: 'Trial ended',
          band: {
            tone: 'amber',
            title: 'Your free trial has ended.',
            body: until
              ? `Your guard stays on until ${until}. Set up billing to keep it on.`
              : 'Your guard stays on for a short while. Set up billing to keep it on.',
            cta: 'Set up billing',
            to: '/dashboard/activate',
          },
          hero: {
            title: until ? `Protected until ${until}.` : 'Still protected, for now.',
            sub: 'Your free trial has ended and no payment method is set up. Add one and the guard stays on without a gap.',
          },
        };
      }
      return {
        ...base,
        pill: 'Protected · confirming payment',
        tone: 'mint',
        plan: 'Trial ended · confirming',
        hero: {
          title: `${acct} is protected.`,
          sub: 'Your trial ended and we’re confirming the first payment with your bank. Your guard stays on meanwhile, for up to 3 days.',
        },
      };

    /* ── Pro ─────────────────────────────────────────────────────────── */
    case 'p':
      return { ...base, toast: price ? `Payment received · ${price}. Invoice in Plan & billing.` : 'Payment received. Invoice in Plan & billing.' };
    case 'pc':
      return {
        ...base,
        pill: until ? `Protected · until ${until}` : 'Protected',
        tone: 'amber',
        plan: until ? `Pro · ends ${until}` : 'Pro · cancelled',
        band: {
          tone: 'amber',
          // Hidden for 3 days once dismissed, then back until the period ends.
          dismissible: true,
          dismissDays: 3,
          title: until ? `Pro ends ${until}.` : 'Pro is cancelled.',
          body: 'After that your guard switches off. Nothing is deleted.',
          cta: 'Resume Pro',
          to: BILLING,
        },
        hero: {
          title: until ? `Protected until ${until}.` : 'Protected to the end of your plan.',
          sub: until
            ? `You paid for the period, so you keep everything until ${until}. Then the guard switches off on every account.`
            : 'You paid for the period, so you keep everything until it ends. Then the guard switches off on every account.',
        },
        toast: until ? `Pro cancelled. You’re protected until ${until}.` : 'Pro cancelled. You’re protected until your plan ends.',
        accountSuffix: until ? `until ${until}` : null,
      };
    /* ── Trial Plan: paid once, 3 days, nothing renews (9 Nov 2026) ─── */
    case 'xp':
      return {
        ...base,
        pill: until ? `Protected · until ${until}` : 'Protected',
        plan: until ? `Trial Plan · ends ${until}` : 'Trial Plan',
        band: until
          ? {
              tone: 'neutral',
              dismissible: true,
              dismissDays: 1,
              title: `Your Trial Plan ends ${until}.`,
              body: 'Nothing renews. Choose a plan to keep your guard on after that.',
              cta: 'Choose a plan',
              to: BILLING,
            }
          : null,
        toast: until ? `Trial Plan on. You’re protected until ${until}.` : 'Trial Plan on. You’re protected.',
        accountSuffix: until ? `until ${until}` : null,
      };
    case 'ac':
      return { ...base, plan: 'Pro · complimentary' };
    case 'nr':
      return { ...base, plan: 'Pro · checking plan' };

    /* ── Not protected, key in place ─────────────────────────────────── */
    case 'pf': {
      // The renewal is charged on the period end, so that is when it failed.
      // TODO(api): Dodo's retry dates ("We also retry on 17 Oct and 20 Oct").
      const failedOn = day(ctx.periodEnd);
      const pay = price ? `Pay ${price}` : 'Pay now';
      return {
        ...ended(base, 'failed'),
        pill: 'Not protected · payment failed',
        plan: 'Pro · payment failed',
        band: {
          tone: 'red',
          title: 'Payment failed. Your guard is off.',
          body: `Nothing is protecting your accounts until the payment goes through. ${pay} to switch it back on now.`,
          cta: pay,
          to: BILLING,
        },
        hero: {
          title: 'Nothing is protecting your accounts.',
          sub: `Your bank declined ${price ?? 'the payment'}${failedOn ? ` on ${failedOn}` : ''}, so the guard switched off. Pay now and your saved rules start enforcing again straight away.`,
        },
        lock: {
          title: 'Off until your payment goes through',
          body: `Your rules and entries are saved. ${pay} and this switches back on straight away.`,
          cta: pay,
          to: BILLING,
        },
        plainEnglish:
          `Your payment failed, so we are not watching or closing anything right now. ${pay} and your saved rules and kill switch work again straight away.`,
        toast: 'Payment failed. Your guard is off until it goes through.',
      };
    }
    case 'te':
      return {
        ...ended(base, 'trial'),
        plan: 'No plan · trial ended',
        band: {
          tone: 'red',
          /* Ended by its first lock (28 Dec 2026): say what it did for them. */
          title: ctx.endedByFirstLock ? 'Your guard held its first lock. Your free trial has ended.' : 'Your free trial has ended.',
          body: 'Nothing is protecting your accounts. Your rules are saved. Choose a plan to switch the guard back on.',
          cta: 'Subscribe',
          to: BILLING,
        },
      };
    case 'xe': {
      const on = day(ctx.periodEnd);
      return {
        ...ended(base, 'pass'),
        plan: on ? `No plan · Trial Plan ended ${on}` : 'No plan · Trial Plan ended',
        band: {
          tone: 'red',
          title: 'Your Trial Plan has ended.',
          body: 'Nothing is protecting your accounts. Your rules are saved. Choose a plan to switch the guard back on.',
          cta: 'Choose a plan',
          to: BILLING,
        },
      };
    }
    case 'pe': {
      const on = day(ctx.periodEnd);
      return {
        ...ended(base, 'pro'),
        plan: on ? `No plan · ended ${on}` : 'No plan · ended',
        band: {
          tone: 'red',
          title: on ? `Your plan ended on ${on}.` : 'Your plan has ended.',
          body: 'Nothing is protecting your accounts. Your rules are saved.',
          cta: 'Subscribe',
          to: BILLING,
        },
      };
    }
    case 'pg': {
      // Not produced until end_reason is stored; here so it is ready.
      const pay = price ? `Pay ${price}` : 'Pay now';
      return {
        ...ended(base, 'unpaid'),
        plan: 'No plan · unpaid',
        band: {
          tone: 'red',
          title: 'Pro ended. All payment retries failed.',
          body: `Nothing is protecting your accounts. ${pay} to switch everything back on.`,
          cta: pay,
          to: BILLING,
        },
        hero: {
          title: 'Nothing is protecting your accounts.',
          sub: `Your rules are saved but not enforced. Trades and tax history stay readable. ${pay} and the guard is back on immediately.`,
        },
        lock: { title: 'Needs an active plan', body: `Your rules and entries are saved, not deleted. ${pay} and this switches back on.`, cta: pay, to: BILLING },
        plainEnglish:
          `Your plan has ended, so we are not watching or closing anything. ${price ? `Pay the overdue ${price}` : 'Pay the overdue amount'} and your saved rules and kill switch work again straight away.`,
      };
    }
    case 'lf':
      return {
        ...ended(base, 'trial'),
        pill: 'Not protected · no plan',
        plan: 'No plan · subscribe',
        offReason: 'plan ended',
        band: {
          tone: 'red',
          title: 'Your account has no active plan.',
          body: 'Nothing is protecting your accounts. Subscribe to switch your guard on.',
          cta: 'Subscribe',
          to: BILLING,
        },
        hero: {
          title: 'Nothing is protecting your accounts.',
          sub: 'Your account is from before plans changed. Subscribe and your saved rules start enforcing straight away.',
        },
        lock: { title: 'Needs an active plan', body: 'Your rules and entries are saved. Subscribe and this switches on.', cta: 'Subscribe', to: BILLING },
      };
    /* ── MetaTrader seat ──────────────────────────────────────────────── */
    case 'mn':
      return {
        ...base,
        pill: 'Not protected · finish setup',
        tone: 'amber',
        plan: 'MetaTrader · finish setup',
        band: { tone: 'amber', title: `Finish setting up ${acct}.`, body: `Connect MetaTrader, then ${ctx.freeTrial ? 'start your free trial or choose a plan' : 'choose a plan'}. It takes about a minute.`, cta: 'Finish setup', to: ONBOARDING },
        locks: ['live', 'journal', 'trades', 'tax'],
        lock: {
          eyebrow: 'Almost there',
          title: 'Connect MetaTrader to see this',
          body: 'Two short steps and this fills in from your own account.',
          steps: [
            { label: 'Add your MetaTrader account', done: true },
            { label: 'Connect MetaTrader' },
            { label: ctx.freeTrial ? 'Start your free trial' : 'Choose a plan' },
          ],
          cta: 'Finish setup',
          note: ctx.freeTrial ? 'About a minute · the free trial needs no card' : 'About a minute',
          to: ONBOARDING,
        },
        ks: { enabled: false, tip: 'Works once MetaTrader is connected' },
        rulesBadge: 'DRAFT',
        badges: { connect: '!' },
        facts: [['Rules', 'Draft', 'Nothing enforced yet'], ['MetaTrader', 'Not connected', 'Connect it in setup'], ['Guard', 'Off', 'Switches on with your free trial or plan']],
        dial: { label: 'guard off · finish setup' },
        plainEnglish: 'We are not watching this MetaTrader account yet. Finish setup: connect it, then switch protection on.',
        offReason: 'setup not finished',
      };
    case 'ms':
      return {
        ...base,
        pill: ctx.freeTrial ? 'Not protected · start your free trial' : 'Not protected · choose a plan',
        tone: 'red',
        plan: ctx.freeTrial ? 'MetaTrader · start free trial' : 'MetaTrader · choose a plan',
        band: ctx.freeTrial
          ? { tone: 'red', title: `${acct} is connected. Guard is off.`, body: 'Start your free trial (a day, no card) or choose a plan to switch it on.', cta: 'Start free trial', to: ONBOARDING }
          : { tone: 'red', title: `Choose a plan to protect ${acct}.`, body: 'MetaTrader is connected. Protection switches on as soon as you choose a plan.', cta: 'Choose a plan', to: ONBOARDING },
        locks: ['live', 'journal', 'trades', 'tax'],
        lock: ctx.freeTrial
          ? {
            eyebrow: 'One step left',
            title: 'Starts with your free trial',
            body: 'MetaTrader is connected. Switch protection on and this fills in from your account.',
            steps: [
              { label: 'Add your MetaTrader account', done: true },
              { label: 'Connect MetaTrader', done: true },
              { label: 'Start your free trial' },
            ],
            cta: 'Start free trial',
            note: '24 hours, everything on · no card',
            to: ONBOARDING,
          }
          : { title: 'Starts with your MetaTrader plan', body: 'MetaTrader is connected. Choose a plan and this fills in from your account.', cta: 'Choose a plan', to: ONBOARDING },
        ks: { enabled: false, tip: 'Works once protection is on' },
        rulesBadge: 'DRAFT',
        facts: [['Rules', 'Draft', 'Nothing enforced yet'], ['Plan', 'None yet', 'One plan per MetaTrader account'], ['Guard', 'Off', ctx.freeTrial ? 'Switches on with your free trial or plan' : 'Switches on with your plan']],
        dial: { label: ctx.freeTrial ? 'guard off · start free trial' : 'guard off · choose a plan' },
        plainEnglish: ctx.freeTrial ? 'MetaTrader is connected but not protected yet. Start your free trial or choose a plan.' : 'MetaTrader is connected but not protected yet. Choose a plan.',
        offReason: 'no plan',
      };
    case 'mk':
      return {
        ...base,
        pill: 'Paid · connect MetaTrader',
        tone: 'amber',
        plan: until ? `MetaTrader · paid to ${until}` : 'MetaTrader · paid',
        band: { tone: 'amber', title: `Paid. Now connect ${acct}.`, body: 'Your login goes to MetaApi’s secure page, never to us. Protection starts the moment it connects.', cta: 'Connect MetaTrader', to: ONBOARDING },
        locks: ['live', 'journal', 'trades', 'tax'],
        lock: { title: 'Connect MetaTrader to see this', body: 'Your plan is paid. This fills in once MetaTrader is connected.', cta: 'Connect MetaTrader', to: ONBOARDING },
        ks: { enabled: false, tip: 'Works once MetaTrader is connected' },
        badges: { connect: '!' },
        facts: [['Rules', 'Saved', 'Enforced once connected'], ['Plan', 'Paid', until ? `Until ${until}` : 'Active'], ['Guard', 'Off', 'Switches on when MetaTrader connects']],
        dial: { label: 'guard off · connect MetaTrader' },
        plainEnglish: 'Your plan is paid. Connect MetaTrader and your rules start acting on it straight away.',
      };
    case 'mp':
      /* A pass or the free day never renews (owner, 17 Dec 2026). */
      return { ...base, plan: ctx.mtSeatState === 'pass' ? (until ? `MetaTrader · ${ctx.mtFreeTrial ? 'free trial' : 'pass'} ends ${until}` : 'MetaTrader') : until ? `MetaTrader · renews ${until}` : 'MetaTrader plan', toast: 'Payment received. Your MetaTrader account is protected.' };
    case 'mc':
      return {
        ...base,
        pill: until ? `Protected · until ${until}` : 'Protected',
        tone: 'amber',
        plan: until ? `MetaTrader · ends ${until}` : 'MetaTrader · cancelled',
        band: { tone: 'amber', dismissible: true, dismissDays: 3, title: until ? `This MetaTrader plan ends ${until}.` : 'This MetaTrader plan is cancelled.', body: 'After that the guard switches off on this account. Nothing is deleted.', cta: 'Plan & billing', to: BILLING },
        accountSuffix: until ? `until ${until}` : null,
      };
    case 'me': {
      /* The free day ended: say trial, not "plan" (owner, 18 Dec 2026). */
      if (ctx.mtFreeTrial) {
        return {
          ...ended(base, 'trial'),
          pill: 'Not protected · free trial ended',
          hero: { title: `Nothing is protecting ${acct}.`, sub: 'Your free trial has ended. Your rules are saved. Choose a plan and the guard is back on.' },
          plan: until ? `MetaTrader · free trial ended ${until}` : 'MetaTrader · free trial ended',
          band: { tone: 'red', title: until ? `The free trial for ${acct} ended on ${until}.` : `The free trial for ${acct} has ended.`, body: 'Nothing is protecting it. Your rules are saved.', cta: 'Choose a plan', to: BILLING },
          lock: { title: 'Needs an active plan', body: ENDED_LOCK_BODY, cta: 'Choose a plan', to: BILLING },
          plainEnglish: 'The free trial on this MetaTrader account has ended, so we are not watching or closing anything on it. Choose a plan and your saved rules work again.',
        };
      }
      return {
        ...ended(base, 'pro'),
        hero: { title: `Nothing is protecting ${acct}.`, sub: 'Its MetaTrader plan has ended. Your rules are saved. Renew and the guard is back on.' },
        plan: until ? `MetaTrader · ended ${until}` : 'MetaTrader · ended',
        band: { tone: 'red', title: until ? `The MetaTrader plan for ${acct} ended on ${until}.` : `The MetaTrader plan for ${acct} has ended.`, body: 'Nothing is protecting it. Your rules are saved.', cta: 'Renew', to: BILLING },
        lock: { title: 'Needs an active plan', body: ENDED_LOCK_BODY, cta: 'Renew', to: BILLING },
        plainEnglish: 'This MetaTrader account’s plan has ended, so we are not watching or closing anything on it. Renew and your saved rules work again.',
      };
    }
    default:
      return base;
  }
}

/** What every red, key-in-place state shares. */
function ended(base, endedFrom) {
  const failed = endedFrom === 'failed';
  return {
    ...base,
    ended: true,
    endedFrom,
    pill: 'Not protected · plan ended',
    tone: 'red',
    hero: {
      title: 'Nothing is protecting your accounts.',
      sub: 'Your rules are saved but not enforced. Trades and tax history stay readable. Subscribe and the guard is back on immediately.',
    },
    locks: ['live', 'journal'],
    lock: { title: 'Needs an active plan', body: ENDED_LOCK_BODY, cta: 'Subscribe', to: BILLING },
    // The manual kill switch is the user's own instruction, and the engine
    // honours it with no plan. So it stays usable, and says why.
    // With no plan the engine does not read the account at all, so the kill
    // switch has nothing to act on. It comes back with the plan.
    ks: { enabled: false, tip: 'Switches back on when your plan is active again' },
    badges: { plan: '!' },
    rulesBadge: 'SAVED',
    facts: ENDED_FACTS,
    dial: { label: failed ? 'guard off · payment failed' : 'guard off · no active plan' },
    lossBudgetNote: failed ? 'Not enforced: payment failed' : 'Not enforced: no active plan',
    accountLabel: failed ? 'Not protected · payment failed' : 'Not protected · rules saved',
    /** "Guard switched off: …", the first Activity row. */
    offReason: failed ? 'payment failed' : endedFrom === 'unpaid' ? 'all retries failed' : endedFrom === 'trial' ? 'trial ended' : endedFrom === 'pass' ? 'Trial Plan ended' : 'plan ended',
    plainEnglish:
      'Your plan has ended, so we are not watching or closing anything. Subscribe and your saved rules and kill switch work again straight away.',
  };
}

/**
 * The toast for moving between two states, or null.
 *
 * Coming back from any unprotected state reads the same whatever caused it:
 * the user's question is "am I covered again", and the answer is yes.
 */
export function entryToastFor(fromId, toId, view) {
  if (!toId || fromId === toId) return null;
  if (fromId && UNPROTECTED_STATES.includes(fromId) && PROTECTED_STATES.includes(toId)) {
    return 'Payment went through. Your guard is back on.';
  }
  if (view?.toast) return view.toast;
  /* Protection flipped and the case has no toast of its own (§1.2).
     TODO(api): with open positions the off-toast reads "Your guard is off.
     Open positions are not being watched." — needs the engine's positions. */
  const was = fromId ? PROTECTED_STATES.includes(fromId) : null;
  const now = PROTECTED_STATES.includes(toId);
  if (was === null || was === now || SETUP_STATES.includes(fromId)) return null;
  return now ? 'Your guard is on.' : 'Your guard is off.';
}

/* ── Rule hits the engine could not act on (spec §1.5) ────────────────── */

const RULE_NAMES = {
  'daily-loss': 'Daily loss limit',
  'risk-per-trade': 'Risk per trade',
  'max-trades-day': 'Max trades per day',
  'position-exit': 'Combined SL & TP',
  'trading-hours': 'Trading hours',
  'max-total-loss': 'Max total loss',
  'daily-target': 'Daily target',
  'daily-profit-target': 'Daily target',
  'close-after-losses': 'Losing streak',
  'stop-loss-alert': 'Stop-loss alert',
  'cooldown-block': 'Cooldown',
};

export function ruleNameOf(slug) {
  if (!slug) return 'A rule';
  const k = String(slug).replace(/_/g, '-');
  return RULE_NAMES[k] ?? k.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
}

/** The engine records a hit it could not act on as `enforcement_unavailable`. */
export function isUnenforced(breach) {
  return breach?.breachType === 'enforcement_unavailable';
}

/**
 * "{Rule} reached · not enforced (no active plan)" — the Activity row and the
 * trade tag. The reason is the plan only when the engine says so (context
 * reason `unentitled`) or, for older rows, when the user has no plan now;
 * otherwise the cause was the key, and the row says only "not enforced".
 */
export function unenforcedLabel(breach, { unprotected = false, timeline = false } = {}) {
  const plan = breach?.context?.reason === 'unentitled' || (unprotected && breach?.context?.reason == null);
  const suffix = plan ? (timeline ? ': plan inactive' : ' (no active plan)') : '';
  return `${ruleNameOf(breach?.ruleSlug)} reached · not enforced${suffix}`;
}
