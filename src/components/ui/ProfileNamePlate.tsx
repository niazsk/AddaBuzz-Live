import React from 'react';
import { PROFILE_NAME_FRAME_BY_ID } from '../../data/profileNameFrames';

interface ProfileNamePlateProps {
  frameId?: string | null;
  className?: string;
  children: React.ReactNode;
}

/**
 * VIP plaque frame rendered behind the profile name. `none`/unknown = plain name.
 */
export const ProfileNamePlate: React.FC<ProfileNamePlateProps> = ({ frameId, className = '', children }) => {
  const frame =
    frameId && frameId !== 'none' ? PROFILE_NAME_FRAME_BY_ID.get(frameId) : undefined;
  if (!frame) return <>{children}</>;

  const artFilter = [
    frame.filter,
    `drop-shadow(0 0 12px ${frame.accent}66)`,
    'drop-shadow(0 10px 18px rgba(0,0,0,0.38))',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span
      className={`relative inline-flex max-w-full items-center justify-center overflow-visible align-middle ${className}`}
    >
      <img
        src={frame.image}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none block h-auto max-h-full w-full max-w-full select-none object-contain"
        style={{ filter: artFilter }}
      />
      <span className="absolute inset-0 flex items-center justify-center overflow-hidden px-[13%] [text-shadow:0_1px_6px_rgba(0,0,0,0.85)] [&_*]:!text-[#FFE08A] [&_*]:[text-shadow:0_1px_0_rgba(180,83,9,0.95),0_0_10px_rgba(251,191,36,0.6)]">
        {children}
      </span>
    </span>
  );
};