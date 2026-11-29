import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import VenuePicker from './VenuePicker';

/* The Exness card says it is the web terminal, not MT5 (owner, 29 Nov 2026):
   Exness MT5 accounts belong on the MetaTrader card beside it. */
const venues = [
  { brokerId: 'exness', name: 'Exness', status: 'active' },
  { brokerId: 'mt', name: 'MetaTrader (MT4/MT5)', status: 'active' },
  { brokerId: 'delta', name: 'Delta Exchange', status: 'active' },
];

describe('VenuePicker', () => {
  it('shows "(Web Terminal, not MT5)" on the Exness card only', () => {
    const { container } = render(<MemoryRouter><VenuePicker venues={venues} loading={false} onPick={() => {}} /></MemoryRouter>);
    const text = container.textContent;
    expect(text).toContain('Exness(Web Terminal, not MT5)');
    expect(text.match(/Web Terminal/g)).toHaveLength(1);
    expect(text).toContain('MetaTrader (MT4/MT5)');
  });
});
