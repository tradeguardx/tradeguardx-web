import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const searchMtServers = vi.fn();
vi.mock('../../api/exchangeCredentialsApi', () => ({ searchMtServers: (...a) => searchMtServers(...a) }));
vi.mock('../../lib/analytics', () => ({ trackCtaClick: () => {} }));
vi.mock('../../lib/venueRegions', () => ({ useVisitorCountry: () => 'IN', useVisitorRegion: () => 'in' }));
vi.mock('../../lib/mtBrokers', async (orig) => ({ ...(await orig()), loadMtCatalogue: () => Promise.resolve({ brokers: [] }) }));

import MtBrokerServerPicker from './MtBrokerServerPicker';

function Harness() {
  const [server, setServer] = useState('');
  const [platform, setPlatform] = useState('mt5');
  return <MtBrokerServerPicker accessToken="t" accountId="a1" brokerHint="XM" platform={platform} setPlatform={setPlatform} server={server} setServer={setServer} />;
}

const page = (n) => Array.from({ length: n }, (_, i) => ({ server: `XMGlobal-MT5 ${i + 2}` }));

describe('server picker finds servers past MetaApi\'s 10-per-broker cap (owner, 5 Dec 2026)', () => {
  beforeEach(() => {
    searchMtServers.mockReset();
    searchMtServers.mockImplementation(async ({ q }) => (q === 'XMGlobal-MT5 20' ? [{ server: 'XMGlobal-MT5 20' }] : page(10)));
  });

  it('searches what the user typed and shows it as a chip', async () => {
    render(<Harness />);
    await waitFor(() => expect(document.querySelector('[data-mt-server-chip="XMGlobal-MT5 2"]')).toBeTruthy());
    expect(document.querySelector('[data-mt-server-chip="XMGlobal-MT5 20"]')).toBeNull();
    fireEvent.change(document.getElementById('mt-server'), { target: { value: 'XMGlobal-MT5 20' } });
    await waitFor(() => expect(document.querySelector('[data-mt-server-chip="XMGlobal-MT5 20"]')).toBeTruthy(), { timeout: 2000 });
    expect(searchMtServers).toHaveBeenCalledWith(expect.objectContaining({ q: 'XMGlobal-MT5 20', platform: 'mt5' }));
    expect(document.querySelector('[data-mt-server-chip="XMGlobal-MT5 20"]').getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByText(/None of .* servers match/)).toBeNull();
  });
});
