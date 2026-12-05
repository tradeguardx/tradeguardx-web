import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import MtConnectedProof from './MtConnectedProof';

describe('MetaTrader connected proof (connect first; redesigned 5 Dec 2026)', () => {
  it('leads with the broker, puts the balance up front, and says the guard is not on yet', () => {
    const { container } = render(<MtConnectedProof preview={{ platform: 'mt5', server: 'Exness-MT5Real8', login: '12345678', balance: 1240.5, equity: 1240.5, currency: 'USD', openPositions: 2 }} />);
    expect(screen.getByText('Exness MT5 connected')).toBeTruthy();
    expect(container.querySelector('.mcp-sub').textContent).toBe('#12345678 · Exness-MT5Real8');
    expect(screen.queryByText('DEMO')).toBeNull(); // a real server
    expect(container.querySelector('.mcp-bal').textContent).toBe('$1,240.50');
    expect(container.querySelector('.mcp-pos').textContent).toBe('2 positions'); // equity = balance: not repeated
    expect(container.querySelector('.mcp-status').textContent).toBe('Guard off — choose a plan');
  });

  it('tags a demo server, and shows equity when it differs', () => {
    const { container } = render(<MtConnectedProof preview={{ platform: 'mt5', server: 'Exness-MT5Trial7', login: '434578249', balance: 493.11, equity: 480, currency: 'USD', openPositions: 1 }} />);
    expect(screen.getByText('DEMO')).toBeTruthy();
    expect(container.querySelector('.mcp-pos').textContent).toBe('1 position · equity $480.00');
  });

  it('never shows a balance it did not read (null stays hidden, not $0)', () => {
    const { container } = render(<MtConnectedProof preview={{ server: 'X-MT5', login: '1', balance: null, equity: null, currency: null, openPositions: null }} />);
    expect(container.querySelector('.mcp-money')).toBeNull();
    expect(screen.queryByText(/\$0/)).toBeNull();
  });
});

describe('the plan step strip (owner chose it, 5 Dec 2026)', () => {
  it('one line: broker + platform, account, connected, balance', () => {
    const { container } = render(<MtConnectedProof variant="strip" preview={{ platform: 'mt5', server: 'Exness-MT5Trial7', login: '434578249', balance: 493.11, equity: 493.11, currency: 'USD', openPositions: 0 }} />);
    expect(container.querySelector('.mcp-strip-l1').textContent).toBe('Exness MT5connectedDEMO');
    expect(container.querySelector('.mcp-strip-login').textContent).toBe('#434578249');
    expect(container.querySelector('.mcp-strip-amt').textContent).toBe('$493.11');
    expect(container.querySelector('.mcp-status')).toBeNull();
  });
});
