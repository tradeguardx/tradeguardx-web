/**
 * User-service API base (trading-accounts, rules, profile). Deployed URLs include `/user` (API Gateway base path).
 * Local serverless-offline serves routes at the root of httpPort (e.g. GET /trading-accounts), so base has NO `/user`.
 * Trade service: TRADE_ENV_BASE_URLS (e.g. port 3009) + path `/trades`.
 *
 * Resolution order for every backend (user, subscription, payments, trades):
 * 1. Service-specific override: VITE_*_API_BASE_URL if set and non-empty
 * 2. Else: table below for `VITE_APP_ENV` = local | dev | prod
 * 3. If `VITE_APP_ENV` is unset/invalid: **prod** (same default for `npm run dev` and production builds)
 */
const ENV_BASE_URLS = {
  local: 'http://localhost:3000',
  dev: 'https://dev.api.tradeguardx.com/user',
  prod: 'https://api.tradeguardx.com/user',
};

/** Subscription service (serverless basePath `subscription` in deployed API). */
const SUBSCRIPTION_ENV_BASE_URLS = {
  local: 'http://localhost:3001',
  dev: 'https://dev.api.tradeguardx.com/subscription',
  prod: 'https://api.tradeguardx.com/subscription',
};

/** Payments service (Dodo checkout; serverless basePath `payments`). */
const PAYMENTS_ENV_BASE_URLS = {
  local: 'http://localhost:3002',
  dev: 'https://dev.api.tradeguardx.com/payments',
  prod: 'https://api.tradeguardx.com/payments',
};

/** Trade service (serverless basePath `trades` in deployed API). */
const TRADE_ENV_BASE_URLS = {
  local: 'http://localhost:3009',
  dev: 'https://dev.api.tradeguardx.com/trades',
  prod: 'https://api.tradeguardx.com/trades',
};

/**
 * Sync service (serverless basePath `sync`). Imports exchange history — fills
 * in, FIFO-reconstructed positions out — so the product has something to say
 * about a trader's own past rather than only about the account balance.
 */
const SYNC_ENV_BASE_URLS = {
  local: 'http://localhost:3011',
  dev: 'https://dev.api.tradeguardx.com/sync',
  prod: 'https://api.tradeguardx.com/sync',
};

/** Referral service (serverless basePath `referral`). Reviews today, referrals next. */
const REFERRAL_ENV_BASE_URLS = {
  local: 'http://localhost:3014',
  dev: 'https://dev.api.tradeguardx.com/referral',
  prod: 'https://api.tradeguardx.com/referral',
};

/**
 * WhatsApp service (serverless basePath `whatsapp`). The user's own WhatsApp
 * opt-ins: connect by sending us one message, alert/offer switches, test send.
 */
const WHATSAPP_ENV_BASE_URLS = {
  local: 'http://localhost:3016',
  dev: 'https://dev.api.tradeguardx.com/whatsapp',
  prod: 'https://api.tradeguardx.com/whatsapp',
};

/** Analytics service (serverless basePath `analytics`). Public ingest endpoint. */
const ANALYTICS_ENV_BASE_URLS = {
  local: 'http://localhost:3010',
  dev: 'https://dev.api.tradeguardx.com/analytics',
  prod: 'https://api.tradeguardx.com/analytics',
};

/**
 * Fixed egress IP for all outbound calls to Delta (risk-engine ECS task +
 * user-service pair-flow Lambda both NAT through this IP). Users put this in
 * their Delta API key's "Allowed IPs" field. Sourced from the
 * risk-engine Terraform stack's `egress_ip` output (infra/terraform). Update
 * here whenever the NAT EIP changes (rare — only on full VPC teardown).
 * `local` is null because the dev server doesn't NAT.
 */
const DELTA_EGRESS_IPS = {
  local: null,
  // dev and prod share ONE risk-engine VPC (the kill switch runs there and
  // covers both stages via the shared DB), so both egress from the same NAT —
  // and users whitelist a single IP regardless of stage. Prod was `null` here,
  // which showed prod users no IP to whitelist at all.
  dev: '13.205.214.83',
  prod: '13.205.214.83',
};

function normalizeBaseUrl(url) {
  return url.replace(/\/+$/, '');
}

/*
 * STATIC LOOKUP, BECAUSE A DYNAMIC ONE SHIPS THE WHOLE ENVIRONMENT.
 *
 * This read `import.meta.env[key]`. Vite cannot statically analyse a computed
 * key, so it stops replacing individual variables and inlines the ENTIRE
 * `import.meta.env` object into the client bundle — every VITE_* the build
 * environment defines, not the five this file actually reads.
 *
 * On Vercel, with "Automatically expose System Environment Variables" on,
 * that shipped to every visitor: the full git commit message, the committer's
 * name and GitHub login, the branch, and the repo, project and deployment
 * ids. None of that is secret, and none of it belongs in a public bundle
 * either — commit messages describe bugs in detail, which is reconnaissance
 * handed out for free.
 *
 * Naming the keys lets Vite substitute each one and drop everything else.
 */
const OVERRIDES = {
  VITE_API_BASE_URL: import.meta.env.VITE_API_BASE_URL,
  VITE_SUBSCRIPTION_API_BASE_URL: import.meta.env.VITE_SUBSCRIPTION_API_BASE_URL,
  VITE_PAYMENTS_API_BASE_URL: import.meta.env.VITE_PAYMENTS_API_BASE_URL,
  VITE_TRADE_API_BASE_URL: import.meta.env.VITE_TRADE_API_BASE_URL,
  VITE_ANALYTICS_API_BASE_URL: import.meta.env.VITE_ANALYTICS_API_BASE_URL,
  VITE_REFERRAL_API_BASE_URL: import.meta.env.VITE_REFERRAL_API_BASE_URL,
};

