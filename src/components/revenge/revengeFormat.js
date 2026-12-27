/**
 * Shared by the revenge report page, the setup step and the locked preview.
 * Every figure comes from the server (trade-service services/revengeReport);
 * this only formats it.
 */

import { currencySymbol } from '../../lib/session';
import { formatDateKey, getUserZone, zoneLabel, zoneOffsetMinutes } from '../../lib/userZone';

export const PERIODS = [
  { months: 1, label: '1 month' },
  { months: 2, label: '2 months' },
  { months: 3, label: '3 months' },
];

/* The server's four grades. Still read by the Overview card and the plan
   step, which were left as they are; the revenge report uses bandOf below. */
export const GRADE = {
  calm: { label: 'Calm', tone: 'mint' },
  someTilt: { label: 'Some tilt', tone: 'amber' },
  revengeProne: { label: 'Revenge-prone', tone: 'amber' },
  onTilt: { label: 'On tilt', tone: 'red' },
};

/*
 * THE DISCIPLINE SCORE, IN WORDS (owner, 27 Dec 2026).
 *
 * The number is the server's and is not touched: 0 to 100, higher is better.
 * What it is CALLED is decided here, from the number alone, so every screen
 * says the same thing: five labels, three colours, three headlines. The
 * server's own four grades ("on tilt" and friends) are no longer shown.
 */
const BANDS = [
  { upTo: 20, label: 'Very poor', tone: 'red', headline: 'After a loss, you trade to get it back.' },
  { upTo: 40, label: 'Poor', tone: 'red', headline: 'After a loss, you trade to get it back.' },
  { upTo: 60, label: 'Average', tone: 'amber', headline: 'You sometimes trade to win your money back.' },
  { upTo: 80, label: 'Good', tone: 'mint', headline: 'You stay calm after most losses.' },
  { upTo: 100, label: 'Excellent', tone: 'mint', headline: 'You stay calm after most losses.' },
];
/** { label, tone, headline } for a score, or null when there is no score. */
export function bandOf(score) {
  const n = Number(score);
  if (score == null || !Number.isFinite(n)) return null;
  return BANDS.find((b) => Math.round(n) <= b.upTo) ?? BANDS[BANDS.length - 1];
}
/** The one headline for a report: by score, or that nothing was found. */
export function headlineOf(report) {
  if (!report || report.score == null) return null;
  if (report.revengeTrades === 0) return 'No revenge trades found.';
  return bandOf(report.score)?.headline ?? null;
}

export const STATUS = {
  good: { label: 'Good', tone: 'mint' },
  warning: { label: 'Warning', tone: 'amber' },
  problem: { label: 'Problem', tone: 'red' },
  na: { label: 'Nothing to judge', tone: 'neutral' },
};

export const RULE_NAME = {
  'close-after-losses': 'Break after losses in a row',
  'risk-per-trade': 'Risk per trade',
  'daily-loss': 'Daily loss limit',
  'max-trades-day': 'Max trades per day',
};

export const CARD = 'border:1px solid var(--line);border-radius:18px;background:var(--surface);box-shadow:var(--shadow-card)';
export const LABEL = "font:700 11.5px/1 Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-faint)";
export const GRID = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:12px';

export const toneFg = (t) => (t === 'neutral' ? 'var(--ink-3)' : `var(--${t})`);
export const toneBg = (t) => (t === 'neutral' ? 'var(--surface-2)' : `var(--${t}-tint)`);

export function moneyOf(currency) {
  const cur = String(currency || '').toUpperCase();
  const sym = cur ? currencySymbol(cur) : '';
  return (n, { signed = false } = {}) => {
    if (n == null || !Number.isFinite(n)) return '—';
    const a = Math.abs(n);
    const body = cur !== 'INR' && a < 100
      ? a.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : Math.round(a).toLocaleString('en-IN');
    const sign = signed ? (n < 0 ? '−' : '+') : n < 0 ? '−' : '';
    return `${sign}${sym}${body}`;
  };
}

