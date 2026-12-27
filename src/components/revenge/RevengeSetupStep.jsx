import { useEffect, useRef, useState } from 'react';
import { sx } from '../dashboard/shell/sx';
import { fetchRevengeReport } from '../../api/tradesApi';
import { saveRevengeScore } from '../../lib/revengeCache';
import { useRevengeUnlock } from '../../hooks/useRevengeUnlock';
import { CARD, monthsForDays, PERIODS } from './revengeFormat';
import { RevengeStyles } from './RevengeParts';
import RevengeBuilding from './RevengeBuilding';
import RevengeReportView from './RevengeReportView';
import RevengeScoreCard from './RevengeScoreCard';

/**
 * Setup, between "Connect key" and billing: the moment their own trading is
 * shown back to them, right before we ask them to protect it.
 *
 * Reads the last 30 days (60, then 90 if that is thin) — from the tax import
 * when it already has them, otherwise straight from the exchange, once — then
 * unlocks with the score counting up and the one finding that matters most.
 * The full report is a tap away; "Fix this" carries on to billing. Skipping
 * is always one click: this step informs, it never blocks.
 *
 * `initial` — the report this step already showed ({ report, months }), when
 * they come back from the billing step: shown at once, no second read.
 * `onReport` hands each finished report up, so that step can show the score.
 */
export default function RevengeSetupStep({ accessToken, tradingAccountId, account, accountName, exchangeName, onContinue, continueLabel, initial, onReport }) {
  const unlock = useRevengeUnlock({ accessToken, tradingAccountId });
  const [report, setReportRaw] = useState(initial?.report ?? null);
  const [months, setMonths] = useState(initial?.months ?? 1);
  const [full, setFull] = useState(false);
  const fullRef = useRef(null);
  const toggleFull = () => {
    const opening = !full;
    setFull(opening);
    if (opening) setTimeout(() => { try { fullRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch { /* jsdom */ } }, 80);
  };
  const started = useRef(Boolean(initial?.report));
  const onReportRef = useRef(onReport);
  useEffect(() => { onReportRef.current = onReport; }, [onReport]);
  const setReport = (r, m) => {
    setReportRaw(r);
    // So Overview can show the score the moment setup ends.
    saveRevengeScore(tradingAccountId, r, m);
    onReportRef.current?.({ report: r, months: m });
  };

  useEffect(() => {
    if (!accessToken || !tradingAccountId || started.current) return undefined;
    /* Marked started INSIDE the timeout, not before it: React's dev double
       mount cancels the first timeout, and a flag set outside it made the
       second mount think the read had begun — an animation that never asked
       the server for anything. */
    const t = setTimeout(async () => {
      if (started.current) return;
      started.current = true;
      const out = await unlock.start('auto');
      if (out !== 'ready') return;
      // The snapshot says how far it read; the tax import has it all, so walk
      // 1 → 3 months until there is enough to score.
      const st = unlock.statusRef.current;
      const first = st?.source === 'snapshot' && st?.windowDays ? monthsForDays(st.windowDays) : 1;
      for (let m = first; m <= 3; m++) {
        const r = await fetchRevengeReport({ accessToken, tradingAccountId, months: m }).catch(() => null);
        if (r && !r.locked && !r.building && !r.needsUnlock && (r.enoughData || m === 3)) {
          setMonths(m);
          setReport(r, m);
          return;
        }
      }
      setReport({ trades: 0, enoughData: false }, 3);
    }, 0);
    return () => clearTimeout(t);
  }, [accessToken, tradingAccountId, unlock]);

  const ready = Boolean(report) && (unlock.phase === 'ready' || Boolean(initial?.report));
  const periodLabel = PERIODS.find((p) => p.months === months)?.label;
    const skip = (
    <button type="button" onClick={onContinue} style={sx('padding:6px 2px;border:0;background:none;color:var(--ink-3);font-size:12.5px;font-weight:600;text-decoration:underline;cursor:pointer')}>
      Continue without my score
    </button>
  );

  return (
    <div>
      <RevengeStyles />
      {!ready ? (
        unlock.phase === 'error' ? (
          <div style={sx(`padding:24px;${CARD};text-align:center`)}>
            <div style={sx("font:600 18px/1.3 'Space Grotesk',sans-serif")}>We couldn’t read your trades just now</div>
            <p style={sx('margin:8px auto 0;max-width:48ch;font-size:13.5px;line-height:1.55;color:var(--ink-3)')}>{unlock.error} Your report will be waiting under Review → Revenge report.</p>
            <button type="button" onClick={onContinue} style={sx('margin-top:16px;padding:11px 18px;border:0;border-radius:11px;background:var(--mint-solid);color:var(--on-mint);font-size:13.5px;font-weight:800;cursor:pointer')}>{continueLabel || 'Continue'}</button>
          </div>
        ) : (
          <>
            <RevengeBuilding status={unlock.status ?? { status: 'queued' }} accountName={accountName} exchangeName={exchangeName} />
            <div style={sx('margin-top:10px;text-align:center')}>{skip}</div>
          </>
        )
      ) : !report.enoughData ? (
        <>
          <RevengeScoreCard report={report} account={account} thin onContinue={onContinue} continueLabel={continueLabel} />
          <p style={sx('margin:10px 0 0;text-align:center;font-size:12px;color:var(--ink-3)')}>Your score builds itself as you trade. It lives under Review → Revenge report.</p>
        </>
      ) : (
        <>
          <RevengeScoreCard report={report} account={account} periodLabel={periodLabel} onContinue={onContinue} continueLabel={continueLabel} onFull={toggleFull} fullOpen={full} />

          {full && (
            <div ref={fullRef} className="rv-unblur" style={sx('scroll-margin-top:90px')}>
              <RevengeReportView
                report={report}
                periodLabel={periodLabel}
                months={months}
                cta={{
                  label: continueLabel || 'Switch on the guard →',
                  onClick: onContinue,
                  note: continueLabel ? null : 'Free trial or Pro · you set each limit on the Rules page',
                  trial: !continueLabel,
                }}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
