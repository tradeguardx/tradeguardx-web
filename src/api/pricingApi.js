import { useEffect, useState } from 'react';
import { apiGet } from './httpClient';
import { bandSync, detectBand, planForBand } from '../lib/priceBands';

/**
 * Plans priced for the visitor: rupees in India, a USD band elsewhere (see
 * lib/priceBands). Each plan carries `currency`. `band` can be passed to skip
 * detection (tests, or a caller that already knows).
 *
 * CACHED (30 Nov 2026). Five places asked for the same price list on their
 * own — the dashboard's guard, Plan & billing, the setup billing step, the
 * promo bar and /pricing — so opening Billing from the dashboard fetched it
 * twice in a row, and Billing sat on a skeleton waiting for it. Now:
 *
 *   - one request at a time: callers that ask together share it;
 *   - a list fetched in the last FRESH_MS is reused without a request;
 *   - the last list is kept in this browser, so a screen can draw at once
 *     (cachedPricingPlans / usePricingPlans) and then take the fresh one.
 *
 * Only the RAW list is stored. The visitor's band (and so the currency) is
 * applied every time it is read, so a stored list is never the wrong
 * currency — the mirror's customer country included. Nothing about a
 * person's own plan or payments is cached here: those must change the moment
 * a payment does.
 */

export const FRESH_MS = 60_000;
const STORE_KEY = 'tgx_pricing_plans_v1';

let raw = readStored(); // { plans, at } | null
let inflight = null;

function readStored() {
  try {
    const v = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null');
    return v && Array.isArray(v.plans) && Number.isFinite(v.at) ? v : null;
  } catch {
    return null;
  }
}

function store(plans) {
  raw = { plans, at: Date.now() };
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(raw));
  } catch {
    /* private mode / full storage: the in-memory copy still works */
  }
}

/** The raw list from the API: shared while in flight, reused while fresh. */
function fetchRaw({ maxAgeMs = FRESH_MS } = {}) {
  if (raw && Date.now() - raw.at < maxAgeMs) return Promise.resolve(raw.plans);
  inflight ??= apiGet('/pricing/plans')
    .then((payload) => {
      const plans = payload?.data?.plans;
      if (!Array.isArray(plans)) throw new Error('Pricing API returned invalid plan data');
      store(plans);
      return plans;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Abort support for one caller without cancelling the shared request. */
function withSignal(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (v) => { signal.removeEventListener('abort', onAbort); resolve(v); },
      (e) => { signal.removeEventListener('abort', onAbort); reject(e); },
    );
  });
}

export async function getPricingPlans(options = {}) {
  const { band: forced, signal, maxAgeMs } = options;
  const [plans, band] = await Promise.all([
    withSignal(fetchRaw({ maxAgeMs }), signal),
    forced ? Promise.resolve(forced) : detectBand(),
  ]);
  return plans.map((p) => planForBand(p, band));
}

/** The last list this browser saw, priced for the visitor now, or null. No request. */
export function cachedPricingPlans(band = bandSync()) {
  return raw ? raw.plans.map((p) => planForBand(p, band)) : null;
}

/**
 * Plans for a screen: the stored list at once (no skeleton), then the fresh
 * one from the API. `null` only on a first-ever visit, until it answers;
 * `[]` if that first answer fails.
 */
export function usePricingPlans() {
  const [plans, setPlans] = useState(() => cachedPricingPlans());
  useEffect(() => {
    let live = true;
    getPricingPlans()
      .then((p) => { if (live) setPlans(p); })
      .catch(() => { if (live) setPlans((prev) => prev ?? []); });
    return () => { live = false; };
  }, []);
  return plans;
}

/** Tests only: forget the cache. */
export function __resetPricingCache() {
  raw = null;
  inflight = null;
  try { localStorage.removeItem(STORE_KEY); } catch { /* none */ }
}
