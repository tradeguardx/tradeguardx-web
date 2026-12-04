import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import prerender from '@prerenderer/rollup-plugin';
import { PRERENDER_ROUTES } from './src/lib/publicRoutes.js';

// The route list lives in src/lib/publicRoutes.js, which the sitemap generator
// reads too. It used to be duplicated here, and a page added to App.jsx and to
// the sitemap but forgotten in this array is prerendered as nothing — an empty
// shell to a crawler, which is the one failure mode that makes an SEO page
// pointless. One list, two consumers.
//
// Auth-gated routes (/dashboard, /influencer) are deliberately absent: Puppeteer
// would land on the login redirect and snapshot that, which is worse than
// letting the SPA render normally on first visit.

// Vercel's build environment (Amazon Linux 2023) doesn't ship the system
// libs Puppeteer's bundled Chromium needs (libnspr4, libnss3, libdrm, etc.).
// On Vercel we swap in @sparticuz/chromium, which bundles a serverless-
// friendly Chromium binary that doesn't need those system deps. Locally we
// keep the default (Puppeteer downloads its own Chromium via npm install).
async function getLaunchOptions() {
  if (!process.env.VERCEL) return undefined;
  const { default: chromium } = await import('@sparticuz/chromium');
  return {
    executablePath: await chromium.executablePath(),
    args: chromium.args,
    headless: true,
  };
}

export default defineConfig(async () => {
  const launchOptions = await getLaunchOptions();

  return {
    build: {
      // dist/.vite/manifest.json: scripts/add-page-preloads.mjs maps each
      // prerendered page to its own code file (4 Dec 2026).
      manifest: true,
      rollupOptions: {
        // app.html: the noindex shell vercel.json serves for login, the
        // dashboard and every other route that is not prerendered.
        input: {
          main: path.resolve(import.meta.dirname, 'index.html'),
          app: path.resolve(import.meta.dirname, 'app.html'),
        },
      },
    },
    plugins: [
      react(),
      prerender({
        routes: PRERENDER_ROUTES,
        renderer: '@prerenderer/renderer-puppeteer',
        rendererOptions: {
          renderAfterTime: 2500,
          maxConcurrentRoutes: 4,
          // The 30s default failed the build intermittently (1 Nov 2026): four
          // pages at once, each calling the live API. A slow page should cost
          // build time, not the deploy.
          timeout: 60_000,
          headless: true,
          ...(launchOptions ? { launchOptions } : {}),
        },
        postProcess(rendered) {
          // Strip noisy script attribute mismatches that would cause
          // hydration warnings if we ever switch to hydrateRoot. Currently
          // we use createRoot so this is defensive.
          rendered.html = rendered.html.replace(
            /<script (?:type="module" )?crossorigin="" /g,
            '<script type="module" crossorigin '
          );
          return rendered;
        },
      }),
    ],
  };
});
