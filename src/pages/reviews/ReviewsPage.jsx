import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSEO } from '../../hooks/useSEO';
import { listPublicReviews } from '../../api/reviewsApi';
import ReviewCard from '../../components/reviews/ReviewCard';
import { StarRow } from '../../components/reviews/Stars';
import '../../components/reviews/reviews.css';
import './reviews-page.css';
import { MIN_FOR_RATING, REVIEW_FAQ, buildReviewsSchema } from './reviewsSchema';

/**
 * /reviews — every review, as written.
 *
 * SEO: reviews are marked up on the SoftwareApplication (see reviewsSchema.js
 * for why the product and not the Organization), from the UNFILTERED first
 * load so a visitor's filter never changes what the page tells Google. The
 * prerender snapshots whatever the API returns at build time; the visible FAQ
 * and its FAQPage markup come from one array so they cannot disagree.
 *
 * The FAQ (reviewsSchema.js) states the policy enforced in the referral
 * service (src/reviews/review.ts). If one changes, change both.
 */
const PAGE = 20;

export default function ReviewsPage() {
  const [data, setData] = useState(null);
  const [baseline, setBaseline] = useState(null);
  const jsonLd = useMemo(() => buildReviewsSchema(baseline), [baseline]);

  /* The title carries the live rating once there is one (owner wants this page
     to rank for "TradeGuardX reviews"). It comes from the same unfiltered
     stats as the rating markup, so the two always agree; the prerender
     snapshots it at build time. */
  const bs = baseline?.stats;
  const rated = bs && bs.count >= MIN_FOR_RATING && bs.average;
  useSEO({
    title: rated
      ? `TradeGuardX Reviews: Rated ${Number(bs.average).toFixed(1)}/5 by ${bs.count} Traders`
      : 'TradeGuardX Reviews from Verified Traders',
    rawTitle: true,
    description:
      'Is TradeGuardX legit? Read unfiltered reviews from traders on Delta Exchange, CoinDCX, Shark, Exness and MetaTrader. Every review is published as written.',
    url: 'https://tradeguardx.com/reviews',
    jsonLd,
  });

  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [exchange, setExchange] = useState('');
  const [rating, setRating] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    listPublicReviews({ exchange, rating, limit: PAGE, offset: 0, signal: ctrl.signal })
      .then((res) => {
        setError('');
        setData(res);
        setItems(res.reviews);
        if (!exchange && !rating) setBaseline(res);
      })
      .catch((e) => e?.name !== 'AbortError' && setError('Reviews couldn’t load just now. Try again in a minute.'));
    return () => ctrl.abort();
  }, [exchange, rating]);

  const more = async () => {
    setLoadingMore(true);
    try {
      const res = await listPublicReviews({ exchange, rating, limit: PAGE, offset: items.length });
      setData(res);
      setItems((prev) => [...prev, ...res.reviews]);
    } finally {
      setLoadingMore(false);
    }
  };

  // The header always describes every review, whatever filter is on.
  const stats = baseline?.stats ?? data?.stats;
  const max = stats ? Math.max(1, ...Object.values(stats.histogram)) : 1;
  // Four empty bars under "5.0" say nothing. The breakdown shows itself the day one review is not like the others.
  const mixed = stats && Object.values(stats.histogram).filter((c) => c > 0).length > 1;
  const exchanges = baseline?.exchanges ?? data?.exchanges ?? [];

  return (
    <div className="rvw rvp">
      <div className="rvp-wrap">
        <header className="rvp-head">
          <h1>TradeGuardX reviews: what traders say</h1>
          <div className="rvp-score">
            {stats?.average ? (
              <>
                <b>{Number(stats.average).toFixed(1)}</b>
                <StarRow value={Math.round(stats.average)} size={28} />
                <span>{stats.count} verified review{stats.count === 1 ? '' : 's'}</span>
              </>
            ) : null}
          </div>
          <p>From traders who connected a real Delta Exchange, CoinDCX, Shark, Exness or MetaTrader account. Published as written, good or bad.</p>
          {mixed && (
            <div className="rvp-bars">
              {[5, 4, 3, 2, 1].map((n, i) => {
                const c = stats.histogram[n] ?? 0;
                const on = rating === n;
                return (
                  <button key={n} type="button" onClick={() => setRating(on ? 0 : n)} aria-pressed={on} aria-label={`${n} star: ${c} review${c === 1 ? '' : 's'}`}>
                    <span>{n} ★</span>
                    <span className="rvp-track">{c > 0 && <span className="rvw-bar" style={{ width: `${(c / max) * 100}%`, '--d': `${i * 0.08}s` }} />}</span>
                    <span>{c}</span>
                  </button>
                );
              })}
            </div>
          )}
          {stats?.hidden > 0 && (
            <p className="rvp-small">{stats.hidden} hidden, each with its reason shown below. Not counted in the average.</p>
          )}
        </header>

        {exchanges.length > 1 && (
          <div className="rvp-filter" role="group" aria-label="Show reviews by exchange">
            {[{ name: '' }, ...exchanges].map((e) => (
              <button key={e.name || 'all'} type="button" onClick={() => setExchange(e.name)} aria-pressed={exchange === e.name}>
                {e.name || 'All'} <span>{e.name ? e.count : stats?.count}</span>
              </button>
            ))}
          </div>
        )}

        <section aria-labelledby="all-reviews">
            <h2 id="all-reviews" className="rvw-sr">All reviews</h2>
            {error && <p className="rvp-note">{error}</p>}
            {(rating || exchange) && (
              <p className="rvp-note">
                Showing {data?.total ?? 0} {rating ? `${rating}-star ` : ''}review{data?.total === 1 ? '' : 's'}
                {exchange ? ` from ${exchange} traders` : ''}.{' '}
                <button type="button" className="font-semibold text-[#00755f] hover:underline" onClick={() => { setRating(0); setExchange(''); }}>
                  Show all
                </button>
              </p>
            )}

            {data && items.length === 0 && (
              <div className="rvw-card" style={{ padding: 24 }}>
                <p className="text-[16px] font-bold text-white">{rating || exchange ? 'Nothing here yet.' : 'No reviews yet.'}</p>
                <p className="mt-2 text-[14px] leading-relaxed text-slate-400">
                  {rating || exchange
                    ? 'Try another filter.'
                    : 'We’re new, and we’d rather show an empty page than a made-up one. If you trade with us, yours can be the first.'}
                </p>
              </div>
            )}

            <div className="rvp-list">
              {items.map((r, i) => (
                <ReviewCard key={r.id} review={r} delay={Math.min(i % PAGE, 8) * 0.06} />
              ))}
            </div>

            {data && items.length < data.total && (
              <button
                type="button"
                onClick={more}
                disabled={loadingMore}
                className="mt-6 w-full rounded-xl border border-white/10 py-3 text-[14px] font-semibold text-slate-300 transition-colors hover:border-white/20 disabled:opacity-50"
              >
                {loadingMore ? 'Loading…' : `Show more (${data.total - items.length} left)`}
              </button>
            )}

            <Link to="/dashboard/review" className="rvp-write">
              <span><b>Trade with TradeGuardX?</b> Tell others how it went.</span>
              <span className="rvp-write-go">Write a review</span>
            </Link>

            <div className="rvp-faq">
              <h2 className="font-display text-xl font-bold text-white">Questions about these reviews</h2>
              <div className="mt-4 space-y-3">
                {REVIEW_FAQ.map((f) => (
                  <details key={f.q} className="group rounded-xl border px-5 py-4" style={{ borderColor: 'rgba(10,17,32,0.09)', backgroundColor: '#ffffff' }}>
                    <summary className="flex cursor-pointer list-none items-start justify-between gap-4 text-[15px] font-semibold text-slate-100 marker:hidden">
                      {f.q}
                      <span className="mt-0.5 text-[#00755f] transition-transform group-open:rotate-45" aria-hidden>+</span>
                    </summary>
                    <p className="mt-3 text-[14px] leading-relaxed text-slate-400">
                      {f.a}
                      {f.q.startsWith('Is TradeGuardX safe') && (
                        <>
                          {' '}
                          <Link to="/security" className="text-[#00755f] hover:underline">How we store and scope your key →</Link>
                        </>
                      )}
                    </p>
                  </details>
                ))}
              </div>
              <p className="mt-5 text-[12.5px] text-slate-400">
                Think a review shouldn’t be here, or that we got one wrong? Email{' '}
                <a href="mailto:support@tradeguardx.com" className="text-[#00755f] underline underline-offset-2">support@tradeguardx.com</a>.
              </p>
            </div>
        </section>
      </div>
    </div>
  );
}
