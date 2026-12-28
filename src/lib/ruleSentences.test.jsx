import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import RuleSentenceForm from '../components/dashboard/RuleSentenceForm';
import { ProfitTargetForm } from '../components/dashboard/TrailForm';
import { ladderRows } from './profitLock';
import { ruleSentences } from './ruleSentences';

const FIELDS = [
  { key: 'consecutiveLosses', type: 'number', label: 'Soft cooldown after losses' },
  { key: 'cooldownHours', type: 'number', label: 'Soft cooldown duration', suffix: 'hr' },
  { key: 'hardLossCount', type: 'number', label: 'Hard lock after losses' },
  { key: 'hardCooldownHours', type: 'number', label: 'Hard lock duration', suffix: 'hr' },
];
const text = (c) => c.textContent.replace(/\s+/g, ' ').trim();

describe('rules as sentences', () => {
  it('reads a rule as what will happen, with its own numbers', () => {
    const v = { consecutiveLosses: 3, cooldownHours: 3, hardLossCount: 5, hardCooldownHours: 12 };
    const { container } = render(<RuleSentenceForm spec={ruleSentences('close-after-losses', v)} fields={FIELDS} values={v} setValues={() => {}} editing={false} />);
    expect(text(container)).toContain('After 3 losing trades in a row, trading pauses for 3 hours.');
    expect(text(container)).toContain('After 5 in a row, the account locks for 12 hours.');
  });
  it('leaves out a line whose setting the account does not have', () => {
    const v = { consecutiveLosses: 3, cooldownHours: 3 };
    const { container } = render(<RuleSentenceForm spec={ruleSentences('close-after-losses', v)} fields={FIELDS.slice(0, 2)} values={v} setValues={() => {}} editing={false} />);
    expect(text(container)).not.toContain('account locks');
  });
  it('edits in the same sentence', () => {
    const v = { consecutiveLosses: 3, cooldownHours: 3, hardLossCount: 5, hardCooldownHours: 12 };
    render(<RuleSentenceForm spec={ruleSentences('close-after-losses', v)} fields={FIELDS} values={v} setValues={() => {}} editing />);
    expect(screen.getByLabelText('Soft cooldown duration')).toHaveValue(3);
  });
  it('has no sentences for a rule it does not know: that one keeps the boxes', () => {
    expect(ruleSentences('stacking', {})).toBeNull();
  });
});

describe('profit target form', () => {
  const OPTIONS = [{ value: 'after_close', label: 'a' }, { value: 'close_at_target', label: 'b' }, { value: 'trail', label: 'c' }];
  const TRAIL = { mode: 'amount', dailyTargetAmount: 750, targetAction: 'trail', profitLockInitial: 300, profitLockStep: 100, profitLockRaise: 60 };
  it('ladder rows follow the engine arithmetic', () => {
    expect(ladderRows({ trigger: 750, initial: 300, step: 100, raise: 60 })).toEqual([[750, 300], [850, 360], [950, 420], [1050, 480]]);
    expect(ladderRows({ trigger: 2000, initial: 1000, step: 1000, raise: 500 }, 3500)).toEqual([[2000, 1000], [3000, 1500]]);
  });
  it('shows three named choices and nothing under them', () => {
    render(<ProfitTargetForm values={{ ...TRAIL, targetAction: 'close_at_target' }} setValues={() => {}} editing options={OPTIONS} />);
    const radios = screen.getAllByRole('radio');
    expect(radios.map((r) => r.textContent)).toEqual(['Lock after I close my trades', 'Close my trades and lock', 'Trail my profit']);
    expect(document.querySelector('[data-trail-ladder]')).toBeNull();
  });
  it('trail shows the amounts to type and the ladder', () => {
    render(<ProfitTargetForm values={TRAIL} setValues={() => {}} editing sym="₹" options={OPTIONS} />);
    expect(screen.getByLabelText('Lock profit')).toHaveValue(300);
    expect(screen.getByText('₹1,050')).toBeInTheDocument();
    expect(screen.getByText('₹480')).toBeInTheDocument();
  });
});
