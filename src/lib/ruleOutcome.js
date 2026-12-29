import { exitTrailOn } from './exitTrail';
import { targetActionOf } from './profitLock';

/**
 * What a rule DOES when it is reached, in three kinds a trader can tell apart
 * at a glance (28 Dec 2026: a trader could not say which rules lock the
 * account, and never found trailing).
 *
 *   lock   closes trades and blocks new ones for a time
 *   close  closes trades; the account stays open
 *   alert  tells you; closes nothing
 *
 * Mirrors the engine. If a rule's behaviour changes there, change it here.
 */
export const OUTCOMES = {
  lock: { label: 'Locks account', icon: 'lock', tone: 'red', legend: 'Closes your trades and blocks new ones until the time shown.' },
  close: { label: 'Closes trades · no lock', icon: 'check', tone: 'blue', legend: 'Closes trades. You can trade again straight away.' },
  /* Trading hours (29 Dec 2026): a lock on NEW trades outside the trader's hours. */
  hours: { label: 'Blocks new trades outside your hours', icon: 'lock', tone: 'red', legend: 'Closes any trade opened outside your hours. Trades opened inside them keep running.' },
  alert: { label: 'Alert only', icon: 'eye', tone: 'amber', legend: 'Sends you an alert. Closes nothing.' },
};

export function ruleOutcome(slug, cfg = {}) {
  switch (slug) {
    case 'daily-loss':
    case 'max-trades-day':
    case 'close-after-losses':
    case 'daily-profit-target':
      return 'lock';
    case 'position-exit':
      return 'close';
    case 'trading-hours':
      return 'hours';
    case 'risk-per-trade':
      return cfg.onBreach === 'alert' ? 'alert' : 'close';
    case 'max-total-loss':
    case 'stop-loss-alert':
      return 'alert';
    default:
      return null;
  }
}

/** 'on' | 'available' | null: does this rule have profit trailing, and is it in use. */
export function trailingState(slug, cfg = {}, hasField = true) {
  if (slug === 'daily-profit-target') return !hasField ? null : targetActionOf(cfg) === 'trail' ? 'on' : 'available';
  if (slug === 'position-exit') return !hasField ? null : exitTrailOn(cfg) ? 'on' : 'available';
  return null;
}

/** Field names in the words traders already know from other tools. */
const LABELS = {
  'daily-profit-target': {
    profitLockInitial: 'Lock profit',
    profitLockStep: 'For every increase in profit by',
    profitLockRaise: 'Trail profit by',
    targetAction: 'When you reach the target',
  },
};
export function fieldLabel(slug, field, cfg = {}) {
  if (slug === 'daily-profit-target' && targetActionOf(cfg) === 'trail' && (field.key === 'dailyTargetAmount' || field.key === 'dailyTargetPct')) return 'If profit reaches';
  return LABELS[slug]?.[field.key] ?? field.label;
}
