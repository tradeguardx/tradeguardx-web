import { useState } from 'react';
import { coverFor, coverSrcSet, fallbackCoverFor, formatLength } from '../../content/tutorials';

/**
 * A YouTube video inside an article. The thumbnail is a button; YouTube is
 * loaded only when someone presses play (no third-party request on page
 * load), then it plays in place from youtube-nocookie.
 */
export default function BlogVideo({ id, seconds, title, lead }) {
  const [playing, setPlaying] = useState(false);
  const [cover, setCover] = useState(coverFor(id));
  return (
    <figure className="my-7" data-blog-video={id}>
      <div className="relative aspect-video overflow-hidden rounded-xl border" style={{ borderColor: 'rgba(0,212,170,.25)', background: '#05070b' }}>
        {playing ? (
          <iframe
            className="absolute inset-0 h-full w-full"
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
            title={title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
          />
        ) : (
          <button type="button" onClick={() => setPlaying(true)} aria-label={`Play: ${title}`} className="group absolute inset-0 h-full w-full">
            <img src={cover} srcSet={cover === coverFor(id) ? coverSrcSet(id) : undefined} sizes="(max-width: 760px) 92vw, 720px" width="1280" height="720" alt="" loading="lazy" decoding="async" onError={() => setCover(fallbackCoverFor(id))} className="h-full w-full object-cover" />
            <span className="absolute inset-0 bg-black/20 transition-colors group-hover:bg-black/10" aria-hidden />
            <span
              className="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-surface-950 shadow-xl transition-transform group-hover:scale-105"
              style={{ background: '#00d4aa' }}
              aria-hidden
            >
              <svg viewBox="0 0 24 24" width="28" height="28"><path d="M8 5.5v13l11-6.5z" fill="currentColor" /></svg>
            </span>
          </button>
        )}
      </div>
      <figcaption className="mt-2 text-[13px] text-slate-500">
        <span className="font-semibold text-slate-300">▶ {formatLength(seconds)}</span> · {lead ? <><b className="font-semibold text-accent">{lead}</b> </> : null}{title}
      </figcaption>
    </figure>
  );
}
