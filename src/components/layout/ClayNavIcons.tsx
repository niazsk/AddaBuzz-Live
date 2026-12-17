import React from 'react';

interface ClayIconProps {
  active?: boolean;
}

const Svg: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = 'h-7 w-7',
}) => (
  <svg viewBox="0 0 48 48" className={className} aria-hidden="true" focusable="false">
    {children}
  </svg>
);

/** Soft indigo/blue clay house with a volumetric chimney and door. */
export const ClayHomeIcon: React.FC<ClayIconProps> = ({ active }) => (
  <Svg>
    <defs>
      <linearGradient id="clayHomeBody" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#7B85F0" />
        <stop offset="1" stopColor="#404BB5" />
      </linearGradient>
      <linearGradient id="clayHomeRoof" x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#8A93F5" />
        <stop offset="1" stopColor="#4E58C9" />
      </linearGradient>
      <radialGradient id="clayHomeShine" cx="0.3" cy="0.2" r="0.7">
        <stop stopColor="#FFFFFF" stopOpacity="0.55" />
        <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
      </radialGradient>
    </defs>
    <ellipse cx="24" cy="41" rx="15" ry="3.5" fill="#404BB5" opacity="0.22" />
    <rect x="31" y="10" width="6" height="10" rx="2.5" fill="#4E58C9" />
    <rect x="32.4" y="10.8" width="3" height="6" rx="1.4" fill="#8A93F5" />
    <path
      d="M7 23.5c0-1.4.6-2.7 1.7-3.6l12.4-9.7a4.6 4.6 0 0 1 5.8 0l12.4 9.7a4.6 4.6 0 0 1 1.7 3.6v11.8a5.5 5.5 0 0 1-5.5 5.5H12.5A5.5 5.5 0 0 1 7 35.3V23.5Z"
      fill="url(#clayHomeRoof)"
    />
    <rect x="10.5" y="24" width="27" height="17" rx="6" fill="url(#clayHomeBody)" />
    <rect x="19.5" y="29" width="9" height="12" rx="4.2" fill="#EEF2FF" />
    <rect x="21.3" y="31" width="5.4" height="8" rx="2.6" fill="#5E69E6" opacity="0.75" />
    <path d="M11 27.5a6 6 0 0 1 6-6h9" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="2.4" strokeLinecap="round" fill="none" />
    <ellipse cx="20" cy="20" rx="12" ry="7" fill="url(#clayHomeShine)" opacity={active ? 0.9 : 0.6} />
  </Svg>
);

/** Two overlapping clay buddy figures. */
export const ClayFriendsIcon: React.FC<ClayIconProps> = ({ active }) => (
  <Svg>
    <defs>
      <linearGradient id="clayFriendA" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#9AA3B2" />
        <stop offset="1" stopColor="#5B6472" />
      </linearGradient>
      <linearGradient id="clayFriendB" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#A78BFA" />
        <stop offset="1" stopColor="#6D28D9" />
      </linearGradient>
    </defs>
    <ellipse cx="24" cy="41" rx="14" ry="3.2" fill="#6B7280" opacity="0.18" />
    {/* back buddy */}
    <circle cx="30" cy="18" r="6.4" fill="url(#clayFriendB)" />
    <path d="M20 39c0-6 4.5-10.5 10.4-10.5S41 33 41 39a3 3 0 0 1-3 3H23a3 3 0 0 1-3-3Z" fill="url(#clayFriendB)" />
    <circle cx="28" cy="16.4" r="2" fill="#FFFFFF" opacity="0.4" />
    {/* front buddy */}
    <circle cx="18.5" cy="20" r="7" fill="url(#clayFriendA)" />
    <path d="M7 39.5c0-6.6 5.1-12 11.5-12s11.5 5.4 11.5 12a3.2 3.2 0 0 1-3.2 3.2H10.2A3.2 3.2 0 0 1 7 39.5Z" fill="url(#clayFriendA)" />
    <circle cx="16.2" cy="18" r="2.2" fill="#FFFFFF" opacity={active ? 0.5 : 0.35} />
  </Svg>
);

