import VenueMark from './VenueMark';
import { accentFor } from './venueCards';
import { MT_BROKERS } from '../../lib/mtBrokers';

/**
 * Connect first (owner, 4 Dec 2026): the proof that a MetaTrader account is
 * really connected, before any money — read live from the broker through
 * MetaApi. Shown on the connect step when the login works, and above the
 * plans on the plan step.
 *
 * Redesigned 5 Dec 2026 (owner: "can we make this better"): the broker leads
 * ("Connected to Exness", MT5 / DEMO tags), the balance is the big number,
 * and "guard off" is a status line, not small print. Numbers MetaApi had not
 * synced yet are left out, never shown as zero.
 */
const DEMO = /demo|trial|contest/i;

function money(n, currency) {
  if (!Number.isFinite(n)) return null;
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency || 'USD', maximumFractionDigits: 2 }).format(n);
  } catch {
    return `${n.toFixed(2)} ${currency || ''}`.trim();
  }
}

function brokerOf(server) {
  return MT_BROKERS.find((b) => b.m.test(String(server ?? ''))) ?? null;
}

const CSS = `
.mcp{position:relative;display:flex;flex-wrap:wrap;align-items:center;gap:16px 24px;padding:18px 20px;border-radius:18px;border:1px solid var(--mint-line);background:linear-gradient(135deg,var(--mint-tint),var(--surface) 70%);color:var(--ink)}
.mcp-who{display:flex;align-items:center;gap:14px;flex:1 1 320px;min-width:0}
.mcp-mark{position:relative;flex:none}
.mcp-tick{position:absolute;right:-5px;bottom:-5px;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:var(--mint-solid);color:var(--on-mint);font-size:11px;font-weight:900;box-shadow:0 0 0 3px var(--surface)}
.mcp-title{display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px;font:600 17px/1.25 'Space Grotesk',sans-serif;letter-spacing:-.01em}
.mcp-tag{padding:2px 7px;border-radius:6px;font:700 10.5px/1.4 'JetBrains Mono',monospace;letter-spacing:.08em;border:1px solid var(--line-strong);color:var(--ink-2);background:var(--surface)}
.mcp-tag-demo{border-color:rgba(217,119,6,.45);color:#d97706}
.mcp-sub{margin-top:4px;font:500 12.5px/1.4 'JetBrains Mono',monospace;color:var(--ink-3);overflow-wrap:anywhere}
.mcp-status{display:flex;align-items:center;gap:7px;margin-top:9px;font-size:12.5px;line-height:1.45;color:var(--ink-2)}
.mcp-dot{flex:none;width:8px;height:8px;border-radius:50%;background:#f59e0b;box-shadow:0 0 0 3px rgba(245,158,11,.22)}
/* Fixed amber: the dashboard's --amber token maps to the accent (mint), and a green dot would say "protected". */
.mcp-money{flex:none;text-align:right;margin-left:auto}
.mcp-k{font:600 10.5px 'JetBrains Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)}
.mcp-bal{margin-top:3px;font:700 28px/1 'Space Grotesk',sans-serif;letter-spacing:-.02em}
.mcp-pos{margin-top:6px;font-size:12.5px;color:var(--ink-2)}
.mcp-action{flex-basis:100%}
@media (max-width:560px){.mcp-money{margin-left:0;text-align:left;flex-basis:100%;padding-top:12px;border-top:1px solid var(--line)}}
`;

export default function MtConnectedProof({ preview, action = null, compact = false }) {
  if (!preview) return null;
  const brand = brokerOf(preview.server);
  const name = brand?.name ?? (String(preview.server ?? '').split('-')[0] || 'your broker');
  const platform = preview.platform ? String(preview.platform).toUpperCase() : null;
  const demo = DEMO.test(String(preview.server ?? ''));
  const balance = money(preview.balance, preview.currency);
  const equity = money(preview.equity, preview.currency);
  const showEquity = equity && preview.equity !== preview.balance;
  const positions = Number.isFinite(preview.openPositions) ? preview.openPositions : null;
  const accent = name === 'Exness' ? undefined : accentFor(name);
  return (
    <section data-mt-connected-proof aria-label="MetaTrader connected" className="mcp" style={compact ? { padding: '14px 18px' } : undefined}>
      <style>{CSS}</style>
      <div className="mcp-who">
        <span className="mcp-mark">
          <VenueMark slug={name === 'Exness' ? 'exness' : `broker-${name}`} name={name} size={44} radius={12} accent={accent} />
          <span className="mcp-tick" aria-hidden="true">✓</span>
        </span>
        <div style={{ minWidth: 0 }}>
          <div className="mcp-title">
            <span>Your MetaTrader account is connected</span>
            {platform && <span className="mcp-tag">{platform}</span>}
            {demo && <span className="mcp-tag mcp-tag-demo">DEMO</span>}
          </div>
          <div className="mcp-sub">
            {name}{preview.login ? ` · Account ${preview.login}` : ''}{preview.server ? ` · ${preview.server}` : ''}
          </div>
          <div className="mcp-status">
            <span className="mcp-dot" aria-hidden="true" />
            <span><strong style={{ color: 'var(--ink)' }}>Your guard is not on yet</strong> — choose a plan and it switches on straight away.</span>
          </div>
        </div>
      </div>
      {(balance || positions != null) && (
        <div className="mcp-money">
          <div className="mcp-k">Balance · read live</div>
          {balance && <div className="mcp-bal">{balance}</div>}
          <div className="mcp-pos">
            {positions != null ? `${positions} open position${positions === 1 ? '' : 's'}` : ''}
            {showEquity ? `${positions != null ? ' · ' : ''}Equity ${equity}` : ''}
          </div>
        </div>
      )}
      {action && <div className="mcp-action">{action}</div>}
    </section>
  );
}
