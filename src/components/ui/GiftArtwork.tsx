import React from 'react';

interface GiftArtworkProps {
  src?: string;
  alt?: string;
  size?: number;
  className?: string;
}

/** Inline SVG fallback so a missing/broken gift asset never shows an empty box. */
const FALLBACK_SRC =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
      '<rect x="8" y="26" width="48" height="30" rx="5" fill="#F59E0B"/>' +
      '<rect x="6" y="20" width="52" height="10" rx="4" fill="#FBBF24"/>' +
      '<path d="M32 20v36" stroke="#FFF7D6" stroke-width="5"/>' +
      '<path d="M32 20C24 8 14 12 18 20zM32 20C40 8 50 12 46 20z" fill="#FDE68A"/>' +
      '</svg>'
  );

export const GiftArtwork: React.FC<GiftArtworkProps> = ({
  src,
  alt = '',
  size = 48,
  className = '',
}) => (
  <img
    src={src || FALLBACK_SRC}
    alt={alt}
    width={size}
    height={size}
    draggable={false}
    loading="lazy"
    onError={(event) => {
      const img = event.currentTarget;
      if (img.src !== FALLBACK_SRC) img.src = FALLBACK_SRC;
    }}
    className={`object-contain select-none ${className}`}
    style={{ width: size, height: size }}
  />
);
