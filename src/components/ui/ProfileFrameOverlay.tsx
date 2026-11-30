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

  const glow =
    frame.glow ??
    frame.ring.match(/#[0-9A-Fa-f]{6}/g)?.slice(-1)[0] ??
    'rgba(168,85,247,0.45)';
  const aura = (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-1/2 h-[138%] w-[138%] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-35 blur-2xl transition-opacity duration-300 group-hover:opacity-60"
      style={{
        background: `radial-gradient(circle, ${glow} 0%, transparent 68%)`,
      }}
    />
  );

  // PNG artwork frame: per-design zoom seats the avatar inside the ring opening
  // (ring overlaps the avatar edge slightly) and the nudge keeps the opening centered.
  if (frame.image) {
    const zoom = frame.zoom ?? 1.5;
    const nudged = (frame.offsetY ?? 0) - 50;
    const artFilter = [
      frame.filter,
      'saturate(1.12) contrast(1.04)',
      `drop-shadow(0 0 10px ${glow})`,
      'drop-shadow(0 10px 14px rgba(0,0,0,0.42))',
    ]
      .filter(Boolean)
      .join(' ');
    return (
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${className}`}
      >
        {aura}
        <img
          src={frame.image}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="profile-frame-art pointer-events-none absolute left-1/2 top-1/2 max-w-none select-none object-contain transition-transform duration-300 ease-out group-hover:scale-[1.035]"
          style={{
            filter: artFilter,
            width: `${zoom * 100}%`,
            height: `${zoom * 100}%`,
            transform: `translate(-50%, ${nudged}%)`,
          }}
        />
        <span
          aria-hidden="true"
          className="profile-frame-shine pointer-events-none absolute left-1/2 top-1/2 h-[116%] w-[116%] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-30 mix-blend-screen transition-opacity duration-300 group-hover:opacity-55"
          style={{
            background:
              'radial-gradient(circle at 30% 20%, rgba(255,255,255,0.72), transparent 25%)',
          }}
        />
      </span>
    );
  }

  if (frame.pattern === 'dashed') {
    return (
      <>
        {aura}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-1 rounded-full ${className}`}
          style={{
            border: `2px dashed ${glow}`,
            filter: `drop-shadow(0 0 8px ${glow})`,
          }}
        />
      </>
    );
  }

  if (frame.pattern === 'double') {
    return (
      <>
        {aura}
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
    <>
      {aura}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-1 rounded-full ${className}`}
        style={{
          ...ringMask,
          background: frame.ring,
          boxShadow: `0 0 14px ${glow}, inset 0 1px 1px rgba(255,255,255,0.45)`,
        }}
      />
    </>
  );
};