import { useEffect } from 'react';

/* Shared by CryptoHomePage and MetaTraderHomePage. */

// Reveal/stagger targets — verbatim from the source <script>.
export const REVEAL_TARGETS = [
  '.section-head', '.ks-section-head', '.pain-card', '.step-card', '.rule-card',
  '.price-card', '.journal-card', '.enforce-item', '.alert-card-static',
  '.terminal', '.device', '.phone-frame', '.cost-note', '.latency-stat',
  '.mobile-text', '.faq-item', '.trust-stat',
];
export const STAGGER_CONTAINERS = [
  '.pain-grid', '.steps', '.rules-grid', '.price-grid', '.journal-grid',
  '.alert-cards', '.channel-row', '.faq-list',
];

/**
 * Reveal-on-scroll, staggered lists, counters, scenario "playing" state, the
 * scenario cooldown clocks and in-page anchor scrolling, over every raw-HTML
 * root in `refs`. Runs once on mount, like the source <script> did.
 */
export function useLandingAnimations(refs) {
  useEffect(() => {
    const roots = refs.map((r) => r.current).filter(Boolean);
    if (!roots.length) return;
    const qAll = (sel) => roots.flatMap((r) => Array.from(r.querySelectorAll(sel)));

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const observers = [];
    const cleanups = [];

    if (!reduceMotion) {
      REVEAL_TARGETS.forEach((sel) => qAll(sel).forEach((el) => el.classList.add('reveal')));
      STAGGER_CONTAINERS.forEach((sel) => qAll(sel).forEach((el) => el.classList.add('stagger')));

      const io = new IntersectionObserver((entries) => {
        entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
      }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
      qAll('.reveal, .stagger').forEach((el) => io.observe(el));

      const termIo = new IntersectionObserver((entries) => {
        entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('live'); termIo.unobserve(e.target); } });
      }, { threshold: 0.3 });
      qAll('.terminal-body').forEach((t) => termIo.observe(t));

      const countIo = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting || entry.target.dataset.counted) return;
          entry.target.dataset.counted = '1';
          const el = entry.target;
          const target = parseInt(el.dataset.target, 10) || 0;
          const prefix = el.dataset.prefix || '';
          const suffix = el.dataset.suffix || '';
          const useFormat = el.dataset.format === 'comma';
          const duration = 1400;
          const start = performance.now();
          const tick = (now) => {
            const t = Math.min((now - start) / duration, 1);
            const eased = 1 - Math.pow(1 - t, 3);
            const val = Math.floor(eased * target);
            el.textContent = prefix + (useFormat ? val.toLocaleString('en-IN') : val) + suffix;
            if (t < 1) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
          countIo.unobserve(el);
        });
      }, { threshold: 0.5 });
      qAll('.counter').forEach((c) => countIo.observe(c));

      const scIo = new IntersectionObserver((entries) => {
        entries.forEach((e) => { e.target.classList.toggle('playing', e.isIntersecting); });
      }, { threshold: 0.35 });
      qAll('.scenario-card').forEach((c) => scIo.observe(c));

      observers.push(io, termIo, countIo, scIo);

      /* Pointer craft (13 Dec 2026), mouse only: the hero card leans a few
         degrees toward the cursor, and cards light up under it. Both are a
         CSS variable written on pointermove; the styling is in tgx.scoped.css. */
      if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        qAll('.hero').forEach((hero) => {
          const visual = hero.querySelector('.hero-visual');
          if (!visual) return;
          const onMove = (e) => {
            const r = hero.getBoundingClientRect();
            const x = (e.clientX - r.left) / r.width - 0.5;
            const y = (e.clientY - r.top) / r.height - 0.5;
            visual.style.setProperty('--ry', `${(x * 5).toFixed(2)}deg`);
            visual.style.setProperty('--rx', `${(-y * 4).toFixed(2)}deg`);
          };
          const onLeave = () => { visual.style.removeProperty('--ry'); visual.style.removeProperty('--rx'); };
          hero.addEventListener('pointermove', onMove);
          hero.addEventListener('pointerleave', onLeave);
          cleanups.push(() => { hero.removeEventListener('pointermove', onMove); hero.removeEventListener('pointerleave', onLeave); });
        });
        qAll('.key-card, .rv-card, .scenario-card, .mt-promo').forEach((card) => {
          const onMove = (e) => {
            const r = card.getBoundingClientRect();
            card.style.setProperty('--mx', `${e.clientX - r.left}px`);
            card.style.setProperty('--my', `${e.clientY - r.top}px`);
          };
          card.addEventListener('pointermove', onMove);
          cleanups.push(() => card.removeEventListener('pointermove', onMove));
        });
      }

      qAll('[data-cooldown]').forEach((el) => {
        const base = parseInt(el.dataset.cooldown, 10) || 14400;
        let seconds = base;
        const fmt = (s) => [s / 3600, (s % 3600) / 60, s % 60]
          .map((x) => String(Math.floor(x)).padStart(2, '0')).join(':');
        const id = setInterval(() => {
          const card = el.closest('.scenario-card');
          if (!card || !card.classList.contains('playing')) return;
          seconds--;
          if (seconds < base - 360) seconds = base;
          el.textContent = fmt(seconds);
        }, 1000);
        cleanups.push(() => clearInterval(id));
      });
    } else {
      qAll('.counter').forEach((el) => {
        const target = parseInt(el.dataset.target, 10) || 0;
        const prefix = el.dataset.prefix || '';
        const suffix = el.dataset.suffix || '';
        const useFormat = el.dataset.format === 'comma';
        el.textContent = prefix + (useFormat ? target.toLocaleString('en-IN') : target) + suffix;
      });
    }

    qAll('a[href^="#"]').forEach((a) => {
      const onClick = (e) => {
        if (e.defaultPrevented) return; // e.g. the India hero video popup took the click
        const id = a.getAttribute('href');
        if (id.length < 2) return;
        const target = document.querySelector(`.tgx-home ${id}`) || document.querySelector(id);
        if (target) { e.preventDefault(); target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' }); }
      };
      a.addEventListener('click', onClick);
      cleanups.push(() => a.removeEventListener('click', onClick));
    });

    return () => {
      observers.forEach((o) => o.disconnect());
      cleanups.forEach((fn) => fn());
    };
    // Mount-only, like the source <script>: the roots never change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
