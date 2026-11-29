import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import FeatureVideo from './FeatureVideo';

describe('FeatureVideo (big landing player)', () => {
  it('shows the thumbnail, length and play button; YouTube loads only on play', () => {
    const { container } = render(<FeatureVideo id="VTbgupptiak" seconds={148} title="How to connect MetaTrader 5" chip="MT5" caption="cap" steps="a · b" />);
    expect(container.querySelector('iframe')).toBeNull();
    expect(container.querySelector('img').getAttribute('src')).toContain('VTbgupptiak');
    expect(container.querySelector('.fv-len').textContent).toContain('2:28');
    fireEvent.click(screen.getByRole('button', { name: /Play: How to connect MetaTrader 5/ }));
    const iframe = container.querySelector('iframe');
    expect(iframe.getAttribute('src')).toMatch(/youtube-nocookie\.com\/embed\/VTbgupptiak\?autoplay=1/);
  });
});
