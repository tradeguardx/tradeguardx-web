import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { computeRule } from '../components/dashboard/RuleStatusCards';
import { ExitTrailPreview } from '../components/dashboard/RulesTerminal';
import { rowFromLive } from '../api/liveApi';
import { normalise } from '../hooks/useLiveAccount';
import { exitTrailExamples, exitTrailSettings } from './exitTrail';
import { buildTimeline } from './guardActivity';

/* The four boxes from the owner's screenshot. */
const ON = { exitTrailOn: true, exitTrailTrigger: 2000, exitTrailLock: 1000, exitTrailStep: 1000, exitTrailRaise: 500 };
const err = (over) => exitTrailSettings({ ...ON, ...over })?.error;
const fmt = (v) => `$${Math.round(v)}`;

describe('exit trail settings', () => {
  it('works the example through, and stops at a take-profit', () => {
    const { params } = exitTrailSettings(ON);
    expect(exitTrailExamples(params)).toEqual([[2000, 1000], [3000, 1500], [4000, 2000]]);
    expect(exitTrailExamples(params, 3500)).toEqual([[2000, 1000], [3000, 1500]]);
  });
  it('locks only, without steps, and says nothing while off', () => {
    expect(exitTrailExamples(exitTrailSettings({ ...ON, exitTrailStep: '', exitTrailRaise: '' }).params)).toEqual([[2000, 1000]]);
    expect(exitTrailSettings({ ...ON, exitTrailOn: false })).toBeNull();
  });
  it('refuses what the server refuses', () => {
    expect(err({ exitTrailLock: 2000 })).toMatch(/below/);
    expect(err({ exitTrailRaise: 1500 })).toMatch(/or less/);
    expect(err({ exitTrailRaise: '' })).toMatch(/both/);
    expect(err({ exitProfitAmount: 1500 })).toMatch(/before trailing/);
  });
  it('shows the preview in the account currency', () => {
    render(<ExitTrailPreview values={ON} sym="₹" />);
    expect(screen.getByText('₹3,000')).toBeInTheDocument();
    expect(screen.getByText(/never moves down/)).toBeInTheDocument();
    expect(screen.getByText(/Counts only the trades open now/)).toHaveTextContent('use Daily Profit Target and choose Trail');
  });
});

describe('live tile and activity', () => {
  it('shows the lock the engine sends, and not before', () => {
    const live = (setLock) => normalise(rowFromLive({ accountId: 'a1', openPnl: { x: 2600 }, setBooked: 0, setLock, source: 'cache' }));
    expect(computeRule('position-exit', ON, live(1500), 1000, fmt).status).toBe('Trailing: open positions at $2600, closes at $1500');
    expect(computeRule('position-exit', ON, live(undefined), 1000, fmt).status).toBe('Open positions up $2600');
    expect(computeRule('position-exit', ON, live(undefined), 1000, fmt).trigger).toBe('Closes all open positions at trailing from $2000 up · no lock');
  });
  it('names trailing as what closed the trade', () => {
    const trade = { tradeUid: 'a', status: 'CLOSED', openedAt: '2026-12-28T10:00:00Z', closedAt: '2026-12-28T11:00:01Z', pnl: 1490 };
    const [i] = buildTimeline([trade], [{ breachType: 'position_exit_trail', createdAt: '2026-12-28T11:00:00Z', context: { positionSetPnl: 1490, threshold: 1500, peak: 3000 } }], { now: Date.parse('2026-12-28T12:00:00Z') });
    expect(i.status.label).toBe('Closed by trailing profit');
    expect(i.why).toMatch(/up \$3,?000.*trailing lock of \$1,?500/);
  });
});
