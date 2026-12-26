import { describe, it, expect } from 'vitest';
import { deltaErrorKind, DELTA_ERRORS } from './delta';

const err = (code) => ({ status: 409, details: { error: { code } } });

describe('Delta callback errors', () => {
  /* One Delta account, one login (26 Dec 2026): "Try again" cannot work, so
     this error gets its own screen, not the generic one. */
  it('an account held by another login has its own screen', () => {
    expect(deltaErrorKind(err('EXCHANGE_ACCOUNT_IN_USE'))).toBe('inuse');
    expect(DELTA_ERRORS.inuse.title).toMatch(/another TradeGuardX login/);
    expect(DELTA_ERRORS.inuse.body).toMatch(/disconnect Delta there/);
  });

  it('keeps the existing kinds', () => {
    expect(deltaErrorKind(err('DELTA_STATE_INVALID'))).toBe('state');
    expect(deltaErrorKind(err('DELTA_UNAVAILABLE'))).toBe('unavailable');
    expect(deltaErrorKind(err('SOMETHING_ELSE'))).toBe('other');
  });
});
