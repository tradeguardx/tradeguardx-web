import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import MtConnectedProof from './MtConnectedProof';

describe('MetaTrader connected proof (connect first, 4 Dec 2026)', () => {
  it('shows server, account, balance and open positions, and says the guard is not on yet', () => {
    render(<MtConnectedProof preview={{ server: 'Exness-MT5Real8', login: '12345678', balance: 1240.5, equity: 1240.5, currency: 'USD', openPositions: 2 }} />);
    expect(screen.getByText('Exness-MT5Real8')).toBeTruthy();
    expect(screen.getByText('12345678')).toBeTruthy();
    expect(screen.getByText('$1,240.50')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.queryByText('Equity')).toBeNull(); // same as balance: not repeated
    expect(screen.getByText(/Your guard is not on yet/)).toBeTruthy();
  });

  it('never shows a balance it did not read (null stays hidden, not $0)', () => {
    render(<MtConnectedProof preview={{ server: 'X-MT5', login: '1', balance: null, equity: null, currency: null, openPositions: null }} />);
    expect(screen.queryByText('Balance')).toBeNull();
    expect(screen.queryByText(/\$0/)).toBeNull();
  });
});
