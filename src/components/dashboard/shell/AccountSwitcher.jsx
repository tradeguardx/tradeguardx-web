import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTradingAccounts } from '../../../context/TradingAccountContext';
import { useGuard } from '../../../context/GuardContext';
import { brokerLabel } from '../../../lib/labels';
import { sx } from './sx';
import VenueMark from '../VenueMark';
import { pillOf } from './lifecycleShell';
import { StatusPill } from '../overview/OverviewParts';
import { statusIcon } from '../overview/status';

/** Account switcher — reference lines 305–329. Never a balance. */

function tagOf(account) {
  const n = (account?.name || '').trim();
  if (!n) return '—';
  const parts = n.split(/[\s·]+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : n.slice(0, 2)).toUpperCase();
}

export default function AccountSwitcher() {
  const { accounts, selectedAccount, setSelectedTradingAccountId } = useTradingAccounts();
  const guard = useGuard();
  const openTrades = guard.openTrades ?? {};
  const others = accounts.filter((a) => a.id !== selectedAccount?.id && openTrades[a.id] > 0);
  const elsewhere = others.reduce((n, a) => n + openTrades[a.id], 0);
  const otherWithOpen = others.length;
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const btnRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); btnRef.current?.focus(); } };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const draft = selectedAccount && !selectedAccount.propFirmSlug;
  /* The selected account's status as a dot on its chip: on a phone the
     header pill is hidden, and this is the one colour that stays. Grey until
     the guard has answered — never a verdict from unloaded state. */
  const sel = guard.selected;
  const known = guard.ready && sel?.account && !sel.describe?.loading && !draft;
  const selShown = known ? pillOf(guard.life, sel.describe, sel.guard) : null;
  const DOT = { mint: 'var(--mint-solid)', amber: 'var(--ov-warn-solid)', red: 'var(--red-solid)', neutral: 'var(--ink-faint)' };

  return (
    <div data-tgx-acctwrap="1" style={sx('position:relative;min-width:0')} ref={ref}>
      <button
        ref={btnRef}
        type="button"
        data-tgx-acct="1"
        className="dsw-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        style={sx('flex:none;display:flex;align-items:center;gap:10px;min-width:min(240px,100%);padding:7px 11px 7px 9px;border:1px solid var(--line);border-radius:10px;background:var(--surface-2);color:var(--ink);text-align:left;white-space:nowrap')}
      >
        {/* The venue's own logo (a coloured monogram where we hold no file):
            people find their account by the mark before they read its name. */}
        <span style={sx('position:relative;flex:none;display:inline-flex')}>
          {selectedAccount?.propFirmSlug
            ? <VenueMark slug={selectedAccount.propFirmSlug} name={selectedAccount.name} size={28} radius={8} />
            : <span style={sx("width:28px;height:28px;border-radius:8px;background:var(--surface-3);border:1px solid var(--line);display:grid;place-items:center;font:700 11px/1 Manrope,sans-serif;color:var(--ink-2)")}>{tagOf(selectedAccount)}</span>}
          {selectedAccount && (
            <span data-acct-status={selShown?.tone ?? 'unknown'} aria-label={selShown ? selShown.pill : undefined} style={sx('position:absolute;right:-4px;bottom:-4px;width:11px;height:11px;border-radius:50%;box-shadow:0 0 0 2px var(--surface-2)', { background: selShown ? DOT[selShown.tone] ?? DOT.neutral : 'var(--surface-3)' })} />
          )}
        </span>
        <span style={sx('flex:1;min-width:0')}>
          <span style={sx('display:block;font-size:13px;font-weight:600;letter-spacing:-.005em;white-space:nowrap')}>{draft ? 'New account' : selectedAccount?.name ?? 'No account'}</span>
          <span style={sx('display:block;font-size:11px;color:var(--ink-3);margin-top:2px;white-space:nowrap')}>{draft ? 'Not created yet' : selectedAccount ? brokerLabel(selectedAccount.propFirmSlug) : 'Add one to begin'}</span>
        </span>
        {/* Trades open on an account NOT on screen (21 Nov 2026): someone with
            two accounts could look at the flat one while the other had 13
            trades running, with nothing saying so. */}
        {elsewhere > 0 && (
          <span
            data-open-elsewhere
            title={`${elsewhere} ${elsewhere === 1 ? 'trade' : 'trades'} open on your other ${otherWithOpen === 1 ? 'account' : 'accounts'}`}
            aria-label={`${elsewhere} ${elsewhere === 1 ? 'trade' : 'trades'} open on your other ${otherWithOpen === 1 ? 'account' : 'accounts'}`}
            style={sx("flex:none;display:inline-flex;align-items:center;gap:5px;padding:3px 7px;border-radius:999px;background:var(--ov-warn-tint);box-shadow:inset 0 0 0 1px var(--ov-warn-line);color:var(--ov-warn);font:700 11.5px/1 Manrope,sans-serif")}
          >
            <span aria-hidden="true" style={sx('width:6px;height:6px;border-radius:50%;background:var(--ov-warn-solid)')} />+{elsewhere}
          </span>
        )}
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" style={{ color: 'var(--ink-faint)' }}><path d="M7 10l5 5 5-5" /></svg>
      </button>

      {open && (
        <div role="listbox" aria-label="Accounts" style={sx('position:absolute;top:calc(100% + 7px);left:0;width:340px;max-width:calc(100vw - 30px);padding:6px;border:1px solid var(--line);border-radius:12px;background:var(--surface);box-shadow:var(--shadow-pop);z-index:40;animation:tgxSlide .16s ease-out')}>
          <div style={sx('padding:8px 10px 6px;font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--ink-faint);font-weight:600')}>Switch account — everything rescopes</div>
          {accounts.map((a) => {
            const s = guard.stateFor(a.id);
            const active = a.id === selectedAccount?.id;
            const isDraft = !a.propFirmSlug;
            return (
              <button
                key={a.id}
                type="button"
                role="option"
                aria-selected={active}
                className="dsw-row"
                onClick={() => { setSelectedTradingAccountId(a.id); setOpen(false); }}
                style={sx('width:100%;display:flex;align-items:center;gap:10px;padding:9px 10px;border:0;border-radius:9px;text-align:left;color:var(--ink)', { background: active ? 'var(--surface-2)' : 'transparent' })}
              >
                {!isDraft && <VenueMark slug={a.propFirmSlug} name={a.name} size={30} radius={9} />}
                <span style={sx('flex:1;min-width:0')}>
                  <span style={sx('display:block;font-size:13px;font-weight:600')}>{isDraft ? 'New account' : a.name}</span>
                  <span style={sx('display:block;margin-top:4px')}>
                    {isDraft
                      ? <span style={sx('font-size:11px;color:var(--ink-3)')}>Not created yet</span>
                      : s.describe.loading
                        ? <span style={sx('font-size:11px;color:var(--ink-3)')}>Checking…</span>
                        : guard.life?.unprotected && guard.life?.accountLabel
                          /* Plan off: every account says so, as on Accounts. */
                          ? <StatusPill size="sm" tone="red" icon="alert" word={guard.life.accountLabel} />
                          : <StatusPill size="sm" tone={s.describe.tone} icon={statusIcon(s.describe.tone, { locked: s.guard === 'locked' })} word={s.describe.label} />}
                  </span>
                </span>
                {openTrades[a.id] > 0 && (
                  <span data-open-count style={sx("flex:none;display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:999px;background:var(--surface-3);color:var(--ink-2);font:700 12px/1 Manrope,sans-serif")}>
                    <span aria-hidden="true" style={sx('width:6px;height:6px;border-radius:50%;background:var(--ov-warn-solid)')} />{openTrades[a.id]} open
                  </span>
                )}
              </button>
            );
          })}
          <button type="button" onClick={() => { setOpen(false); navigate('/dashboard/account/trading'); }} style={sx('width:100%;margin-top:4px;padding:9px 10px;border:0;border-top:1px solid var(--line);border-radius:0 0 9px 9px;background:transparent;color:var(--mint);font-size:12.5px;font-weight:600;text-align:left')}>Add or manage accounts →</button>
        </div>
      )}
    </div>
  );
}
