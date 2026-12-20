import React from "react";

/**
 * Single source of truth for AddaBuzz Live branding.
 * Every web surface (auth, headers, invite landing, favicon/manifest) must use
 * this one official asset so old placeholder icons can never come back.
 */
export const OFFICIAL_BRAND_LOGO = "/brand/addabuzz-official-logo.png?v=1.1.2-brand";

interface BrandLogoProps {
  className?: string;
  alt?: string;
  roundedClassName?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  className = "h-9 w-9",
  alt = "AddaBuzz Live",
  roundedClassName = "rounded-xl",
}) => (
  <img
    src={OFFICIAL_BRAND_LOGO}
    alt={alt}
    loading="eager"
    decoding="async"
    className={`${roundedClassName} object-cover select-none ${className}`}
  />
);
