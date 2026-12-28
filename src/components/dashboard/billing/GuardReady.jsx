import { useEffect, useState } from 'react';
import { fetchRulesBundle } from '../../../api/rulesApi';
import { currencySymbol } from '../../../lib/session';
import { readRevengeScore } from '../../../lib/revengeCache';
import { Chip, ScoreRing } from '../../revenge/RevengeParts';
import { bandOf } from '../../revenge/revengeFormat';

/**
 * Setup's plan step, left side (owner, 27 Dec 2026): the guard they are about
 * to switch on, in their own numbers — their account, the score they just saw
 * and the rules they just saved — instead of a general feature list. One
 * card, so it reads as one thing beside the plan panel.
 *
 * Rules are read from the server (saved as drafts on the step before), so a
 * reload or a return from checkout shows the same thing. The score comes from
 * the report setup just read, else the copy this device kept of it.
 */

const fmt = (v) => Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 });

const ICON = {
  'daily-loss': 'M8 3v3M16 3v3M4 9h16M5 5h14v15H5zM10 14.5h4',
  'max-trades-day': 'M4 9h16M4 15h16M10 3L8 21M16 3l-2 18',
  'daily-profit-target': 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8zM12 12h.01',
  'close-after-losses': 'M10 9v6M14 9v6M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  'risk-per-trade': 'M12 3v18M5 7h14M5 7l-3 7a3 3 0 006 0zM19 7l-3 7a3 3 0 006 0zM8 21h8',
  other: 'M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z',
};

/** { label, value } for one rule that is on. */
function ruleRow(slug, config, sym, name) {
  const c = config ?? {};
  const amount = c.mode !== 'percent';
  const money = (a, pct) => (amount && Number(a) > 0 ? `${sym}${fmt(a)}` : Number(pct) > 0 ? `${fmt(pct)}% of balance` : '');
  switch (slug) {
    case 'daily-loss': return { label: 'Daily loss limit', value: money(c.dailyLossAmount, c.dailyLossPct) };
    case 'risk-per-trade': return { label: 'Risk per trade', value: money(c.maxRiskAmount, c.maxRiskPct) };
    case 'daily-profit-target': return { label: 'Daily profit target', value: money(c.dailyTargetAmount, c.dailyTargetPct) };
    case 'max-trades-day': return { label: 'Trades per day', value: Number(c.maxTrades) > 0 ? `Up to ${fmt(c.maxTrades)}` : '' };
    case 'close-after-losses': {
      const losses = Number(c.consecutiveLosses);
      const hours = Number(c.cooldownHours);
      return {
        label: 'Cooldown after losses',
        value: losses > 0 ? `${losses} loss${losses === 1 ? '' : 'es'}${hours > 0 ? ` · ${fmt(hours)} h` : ''}` : '',
      };
    }
    case 'position-exit': {
      const parts = [Number(c.exitLossAmount) > 0 && `−${sym}${fmt(c.exitLossAmount)}`, Number(c.exitProfitAmount) > 0 && `+${sym}${fmt(c.exitProfitAmount)}`, c.exitTrailOn === true && 'trailing'].filter(Boolean);
      return { label: 'Combined SL & TP', value: parts.join(' / ') };
    }
    default: return { label: name || 'Rule', value: '' };
  }
}

const ORDER = ['daily-loss', 'max-trades-day', 'daily-profit-target', 'close-after-losses', 'risk-per-trade'];
const CARD = { borderRadius: 20, background: 'var(--surface)', boxShadow: 'inset 0 0 0 1px var(--line),var(--shadow-card)' };

/* The chip and the closing line, by what the guard is doing right now.
   'ready': setup, about to switch on. 'on': running (free trial).
   'off': plan ended, rules saved. */
const STATUS = {
  ready: { chip: 'Ready to turn on', dot: 'var(--amber, #d97706)', note: (v) => `Once it is on, the guard watches every trade${v ? ` on ${v}` : ''} from our servers, even with this page closed.` },
  on: { chip: 'On now', dot: 'var(--mint-solid)', note: (v) => `The guard is watching every trade${v ? ` on ${v}` : ''} from our servers, even with this page closed.` },
  off: { chip: 'Off', dot: 'var(--red, #dc2626)', note: () => 'Your rules are saved, but nothing is enforcing them. They start working again as soon as you pay.' },
};

