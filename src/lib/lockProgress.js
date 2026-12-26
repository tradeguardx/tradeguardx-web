/**
 * How far through a lock we are, 0–100, for the bar that runs from "Locked"
 * to "Released" on Live guard (26 Dec 2026).
 *
 * The bar used to DRAIN: its width was the time left as a share of a day, so
 * a lock one minute old showed a nearly full bar above labels that read left
 * to right as progress. It looked almost released when it had just begun.
 * It now fills, and is full at the moment of release.
 *
 * The start is only stored for a lock the trader pressed themselves
 * (cooldownArmedAt). Otherwise the length is taken from what is known:
 *   a loss-streak cooldown   its configured hours
 *   anything else            the trading day it runs out with (24 h), since a
 *                            daily-limit lock ends at the next daily reset
 * A lock with more than that left to run shows an empty bar, never a guess.
 */
const DAY_MS = 24 * 3600 * 1000;

export function lockProgressPct({ remainingMs, untilMs, armedAtMs = null, windowMs = null }) {
  const left = Number(remainingMs);
  if (!Number.isFinite(left) || left <= 0) return 100;
  let total = null;
  if (Number.isFinite(armedAtMs) && Number.isFinite(untilMs) && untilMs > armedAtMs) total = untilMs - armedAtMs;
  else if (Number.isFinite(windowMs) && windowMs > 0) total = windowMs;
  else total = DAY_MS;
  return Math.min(100, Math.max(0, (1 - left / total) * 100));
}
