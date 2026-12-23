/**
 * Does this account connect by "Sign in with Delta"? (23 Dec 2026)
 *
 * Delta India signs in on Delta's own page; nothing is a "key" for those
 * traders, so every banner, badge and button that says "connect the key"
 * asks this first. No imports on purpose: guard.js and lifecycle.js use it.
 *
 * An API key that is in place on a Delta India account, working or not, keeps
 * the key wording: that is what that trader has, and a key the exchange
 * refused really is a rejected key.
 */
export function usesDeltaSignIn(propFirmSlug, connection = null) {
  if (propFirmSlug !== 'delta_india') return false;
  if (connection && ['active', 'failed', 'revoked'].includes(connection.status)) {
    return connection.signedInWithDelta === true;
  }
  return true;
}