export default function GuardReady({ accessToken, accountId, accountName, venueName, currency, revenge, onEditRules, extras = true, status = 'ready' }) {
  const st = STATUS[status] ?? STATUS.ready;
  const off = status === 'off'; // amber, not green: nothing is being enforced
  const [rules, setRules] = useState(null); // null while loading; [] when none are on
  useEffect(() => {
    if (!accessToken || !accountId) return undefined;
    let alive = true;
    fetchRulesBundle({ accessToken, tradingAccountId: accountId })
      .then((b) => {
        if (!alive) return;
        const names = new Map((b?.templates ?? []).map((t) => [t.slug, t.name]));
        const sym = currencySymbol(currency) || '$';
        const rank = (i) => { const k = ORDER.indexOf(i.templateSlug); return k < 0 ? ORDER.length : k; };
        const on = (b?.instances ?? []).filter((i) => i.enabled !== false).sort((a, z) => rank(a) - rank(z));
        setRules(on.map((i) => ({ slug: i.templateSlug, ...ruleRow(i.templateSlug, i.config, sym, names.get(i.templateSlug)) })));
      })
      .catch(() => { if (alive) setRules([]); });
    return () => { alive = false; };
  }, [accessToken, accountId, currency]);

  const fresh = revenge?.enoughData && Number.isFinite(revenge.score) ? revenge : null;
  const kept = fresh ? null : readRevengeScore(accountId);
  const score = fresh?.score ?? kept?.score ?? null;
  const band = score != null ? bandOf(score) : null;
  const costCheck = fresh?.checks?.find((c) => c.id === 'cost' && c.value != null);
  const cost = costCheck && fresh.revengeTrades > 0 ? Math.max(0, Math.min(100, Math.round(costCheck.value))) : null;

  return (
    <div className="bs-ready" style={{ maxWidth: 680 }}>
    <section aria-label="Your guard" style={{ ...CARD, overflow: 'hidden' }}>
      {/* The account it will watch. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '18px 20px' }}>
        <span aria-hidden style={{ flex: 'none', width: 44, height: 44, borderRadius: 13, display: 'grid', placeItems: 'center', background: 'var(--mint-tint)', color: 'var(--mint)', boxShadow: 'inset 0 0 0 1px var(--mint-line)' }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z" /><path d="M9 12l2 2 4-4" /></svg>
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ font: "600 17px/1.25 'Space Grotesk',sans-serif", color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{accountName || 'Your account'}</div>
          <div style={{ marginTop: 3, fontSize: 12.5, color: 'var(--ink-3)' }}>{venueName ? `${venueName} · connected` : 'Connected'}</div>
        </div>
        <span className="bs-ready-chip" style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: 999, background: 'var(--surface-2)', boxShadow: 'inset 0 0 0 1px var(--line)', fontSize: 12, fontWeight: 700, color: 'var(--ink-2)' }}>
          <span aria-hidden style={{ width: 7, height: 7, borderRadius: '50%', background: st.dot }} />
          {st.chip}
        </span>
      </div>

      {band && (
        <div aria-label="Your discipline score" role="group" style={{ display: 'flex', alignItems: 'center', gap: 14, margin: '0 20px', padding: '14px 16px', borderRadius: 14, background: 'var(--surface-2)' }}>
          <ScoreRing score={score} tone={band.tone} size={48} />
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 14, fontWeight: 700, color: 'var(--ink)' }}>
              <span>Discipline score {score} of 100</span> <Chip tone={band.tone}>{band.label}</Chip>
            </div>
            <div style={{ marginTop: 3, fontSize: 12.5, color: 'var(--ink-2)' }}>
              {cost != null ? `Revenge trades caused ${cost}% of your losses` : 'Your rules are set to protect you after a loss'}
            </div>
          </div>
        </div>
      )}

      {/* The rules it will enforce. */}
      <div role="region" aria-label="Your rules" style={{ padding: '16px 20px 6px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
          <h2 style={{ margin: 0, font: "700 11px/1 'JetBrains Mono',monospace", letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--ink-3)' }}>Your rules</h2>
          {onEditRules && rules?.length > 0 && (
            <button type="button" onClick={onEditRules} style={{ padding: 0, border: 0, background: 'none', color: 'var(--ink-3)', fontSize: 12.5, fontWeight: 600, textDecoration: 'underline', cursor: 'pointer' }}>Change</button>
          )}
        </div>
        {rules == null ? (
          <p style={{ margin: '12px 0 14px', fontSize: 13, color: 'var(--ink-3)' }}>Loading your rules…</p>
        ) : rules.length ? (
          <ul style={{ margin: '6px 0 0', padding: 0, listStyle: 'none' }}>
            {rules.map((r, i) => (
              <li key={r.slug} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 0', borderTop: i ? '1px solid var(--line)' : 0 }}>
                <span aria-hidden style={{ flex: 'none', width: 32, height: 32, borderRadius: 10, display: 'grid', placeItems: 'center', background: 'var(--mint-tint)', color: 'var(--mint)' }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={ICON[r.slug] ?? ICON.other} /></svg>
                </span>
                <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>{r.label}</span>
                {r.value && <span style={{ flex: 'none', font: "700 15px/1 'Space Grotesk',sans-serif", color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>{r.value}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p style={{ margin: '10px 0 14px', fontSize: 13.5, lineHeight: 1.5, color: 'var(--ink-2)' }}>
            No rules yet. You can set them now or once your guard is on.{' '}
            {onEditRules && (
              <button type="button" onClick={onEditRules} style={{ padding: 0, border: 0, background: 'none', color: 'var(--ink)', fontSize: 13.5, fontWeight: 700, textDecoration: 'underline', cursor: 'pointer' }}>Set my rules</button>
            )}
          </p>
        )}
      </div>

      {/* What turning it on means. */}
      <div className="bs-ready-note" style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '13px 20px', background: off ? 'var(--amber-tint)' : 'var(--mint-tint)', borderTop: `1px solid ${off ? 'var(--amber-line, var(--line))' : 'var(--mint-line)'}`, fontSize: 13, lineHeight: 1.5, color: 'var(--ink-2)' }}>
        <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={off ? 'var(--amber)' : 'var(--mint)'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none', marginTop: 2 }}><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></svg>
        <span>{st.note(venueName)}</span>
      </div>
    </section>
    {/* The rest of the plan, in one line (owner, 27 Dec 2026). Not on
        MetaTrader: that plan is one account, with no tax reports. */}
    {extras && (
      <p style={{ margin: '12px 4px 0', fontSize: 13, lineHeight: 1.5, color: 'var(--ink-3)' }}>
        <b style={{ color: 'var(--ink-2)', fontWeight: 700 }}>Also included:</b> tax reports, AI journal, unlimited accounts.
      </p>
    )}
    </div>
  );
}
