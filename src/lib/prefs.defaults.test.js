import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, applyDefaultUpgradesOnce, readPrefs } from './prefs';

/**
 * The house look is light + Mint + Depth, for everyone (owner, 3 Dec 2026).
 *
 * Stored values always win, and most browsers carry values the app wrote on
 * its own (an earlier one-shot moved them to dark + Print). So the defaults
 * alone reach almost nobody: applyDefaultUpgradesOnce moves every browser once,
 * then whatever the person picks sticks. These tests cover both ways a
 * one-shot goes wrong: running again later (undoing a real choice on every
 * load), and not running at all.
 */

const PREFS_KEY = 'tgx_prefs_v1';
const THEME_KEY = 'tradeguardx-dash-theme';
const MARKER = 'tgx_defaults_upgraded_v2';

beforeEach(() => localStorage.clear());

describe('the shipped defaults', () => {
  it('are Depth chrome and Mint accent', () => {
    expect(DEFAULT_PREFS.chrome).toBe('depth');
    expect(DEFAULT_PREFS.accent).toBe('mint');
  });

  it('apply to a browser that has never stored anything', () => {
    expect(readPrefs().chrome).toBe('depth');
    expect(readPrefs().accent).toBe('mint');
  });
});

describe('moving every browser to the house look, once', () => {
  it('moves stored print/signal to depth/mint, and dark to light', () => {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...DEFAULT_PREFS, chrome: 'print', accent: 'signal' }));
    localStorage.setItem(THEME_KEY, 'dark');
    applyDefaultUpgradesOnce();
    expect(readPrefs().chrome).toBe('depth');
    expect(readPrefs().accent).toBe('mint');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
  });

  it('leaves every other preference alone', () => {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...DEFAULT_PREFS, chrome: 'print', currency: 'INR', density: 'compact', landing: 'live' }));
    applyDefaultUpgradesOnce();
    const after = readPrefs();
    expect(after.currency).toBe('INR');
    expect(after.density).toBe('compact');
    expect(after.landing).toBe('live');
  });
});

describe('it runs exactly once', () => {
  it('does not undo a later switch back to dark', () => {
    applyDefaultUpgradesOnce();
    localStorage.setItem(THEME_KEY, 'dark');
    applyDefaultUpgradesOnce();
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
  });

  it('does not undo a later switch to print', () => {
    applyDefaultUpgradesOnce();
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...DEFAULT_PREFS, chrome: 'print' }));
    applyDefaultUpgradesOnce();
    expect(readPrefs().chrome).toBe('print');
  });

  it('leaves the marker behind so a later load skips the work', () => {
    applyDefaultUpgradesOnce();
    expect(localStorage.getItem(MARKER)).toBe('1');
  });

  it('runs for a browser that already ran the old (v1) switch', () => {
    localStorage.setItem('tgx_defaults_upgraded_v1', '1');
    localStorage.setItem(THEME_KEY, 'dark');
    applyDefaultUpgradesOnce();
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
  });

  it('survives prefs that are not valid JSON', () => {
    // Runs before React mounts: a throw here would be a blank page.
    localStorage.setItem(PREFS_KEY, '{not json');
    localStorage.setItem(THEME_KEY, 'dark');
    expect(() => applyDefaultUpgradesOnce()).not.toThrow();
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
  });
});
