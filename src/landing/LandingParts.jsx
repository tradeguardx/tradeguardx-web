import { memo } from 'react';

/*
 * Components shared by the raw-HTML landing pages (CryptoHomePage and
 * MetaTraderHomePage): the section divider and the raw-HTML block. The
 * animations that run over them live in useLandingAnimations.js.
 */

/**
 * Section rule — a hairline that fades out at both ends so it reads as a soft
 * separator on the dark background rather than a hard border.
 */
export function LandingDivider() {
  return (
    <div className="mx-auto w-full max-w-[1240px] px-[18px] sm:px-7" aria-hidden>
      <div
        className="h-px w-full"
        style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.10) 15%, rgba(255,255,255,0.10) 85%, transparent)' }}
      />
    </div>
  );
}

export const RawHtml = memo(function RawHtml({ html, innerRef, className, region, variant }) {
  return <div className={className} data-region={region} data-variant={variant} ref={innerRef} dangerouslySetInnerHTML={{ __html: html }} />;
});
