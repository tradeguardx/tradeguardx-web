import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useGuard } from '../context/GuardContext';
import { useTradingAccounts } from '../context/TradingAccountContext';
import { fetchSupportedProps } from '../api/tradingAccountsApi';
import { activateMt } from '../api/exchangeCredentialsApi';
import { AddAccountForm } from './TradingAccountsPage';
import { ConnectKeyFlow } from './ConnectKeyPage';
import BillingStep from '../components/dashboard/billing/BillingStep';
import RevengeSetupStep from '../components/revenge/RevengeSetupStep';
import VenuePicker from '../components/dashboard/VenuePicker';
import VenueMark from '../components/dashboard/VenueMark';
import StepsBar from '../components/dashboard/shell/StepsBar';
import FounderHelp from '../components/dashboard/FounderHelp';
import SetupVideoHelp from '../components/dashboard/SetupVideoHelp';
import { isMtVenue, venueFor } from '../lib/venues';
import { sx } from '../components/dashboard/shell/sx';
import { scrollPageTop } from '../lib/scrollTop';
import { useToast } from '../components/common/ToastProvider';
import { isMtAccount, mtCovered, UNPROTECTED_STATES } from '../lib/lifecycle';

/**
 * Setup, as a page.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * WHY A PAGE AND NOT A DIALOG.
 *
 * This was a modal over the dashboard. Six steps, one of which asks for an
 * API key and another for a payment mandate, is not an interruption to what
 * someone was doing — it IS what they are doing, and for a new account it is
 * the whole product until it is finished. A card floating over a blurred page
 * reads as dismissible, which is the wrong posture for the only ten minutes
 * that decide whether this account is ever protected.
 *
 * It also gives the steps room. Six numbers across the top of a 880px dialog
 * is a cramped progress bar; across a page it is a map.
 * ──────────────────────────────────────────────────────────────────────────
 *
 * THE STAGES ARE THE REAL SCREENS. AddAccountForm, ConnectKeyFlow,
 * BillingStep and ConnectKeyFlow are the same components
 * their standalone routes render. A setup flow with its own simplified copies
 * is a second implementation of the most important steps in the product, and
 * it drifts from the real ones within a release.
 *
 * RESUMABLE. Steps are ticked from real state, not from how far the user got
 * in this sitting, so leaving for Dodo's checkout and coming back lands on
 * what is still undone rather than at the beginning.
 */

/*
 * FOUR STEPS, AND THEY ARE THE FOUR THAT CANNOT HAPPEN LATER.
 *
 * Rules and alerts used to be steps five and six here. They are genuinely
 * editable afterwards — rules are meant to be revisited, and alerts are the
 * one part of the product that is optional by design — so putting them in the
 * flow made onboarding 50% longer with the two steps that lose nothing by
 * waiting. Overview carries them instead: `gapsOf` reports both, and "what to
 * do next" names whichever is outstanding.
 *
 * What is left is the four that are load-bearing. Without an exchange, an
 * account, a key and a subscription the engine arms nothing at all, so a user
 * who stops short of any of them is unprotected and does not know it.
 */
/*
 * CONNECT, THEN PAY (owner, 4 Dec 2026): exchange → name → key → revenge
 * score → plan → rules. The key and the free revenge score come before
 * money, as they did before 30 Nov (plan first, 30 Nov–4 Dec). MetaTrader
 * stays plan first: a MetaApi terminal costs money from the moment it is
 * created (MT_STEPS).
 */