/** Embossed broadcast antenna with concentric soundwave arches. */
export const ClayLiveIcon: React.FC<ClayIconProps> = ({ active }) => (
  <Svg className="h-6 w-6">
    <defs>
      <linearGradient id="clayLiveAnt" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#FFFFFF" />
        <stop offset="1" stopColor="#D1FAE5" />
      </linearGradient>
    </defs>
    <ellipse cx="24" cy="40" rx="5" ry="1.8" fill="#064E3B" opacity="0.25" />
    <circle cx="24" cy="24" r="4.4" fill="url(#clayLiveAnt)" />
    <path
      d="M19.5 28.5 15 39M28.5 28.5 33 39M24 28.5V40"
      stroke="url(#clayLiveAnt)"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
    <path
      d="M14 18a12 12 0 0 1 20 0M9.5 13.5a19 19 0 0 1 29 0"
      stroke="#ECFDF5"
      strokeOpacity={active ? 0.85 : 0.6}
      strokeWidth="2.2"
      strokeLinecap="round"
      fill="none"
    />
  </Svg>
);

/** Two overlapping speech bubbles with three clay dots. */
export const ClayMessagesIcon: React.FC<ClayIconProps> = ({ active }) => (
  <Svg>
    <defs>
      <linearGradient id="clayMsgA" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#6D64FA" />
        <stop offset="1" stopColor="#4338CA" />
      </linearGradient>
      <linearGradient id="clayMsgB" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#A5B4FC" />
        <stop offset="1" stopColor="#6366F1" />
      </linearGradient>
    </defs>
    <ellipse cx="24" cy="41" rx="14" ry="3" fill="#4F46E5" opacity="0.18" />
    <path
      d="M12 11h18a6 6 0 0 1 6 6v7a6 6 0 0 1-6 6h-8l-6 5v-5h-4a6 6 0 0 1-6-6v-7a6 6 0 0 1 6-6Z"
      fill="url(#clayMsgB)"
    />
    <path
      d="M20 16h16a5.5 5.5 0 0 1 5.5 5.5v6A5.5 5.5 0 0 1 36 33h-3v4l-5-4h-8a5.5 5.5 0 0 1-5.5-5.5v-6A5.5 5.5 0 0 1 20 16Z"
      fill="url(#clayMsgA)"
    />
    {[25, 30, 35].map((x) => (
      <circle key={x} cx={x} cy="24.5" r="1.6" fill="#EEF2FF" opacity={active ? 1 : 0.85} />
    ))}
    <path d="M16 16.5h6" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" />
  </Svg>
);

/** Warm coral clay avatar with an embossed cream head and shoulders. */
export const ClayProfileIcon: React.FC<ClayIconProps> = ({ active }) => (
  <Svg>
    <defs>
      <linearGradient id="clayProfileRim" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#FB923C" />
        <stop offset="1" stopColor="#EA580C" />
      </linearGradient>
      <linearGradient id="clayProfileIn" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#FFF7ED" />
        <stop offset="1" stopColor="#FED7AA" />
      </linearGradient>
    </defs>
    <ellipse cx="24" cy="41" rx="13" ry="3" fill="#EA580C" opacity="0.2" />
    <circle cx="24" cy="24" r="16" fill="url(#clayProfileRim)" />
    <circle cx="24" cy="24" r="12.4" fill="url(#clayProfileIn)" />
    <circle cx="24" cy="21" r="4.6" fill="#FDBA74" />
    <path d="M16.5 34c0-4.2 3.4-7.6 7.5-7.6s7.5 3.4 7.5 7.6" fill="#FDBA74" />
    <path d="M13 15.5a12 12 0 0 1 9-5.5" stroke="#FFFFFF" strokeOpacity={active ? 0.7 : 0.45} strokeWidth="2.4" strokeLinecap="round" fill="none" />
  </Svg>
);
