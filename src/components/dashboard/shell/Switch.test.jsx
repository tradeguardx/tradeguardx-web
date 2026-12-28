import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Switch from './Switch';
import { openLater } from '../../../lib/openLater';

describe('the shared switch', () => {
  it('reports the new state when pressed', () => {
    const onChange = vi.fn();
    render(<Switch on={false} label="Email alerts" onChange={onChange} />);
    const sw = screen.getByRole('switch', { name: 'Email alerts' });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
  });
  it('does not change while disabled, locked or busy, and says a blocked press', () => {
    const onChange = vi.fn();
    const onBlocked = vi.fn();
    const { rerender } = render(<Switch on disabled label="a" onChange={onChange} onBlocked={onBlocked} />);
    fireEvent.click(screen.getByRole('switch'));
    expect(onBlocked).toHaveBeenCalledTimes(1);
    rerender(<Switch locked label="a" onChange={onChange} />);
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('switch'));
    rerender(<Switch on busy label="a" onChange={onChange} />);
    fireEvent.click(screen.getByRole('switch'));
    expect(onChange).not.toHaveBeenCalled();
  });
  it('inside a row: works from the keyboard and keeps the press from the row', () => {
    const onRow = vi.fn();
    const onChange = vi.fn();
    render(<div onClick={onRow}><Switch nested on label="Turn off Daily loss" onChange={onChange} /></div>);
    const sw = screen.getByRole('switch');
    fireEvent.click(sw);
    fireEvent.keyDown(sw, { key: 'Enter' });
    fireEvent.keyDown(sw, { key: ' ' });
    expect(onChange).toHaveBeenCalledTimes(3);
    expect(onChange).toHaveBeenLastCalledWith(false);
    expect(onRow).not.toHaveBeenCalled();
  });
});

describe('opening a link that is fetched first', () => {
  it('opens the tab during the press and points it at the link', async () => {
    const tab = { location: { replace: vi.fn() }, close: vi.fn(), opener: {} };
    const open = vi.spyOn(window, 'open').mockReturnValue(tab);
    expect(await openLater(async () => 'https://t.me/x')).toBe('https://t.me/x');
    expect(open).toHaveBeenCalledWith('', '_blank');
    expect(tab.location.replace).toHaveBeenCalledWith('https://t.me/x');
    expect(tab.opener).toBeNull();
    open.mockRestore();
  });
  it('closes the empty tab when there is no link or the call fails', async () => {
    const tab = { location: { replace: vi.fn() }, close: vi.fn() };
    const open = vi.spyOn(window, 'open').mockReturnValue(tab);
    expect(await openLater(async () => null)).toBeNull();
    await expect(openLater(async () => { throw new Error('no'); })).rejects.toThrow('no');
    expect(tab.close).toHaveBeenCalledTimes(2);
    open.mockRestore();
  });
});