const PLAN_STEP = { key: 'billing', label: 'Choose plan', h: 'Choose your plan', p: 'Start your free trial, or choose Pro. The guard only runs once this is done.' };
const STEPS = [
  { key: 'venue', label: 'Choose exchange', h: 'Where do you trade?', p: 'This is the account the guard will watch. You can add others later.' },
  { key: 'name', label: 'Name account', h: 'Name the account', p: 'Just a label so you can tell this account from the others. The key comes next.' },
  { key: 'key', label: 'Connect key', h: 'Connect the key', p: 'This is the step that makes your rules real. Until it is done the account is listed here but nothing is watching it.' },
  /* The reward for connecting the key: their own last month read back to
     them, free. Ticked the moment the key connects — it informs, never blocks. */
  { key: 'report', label: 'Your revenge score', h: 'Your revenge score', p: 'Key connected. Before anything else, here is how you have been trading after a loss — read from your own trades.' },
  PLAN_STEP,
  { key: 'rules', label: 'Set your rules', h: 'Set your rules', p: 'Your account is connected. Now choose the limits the guard enforces on it.' },
];

/* Delta India signs in on Delta's page (23 Dec 2026): nothing called a key
   on the step that has none. The API key stays one click away inside it. */
const DELTA_SIGNIN_STEPS = STEPS.map((s) => (
  s.key === 'key'
    ? { ...s, label: 'Connect Delta', h: 'Connect your Delta account' }
    : s.key === 'report'
      ? { ...s, p: 'Connected. Before anything else, here is how you have been trading after a loss — read from your own trades.' }
      : s.key === 'name'
        ? { ...s, p: 'Just a label so you can tell this account from the others. Connecting comes next.' }
        : s
));

/*
 * MetaTrader: CONNECT FIRST, then pay (owner, 4 Dec 2026; MT_CONNECT_FIRST.md).
 * They connect, see their real balance and positions (MtConnectedProof), then
 * choose a plan; the plan switches protection on. One free connection per
 * person (the server says MT_SEAT_REQUIRED otherwise, and the plan step is
 * offered). No revenge-score step for MetaTrader.
 */
const MT_STEPS = [
  STEPS[0],
  { ...STEPS[1], p: 'Just a label so you can tell this account from the others. Connecting comes next.' },
  { key: 'key', label: 'Connect MetaTrader', h: 'Connect MetaTrader', p: 'About 2 minutes: pick your broker’s server, then log in on MetaApi’s secure page. We never see your password.' },
  { ...PLAN_STEP, p: '' },
  { key: 'rules', label: 'Set your rules', h: 'Set your rules', p: 'MetaTrader is connected. Now choose the limits the guard enforces on this account.' },
];

function Rail({ at, done, labels, steps = STEPS }) {
  return (
    <>
    <StepsBar names={labels} at={at} done={done} />
    <ol className="wiz-rail steps-lg" style={sx('display:flex;align-items:center;gap:0;margin:0 0 26px;padding:0;list-style:none;flex-wrap:wrap;row-gap:10px')}>
      {steps.map((s, i) => {
        const isDone = done[i];
        const here = at === i;
        return (
          <li key={s.key} style={sx('display:flex;align-items:center;gap:9px;min-width:0')}>
            <span
              aria-current={here ? 'step' : undefined}
              style={sx(
                "flex:none;display:grid;place-items:center;width:26px;height:26px;border-radius:8px;font:700 12px/1 Manrope,sans-serif",
                isDone
                  ? { background: 'var(--mint-solid)', color: 'var(--surface)' }
                  : here
                    ? { background: 'var(--ink)', color: 'var(--surface)' }
                    : { background: 'var(--surface-3)', color: 'var(--ink-faint)' },
              )}
            >
              {isDone ? '✓' : i + 1}
            </span>
            <span className={`wiz-rail__label${here ? ' wiz-rail__label--here' : ''}`} style={sx('font-size:12.5px;font-weight:600;white-space:nowrap', here ? {} : { color: 'var(--ink-3)' })}>
              {labels[i]}
            </span>
            {i < steps.length - 1 && (
              <span aria-hidden className="wiz-rail__bar" style={sx('flex:none;width:14px;height:1px;margin:0 8px', { background: isDone ? 'var(--mint-solid)' : 'var(--line)' })} />
            )}
          </li>
        );
      })}
    </ol>
    </>
  );
}

