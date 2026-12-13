import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { useGuard } from '../../../context/GuardContext';
import { useToast } from '../../common/ToastProvider';
import { armLockout } from '../../../api/userApi';
import LockDurationPicker from './LockDurationPicker';
import { durationLong, lockEndsAt } from '../../../lib/lockDuration';
import { fetchJournalTrades } from '../../../api/tradesApi';
import { sx } from './sx';
import { formatRemaining, formatResumes } from './format';
import { OpenTradeLockChoice, PendingLockPanel } from './LockChoice';
import { activePending } from '../../../lib/keptLock';
import { RULE_LOCKS } from '../../../lib/guard';

/**
 * Manual kill switch — reference header button (lines 338–341) and modal
 * (447–537). Header button becomes the countdown while armed. The modal has
 * five bodies: armed / waiting (lock starts when the trade closes) /
 * open trade (choose close now or after close — LockChoice.jsx) / noEnforce
 * / armable.
 */

export function KillSwitchButton({ onOpen }) {
  const { selected, subscribeTick, life } = useGuard();
  const toast = useToast();
  const armed = selected.guard === 'locked';
  const waiting = !armed && !!selected.pendingLock;
  /* Disabled only in setup, where there is no key to act with. With no plan
     it stays live: the manual kill switch is the user's own instruction and
     the engine honours it either way. A tap on the disabled button says why
     rather than doing nothing. */
  const usable = armed || life?.ks?.enabled !== false;
  const tip = life?.ks?.tip;
  /**
   * A countdown that only moves when something else re-renders is a
   * screenshot, not a timer. Subscribe for as long as the lock runs.
   */
  useEffect(() => (armed || waiting ? subscribeTick() : undefined), [armed, waiting, subscribeTick]);
  return (
    <button
      type="button"
      data-tgx-ks="1"
      data-armed={armed ? '1' : '0'}
      onClick={usable ? onOpen : () => toast.info(tip ?? 'Works once your key is connected')}
      aria-label="Kill switch"
      aria-disabled={usable ? undefined : 'true'}
      title={armed ? undefined : tip}
      style={sx('flex:none;display:flex;align-items:center;gap:8px;height:36px;padding:8px 14px;border-radius:9px;font-size:12.5px;font-weight:700;white-space:nowrap;font-variant-numeric:tabular-nums', {
        /* Not usable yet (setup, no key): a plain grey button, not a faded
           red one. Washed-out red still read as an alarm on a page whose
           whole job is getting to the point where this works. */
        border: `1px solid ${!usable ? 'var(--line)' : armed || waiting ? 'var(--red-line)' : 'var(--red-btn)'}`,
        background: !usable ? 'var(--surface-2)' : armed || waiting ? 'var(--red-tint)' : 'var(--red-btn)',
        color: !usable ? 'var(--ink-faint)' : armed || waiting ? 'var(--red)' : '#fff',
      })}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" style={{ flex: 'none' }}><path d="M12 4v7" /><path d="M6.8 7.4a7.4 7.4 0 1010.4 0" /></svg>
      <span data-tgx-kslabel="1">{armed ? formatRemaining(selected.lockRemainingMs) : waiting ? formatRemaining(selected.keptRemainingMs) : 'Kill switch'}</span>
    </button>
  );
}