/*
 * Instants — a loss, a re-entry, a biggest win — render in the user's zone
 * (lib/userZone), not hard-coded IST. Two things are NOT instants and must
 * not go through these: a server day key like worstDay.date, which is a
 * date with no time (use dateKeyDay), and the "worst time" window, which
 * trade-service buckets in the report's own zone (use worstTimeLabel).
 */
export const zoned = (iso, opts) => (iso ? new Date(iso).toLocaleString('en-GB', { ...opts, timeZone: getUserZone() }) : '');
export const userDay = (iso) => zoned(iso, { day: 'numeric', month: 'short' });
export const userTime = (iso) => zoned(iso, { hour: '2-digit', minute: '2-digit', hour12: false });
export const dateKeyDay = (key) => formatDateKey(key);

/*
 * The "worst time" window is bucketed on the server, in the zone the report
 * was computed in (`report.timezone`: the profile's zone, Asia/Kolkata while
 * unknown; an older report has no field and was always IST). Name that zone
 * only when it is not the clock the viewer reads everything else in.
 */
export function worstTimeLabel(label, reportZone = 'Asia/Kolkata') {
  if (!label) return label;
  const zone = reportZone || 'Asia/Kolkata';
  return zoneOffsetMinutes(getUserZone()) === zoneOffsetMinutes(zone) ? label : `${label} ${zoneLabel(zone)}`;
}

export function ago(iso, now = Date.now()) {
  if (!iso) return null;
  const m = Math.round((now - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
}

/** The period a snapshot actually covered, as the 1/2/3-month picker reads it. */
export const monthsForDays = (days) => (days >= 90 ? 3 : days >= 60 ? 2 : 1);

const RULE_RANK = { problem: 0, warning: 1, good: 2, na: 3 };
// Calm traders still get a plan: the two rules that keep a calm month calm.
const BASELINE = ['daily-loss', 'risk-per-trade'];

/**
 * The rules this report asks for — one per rule, worst finding first, each
 * with the checks it answers. Every word comes from the server's own `fix`
 * on each check; nothing here invents a setting or a saving.
 */
export function rulesFrom(report) {
  const checks = [...(report?.checks ?? [])].sort((a, b) => RULE_RANK[a.status] - RULE_RANK[b.status] || b.weight - a.weight);
  const byRule = new Map();
  for (const c of checks) {
    if (!c.fix?.rule || (c.status !== 'problem' && c.status !== 'warning')) continue;
    const r = byRule.get(c.fix.rule) ?? { rule: c.fix.rule, text: c.fix.text, status: c.status, because: [], proof: proofOf(c) };
    r.because.push(c.title);
    byRule.set(c.fix.rule, r);
  }
  if (byRule.size) return { calm: false, rules: [...byRule.values()] };
  const rules = BASELINE.map((rule) => {
    const c = checks.find((x) => x.fix?.rule === rule);
    return c ? { rule, text: c.fix.text, status: 'good', because: [], proof: null } : null;
  }).filter(Boolean);
  return { calm: true, rules };
}

/* The trader's own number behind a rule, from the worst check it answers —
   the server's measured value, worded the way its finding words it. */
const PROOF = {
  reentry: (v) => [`${Math.round(v)}%`, 'of your losses, you traded again within 15 minutes'],
  sizeUp: (v) => [`${v}×`, 'your usual size, right after a loss'],
  sameCoin: (v) => [`${Math.round(v)}%`, 'of your losses, you went straight back into the same coin'],
  streaks: (v) => [`${Math.round(v)}%`, 'of the time, you kept trading after 2 losses in a row'],
  tiltDays: (v) => [String(v), v === 1 ? 'day where trading after a loss made it worse' : 'days where trading after a loss made them worse'],
  cost: (v) => [`${Math.round(v)}%`, 'of everything you lost came from revenge trades'],
};
export function proofOf(check) {
  if (check?.value == null || !PROOF[check.id]) return null;
  const [big, caption] = PROOF[check.id](check.value);
  return { big, caption };
}
