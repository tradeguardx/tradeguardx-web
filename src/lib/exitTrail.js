import { profitLockExamples } from './profitLock';

/**
 * Combined SL & TP's "lock and trail" (28 Dec 2026). Same arithmetic as the
 * daily target's trail, on the open positions' total, and it closes without
 * locking the account. Mirrors the engine (src/rules/exitTrail.ts) and
 * user-service exitTrailRefusal; change all three together.
 */
const num = (v) => {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export const exitTrailOn = (cfg) => cfg?.exitTrailOn === true || cfg?.exitTrailOn === 'true';

/** { params } when usable, { error } with the reason when not, null while off. */
export function exitTrailSettings(cfg = {}) {
  if (!exitTrailOn(cfg)) return null;
  const trigger = num(cfg.exitTrailTrigger);
  const initial = num(cfg.exitTrailLock);
  const step = num(cfg.exitTrailStep) ?? 0;
  const raise = num(cfg.exitTrailRaise) ?? 0;
  const tp = num(cfg.exitProfitAmount) ?? 0;
  if (trigger == null || trigger <= 0) return { error: 'Enter the profit where trailing starts.' };
  if (initial == null || initial < 0) return { error: 'Enter how much profit to lock.' };
  if (initial >= trigger) return { error: 'The locked profit has to be below the profit where trailing starts.' };
  if (step < 0 || raise < 0 || (step > 0) !== (raise > 0)) return { error: 'Fill in both trailing steps, or leave both empty.' };
  if (raise > step) return { error: 'Trail profit by the same amount as the increase, or less.' };
  if (tp > 0 && tp <= trigger) return { error: 'Your take-profit closes everything before trailing starts. Set it higher, or leave it empty.' };
  return { params: { trigger, initial, step: step || null, raise: raise || null } };
}

/** Rows for the preview, [best profit, closes at], none past the take-profit. */
export function exitTrailExamples(params, takeProfit) {
  const tp = num(takeProfit) ?? 0;
  const rows = params.step == null ? [[params.trigger, params.initial]] : profitLockExamples(params);
  return rows.filter(([peak]) => !(tp > 0) || peak < tp);
}
