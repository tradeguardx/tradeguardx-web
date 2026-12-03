import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
const region = vi.hoisted(() => ({ now: 'global' }));
vi.mock('../../lib/venueRegions', async (orig) => ({ ...(await orig()), useVisitorRegion: () => region.now }));
import VenuePicker from './VenuePicker';
import { peekMtBrokerHint } from '../../lib/mtBrokers';

/* The Exness card says it is the web terminal, not MT5 (owner, 29 Nov 2026):
   Exness MT5 accounts belong on the MetaTrader card beside it. */
const venues = [
  { brokerId: 'exness', name: 'Exness', status: 'active' },
  { brokerId: 'mt', name: 'MetaTrader (MT4/MT5)', status: 'active' },
  { brokerId: 'delta', name: 'Delta Exchange', status: 'active' },
];

describe('VenuePicker', () => {
  it('two Exness cards: the web terminal, and Exness on MT5 & MT4 through MetaTrader (3 Dec 2026)', () => {
    const { container } = render(<MemoryRouter><VenuePicker venues={venues} loading={false} onPick={() => {}} /></MemoryRouter>);
    const text = container.textContent;
    expect(text).toContain('ExnessWeb');
    expect(container.querySelector('[data-mt-broker-card="Exness"]').textContent).toContain('ExnessMT5 & MT4');
    // "Another broker" is the search card's button, not a second card.
    expect(container.querySelector('[data-mt-other]')).not.toBeNull();
    expect(text).not.toMatch(/Watch setup video|Setup steps/);
  });
});

describe('VenuePicker: find your MetaTrader broker (2 Dec 2026)', () => {
  it('outside India: picking XM opens MetaTrader with "XM" ready for the server search', async () => {
    region.now = 'global';
    const onPick = vi.fn();
    render(<MemoryRouter><VenuePicker venues={venues} loading={false} onPick={onPick} /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText(/Another MT4 or MT5 broker/), { target: { value: 'xm' } });
    fireEvent.click(await screen.findByRole('button', { name: 'XM' }, { timeout: 5000 }));
    expect(onPick).toHaveBeenCalledWith('mt');
    expect(peekMtBrokerHint()).toBe('XM');
  });

  it('in India too (owner, 2 Dec 2026)', () => {
    region.now = 'in';
    const { container } = render(<MemoryRouter><VenuePicker venues={venues} loading={false} onPick={() => {}} /></MemoryRouter>);
    expect(container.querySelector('[data-mt-broker-finder]')).not.toBeNull();
    expect(container.textContent).toContain('Vantage');
  });
});

describe("VenuePicker: the country's MetaTrader brokers as cards (3 Dec 2026)", () => {
  it('a UAE visitor gets XM, Equiti, CFI… as cards; picking one opens MetaTrader with it typed in', () => {
    region.now = 'global';
    window.history.replaceState(null, '', '/?country=AE');
    const onPick = vi.fn();
    const { container } = render(<MemoryRouter><VenuePicker venues={venues} loading={false} onPick={onPick} /></MemoryRouter>);
    const cards = [...container.querySelectorAll('[data-mt-broker-card]')].map((c) => c.dataset.mtBrokerCard);
    // Exness on MetaTrader + the country's top four: two even rows with Exness (Web).
    expect(cards).toEqual(['Exness', 'XM', 'Equiti', 'CFI', 'Vantage']);
    fireEvent.click(container.querySelector('[data-mt-broker-card="Equiti"]'));
    expect(onPick).toHaveBeenCalledWith('mt');
    expect(peekMtBrokerHint()).toBe('Equiti');
    window.history.replaceState(null, '', '/');
  });
});
