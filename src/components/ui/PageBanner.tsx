import React from 'react';

interface PageBannerProps {
  /** Artwork served from public/, e.g. "/commission-reward-banner.jpeg". */
  src: string;
  /** Alt text describing the banner. */
  alt: string;
}

/**
 * Generic page hero banner: an artwork image with a capped height so the page
 * stays compact on phones and grows on larger screens.
 */
export const PageBanner: React.FC<PageBannerProps> = ({ src, alt }) => (
  <section className="relative overflow-hidden rounded-2xl border border-white/10">
    <img
      src={src}
      alt={alt}
      className="block h-[clamp(120px,20vw,220px)] w-full object-cover"
      loading="lazy"
      decoding="async"
    />
  </section>
);