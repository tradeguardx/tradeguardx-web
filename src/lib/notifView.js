import { fmtMoney } from './session';
import { symbolLabel } from './labels';

/**
 * What one row of the bell says.
 *
 * The alert text is written for Telegram: "Trade closed: RIVERUSD • BUY ·
 * P&L: -259.8040 USD (-4.93%) · Fees paid: …". In a 400px panel that became a
 * title, then the same title again, then two truncated lines of figures. A
 * trade row needs three things — what, which way, how much — so those are
 * read out of the text. Anything that does not parse is shown as it came,
 * never guessed at.
 */
const SIDE = { BUY: 'Long', LONG: 'Long', SELL: 'Short', SHORT: 'Short' };

function num(s) {
  const n = Number(String(s ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

export function notifView(b) {
  const msg = String(b?.message ?? '');
  const head = msg.match(/^Trade (opened|closed):\s*([^\s•·]+)\s*[•·]\s*(BUY|SELL|LONG|SHORT)\b/i);
  if (!head) return { kind: 'alert' };
  const closed = head[1].toLowerCase() === 'closed';
  const symbol = symbolLabel(head[2]) || head[2];
  const side = SIDE[head[3].toUpperCase()];
  if (closed) {
    const p = msg.match(/P&L:\s*([+\-−]?[\d.,]+)\s*([A-Z]{3,5})?(?:\s*\(([+\-−]?[\d.]+)%\))?/);
    const pnl = p ? num(p[1].replace('−', '-')) : null;
    const held = msg.match(/Held:\s*([^·]+?)(?:\s*·|$)/)?.[1]?.trim() ?? null;
    const bits = [];
    if (p?.[3] != null) bits.push(`${/^[+\-−]/.test(p[3]) ? p[3].replace('-', '−') : Number(p[3]) > 0 ? `+${p[3]}` : p[3]}%`);
    if (held && !/…|\.\.\.$/.test(held)) bits.push(`held ${held}`);
    return {
      kind: 'closed', title: `${symbol} ${side} closed`, detail: bits.join(' · '),
      amount: pnl == null ? null : fmtMoney(pnl, p[2] || 'USD', { sign: true }),
      amountTone: pnl == null ? 'neutral' : pnl > 0 ? 'mint' : pnl < 0 ? 'red' : 'neutral',
    };
  }
  const s = msg.match(/Size:\s*([\d.,]+)\s*@\s*([\d.,]+)/);
  return { kind: 'opened', title: `${symbol} ${side} opened`, detail: s ? `${s[1]} @ ${s[2]}` : '', amount: null, amountTone: 'neutral' };
}