export default function SetupPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { session, user, refetchSubscription } = useAuth();
  const guard = useGuard();
  const { accounts, accountsLoading, selectedAccount, refreshTradingAccounts, setSelectedTradingAccountId } = useTradingAccounts();

  const accessToken = session?.access_token;
  const [venues, setVenues] = useState([]);
  const [venuesLoading, setVenuesLoading] = useState(true);
  const [slug, setSlug] = useState(params.get('venue') || '');
  /*
   * ADDING ANOTHER ACCOUNT IS NOT RESUMING THE LAST ONE.
   *
   * The resume rule below lands on the first undone step, which is right for
   * someone coming back to finish — and wrong for "Add another account". A
   * user with one half-finished account pressed "Choose an exchange" and was
   * dropped onto Connect key for the account they already had, with no way to
   * create a second one. `?new=1` says which of the two this is.
   */
  const fresh = params.get('new') === '1';
  /* Whether an account was created in THIS pass, so a fresh run does not tick
     its first two steps off the back of accounts that already existed. */
  const [createdHere, setCreatedHere] = useState(false);
  /* Null until they navigate. The step shown is derived from what is actually
     done, and this only overrides it once they move themselves — see `at`. */
  /*
   * `?venue=` only jumps to "Name account" when this pass is creating a NEW
   * account. Picking an exchange writes it into the URL, so a reload or a
   * return visit carried it too — and landed someone whose account already
   * exists back on "Name the account", one click from a duplicate. Without
   * `new=1` the step is derived from what is actually done (first undone),
   * which for a brand-new user with ?venue= is "Name account" anyway.
   */
  const [pickedStep, setPickedStep] = useState(() => {
    if (fresh) return params.get('venue') ? 1 : 0;
    return null;
  });

  useEffect(() => {
    let alive = true;
    fetchSupportedProps({ accessToken })
      .then((r) => { if (alive) setVenues(r ?? []); })
      .catch(() => { if (alive) setVenues([]); })
      .finally(() => { if (alive) setVenuesLoading(false); });
    return () => { alive = false; };
  }, [accessToken]);

  /*
   * Ticked from real state. The alternative — remembering how far they got —
   * survives neither the redirect to Dodo's checkout nor a reload, and both
   * happen in the middle of this flow.
   */
  const g = guard.selected;
  /*
   * HAS A PAYMENT METHOD — NOT "HAS ACCESS".
   *
   * This read `isTrial || access === 'active'`, which ticks the billing step
   * for anyone on ANY trial. The users who signed up under the old no-card
   * trial are on one with nothing attached, so they saw billing already
   * ticked and `afterKey` skipped the step entirely — the flow never asked
   * them, and on the day the trial lapses the guard simply stops.
   *
   * A cancelled mandate still counts: a method is attached, they just told us
   * to stop using it, and re-running setup is not where that is fixed.
   */
  const hasMandate =
    user?.access === 'active' || Boolean(user?.trialAutoRenews) || Boolean(user?.subscriptionCanceled)
    /* The free day (8 Dec 2026) is a choice made on this very step: once it
       runs, the step is done. The old no-card trials above have all ended. */
    || Boolean(user?.isTrial);
  /*
   * NO ACTIVE PLAN: THE NEW ACCOUNT INHERITS IT (lifecycle spec, pf te pe pg
   * lf). Billing is not this account's step — the plan is the user's, and
   * Plan & billing is where it is restarted — so the flow ends at the key.
   * Read from the server's plan state, not the guard's case: while the new
   * account has no key yet the guard reads "setup" for it.
   */
  const planOff = UNPROTECTED_STATES.includes(user?.planState);
  const toast = useToast();
  const hasAccount = Boolean(selectedAccount) || (Array.isArray(accounts) && accounts.length > 0);
  /* Back from a Pro checkout started on the plan step (payments
     returns here with ?checkout=success when asked to: returnTo 'setup'). */
  const paidReturn = params.get('checkout') === 'success';
  /* MetaTrader picked here, or the account being set up is MetaTrader. */
  const mtFlow = Boolean(slug && isMtVenue(venueFor(slug))) || ((!fresh || createdHere) && isMtAccount(selectedAccount));
  const deltaSignIn = !mtFlow && (slug || (!fresh && selectedAccount?.propFirmSlug)) === 'delta_india';
  const steps = mtFlow ? MT_STEPS : deltaSignIn ? DELTA_SIGNIN_STEPS : STEPS;
  const done = useMemo(() => {
    const noGap = (k) => Boolean(g?.gaps) && !g.gaps.some((x) => x.key === k);
    /* On a fresh run the accounts they already have say nothing about the one
       they are creating now, so only an account made in this pass counts. */
    const account = fresh ? createdHere : hasAccount;
    if (mtFlow) {
      return [
        Boolean(slug) || account,
        account,
        account && noGap('key'),
        account && mtCovered(selectedAccount?.mtSeat),
        account && noGap('rules'),
      ];
    }
    return [
      Boolean(slug) || account,
      account,
      account && noGap('key'),
      account && noGap('key'), // the revenge score: there as soon as the key is
      // Back from checkout: paid, even if the plan has not reached us yet.
      hasMandate || planOff || paidReturn,
      account && noGap('rules'),
    ];
  }, [slug, hasAccount, hasMandate, planOff, fresh, createdHere, g, mtFlow, selectedAccount?.mtSeat, paidReturn]);

  /*
   * RESUME WHERE THEY STOPPED.
   *
   * Someone who created an account and came back was shown step one again —
   * two ticked steps above a question they had already answered, offering the
   * exchange they had already chosen. The first undone step is the only
   * sensible place to land.
   *
   * Derived rather than stored, so there is nothing to keep in sync: on the
   * first render nothing has loaded and everything reads undone, and the
   * moment accounts and guard state arrive this lands on the right step by
   * itself. `pickedStep` takes over as soon as they move, so Back goes back
   * instead of being yanked forward again.
   */
  /*
   * The last step is ticked for anyone who already holds a plan — they have
   * nothing to start. Labelled "Start free trial" while ticked, it read as
   * though a trial had been started for them; it names what they actually have.
   */
  const billingIdx = steps.findIndex((s) => s.key === 'billing');
  const rulesIdx = steps.findIndex((s) => s.key === 'rules');
  const billingLabel = !done[billingIdx]
    ? 'Choose plan'
    : planOff
      ? 'Plan inactive'
      : user?.access === 'active'
        ? 'Plan active'
        /* The free trial is the login's, not one account's (8 Dec 2026): a
           second account set up during it is already covered. "Trial
           started" read as if adding this account had started something. */
        : user?.isTrial && !user?.trialAutoRenews
          ? 'Free trial on'
          : 'Trial started';
  const labels = mtFlow ? MT_STEPS.map((s) => s.label) : steps.map((s) => (s.key === 'billing' ? billingLabel : s.label));

  const allDone = !fresh && done.every(Boolean);
  /* The name step has nothing to create for an existing account, unless this
     pass is adding a new one (?new=1) and has not created it yet. */
  const namedAlready = Boolean(selectedAccount?.name) && (fresh ? createdHere : done[1]);

  const firstUndone = done.indexOf(false);
  const at = pickedStep ?? Math.max(0, firstUndone);
  const step = steps[at];
  const stepKey = step?.key;

  /* The report step's result, kept here so the free-trial step can show the
     score and "back" reopens it without reading the exchange again. */
  const [revenge, setRevenge] = useState(null);
  const revengeHere = revenge && revenge.accountId === selectedAccount?.id ? revenge : null;

  const go = (i) => {
    setPickedStep(i);
    // Each step starts at the top, after it has painted (see scrollPageTop).
    scrollPageTop();
  };

  const mtPaidReturn = params.get('mt') === 'paid';
  const seatPending = mtFlow && mtPaidReturn && !mtCovered(selectedAccount?.mtSeat);
  /* Back from the MetaTrader checkout on a connected-first account: start its
     terminal now (bind the plan, deploy) rather than at the next 15-minute
     sweep. Once per account, after the seat is visible. */
  const activatedFor = useRef(null);
  useEffect(() => {
    const id = selectedAccount?.id;
    if (!mtFlow || !mtPaidReturn || !id || !selectedAccount?.mtPreview || !mtCovered(selectedAccount?.mtSeat)) return;
    if (activatedFor.current === id) return;
    activatedFor.current = id;
    activateMt({ accessToken, accountId: id })
      .catch(() => { /* the sweep starts it within 15 minutes */ })
      .finally(() => { refreshTradingAccounts(); guard.refresh?.(); });
  }, [mtFlow, mtPaidReturn, selectedAccount?.id, selectedAccount?.mtPreview, selectedAccount?.mtSeat, accessToken, refreshTradingAccounts, guard]);
  useEffect(() => {
    if (!seatPending) return undefined;
    let n = 0;
    const t = setInterval(() => { n += 1; refreshTradingAccounts(); if (n >= 20) clearInterval(t); }, 3000);
    return () => clearInterval(t);
  }, [seatPending, refreshTradingAccounts]);

  const afterCreate = async (created) => {
    await refreshTradingAccounts();
    if (created?.id) setSelectedTradingAccountId(created.id);
    setCreatedHere(true);
    /* The account exists now, so this is no longer an "add a new one" run.
       Left in the URL, `new=1` sent a reload on Connect back to a blank
       "Name the account" (owner, 10 Dec 2026), one click from a duplicate.
       Without it a reload resumes at the first undone step, which is this
       account's Connect step. */
    if (fresh) {
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete('new');
        return next;
      }, { replace: true });
    }
    // Next: the key (crypto, Exness) or the plan (MetaTrader). Step 3 either way.
    go(2);
  };

  /*
   * Back from checkout: the payment lands a moment after the redirect, so read
   * the plan again now, at 5 s and at 15 s (as Plan & billing does). The flow
   * already moved on to the rules; this makes the rest of the app agree.
   */
  useEffect(() => {
    if (!paidReturn || mtFlow) return undefined;
    refetchSubscription?.();
    const t1 = setTimeout(() => refetchSubscription?.(), 5_000);
    const t2 = setTimeout(() => refetchSubscription?.(), 15_000);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [paidReturn, mtFlow, refetchSubscription]);

  /* "I'll connect the key later": the plan is still theirs to choose (the
     guard starts once the key is in). Someone who already holds a plan, or
     whose plan is off, has nothing to buy here, so setup ends. */
  const afterKey = () => {
    if (planOff) {
      toast.info('Your guard is off until your plan is active.');
      return finish();
    }
    return hasMandate ? finish() : go(billingIdx);
  };
  /* After the revenge score: the plan, unless they already hold one (or it is
     off), then the rules. */
  const afterReport = () => {
    if (planOff) {
      toast.info('Account connected. Your guard is off until your plan is active.');
      return go(rulesIdx);
    }
    return go(done[billingIdx] ? rulesIdx : billingIdx);
  };

  const finish = async () => {
    await refreshTradingAccounts();
    await guard.refresh?.();
    navigate('/dashboard/overview');
  };

  /*
   * Once the guard can actually act, forget that they ever said "not now".
   * The flag exists to stop Overview looping someone who declined; a user who
   * has since finished has not declined anything, and if they later
   * disconnect the key the redirect should come back on its own.
   */
  useEffect(() => {
    if (!done.every(Boolean)) return;
    try { window.localStorage?.removeItem('tgx_setup_dismissed'); } catch { /* blocked storage */ }
  }, [done]);

  /* The exchange being set up: the one picked here, or the account's own when
     resuming (it came back from checkout, or another tab). */
  const venueSlug = slug || (!fresh && selectedAccount?.propFirmSlug) || '';
  const venue = venueSlug ? venueFor(venueSlug) : null;

  /* Everything already done — they followed a stale link or finished in
     another tab. There is nothing to set up, so do not pretend otherwise. */
  /* Not while they are looking at a step: connecting the key can finish
     setup for someone who already pays, and they still see their score. */
  if (pickedStep == null && !accountsLoading && guard.loaded !== false && done.every(Boolean)) {
    return <Navigate to="/dashboard/overview" replace />;
  }

  /*
   * Step 5 owns its whole screen — band, stepper, headline and plan panel —
   * so the page chrome below would be a second stepper above its own and a
   * second heading above its headline. The reference is explicit that this
   * step replaces them.
   */
  if (stepKey === 'billing') {
    return (
      <>
        <BillingStep
          /* A Pro checkout leaves for Dodo and comes back here; the free trial
             (8 Dec 2026) starts on the spot, so setup moves on to rules. */
          onStarted={(plan) => (plan === 'free_trial' ? go(at + 1) : setPickedStep(at))}
          onBack={mtFlow ? undefined : () => go(steps.findIndex((s) => s.key === 'report'))}
          /* Back to the score they just saw (crypto, Exness): the reason to pay, one tap away. */
          revenge={!mtFlow && revengeHere?.report?.enoughData ? { ...revengeHere.report, months: revengeHere.months } : null}
          mt={mtFlow ? { accountId: selectedAccount?.id, preview: selectedAccount?.mtPreview ?? null } : null}
          stepNames={labels}
          stepsDone={at}
          confirming={seatPending}
          returnTo={mtFlow ? undefined : 'setup'}
          keyConnected={!mtFlow && done[2]}
          signIn={deltaSignIn}
        />
        <div style={sx('max-width:1220px;margin:-48px auto 40px')}><SetupVideoHelp venue={venue && !deltaSignIn ? { slug: venueSlug, name: venue.name } : null} /><FounderHelp step="Choose plan" top={12} /></div>
      </>
    );
  }

  return (
    <div style={sx('max-width:1040px;margin:0 auto;padding-bottom:56px')}>
      <header style={sx('margin-bottom:20px')}>
        <h1 style={sx("margin:0;font:600 29px/1.08 'Space Grotesk',sans-serif;letter-spacing:-.035em")}>Set up your guard</h1>
        <p style={sx('margin:7px 0 0;font-size:13.5px;color:var(--ink-3)')}>
          {steps.length} steps, about three minutes. Until they are done nothing is watching your account.
        </p>
        {venue && (
          <div style={sx('display:flex;align-items:center;gap:10px;margin-top:16px')}>
            <VenueMark slug={venueSlug} name={venue.name} size={30} radius={9} />
            <span style={sx('font-size:15px;font-weight:600;letter-spacing:-.01em')}>{venue.longName ?? venue.name}</span>
          </div>
        )}
      </header>

      <Rail at={at} done={done} labels={labels} steps={steps} />

      {/* Every step done but they navigated back into the flow (Back, or a
          stale link): say so, and give the one way out, rather than an empty
          form under five ticks that looks like something is still missing. */}
      {allDone && (
        <div role="status" style={sx('display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 22px;padding:14px 16px;border:1px solid var(--mint-line);border-radius:14px;background:var(--mint-tint)')}>
          <span style={sx('flex:1;min-width:min(240px,100%);font-size:13.5px;line-height:1.5;color:var(--ink-2)')}>
            <strong style={sx('color:var(--ink)')}>Setup is complete{selectedAccount?.name ? ` for ${selectedAccount.name}` : ''}.</strong> Nothing here needs doing — your guard is on.
          </span>
          <button type="button" onClick={finish} style={sx('flex:none;padding:10px 16px;border:0;border-radius:10px;background:var(--mint);color:var(--on-mint);font-size:12.5px;font-weight:700;cursor:pointer')}>
            Go to overview
          </button>
        </div>
      )}

      <div style={sx('margin-bottom:18px;max-width:74ch')}>
        <h2 style={sx("margin:0;font:600 23px/1.2 'Space Grotesk',sans-serif;letter-spacing:-.026em")}>{step.h}</h2>
        <p style={sx('margin:7px 0 0;font-size:13.5px;line-height:1.6;color:var(--ink-3)')}>{step.p}</p>
      </div>

      {stepKey === 'venue' && (
        <VenuePicker
          venues={venues}
          loading={venuesLoading}
          onPick={(picked) => {
            setSlug(picked);
            // Keep new=1: dropping it made a second-account run forget it was one.
            setParams(fresh ? { venue: picked, new: '1' } : { venue: picked }, { replace: true });
            go(1);
          }}
        />
      )}

      {stepKey === 'name' && namedAlready && (
        /* Back on this step for an account that already exists: show its name
           instead of a blank create form, which made a duplicate one click away. */
        <div style={sx('display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:16px 18px;border:1px solid var(--line);border-radius:14px;background:var(--surface-2);font-size:13.5px;color:var(--ink-3)')}>
          <span style={sx('flex:1;min-width:min(240px,100%)')}>
            This account is named <strong style={sx('color:var(--ink)')}>{selectedAccount.name}</strong>. Rename it in Accounts.
          </span>
          <button type="button" onClick={() => navigate('/dashboard/account/trading')} style={sx('padding:9px 14px;border:1px solid var(--line-strong);border-radius:9px;background:var(--surface);color:var(--ink-2);font-size:12.5px;font-weight:600;cursor:pointer')}>Open Accounts</button>
          <button type="button" onClick={() => navigate('/dashboard/setup?new=1')} style={sx('padding:9px 14px;border:0;background:none;color:var(--ink-3);font-size:12.5px;font-weight:600;text-decoration:underline;cursor:pointer')}>Add another account</button>
        </div>
      )}

      {stepKey === 'name' && !namedAlready && (
        <AddAccountForm
          accessToken={accessToken}
          supportedProps={venues}
          onCreated={afterCreate}
          onCancel={() => go(0)}
          /* Success is said by the next step appearing. A failure must be
             said: a silent no-op here looked like a button that does
             nothing. */
          toast={{ success: () => {}, error: (title, description) => toast.error(title, description) }}
          presetSlug={slug}
          /* The key is step three's job. Collecting it here too left that step
             with nothing to do and put two instruction lists on screen. */
          skipKey
        />
      )}

      {stepKey === 'key' && <ConnectKeyFlow embedded onConnected={() => go(at + 1)} onChoosePlan={() => go(billingIdx)} />}

      {stepKey === 'rules' && (
        <div style={sx('display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:16px 18px;border:1px solid var(--mint-line);border-radius:14px;background:var(--mint-tint);font-size:13.5px;color:var(--ink-2)')}>
          <span style={sx('flex:1;min-width:min(240px,100%)')}>
            <strong style={sx('color:var(--ink)')}>{selectedAccount?.name || 'Your account'} is connected.</strong> Switch on a daily loss limit, a trade cap or any other rule and the guard enforces it straight away.
          </span>
          <button type="button" onClick={() => navigate('/dashboard/rules')} style={sx('padding:10px 16px;border:1px solid var(--ink);border-radius:10px;background:var(--ink);color:var(--surface);font-size:12.5px;font-weight:700;cursor:pointer')}>Set your rules</button>
        </div>
      )}

      {stepKey === 'report' && (selectedAccount?.id ? (
        <RevengeSetupStep
          key={selectedAccount.id}
          accessToken={accessToken}
          tradingAccountId={selectedAccount.id}
          accountName={selectedAccount.name}
          exchangeName={(venue ?? (selectedAccount.propFirmSlug ? venueFor(selectedAccount.propFirmSlug) : null))?.name}
          onContinue={afterReport}
          initial={revengeHere}
          onReport={(r) => setRevenge({ ...r, accountId: selectedAccount.id })}
        />
      ) : (
        /* No account to read yet: never a dead end — the way on is still here. */
        <div style={sx('display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:13.5px;color:var(--ink-3)')}>
          <span>{deltaSignIn ? 'Your score appears here once Delta is connected.' : 'Your score appears here once an account’s key is connected.'}</span>
          <button type="button" onClick={afterReport} style={sx('padding:10px 16px;border:1px solid var(--ink);border-radius:10px;background:var(--ink);color:var(--surface);font-size:12.5px;font-weight:700;cursor:pointer')}>Continue</button>
        </div>
      ))}

      {at > 0 && (
        <footer style={sx('display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:30px;padding-top:18px;border-top:1px solid var(--line)')}>
          <button type="button" onClick={() => go(at - 1)} style={sx('padding:9px 14px;border:1px solid var(--line-strong);border-radius:9px;background:var(--surface);color:var(--ink-2);font-size:12.5px;font-weight:600;cursor:pointer')}>
            Back
          </button>
          <span style={{ flex: 1 }} />
          {/* Every skip is named for what it costs, never "Skip" — leaving any
              of these undone means nothing is enforced, and the user should
              read that in the button they are about to press. */}
          {stepKey === 'key' && !mtFlow && (
            <button
              type="button"
              onClick={() => {
                try { window.localStorage?.setItem('tgx_setup_dismissed', '1'); } catch { /* blocked storage */ }
                afterKey();
              }}
              style={sx('padding:9px 13px;border:0;background:none;color:var(--ink-3);font-size:12.5px;font-weight:600;text-decoration:underline;cursor:pointer')}
            >
              {deltaSignIn ? "I'll connect later" : "I'll connect the key later"}
            </button>
          )}
          {/* The score step carries its own "Fix this" and "Skip". */}
          {/* Delta sign-in, not connected yet: "I'll connect later" is the one
              honest way past. A second button that also skips ("Next") sat
              where the eye expects the way forward (23 Dec 2026). */}
          {stepKey === 'report' || (deltaSignIn && stepKey === 'key' && !done[at]) ? null : at < steps.length - 1 ? (
            /* On the key step the real action is inside the step (paste and
               verify). Until that is done Next is a quiet button, so the
               darkest thing on the page is not the way past the step. */
            <button type="button" onClick={() => go(at + 1)} style={sx('padding:10px 16px;border-radius:10px;font-size:12.5px;font-weight:700;cursor:pointer', stepKey === 'key' && !done[at] ? { border: '1px solid var(--line-strong)', background: 'var(--surface)', color: 'var(--ink-2)' } : { border: '1px solid var(--ink)', background: 'var(--ink)', color: 'var(--surface)' })}>
              Next
            </button>
          ) : (
            <button type="button" onClick={finish} style={sx('padding:10px 16px;border:1px solid var(--ink);border-radius:10px;background:var(--ink);color:var(--surface);font-size:12.5px;font-weight:700;cursor:pointer')}>
              Done
            </button>
          )}
        </footer>
      )}

      {/* "Need a hand?" (owner, 3 Dec 2026): the video and WhatsApp side by
          side as calm cards, so they help without outshouting the step. */}
      <section className="nh" aria-label="Need a hand?">
        <p className="nh-head">Need a hand?</p>
        <div className="nh-grid">
          {/* Delta's own video is the API-key walkthrough; sign-in gets the general one. */}
          <SetupVideoHelp compact venue={venue && !deltaSignIn ? { slug: venueSlug, name: venue.name } : null} />
          <FounderHelp compact step={step?.label} />
        </div>
      </section>
    </div>
  );
}
