import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import { initSentry } from './sentry.js';
import { applyDefaultUpgradesOnce } from './lib/prefs.js';
import { installDeployWatch, installStaleBundleReload } from './lib/staleBundle.js';
import { preloadCurrentPage, prefetchDashboardIfSignedIn } from './lazyPages.js';
import { installTranslateSafeDom } from './lib/translateSafeDom.js';
import { loadSupabase, supabaseNeededNow } from './lib/supabaseLazy.js';

initSentry();
// Before React touches the DOM: browser translation must not crash the app (translateSafeDom.js).
installTranslateSafeDom();
installStaleBundleReload();
installDeployWatch();

// Before render: both the prefs and the dashboard theme read localStorage in a
// useState initialiser, so anything that rewrites those values has to happen
// first or the old value is already in React state.
applyDefaultUpgradesOnce();

// Signed in, or on an auth page: fetch the auth client alongside the page's
// code instead of after the first render (lib/supabaseLazy.js).
if (supabaseNeededNow()) loadSupabase();

// Fetch the code for the page being opened first (a blog post, an exchange
// guide, the dashboard), so the prerendered HTML stays up until it can be
// replaced by the real page, never by a blank one. Capped: see lazyPages.js.
preloadCurrentPage(window.location.pathname).then(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  prefetchDashboardIfSignedIn();
});
