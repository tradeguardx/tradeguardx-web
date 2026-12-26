/**
 * The last revenge score this device saw, per trading account.
 *
 * Overview shows the score without asking the server for the whole report
 * again: the report is a heavy read (it can queue a read of the exchange),
 * and Overview is opened far more often than the report. The report page and
 * the setup step write here whenever they hold a scored report; Overview only
 * reads. No entry means "not seen on this device", never "no score": the card
 * then invites the user to open the report.
 *
 * Only the headline is kept (score, grade, verdict, when). No trades.
 */
const KEY = (accountId) => `tgx_revenge_score_${accountId}`;

export function saveRevengeScore(accountId, report, months = null) {
  // A missing score is not a score of 0: Number(null) is 0.
  if (!accountId || !report || !report.enoughData || report.score == null || !Number.isFinite(Number(report.score))) return;
  try {
    window.localStorage?.setItem(KEY(accountId), JSON.stringify({
      score: Math.round(Number(report.score)),
      grade: report.grade ?? null,
      verdict: typeof report.verdict === 'string' ? report.verdict : null,
      months,
      at: Date.now(),
    }));
  } catch { /* private window or full storage: Overview just shows the invitation */ }
}

export function readRevengeScore(accountId) {
  if (!accountId) return null;
  try {
    const v = JSON.parse(window.localStorage?.getItem(KEY(accountId)) ?? 'null');
    if (!v || !Number.isFinite(v.score) || v.score < 0 || v.score > 100) return null;
    return v;
  } catch {
    return null;
  }
}
