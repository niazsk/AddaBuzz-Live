import React from 'react';
import { PROFILE_FRAME_BY_ID } from '../../data/profileFrames';

interface ProfileFrameOverlayProps {
  frameId?: string | null;
  className?: string;
  /** Shrinks (or grows) the artwork relative to its catalog zoom. */
  scale?: number;
  /** Margin around the avatar box (default: 8px on each side). */
  insetClassName?: string;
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
export const ProfileFrameOverlay: React.FC<ProfileFrameOverlayProps> = ({
  frameId,
  className = '',
  scale = 1,
  insetClassName = '-inset-2',
}) => {
  if (!frameId || frameId === 'none') return null;
  const frame = PROFILE_FRAME_BY_ID.get(frameId);
  if (!frame || frame.id === 'none') return null;

  const glow =
    frame.glow ??
    frame.ring.match(/#[0-9A-Fa-f]{6}/g)?.slice(-1)[0] ??
    'rgba(168,85,247,0.45)';

  // PNG artwork frame: per-design zoom seats the avatar inside the ring opening
  // (ring overlaps the avatar edge slightly) and the nudge keeps the opening centered.
  if (frame.image) {
    const zoom = frame.zoom ?? 1.5;
    const nudged = (frame.offsetY ?? 0) - 50;
    const softGlow = /^#[0-9a-f]{6}$/i.test(glow) ? `${glow}66` : glow;
    const artFilter = [
      frame.filter,
      'saturate(1.6) contrast(1.25) brightness(0.98)',
      `drop-shadow(0 0 2px rgba(0,0,0,0.55))`,
      `drop-shadow(0 0 8px ${softGlow})`,
      'drop-shadow(0 10px 16px rgba(0,0,0,0.6))',
    ]
      .filter(Boolean)
      .join(' ');
    // Some legacy artworks have an opaque center instead of a transparent
    // opening: cut a soft hole exactly at the avatar edge so the profile shows
    // through. Modern transparent rings are left untouched.
    const avatarRadiusPct = Math.round(50 / zoom);
    const legacyHoleMask = frame.id.startsWith('ind_')
      ? {
          WebkitMaskImage: `radial-gradient(circle at 50% 50%, transparent ${avatarRadiusPct - 3}%, #000 ${avatarRadiusPct + 2}%)`,
          maskImage: `radial-gradient(circle at 50% 50%, transparent ${avatarRadiusPct - 3}%, #000 ${avatarRadiusPct + 2}%)`,
        }
      : {};
    return (
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute ${insetClassName} z-10 overflow-visible ${className}`}
      >
        {/* Metallic rim light: crisp conic sheen, no blurry halo. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{
            background: `conic-gradient(from 220deg, transparent 0deg, ${softGlow} 42deg, transparent 96deg, transparent 186deg, ${softGlow} 232deg, transparent 292deg)`,
            mixBlendMode: 'screen',
            opacity: 0.28,
          }}
        />
        {className.includes('frame-3d') && (
          <>
            <span aria-hidden="true" className="frame-3d-glow" />
            <span aria-hidden="true" className="frame-3d-spark frame-3d-spark-1">✦</span>
            <span aria-hidden="true" className="frame-3d-spark frame-3d-spark-2">✦</span>
            <span aria-hidden="true" className="frame-3d-spark frame-3d-spark-3">✦</span>
          </>
        )}
        <img
          src={frame.image}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="profile-frame-art pointer-events-none absolute left-1/2 top-1/2 max-w-none select-none object-contain transition-transform duration-300 ease-out group-hover:scale-[1.035]"
          style={{
            filter: artFilter,
            width: `${zoom * scale * 100}%`,
            height: `${zoom * scale * 100}%`,
            maxWidth: 'none',
            transform: `translate(-50%, ${nudged}%)`,
            ...legacyHoleMask,
          }}
        />
        <span
          aria-hidden="true"
          className="profile-frame-shine pointer-events-none absolute left-1/2 top-1/2 h-[112%] w-[112%] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-15 mix-blend-screen transition-opacity duration-300 group-hover:opacity-25"
          style={{
            background:
              'radial-gradient(circle at 30% 20%, rgba(255,255,255,0.9), transparent 22%), radial-gradient(circle at 72% 82%, rgba(255,255,255,0.35), transparent 26%)',
          }}
        />
      </span>
    );
  }

  if (frame.pattern === 'dashed') {
    return (
      <>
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