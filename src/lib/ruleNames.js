/*
 * The name a rule is shown by. The template rows in the database carry
 * Title Case labels written for a table ("Close After N Losses", "Minimum Hold
 * (Anti–Early Close)"); a trader reads these as sentences on every screen, so
 * the names shown come from here and the row's own name is only the fallback
 * for a rule this file has not met.
 */
const NAMES = {
  'daily-loss': 'Daily loss protection',
  'daily-profit-target': 'Daily profit target',
  'max-trades-day': 'Max trades per day',
  'risk-per-trade': 'Risk per trade',
  'close-after-losses': 'Break after losses in a row',
  'position-exit': 'Combined SL & TP',
  'trading-hours': 'Trading hours',
  // It only alerts (the engine closes nothing for it), so it is not called a lock.
  'max-total-loss': 'Max drawdown alert',
  'stop-loss-alert': 'Stop-loss alert',
  'minimum-hold': 'Minimum hold time',
  stacking: 'Open positions limit',
  hedging: 'Hedging prevention',
};

export function ruleTitle(slug, fallback) {
  return NAMES[slug] ?? fallback ?? '';
}

/** A rules bundle with every template shown by its reading name. */
export function withRuleTitles(bundle) {
  if (!bundle || !Array.isArray(bundle.templates)) return bundle;
  return { ...bundle, templates: bundle.templates.map((t) => ({ ...t, name: ruleTitle(t?.slug, t?.name) })) };
}
