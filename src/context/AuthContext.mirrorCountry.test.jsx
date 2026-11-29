import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { mirroredCountry, setMirrorCountry } from '../lib/geo';
import { bandSync } from '../lib/priceBands';

/*
 * 29 Nov 2026: the owner (India) mirrored a Dominican customer on US$15 Pro
 * and saw rupees, because prices follow the viewer's country and
 * /subscriptions/me carries no timezone. A mirror now reads the customer's
 * zone from GET /profile/timezone and is not ready until it has.
 */

const MIRROR = { access_token: 'mirror.jwt', user: { id: 'u-do', email: 'c@example.com', user_metadata: {}, app_metadata: { tgx_mirror: true } } };
const tzCall = vi.fn();
vi.mock('../api/userApi', () => ({ initUserProfile: async () => ({}), getUserTimezone: (...a) => tzCall(...a) }));
vi.mock('../api/subscriptionApi', () => ({ getCurrentSubscription: async () => ({ plan: null }) }));
vi.mock('../lib/supabaseClient', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } },
}));
vi.mock('../lib/mirror', () => ({
  adoptMirrorFromUrl: () => true, isMirroring: () => true, mirrorInfo: () => ({ userId: 'u-do' }), mirrorSession: () => MIRROR,
}));
vi.mock('../sentry.js', () => ({ identifySentryUser: () => {}, clearSentryUser: () => {} }));
vi.mock('../lib/analytics', () => ({ setAnalyticsUser: () => {}, trackLogin: () => {}, trackSignup: () => {}, firstTouch: () => null }));

const { AuthProvider, useAuth } = await import('./AuthContext');

/** What a dashboard page sees the moment it is allowed to render. */
let firstReady = null;
function Probe() {
  const { authReady } = useAuth();
  if (authReady && !firstReady) firstReady = { country: mirroredCountry(), band: bandSync() };
  return <span data-testid="ready">{authReady ? 'yes' : 'no'}</span>;
}

describe('mirror prices for the customer, not the operator', () => {
  afterEach(() => { setMirrorCountry(null); firstReady = null; tzCall.mockReset(); });

  it('is ready only once the customer country is set: Dominican Republic, band B (US dollars)', async () => {
    tzCall.mockResolvedValue({ timezone: 'America/Santo_Domingo' });
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('ready').textContent).toBe('yes'));
    expect(tzCall).toHaveBeenCalledWith({ accessToken: 'mirror.jwt' });
    expect(firstReady).toEqual({ country: 'DO', band: 'b' });
  });

  it('still opens when the timezone read fails (prices then follow the operator, as before)', async () => {
    tzCall.mockRejectedValue(new Error('503'));
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('ready').textContent).toBe('yes'));
    expect(firstReady.country).toBeNull();
  });
});
