import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';


const { MtPlansList } = await import('./MtBilling');


const meta = (mtSeat) => ({ id: 'acc-mt', name: 'Meta 5', propFirmSlug: 'mt', mtSeat });

describe('MtPlansList', () => {
  it('lists only MetaTrader accounts that have a plan', () => {
    const { container } = render(
      <MtPlansList
        accounts={[
          { id: 'c', name: 'Davis', propFirmSlug: 'exness' },
          meta({ state: 'pass', periodEnd: null, interval: 'pass' }),
          { id: 'n', name: 'New MT', propFirmSlug: 'mt', mtSeat: { state: 'none', periodEnd: null } },
        ]}
        onOpen={() => {}}
      />,
    );
    expect(container.textContent).toContain('Meta 5');
    expect(container.textContent).not.toContain('Davis');
    expect(container.textContent).not.toContain('New MT');
  });

  it('renders nothing when there are no MetaTrader plans', () => {
    const { container } = render(<MtPlansList accounts={[{ id: 'c', name: 'Davis', propFirmSlug: 'exness' }]} />);
    expect(container.innerHTML).toBe('');
  });
});
