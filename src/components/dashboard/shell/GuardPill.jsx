import { useGuard } from '../../../context/GuardContext';
import { sx } from './sx';
import { pillOf } from './lifecycleShell';
import { StatusPill } from '../overview/OverviewParts';
import { statusIcon } from '../overview/status';

/**
 * Guard pill in the header: colour, icon and one word (Dec 2026), the same
 * pill every page uses. Hidden on a phone (data-tgx-mdhide) — there the
 * account chip carries the colour.
 */
export default function GuardPill() {
  const { selected, life, ready } = useGuard();
  if (!selected.account) {
    // s0: nothing to describe yet but the setup itself.
    if (life?.id !== 's0') return null;
    return (
      <span data-tgx-mdhide="1" style={sx('display:inline-flex;flex:none')}>
        <StatusPill tone="neutral" icon="key" word="Set up · 0 of 4" />
      </span>
    );
  }
  // Until the guard state is known the pill shows a neutral placeholder: a
  // coloured verdict here was the first thing people saw on login, and it was
  // wrong for the half-second before the fetch landed.
  if (!ready || selected.describe.loading) {
    return (
      <div data-tgx-mdhide="1" aria-hidden style={sx('display:flex;align-items:center;gap:9px;padding:7px 13px 7px 11px;border-radius:999px;white-space:nowrap;flex:none;border:1px solid var(--line);background:var(--surface-2)')}>
        <span style={sx('flex:none;width:7px;height:7px;border-radius:50%;background:var(--surface-3);animation:tgxPulse 1.4s ease-in-out infinite')} />
        <span style={sx('width:52px;height:8px;border-radius:999px;background:var(--surface-3);animation:tgxPulse 1.4s ease-in-out infinite')} />
      </div>
    );
  }
  const shown = pillOf(life, selected.describe, selected.guard);
  return (
    <span data-tgx-mdhide="1" style={sx('display:inline-flex;flex:none')}>
      <StatusPill tone={shown.tone} icon={statusIcon(shown.tone, { locked: selected.guard === 'locked' })} word={shown.pill} title={shown.title} />
    </span>
  );
}