function readOverride(key) {
  const raw = OVERRIDES[key];
  if (raw == null) return '';
  const s = String(raw).trim();
  return s.length > 0 ? s : '';
}

/**
 * Hosted API target: `local` (serverless-offline), `dev` (dev.api), `prod` (api).
 * Toggle with `VITE_APP_ENV` in `.env` / `.env.local`.
 * If unset, defaults to **prod** (including Vite dev server). Set `VITE_APP_ENV=dev` to use dev.api.
 */
export function resolveApiEnv() {
  const raw = (import.meta.env.VITE_APP_ENV || '').trim().toLowerCase();
  if (raw === 'local' || raw === 'dev' || raw === 'prod') {
    return raw;
  }
  return 'prod';
}

/**
 * Shared rule: optional Vite override wins, else URL for current `resolveApiEnv()`.
 * @param {string} overrideKey - e.g. `'VITE_PAYMENTS_API_BASE_URL'`
 * @param {Record<'local'|'dev'|'prod', string>} urlsByEnv
 */
function resolveServiceBaseUrl(overrideKey, urlsByEnv) {
  const overridden = readOverride(overrideKey);
  if (overridden) {
    return normalizeBaseUrl(overridden);
  }
  const env = resolveApiEnv();
  return urlsByEnv[env] ?? urlsByEnv.prod;
}

export function resolveApiBaseUrl() {
  return resolveServiceBaseUrl('VITE_API_BASE_URL', ENV_BASE_URLS);
}

export const API_BASE_URL = resolveApiBaseUrl();

export function resolveSubscriptionApiBaseUrl() {
  return resolveServiceBaseUrl('VITE_SUBSCRIPTION_API_BASE_URL', SUBSCRIPTION_ENV_BASE_URLS);
}

export const SUBSCRIPTION_API_BASE_URL = resolveSubscriptionApiBaseUrl();

export function resolvePaymentsApiBaseUrl() {
  return resolveServiceBaseUrl('VITE_PAYMENTS_API_BASE_URL', PAYMENTS_ENV_BASE_URLS);
}

export const PAYMENTS_API_BASE_URL = resolvePaymentsApiBaseUrl();

export function resolveTradeApiBaseUrl() {
  return resolveServiceBaseUrl('VITE_TRADE_API_BASE_URL', TRADE_ENV_BASE_URLS);
}

export const TRADE_API_BASE_URL = resolveTradeApiBaseUrl();

export function resolveAnalyticsApiBaseUrl() {
  return resolveServiceBaseUrl('VITE_ANALYTICS_API_BASE_URL', ANALYTICS_ENV_BASE_URLS);
}

export const ANALYTICS_API_BASE_URL = resolveAnalyticsApiBaseUrl();

export function resolveSyncApiBaseUrl() {
  return resolveServiceBaseUrl('VITE_SYNC_API_BASE_URL', SYNC_ENV_BASE_URLS);
}

export const SYNC_API_BASE_URL = resolveSyncApiBaseUrl();

export function resolveWhatsappApiBaseUrl() {
  return resolveServiceBaseUrl('VITE_WHATSAPP_API_BASE_URL', WHATSAPP_ENV_BASE_URLS);
}

export const WHATSAPP_API_BASE_URL = resolveWhatsappApiBaseUrl();

export function resolveReferralApiBaseUrl() {
  return resolveServiceBaseUrl('VITE_REFERRAL_API_BASE_URL', REFERRAL_ENV_BASE_URLS);
}

export const REFERRAL_API_BASE_URL = resolveReferralApiBaseUrl();

/**
 * The single public IP users should whitelist on their Delta API key. Returns
 * `null` for `local` (no NAT) or when the stage's IP has not been provisioned
 * yet (e.g., prod before its VPC stack is deployed). Optional Vite override:
 * `VITE_DELTA_EGRESS_IP`.
 */
export function resolveDeltaEgressIp() {
  const override = readOverride('VITE_DELTA_EGRESS_IP');
  if (override) return override;
  const env = resolveApiEnv();
  return DELTA_EGRESS_IPS[env] ?? null;
}

export const DELTA_EGRESS_IP = resolveDeltaEgressIp();

/**
 * Delta's API-key management page, by region. THE single source of truth for
 * this URL — verified 2026-07-29 against Delta's own docs
 * (docs.delta.exchange), because three different places in this codebase had
 * three different (two of them wrong) URLs: `www.india.delta.exchange`
 * (dead domain, never resolves) and `/app/api-keys` / `/algo/delta-exchange-apis`
 * (not the documented path — Delta's SPA 200s on any path, so a broken link
 * doesn't even fail loudly). Confirmed live:
 *   India  → https://www.delta.exchange/app/account/manageapikeys
 *   Global → https://global.delta.exchange/app/account/manageapikeys
 * Delta does NOT support prefill query params on this page (also confirmed
 * against their docs) — nothing we pass in the URL will populate their form.
 */
export function deltaApiKeysUrl(exchangeSlug) {
  return exchangeSlug === 'delta_global'
    ? 'https://global.delta.exchange/app/account/manageapikeys'
    : 'https://www.delta.exchange/app/account/manageapikeys';
}
