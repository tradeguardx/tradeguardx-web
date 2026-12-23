import { describe, expect, it } from 'vitest';
import { usesDeltaSignIn } from './deltaSignIn';
import { GUARD, describeGuard, gapsOf } from './guard';

describe('usesDeltaSignIn', () => {
  it('Delta India with nothing connected signs in; other venues never do', () => {
    expect(usesDeltaSignIn('delta_india', null)).toBe(true);
    expect(usesDeltaSignIn('delta_global', null)).toBe(false);
    expect(usesDeltaSignIn('bybit', null)).toBe(false);
  });
  it('an API key in place on Delta India keeps the key wording, working or not', () => {
    expect(usesDeltaSignIn('delta_india', { status: 'active', signedInWithDelta: false })).toBe(false);
    expect(usesDeltaSignIn('delta_india', { status: 'failed' })).toBe(false);
    expect(usesDeltaSignIn('delta_india', { status: 'failed', signedInWithDelta: true })).toBe(true);
  });
});

describe('the connect gap never says "key" to a Delta sign-in account', () => {
  const account = { id: 'a', name: 'Delta', propFirmSlug: 'delta_india', accountSize: 5000 };
  const keyGap = (connection, acct = account) => gapsOf({ account: acct, connection, rules: null, notifications: null }).find((g) => g.key === 'key');
  it('not connected: Connect Delta', () => {
    const g = keyGap(null);
    expect(g.cta).toBe('Connect Delta');
    expect(`${g.title} ${g.body} ${g.short}`).not.toMatch(/\bkey\b/i);
  });
  it('sign-in stopped working: Sign in again', () => {
    const g = keyGap({ status: 'failed', signedInWithDelta: true });
    expect(g.cta).toBe('Sign in again');
    expect(`${g.title} ${g.body} ${g.short}`).not.toMatch(/\bkey\b/i);
  });
  it('a rejected API key on Delta India, and every other venue, still says key', () => {
    expect(keyGap({ status: 'failed', signedInWithDelta: false }).title).toBe('Your API key was rejected');
    expect(keyGap(null, { ...account, propFirmSlug: 'bybit' }).cta).toBe('Connect the key');
  });
});

describe('status bars on a connected Delta sign-in account', () => {
  it('the lock bar and the armed line do not mention a key', () => {
    const locked = describeGuard(GUARD.LOCKED, { on: 2, total: 7, label: 'DelTest', lockReason: 'manual', signIn: true });
    expect(locked.bandBody).toMatch(/Rule edits and connection changes are blocked too/);
    expect(locked.bandBody).not.toMatch(/\bkey\b/i);
    const armed = describeGuard(GUARD.ARMED, { on: 2, total: 7, label: 'DelTest', signIn: true });
    expect(armed.sub).not.toMatch(/\bkey\b/i);
  });
  it('key accounts keep the key wording', () => {
    expect(describeGuard(GUARD.LOCKED, { on: 2, total: 7, lockReason: 'manual' }).bandBody).toMatch(/key changes are blocked too/);
  });
});
