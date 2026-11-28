import React from 'react';
import { PROFILE_FRAME_BY_ID } from '../../data/profileFrames';

interface ProfileFrameOverlayProps {
  frameId?: string | null;
  className?: string;
}

const ringMask = {
  padding: '3px',
  WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
  WebkitMaskComposite: 'xor',
  maskComposite: 'exclude',
} as const;

/**
 * Renders a stylish frame around a profile avatar. `none`/unknown = nothing.
 * Parent must be `relative`.
 */
export const ProfileFrameOverlay: React.FC<ProfileFrameOverlayProps> = ({ frameId, className = '' }) => {
  if (!frameId || frameId === 'none') return null;
  const frame = PROFILE_FRAME_BY_ID.get(frameId);
  if (!frame || frame.id === 'none') return null;

  const glow = frame.glow ?? 'rgba(168,85,247,0.45)';

  // PNG artwork frame: per-design zoom seats the avatar inside the ring opening
  // (ring overlaps the avatar edge slightly) and the nudge keeps the opening centered.
  if (frame.image) {
    const zoom = frame.zoom ?? 1.5;
    const nudged = (frame.offsetY ?? 0) - 50;
    return (
      <img
        src={frame.image}
        alt=""
        aria-hidden="true"
        className={`pointer-events-none absolute left-1/2 top-1/2 max-w-none object-contain ${className}`}
        style={{
          filter: frame.filter,
          width: `${zoom * 100}%`,
          height: `${zoom * 100}%`,
          transform: `translate(-50%, ${nudged}%)`,
        }}
      />
    );
  }

  if (frame.pattern === 'dashed') {
    return (
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-1 rounded-full ${className}`}
        style={{
          border: `2px dashed ${frame.glow ?? '#A855F7'}`,
          filter: `drop-shadow(0 0 8px ${glow})`,
        }}
      />
    );
  }

  if (frame.pattern === 'double') {
    return (
      <>
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-2 rounded-full ${className}`}
          style={{ ...ringMask, padding: '2px', background: frame.ring, opacity: 0.4 }}
        />
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-0.5 rounded-full ${className}`}
          style={{ ...ringMask, padding: '2.5px', background: frame.ring, boxShadow: `0 0 12px ${glow}` }}
        />
      </>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute -inset-1 rounded-full ${className}`}
      style={{
        ...ringMask,
        background: frame.ring,
        boxShadow: `0 0 14px ${glow}`,
      }}
    />
  );
};