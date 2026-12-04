import { Suspense, useLayoutEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Navbar from './Navbar';
import Footer from './Footer';
import ReadingProgress from '../common/ReadingProgress';
import ActivePromo, { clearPromoSpace } from '../promo/ActivePromo';

export default function Layout() {
  const location = useLocation();
  const isDashboard = location.pathname.startsWith('/dashboard');
  // The offer strip (an admin-run offer such as Diwali, or the founding strip)
  // shows on the homepage and the pricing page only. It renders nothing until
  // the offer API and the visitor's band have both answered.
  const showPromo = location.pathname === '/' || location.pathname === '/pricing';
  // index.html may have reserved the strip's space before the first paint;
  // anywhere the strip is not mounted, give it back.
  useLayoutEffect(() => {
    if (!showPromo) clearPromoSpace();
  }, [showPromo]);

  return (
    // bg-surface-950 lives on <body> already (index.css). Repeating it here
    // creates an opaque wrapper that paints over the fixed `.landing-bg`
    // scatter layer, hiding the Sentry-style background. Use a transparent
    // wrapper so the fixed layer shows through; body color is the fallback.
    <div className="min-h-screen flex flex-col">
      {showPromo && <ActivePromo />}
      {!isDashboard && <ReadingProgress />}
      {!isDashboard && <Navbar />}
      <main className={isDashboard ? 'flex-1' : 'flex-1'}>
        {/* A page whose code is still downloading holds the space, so the
            footer does not jump up under the navbar for a moment. */}
        <Suspense fallback={<div className="min-h-screen" aria-busy="true" />}>
          <Outlet />
        </Suspense>
      </main>
      {!isDashboard && (
        <div className="px-6 pb-2 pt-12">
          <div className="wave-divider mx-auto max-w-7xl" aria-hidden />
        </div>
      )}
      {!isDashboard && <Footer />}
    </div>
  );
}
