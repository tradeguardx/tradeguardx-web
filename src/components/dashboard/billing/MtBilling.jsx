import { useState } from 'react';
import { createCheckoutSession, openBillingPortal } from '../../../api/paymentsApi';
import { MT_UPGRADES, MT_INTERVAL_NAME, mtPlanLine, mtPlanView, mtPriceText } from '../../../lib/mtBilling';
import { isMtAccount } from '../../../lib/lifecycle';
import { sx } from '../shell/sx';

/**
 * Plan & billing for MetaTrader accounts (30 Nov 2026). See lib/mtBilling.js
 * for why: an MT account has its own plan, and the page used to show Pro.
 */

const TONE = {
  mint: { bg: 'var(--mint-tint)', fg: 'var(--mint)' },
  amber: { bg: 'var(--amber-tint)', fg: 'var(--amber)' },
  red: { bg: 'var(--red-tint)', fg: 'var(--red)' },
};

/** The selected MetaTrader account's own plan, with the right next step. */
export function MtPlanPanel({ account, accessToken, proActive = false, otherAccounts = 0, onShowOthers }) {
  const seat = account?.mtSeat ?? null;
  const v = mtPlanView(seat);
  const tone = TONE[v.tone] ?? TONE.amber;
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const upgrade = async (interval) => {
    if (busy) return;
    setBusy(interval);
    setError('');
    try {
      // The same MetaTrader checkout setup uses: one seat, for this account.
      const res = await createCheckoutSession({ accessToken, planSlug: 'mt', interval, tradingAccountId: account.id });
      if (!res?.checkoutUrl) throw new Error('Could not open checkout. Please try again.');
      window.location.assign(res.checkoutUrl);
    } catch (e) {
      setError(e?.message || 'Could not open checkout. Please try again.');
      setBusy('');
    }
  };

  const manage = async () => {
    if (busy) return;
    setBusy('portal');
    setError('');
    try {
      // One Dodo customer per person, so the portal lists MetaTrader plans too.
      const res = await openBillingPortal({ accessToken });
      const url = res?.portalUrl ?? res?.url;
      if (!url) throw new Error('Could not open the billing portal. Please try again.');
      window.location.assign(url);
    } catch (e) {
      setError(e?.message || 'Could not open the billing portal. Please try again.');
      setBusy('');
    }
  };

  return (
    <section data-mt-plan style={sx('margin-top:20px;border-radius:22px;background:var(--surface);box-shadow:inset 0 0 0 1px var(--line);padding:24px')}>
      <div style={sx('display:flex;align-items:center;gap:9px;flex-wrap:wrap')}>
        <span style={sx("display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:999px;font:700 10px/1 'JetBrains Mono',monospace;letter-spacing:.1em", { background: tone.bg, color: tone.fg })}>
          <span aria-hidden style={sx('width:6px;height:6px;border-radius:50%', { background: tone.fg })} />
          {v.chip}
        </span>
        <span style={sx('font-size:12.5px;color:var(--ink-3)')}>MetaTrader plan · {account?.name ?? 'this account'}</span>
      </div>

      <h2 style={sx("margin:14px 0 0;font:600 26px/1.1 'Space Grotesk',sans-serif;letter-spacing:-.03em")}>{v.title}</h2>
      <p style={sx('margin:8px 0 0;font-size:14px;font-weight:600;color:var(--ink-2)')}>{v.when}</p>
      <p style={sx('margin:8px 0 0;font-size:13.5px;line-height:1.55;color:var(--ink-3);max-width:60ch')}>{v.note}</p>

      {v.action === 'upgrade' && (
        <div style={sx('margin-top:18px')}>
          <div style={sx('font-size:12px;font-weight:600;color:var(--ink-2);margin-bottom:8px')}>{seat?.state === 'pass' ? 'Keep it protected after the pass' : 'Choose a plan for this account'}</div>
          <div style={sx('display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr))')}>
            {MT_UPGRADES.map((iv) => {
              const price = mtPriceText(iv, seat?.band ?? 'a');
              return (
                <button
                  key={iv}
                  type="button"
                  data-mt-upgrade={iv}
                  disabled={Boolean(busy)}
                  onClick={() => upgrade(iv)}
                  style={sx('display:flex;flex-direction:column;align-items:flex-start;gap:3px;padding:12px 14px;border-radius:12px;border:1px solid var(--line);background:var(--surface-2);color:inherit;text-align:left;cursor:pointer', busy && busy !== iv ? { opacity: 0.6 } : null)}
                >
                  <span style={sx('font-size:13px;font-weight:700')}>{MT_INTERVAL_NAME[iv]}</span>
                  <span style={sx('font-size:12.5px;color:var(--ink-2)')}>{busy === iv ? 'Opening checkout…' : price ?? ''}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {v.action === 'manage' && (
        <div style={sx('margin-top:18px')}>
          <button
            type="button"
            data-mt-manage
            disabled={Boolean(busy)}
            onClick={manage}
            style={sx('padding:11px 16px;border-radius:11px;border:1px solid var(--line);background:var(--surface-2);color:inherit;font-weight:600;cursor:pointer')}
          >
            {busy === 'portal' ? 'Opening…' : 'Manage or cancel in billing portal'}
          </button>
        </div>
      )}

      {error && <p role="alert" style={sx('margin:12px 0 0;font-size:13px;color:var(--red)')}>{error}</p>}

      <p style={sx('margin:18px 0 0;padding-top:14px;border-top:1px solid var(--line);font-size:12.5px;line-height:1.55;color:var(--ink-3)')}>
        MetaTrader plans are billed in US dollars, one plan per MetaTrader account.
        {proActive && otherAccounts > 0 && (
          <>
            {' '}Your Pro plan covers your other {otherAccounts === 1 ? 'account' : `${otherAccounts} accounts`}
            {onShowOthers && (
              <>
                {' '}
                <button type="button" onClick={onShowOthers} style={sx('padding:0;border:0;background:none;color:var(--accent,var(--mint));font:inherit;font-weight:600;cursor:pointer')}>
                  — see Pro billing →
                </button>
              </>
            )}
          </>
        )}
      </p>
    </section>
  );
}

/** Under the Pro plan: every MetaTrader account's own plan, so a $7 pass is never invisible. */
export function MtPlansList({ accounts, onOpen }) {
  const rows = (accounts ?? []).filter((a) => isMtAccount(a) && a.mtSeat && a.mtSeat.state !== 'none');
  if (rows.length === 0) return null;
  return (
    <section data-mt-plans style={sx('margin-top:20px;border-radius:18px;background:var(--surface);box-shadow:inset 0 0 0 1px var(--line);padding:18px 20px')}>
      <h3 style={sx("margin:0;font:600 16px/1.2 'Space Grotesk',sans-serif")}>MetaTrader plans</h3>
      <p style={sx('margin:4px 0 10px;font-size:12.5px;color:var(--ink-3)')}>Separate from Pro: one plan per MetaTrader account, billed in US dollars.</p>
      <ul style={sx('margin:0;padding:0;list-style:none')}>
        {rows.map((a) => (
          <li key={a.id} style={sx('display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 0;border-top:1px solid var(--line)')}>
            <span style={sx('min-width:0')}>
              <span style={sx('display:block;font-size:13.5px;font-weight:600')}>{a.name}</span>
              <span style={sx('display:block;font-size:12.5px;color:var(--ink-3)')}>{mtPlanLine(a.mtSeat)}</span>
            </span>
            {onOpen && (
              <button type="button" onClick={() => onOpen(a.id)} style={sx('flex:none;padding:7px 12px;border-radius:9px;border:1px solid var(--line);background:var(--surface-2);color:inherit;font-size:12.5px;font-weight:600;cursor:pointer')}>
                View
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
