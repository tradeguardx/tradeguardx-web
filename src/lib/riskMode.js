/**
 * Risk per trade: a flat amount or a percentage? (23 Dec 2026)
 *
 * The same reading the engine uses (risk-engine src/rules/riskPerTrade.ts):
 * the saved `mode` decides; a rule saved before the mode existed is a
 * percentage if it has one. Keep the two in step.
 */
export function riskIsFlat(cfg) {
  const c = cfg ?? {};
  const mode = String(c.mode ?? '').toLowerCase();
  if (mode === 'amount') return true;
  if (mode === 'percent') return false;
  return !(Number(c.maxRiskPct) > 0) && Number(c.maxRiskAmount) > 0;
}
