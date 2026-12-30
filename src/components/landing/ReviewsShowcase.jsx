import { Link } from 'react-router-dom';
import VenueMark from '../dashboard/VenueMark';
import { currentFeatured } from '../../lib/featuredReviews';
import './reviews-showcase.css';

const Star = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M12 2.4l2.9 6.2 6.8.8-5 4.6 1.3 6.7-6-3.4-6 3.4 1.3-6.7-5-4.6 6.8-.8z" /></svg>
);
const Stars = ({ value = 5 }) => (
  <span className="rs-stars" role="img" aria-label={`${value} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => <span key={n} className={n <= Math.round(value) ? 'on' : ''} style={{ '--i': n }}><Star /></span>)}
  </span>
);
const one = (n) => Number(n).toFixed(1);

/** Under the hero buttons. Nothing until the live rating is known, and the space is kept so nothing jumps. */
export function HeroRating({ stats }) {
  if (!stats?.count) return <div className="rs-hero" aria-hidden />;
  return (
    <a className="rs-hero" href="#reviews">
      <Stars value={stats.average} />
      <b>{one(stats.average)}</b>
      <span>from {stats.count} traders</span>
      <span className="rs-hero-go">Read reviews</span>
    </a>
  );
}

function Quote({ review }) {
  const text = review.parts.join(' … ');
  const at = text.indexOf(review.mark);
  if (at < 0) return text;
  return <>{text.slice(0, at)}<mark>{review.mark}</mark>{text.slice(at + review.mark.length)}</>;
}

const By = ({ review }) => (
  <figcaption className="rs-by">
    <VenueMark slug={review.exchange.toLowerCase()} name={review.exchange} size={40} radius={11} />
    <span><b>{review.name}</b><span>Verified trader · {review.exchange}</span></span>
  </figcaption>
);

export default function ReviewsShowcase({ live }) {
  const [lead, ...rest] = currentFeatured(live);
  if (!lead) return null;
  const stats = live?.stats?.count ? live.stats : null;
  return (
    <section className="rs" id="reviews" aria-labelledby="rs-title">
      <div className="rs-wrap">
        <h2 id="rs-title">What traders say</h2>
        {/* Holds its space while loading; gone, stars included, if there is no rating to show. */}
        {(stats || live === null) && (
          <div className="rs-score">
            {stats && <><b>{one(stats.average)}</b><Stars value={stats.average} /><span>{stats.count} verified reviews</span></>}
          </div>
        )}
        <figure className="rs-lead">
          <blockquote>“<Quote review={lead} />”</blockquote>
          <By review={lead} />
        </figure>
        {rest.length > 0 && (
          <div className="rs-row">
            {rest.slice(0, 3).map((r) => (
              <figure key={r.id} className="rs-card">
                <blockquote>“<Quote review={r} />”</blockquote>
                <By review={r} />
              </figure>
            ))}
          </div>
        )}
        <Link to="/reviews" className="rs-all">{stats ? `Read all ${stats.count} reviews` : 'Read all reviews'} →</Link>
      </div>
    </section>
  );
}
