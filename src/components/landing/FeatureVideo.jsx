import { useState } from 'react';
import { coverFor, coverSrcSet, fallbackCoverFor, formatLength } from '../../content/tutorials';

/**
 * A large "see it work" player for a landing page (owner, 29 Nov 2026): the
 * video's own thumbnail in a framed 16:9 card with a big play button, its
 * length and a chip, and a caption row under it. YouTube is loaded only when
 * someone presses play (no third-party request on page load), then it plays
 * in place from youtube-nocookie.
 */
export default function FeatureVideo({ id, seconds, chip, caption, steps, title }) {
  const [playing, setPlaying] = useState(false);
  const [cover, setCover] = useState(coverFor(id));

  return (
    <figure className="fv" data-feature-video={id}>
      <div className="fv-frame">
        {playing ? (
          <iframe
            className="fv-media"
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
            title={title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
          />
        ) : (
          <button type="button" className="fv-poster" onClick={() => setPlaying(true)} aria-label={`Play: ${title}`}>
            <img className="fv-media" src={cover} srcSet={cover === coverFor(id) ? coverSrcSet(id) : undefined} sizes="(max-width: 760px) 92vw, 720px" width="1280" height="720" alt={`Video: ${title}`} loading="lazy" decoding="async" onError={() => setCover(fallbackCoverFor(id))} />
            <span className="fv-shade" aria-hidden="true" />
            <span className="fv-play" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="30" height="30"><path d="M8 5.5v13l11-6.5z" fill="currentColor" /></svg>
            </span>
          </button>
        )}
      </div>
      {(caption || steps) && (
        <figcaption className="fv-caption">
          {/* Length and labels sit under the video: the thumbnail carries its
              own design, and overlays covered it on a phone. */}
          {caption && <span><b className="fv-len">▶ {formatLength(seconds)}</b>{chip ? `${chip} · ` : ''}{caption}</span>}
          {steps && <span className="fv-steps">{steps}</span>}
        </figcaption>
      )}
    </figure>
  );
}