export function KillSwitchModal({ open, onClose, returnFocusRef }) {
  const { session } = useAuth();
  const { selected, refresh, subscribeTick, life } = useGuard();
  const toast = useToast();
  const navigate = useNavigate();
  const [hours, setHours] = useState(3);
  const [stage, setStage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(null); // server POSITION_OPEN message
  /**
   * The server refuses a lockout while a position is open, and Live guard
   * says so BEFORE you commit. This modal — the same action, reached from
   * the top bar — only found out by submitting and catching the 409, so the
   * two entry points disagreed about whether the button was usable. Ask the
   * same question Live guard asks, from the same source, before arming.
   */
  /* Kept with the account they were read for: the previous account's open
     trade must never decide what this account's kill switch offers. */
  const [positionsS, setOpenPositions] = useState({ id: null, list: null });
  const cardRef = useRef(null);
  const firstRef = useRef(null);

  const { account, guard, gap, lockRemainingMs, lockReason, readOnly, canLockOut, pendingLock } = selected;
  const openPositions = positionsS.id != null && positionsS.id === account?.id ? positionsS.list : null;
  const armed = guard === 'locked';
  const waiting = !armed && !!activePending(pendingLock);
  useEffect(() => (open && armed ? subscribeTick() : undefined), [open, armed, subscribeTick]);
  // A lockout holds on the key alone. Rules are the automatic half of the
  // product and have nothing to do with a user deciding to stop: the engine's
  // cooldown watchdog closes whatever is opened during the lock either way.
  const noEnforce = !armed && !waiting && !canLockOut;
  const posOpen = (openPositions?.length ?? 0) > 0;
  const openChoice = !armed && !waiting && !noEnforce && (!!blocked || posOpen);
  const armable = !armed && !waiting && !noEnforce && !blocked && !posOpen;
  const openSymbols = [...new Set((openPositions ?? []).map((r) => r?.symbol).filter(Boolean))];
  const ksGap = gap && gap.key !== 'alerts' ? gap : null;

  // Same source Live guard reads, so the two screens cannot disagree.
  useEffect(() => {
    if (!open || !session?.access_token || !account?.id) return undefined;
    const ctrl = new AbortController();
    (async () => {
      try {
        const rows = await fetchJournalTrades({
          accessToken: session.access_token,
          tradingAccountId: account.id,
          limit: 50,
          signal: ctrl.signal,
        });
        if (ctrl.signal.aborted) return;
        setOpenPositions({ id: account.id, list: (Array.isArray(rows) ? rows : []).filter((r) => String(r?.status ?? '').toUpperCase() === 'OPEN') });
      } catch {
        // Unknown, not zero. Leaving it null keeps the arm path open and lets
        // the server's 409 be the backstop rather than blocking on a failed
        // fetch — the same call the page makes, with the same tolerance.
      }
    })();
    return () => ctrl.abort();
  }, [open, session?.access_token, account?.id]);

  useEffect(() => {
    if (!open) return undefined;
    const returnTo = returnFocusRef?.current;
    const t = setTimeout(() => firstRef.current?.focus(), 30);
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && cardRef.current) {
        const f = cardRef.current.querySelectorAll('button:not(:disabled), [href]');
        if (!f.length) return;
        const first = f[0]; const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { clearTimeout(t); document.removeEventListener('keydown', onKey); returnTo?.querySelector?.('button')?.focus?.(); };
  }, [open, onClose, returnFocusRef]);

  if (!open) return null;

  const go = (to) => { onClose(); navigate(to); };

  const arm = async (whenOpen) => {
    setBusy(true);
    try {
      const res = await armLockout({ accessToken: session?.access_token, tradingAccountId: account.id, hours, whenOpen });
      await refresh();
      if (res?.status === 'pending') toast.success(`Kill switch on — ${durationLong(hours)}`, 'Your open trade stays. Any new trade is closed.');
      else if (whenOpen === 'close_now') toast.success(`Locked out for ${durationLong(hours)}`, 'Closing your open positions now.');
      else toast.success(`Locked out for ${durationLong(hours)}`, 'Orders placed anywhere in the meantime get closed on sight.');
      setStage(0);
      setBlocked(null);
    } catch (err) {
      const code = err?.details?.error?.code;
      const message = err?.details?.error?.message || err?.message || 'Please try again.';
      if (code === 'POSITION_OPEN') { setBlocked(message); setStage(0); }
      else toast.error('Could not start the lockout', message);
    } finally { setBusy(false); }
  };

  // What is actually missing is a key that can act — never a rule. Point at
  // the key first; only fall back to the setup gap when there is no key at all.
  const keyGap = ksGap && ksGap.key !== 'rules' ? ksGap : null;
  const noEnforceBody = readOnly
    ? 'The key on this account is read-only, so we could not close anything the lockout was meant to stop.'
    : keyGap ? keyGap.body : 'Connect a key that can act and the lockout has something to hold it.';
  const noEnforceCta = readOnly ? 'Replace the key' : keyGap ? keyGap.cta : 'Connect a key';
  const noEnforceTo = readOnly ? '/dashboard/connect' : keyGap ? keyGap.to : '/dashboard/connect';
  const armedBody = readOnly
    ? 'Clears on its own, then the account trades again. Rule and key changes are blocked so you cannot undo it — but the key here is read-only, so we cannot close anything you open in the meantime. This one holds because you decided it does.'
    : 'Clears on its own, then the account trades again. Support can lift it early if something real happens — you cannot.';
  // Named when we know the rule; never guessed when we do not.
  const reasonLabel = lockReason === 'manual' ? 'Lockout — you started this' : RULE_LOCKS[lockReason] ? `Lockout — ${RULE_LOCKS[lockReason].name}` : 'Lockout';

  return (
    <div data-tgx-modal="1" onClick={onClose} role="presentation" style={sx('position:fixed;inset:0;z-index:60;background:rgba(3,5,10,.72);backdrop-filter:blur(6px);display:grid;place-items:center;padding:24px')}>
      <div ref={cardRef} role="dialog" aria-modal="true" aria-labelledby="ks-title" onClick={(e) => e.stopPropagation()} style={sx('width:100%;max-width:470px;border:1px solid var(--line);border-radius:20px;background:var(--surface);box-shadow:var(--shadow-pop);overflow:hidden;animation:tgxSlide .18s ease-out')}>
        <div style={sx('display:flex;align-items:flex-start;gap:13px;padding:21px 23px;border-bottom:1px solid var(--line)')}>
          <span style={sx('flex:none;width:34px;height:34px;border-radius:10px;background:var(--red-tint);display:grid;place-items:center;color:var(--red)')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 4v7" /><path d="M6.8 7.4a7.4 7.4 0 1010.4 0" /></svg>
          </span>
          <div style={sx('flex:1;min-width:0')}>
            <h2 id="ks-title" style={sx("margin:0;font:600 17px/1.2 'Space Grotesk',sans-serif;letter-spacing:-.02em")}>Manual kill switch</h2>
            <p style={sx('margin:5px 0 0;font-size:12.5px;line-height:1.5;color:var(--ink-3)')}>{account?.name} · you choose the window, then it holds</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" style={sx('flex:none;width:28px;height:28px;border:1px solid var(--line);border-radius:8px;background:var(--surface-2);color:var(--ink-3);display:grid;place-items:center')}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>

        <div style={sx('padding:21px 23px')}>
          {armed && (
            <div style={sx('padding:17px 18px;border:1px solid var(--red-line);border-radius:13px;background:var(--red-tint)')}>
              <div style={sx("font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--red)")}>{reasonLabel}</div>
              <div style={sx("margin-top:10px;font:700 36px/1 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums;letter-spacing:-.03em")}>{formatRemaining(lockRemainingMs)}</div>
              <p style={sx('margin:11px 0 0;font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>{armedBody}</p>
            </div>
          )}

          {waiting && <PendingLockPanel pending={pendingLock} />}

          {openChoice && (
            <OpenTradeLockChoice symbols={openSymbols} hours={hours} setHours={setHours} busy={busy} onArm={arm} firstRef={firstRef} />
          )}

          {noEnforce && (
            <div style={sx('padding:15px 16px;border:1px solid var(--amber-line);border-radius:13px;background:var(--amber-tint)')}>
              <div style={sx('font-size:12.5px;font-weight:700;color:var(--amber)')}>Nothing could enforce a lockout yet</div>
              <p style={sx('margin:6px 0 12px;font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>{noEnforceBody} A lockout you can walk around is not a commitment, so we would rather not offer it here.</p>
              <button ref={firstRef} type="button" onClick={() => go(noEnforceTo)} style={sx('padding:8px 13px;border:1px solid var(--line-strong);border-radius:9px;background:var(--surface);color:var(--ink);font-size:12.5px;font-weight:700')}>{noEnforceCta}</button>
            </div>
          )}

          {armable && (
            <div>
              {life?.unprotected && (
                <p style={sx('margin:0 0 10px;font-size:13px;line-height:1.55;font-weight:600;color:var(--ink)')}>Your rules aren&rsquo;t active right now. This kill switch is.</p>
              )}
              <p style={sx('margin:0 0 15px;font-size:13px;line-height:1.6;color:var(--ink-2)')}>Locks you out of this account for the window you pick. <strong style={sx('color:var(--ink);font-weight:700')}>You can&rsquo;t call it off yourself</strong> — there is no off button, only the clock. Support can lift it if something real happens.</p>
              <div style={sx("font:700 10.5px/1 Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-faint);margin-bottom:11px")}>Lock duration</div>
              <div style={sx('margin-bottom:16px')}>
                <LockDurationPicker hours={hours} setHours={setHours} disabled={stage === 1} firstRef={firstRef} big />
              </div>
              {stage === 0 && (
                <button type="button" className="ks-arm" onClick={() => setStage(1)} style={sx('width:100%;padding:13px;border:1px solid var(--red-line);border-radius:11px;background:var(--red-tint);color:var(--red);font-size:13.5px;font-weight:700')}>Arm the lockout</button>
              )}
              {stage === 1 && (
                <div style={sx('padding:15px 16px;border:1px solid var(--red-line);border-radius:12px;background:var(--red-tint)')}>
                  <div style={sx('font-size:12.5px;font-weight:700;color:var(--red)')}>Read this before you confirm</div>
                  <p style={sx('margin:6px 0 13px;font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>You will not be able to trade this account for {durationLong(hours)}, until {formatResumes(lockEndsAt(hours))}. There is no cancel. Orders placed anywhere in the meantime get closed on sight.</p>
                  <div style={sx('display:flex;gap:8px')}>
                    <button type="button" disabled={busy} onClick={() => arm()} style={sx('flex:1;padding:11px;border:1px solid var(--red-solid);border-radius:10px;background:var(--red-solid);color:#fff;font-size:12.5px;font-weight:700')}>{busy ? 'Arming…' : `Lock me out for ${durationLong(hours)}`}</button>
                    <button type="button" disabled={busy} onClick={() => setStage(0)} style={sx('padding:11px 14px;border:1px solid var(--line-strong);border-radius:10px;background:var(--surface);color:var(--ink-2);font-size:12.5px;font-weight:600')}>Back</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div style={sx('display:flex;align-items:center;gap:10px;padding:14px 23px;border-top:1px solid var(--line);background:var(--surface-2)')}>
          <span style={sx('flex:1;font-size:12px;line-height:1.5;color:var(--ink-3)')}>Rule-based limits are separate — they run on every fill without you doing anything.</span>
          <button type="button" onClick={() => go('/dashboard/live')} style={sx('flex:none;padding:8px 12px;border:1px solid var(--line-strong);border-radius:8px;background:var(--surface);color:var(--ink);font-size:12px;font-weight:700')}>Live guard</button>
        </div>
      </div>
    </div>
  );
}
