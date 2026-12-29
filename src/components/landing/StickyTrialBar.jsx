import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { trackCtaClick } from '../../lib/analytics';

/**
 * Phone homepage only, under 768px (owner, 26 Dec 2026): a bar fixed to the
 * bottom with "Start free trial", so the next step is always one tap away on
 * a long page.
 *
 *   shown   once the hero's own button has scrolled away above the screen
 *   hidden  while the pricing section or the closing ask is on screen: each
 *           has its own trial button, and two at once reads as nagging
 *
 * While mounted it marks <body> so the footer leaves room at the end of the
 * page (index.css); the bar would otherwise sit over the last footer rows.
 * A signed-in visitor gets their dashboard, as the hero and pricing buttons do.
 */
export default function StickyTrialBar() {
  const { user } = useAuth();
  const [pastHero, setPastHero] = useState(false);
  const [ownCta, setOwnCta] = useState(0); // how many sections with their own button are on screen
  const show = pastHero && ownCta === 0;

  useEffect(() => {
    document.body.classList.add('has-trial-bar');
    return () => document.body.classList.remove('has-trial-bar');
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const hero = document.querySelector('.tgx-home .hero-ctas');
    const own = [document.getElementById('get-started'), document.querySelector('[data-final-cta]')].filter(Boolean);
    const seen = new Set();
    // Only once the hero button has gone ABOVE the screen, not before it first appears.
    const heroIo = new IntersectionObserver(([e]) => setPastHero(!e.isIntersecting && e.boundingClientRect.top < 0));
    const ownIo = new IntersectionObserver((entries) => {
      entries.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)));
      setOwnCta(seen.size);
    });
    if (hero) heroIo.observe(hero);
    own.forEach((el) => ownIo.observe(el));
    return () => { heroIo.disconnect(); ownIo.disconnect(); };
  }, []);

  return (
    <div className="trial-bar md:hidden" data-show={show ? '1' : '0'} aria-hidden={!show}>
      {!user && <p className="trial-bar-note">Up to 3 days free. No card.</p>}
      <Link
        to={user ? '/dashboard' : '/signup'}
        className="trial-bar-btn"
        tabIndex={show ? 0 : -1}
        onClick={() => { try { trackCtaClick('landing_sticky_trial_bar'); } catch { /* best-effort */ } }}
      >
        {user ? 'Open dashboard' : 'Start free trial'}
      </Link>
    </div>
  );
}
