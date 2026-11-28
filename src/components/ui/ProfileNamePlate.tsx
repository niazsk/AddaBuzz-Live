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

  return (
    <span className={`relative inline-flex max-w-full items-center justify-center ${className}`}>
      <img
        src={frame.image}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none block h-auto w-full select-none"
        style={{ filter: frame.filter }}
      />
      <span className="absolute inset-0 flex items-center justify-center px-[15%] [text-shadow:0_1px_6px_rgba(0,0,0,0.85)]">
        {children}
      </span>
    </span>
  );
};