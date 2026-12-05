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
.mcp{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:14px 20px;padding:16px 20px;border-radius:18px;border:1px solid var(--mint-line);background:linear-gradient(135deg,var(--mint-tint),var(--surface) 70%);color:var(--ink)}
.mcp-mark{position:relative;width:44px;height:44px}
.mcp-tick{position:absolute;right:-4px;bottom:-4px;display:grid;place-items:center;width:18px;height:18px;border-radius:50%;background:var(--mint-solid);color:var(--on-mint);font-size:10px;font-weight:900;box-shadow:0 0 0 2px var(--surface)}
.mcp-title{display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px;font:600 16px/1.2 'Space Grotesk',sans-serif;letter-spacing:-.01em}
.mcp-tag{padding:1px 6px;border-radius:6px;font:700 10px/1.5 'JetBrains Mono',monospace;letter-spacing:.08em;border:1px solid rgba(217,119,6,.45);color:#d97706}
.mcp-sub{margin-top:3px;font:500 12px/1.4 'JetBrains Mono',monospace;color:var(--ink-3);overflow-wrap:anywhere}
/* Fixed amber: the dashboard's --amber token maps to the accent (mint), and a green dot would say "protected". */
.mcp-status{display:inline-flex;align-items:center;gap:6px;margin-top:7px;padding:3px 9px;border-radius:999px;background:rgba(245,158,11,.12);font-size:12px;font-weight:600;color:var(--ink-2)}
.mcp-dot{width:7px;height:7px;border-radius:50%;background:#f59e0b}
.mcp-money{text-align:right}
.mcp-k{font:600 10px 'JetBrains Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)}
.mcp-bal{margin-top:2px;font:700 26px/1.05 'Space Grotesk',sans-serif;letter-spacing:-.02em}
.mcp-pos{margin-top:3px;font-size:12px;color:var(--ink-3)}
.mcp-action{grid-column:1/-1}
@media (max-width:560px){.mcp{grid-template-columns:auto minmax(0,1fr)}.mcp-money{grid-column:1/-1;text-align:left;padding-top:10px;border-top:1px solid var(--line)}}
`;

const STRIP_CSS = `
.mcp-strip{display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:12px;border:1px solid var(--mint-line);background:var(--surface);color:var(--ink)}
.mcp-mark{position:relative;flex:none}
.mcp-mark-sm{width:28px;height:28px}
.mcp-mark-sm .mcp-tick{right:-4px;bottom:-4px;width:14px;height:14px;font-size:8px}
.mcp-tick{position:absolute;display:grid;place-items:center;border-radius:50%;background:var(--mint-solid);color:var(--on-mint);font-weight:900;box-shadow:0 0 0 2px var(--surface)}
.mcp-strip-text{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px}
.mcp-strip-l1{display:flex;align-items:center;gap:6px;white-space:nowrap;font-size:14px;line-height:1.3}
.mcp-strip-login{font:500 12px/1.3 'JetBrains Mono',monospace;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mcp-strip-ok{color:var(--mint);font-weight:600}
.mcp-tag{padding:1px 6px;border-radius:6px;font:700 10px/1.5 'JetBrains Mono',monospace;letter-spacing:.08em;border:1px solid rgba(217,119,6,.45);color:#d97706}
.mcp-strip-bal{flex:none;display:flex;flex-direction:column;align-items:flex-end;gap:2px;white-space:nowrap}
.mcp-strip-amt{font:700 16px/1.2 'Space Grotesk',sans-serif}
.mcp-strip-bal .mcp-k{font:600 9.5px 'JetBrains Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)}
`;

export default function MtConnectedProof({ preview, action = null, compact = false, variant = 'card' }) {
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
  if (variant === 'strip') {
    /* The plan step's one-line proof (owner, 5 Dec 2026): name, account,
       balance — nothing that competes with the plans below it. */
    return (
      <section data-mt-connected-proof aria-label="MetaTrader connected" className="mcp-strip">
        <style>{STRIP_CSS}</style>
        <span className="mcp-mark mcp-mark-sm">
          <VenueMark slug={name === 'Exness' ? 'exness' : `broker-${name}`} name={name} size={28} radius={8} accent={accent} />
          <span className="mcp-tick" aria-hidden="true">✓</span>
        </span>
        <span className="mcp-strip-text">
          <span className="mcp-strip-l1">
            <strong>{`${name}${platform ? ` ${platform}` : ''}`}</strong>
            <span className="mcp-strip-ok">connected</span>
            {demo && <span className="mcp-tag">DEMO</span>}
          </span>
          {preview.login && <span className="mcp-strip-login">{`#${preview.login}`}</span>}
        </span>
        {balance && (
          <span className="mcp-strip-bal">
            <span className="mcp-strip-amt">{balance}</span>
            <span className="mcp-k">Balance</span>
          </span>
        )}
      </section>
    );
  }
  return (
    <section data-mt-connected-proof aria-label="MetaTrader connected" className="mcp" style={compact ? { padding: '14px 18px' } : undefined}>
      <style>{CSS}</style>
      <span className="mcp-mark">
        <VenueMark slug={name === 'Exness' ? 'exness' : `broker-${name}`} name={name} size={44} radius={12} accent={accent} />
        <span className="mcp-tick" aria-hidden="true">✓</span>
      </span>
      <div style={{ minWidth: 0 }}>
        <div className="mcp-title">
          <span>{`${name}${platform ? ` ${platform}` : ''} connected`}</span>
          {demo && <span className="mcp-tag">DEMO</span>}
        </div>
        <div className="mcp-sub">
          {[preview.login ? `#${preview.login}` : null, preview.server].filter(Boolean).join(' · ')}
        </div>
        <span className="mcp-status"><span className="mcp-dot" aria-hidden="true" />Guard off — choose a plan</span>
      </div>
      {(balance || positions != null) ? (
        <div className="mcp-money">
          <div className="mcp-k">Balance</div>
          {balance && <div className="mcp-bal">{balance}</div>}
          <div className="mcp-pos">
            {positions != null ? `${positions} position${positions === 1 ? '' : 's'}` : ''}
            {showEquity ? `${positions != null ? ' · ' : ''}equity ${equity}` : ''}
          </div>
        </div>
      ) : <span />}
      {action && <div className="mcp-action">{action}</div>}
    </section>
  );
}
