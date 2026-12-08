import { useEffect, useState } from 'react';

/**
 * slug → loader for the article module ({ default, toc, faq, jsonLd? }).
 *
 * Each post is its own file that downloads only when someone opens that post
 * (29 Nov 2026). They used to be bundled into the main script, so every new
 * post made the homepage and dashboard heavier. A post listed in posts.js with
 * no loader here renders the 404, and blog.test.jsx fails first.
 */
export const ARTICLE_LOADERS = {
  'connect-xm-mt5-kill-switch': () => import('../../content/blog/articles/ConnectXmMt5KillSwitch'),
  'xm-daily-loss-limit': () => import('../../content/blog/articles/XmDailyLossLimit'),
  'xm-micro-account-rules': () => import('../../content/blog/articles/XmMicroAccountRules'),
  'best-mt5-kill-switch': () => import('../../content/blog/articles/BestMt5KillSwitch'),
  'connect-metatrader-tradeguardx': () => import('../../content/blog/articles/ConnectMetaTraderTradeGuardX'),
  'best-crypto-risk-management-tools-india': () => import('../../content/blog/articles/BestCryptoRiskManagementToolsIndia'),
  'daily-loss-limit-crypto-futures': () => import('../../content/blog/articles/DailyLossLimitCryptoFutures'),
};

const loaded = new Map(); // slug → module, once it has arrived
const pending = new Map(); // slug → promise

/** Start (or join) the download of one article. Resolves to the module, or null for an unknown slug. */
export function preloadArticle(slug) {
  const load = ARTICLE_LOADERS[slug];
  if (!load) return Promise.resolve(null);
  if (loaded.has(slug)) return Promise.resolve(loaded.get(slug));
  if (!pending.has(slug)) {
    pending.set(
      slug,
      load().then(
        (mod) => {
          loaded.set(slug, mod);
          return mod;
        },
        (err) => {
          pending.delete(slug); // let a retry try again
          throw err;
        },
      ),
    );
  }
  return pending.get(slug);
}

/**
 * The article module for `slug`: available on the first render when it was
 * preloaded (a direct visit, see main.jsx), otherwise after its file arrives.
 * `status` is 'ready' | 'loading' | 'missing' | 'error'.
 */
export function useArticle(slug) {
  const known = Boolean(ARTICLE_LOADERS[slug]);
  // The module cache is the source of truth; state only records which slug
  // failed, and re-renders this component when a download settles.
  const [failedSlug, setFailedSlug] = useState(null);
  const [, setArrived] = useState(0);
  const mod = loaded.get(slug) ?? null;

  useEffect(() => {
    if (!known || loaded.has(slug)) return undefined;
    let on = true;
    preloadArticle(slug).then(
      () => on && setArrived((n) => n + 1),
      () => on && setFailedSlug(slug),
    );
    return () => {
      on = false;
    };
  }, [slug, known]);

  if (!known) return { status: 'missing', mod: null };
  if (mod) return { status: 'ready', mod };
  return { status: failedSlug === slug ? 'error' : 'loading', mod: null };
}
