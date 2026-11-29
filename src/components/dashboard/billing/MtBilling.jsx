import { mtPlanLine } from '../../../lib/mtBilling';
import { isMtAccount } from '../../../lib/lifecycle';
import { sx } from '../shell/sx';

/**
 * Plan & billing for MetaTrader accounts (30 Nov 2026). See lib/mtBilling.js
 * for why: an MT account has its own plan, and the page used to show Pro.
 */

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
