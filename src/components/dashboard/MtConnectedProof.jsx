import { sx } from './shell/sx';

/**
 * Connect first (owner, 4 Dec 2026): the proof that a MetaTrader account is
 * really connected, before any money — its server, login, balance and open
 * positions, read from the broker through MetaApi. Shown on the connect step
 * when the login works, and above the plans on the plan step.
 *
 * Honest about what is not happening yet: the guard is off until a plan
 * covers the account. Numbers are left out when MetaApi had not finished
 * syncing (they are null), never shown as zero.
 */
function money(n, currency) {
  if (!Number.isFinite(n)) return null;
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency || 'USD', maximumFractionDigits: 2 }).format(n);
  } catch {
    return `${n.toFixed(2)} ${currency || ''}`.trim();
  }
}

export default function MtConnectedProof({ preview, action = null, compact = false }) {
  if (!preview) return null;
  const balance = money(preview.balance, preview.currency);
  const equity = money(preview.equity, preview.currency);
  const facts = [
    preview.server && ['Server', preview.server],
    preview.login && ['Account', preview.login],
    balance && ['Balance', balance],
    equity && preview.equity !== preview.balance && ['Equity', equity],
    Number.isFinite(preview.openPositions) && ['Open positions', String(preview.openPositions)],
  ].filter(Boolean);
  return (
    <section data-mt-connected-proof aria-label="MetaTrader connected" style={sx('border:1px solid var(--mint-line);border-radius:14px;background:var(--mint-tint);padding:16px 18px', compact ? 'padding:12px 16px' : '')}>
      <div style={sx('display:flex;align-items:center;gap:9px;flex-wrap:wrap')}>
        <span aria-hidden style={sx('display:grid;place-items:center;width:24px;height:24px;border-radius:50%;background:var(--mint-solid);color:var(--on-mint);font-size:13px;font-weight:800')}>✓</span>
        <strong style={sx('font-size:14.5px;color:var(--ink)')}>Your MetaTrader account is connected</strong>
      </div>
      {facts.length > 0 && (
        <dl style={sx('display:flex;flex-wrap:wrap;gap:8px 22px;margin:12px 0 0')}>
          {facts.map(([k, v]) => (
            <div key={k} style={sx('min-width:0')}>
              <dt style={sx("font:600 10.5px 'JetBrains Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)")}>{k}</dt>
              <dd style={sx("margin:3px 0 0;font:600 14px/1.2 'JetBrains Mono',monospace;color:var(--ink);overflow-wrap:anywhere")}>{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <p style={sx('margin:12px 0 0;font-size:12.5px;line-height:1.55;color:var(--ink-2)')}>
        Read live from your broker. <strong style={sx('color:var(--ink)')}>Your guard is not on yet</strong> — choose a plan and it switches on straight away.
      </p>
      {action && <div style={sx('margin-top:14px')}>{action}</div>}
    </section>
  );
}
