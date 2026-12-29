import { useEffect } from 'react';
import { useGuard } from '../../context/GuardContext';
import { useTradingAccounts } from '../../context/TradingAccountContext';
import { tradingHoursNow } from '../../lib/tradingHours';
import { formatResumes } from './shell/format';
import NoticeCard from './shell/NoticeCard';

/**
 * "Outside your trading hours" (owner, 29 Dec 2026: the trading hours rule
 * works as a lock for the days and times the trader does not trade).
 *
 * Shown on Overview, Live guard and Rules while the rule is on and the clock
 * is outside the trader's hours: new trades are closed, trades opened inside
 * the hours keep running. Nothing while a real lock is on (that one says
 * more) or while nothing can enforce the rule.
 */
export default function TradingHoursNotice({ style }) {
  const { selected: g, now, subscribeTick } = useGuard();
  const { selectedAccount } = useTradingAccounts();
  const hours = tradingHoursNow(g?.rules, now, selectedAccount?.timezone);
  const closed = Boolean(hours && !hours.open);
  // Follow the clock while closed, so the card leaves when the hours start.
  useEffect(() => (closed ? subscribeTick?.() : undefined), [closed, subscribeTick]);
  if (!closed || g?.guard === 'locked' || g?.enforcement !== 'armed') return null;
  return (
    <NoticeCard
      data-trading-hours="closed"
      tone="amber"
      icon="lock"
      eyebrow="Trading hours"
      title="Outside your trading hours"
      body={`New trades are closed${hours.nextOpen ? ` until ${formatResumes(hours.nextOpen.getTime())}` : ''}. Trades you opened inside your hours keep running.`}
      style={style}
    />
  );
}
