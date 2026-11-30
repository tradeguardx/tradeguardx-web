import FeatureVideo from './FeatureVideo';
import { lessonFor } from '../../content/tutorials';

/**
 * The MT5 setup video as a homepage section (owner, 30 Nov 2026): visitors
 * outside India see this in place of the "Trading in Action" reels, which are
 * Indian crypto sessions. Same video, words and link as the "See it work"
 * section on /metatrader (landing/tgx-mt-body.html), so the two never drift
 * apart in what they promise. Wrapped in .tgx-home for the landing styles.
 */
const LESSON = lessonFor('metatrader');

export default function MtSetupVideoSection() {
  if (!LESSON?.video) return null;
  return (
    <div className="tgx-home">
      <section className="fv-section" id="see-it-work" data-home-mt-video>
        <div className="wrap">
          <div className="section-head" style={{ marginBottom: 0 }}>
            <span className="eyebrow">See it work</span>
            <h2 className="display h2">Set it up once. Watch it hold.</h2>
            <p>The full setup on MT5, from adding the account to connecting it, then a live test on the MetaTrader phone app.</p>
          </div>
          <FeatureVideo
            id={LESSON.video.id}
            seconds={LESSON.video.seconds}
            title={LESSON.title}
            chip="MT5"
            caption="The full setup and a live test on the phone, in under three minutes."
            steps="Setup · Connect · Live test"
          />
          <p className="fv-read">
            Prefer to read? <a href="/blog/connect-metatrader-tradeguardx">The full walkthrough, every screen with a screenshot &rarr;</a>
          </p>
        </div>
      </section>
    </div>
  );
}
