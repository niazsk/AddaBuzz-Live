// RoleBadge.tsx (বা প্রোফাইল হেডার কম্পোনেন্টে ব্যবহারের জন্য)
import React from 'react';
import { Compass, Shield, Crown, BadgeCheck } from 'lucide-react';

export type ProfileRoleType = 'USER' | 'AGENCY' | 'SP' | 'BD AGENT';

const ROLE_STYLES: Record<
  ProfileRoleType,
  {
    label: string;
    gradient: string;
    shadow: string;
    border: string;
    Icon: React.ElementType;
  }
> = {
  USER: {
    label: 'USER',
    gradient: 'linear-gradient(135deg, rgba(124, 58, 237, 0.88) 0%, rgba(67, 56, 202, 0.92) 100%)', // Royal Violet / Indigo
    shadow:
      '0 8px 18px -4px rgba(79, 70, 229, 0.48), inset 0 2px 4px rgba(255, 255, 255, 0.55), inset 0 -3px 6px rgba(30, 27, 75, 0.45)',
    border: '1px solid rgba(221, 214, 254, 0.55)',
    Icon: Compass,
  },
  AGENCY: {
    label: 'AGENCY',
    gradient: 'linear-gradient(135deg, rgba(245, 158, 11, 0.90) 0%, rgba(180, 83, 9, 0.94) 100%)', // Golden-Amber
    shadow:
      '0 8px 18px -4px rgba(217, 119, 6, 0.48), inset 0 2px 4px rgba(255, 251, 235, 0.65), inset 0 -3px 6px rgba(120, 53, 15, 0.45)',
    border: '1px solid rgba(254, 243, 199, 0.65)',
    Icon: Crown,
  },
  SP: {
    label: 'SP',
    gradient: 'linear-gradient(135deg, rgba(225, 29, 72, 0.90) 0%, rgba(136, 19, 55, 0.95) 100%)', // Deep Crimson / Rose
    shadow:
      '0 8px 18px -4px rgba(190, 18, 60, 0.50), inset 0 2px 4px rgba(255, 228, 230, 0.55), inset 0 -3px 6px rgba(76, 5, 25, 0.50)',
    border: '1px solid rgba(254, 205, 211, 0.55)',
    Icon: Shield,
  },
  'BD AGENT': {
    label: 'BD AGENT',
    gradient: 'linear-gradient(135deg, rgba(16, 185, 129, 0.88) 0%, rgba(15, 118, 110, 0.94) 100%)', // Emerald / Teal
    shadow:
      '0 8px 18px -4px rgba(13, 148, 136, 0.48), inset 0 2px 4px rgba(209, 250, 229, 0.60), inset 0 -3px 6px rgba(17, 94, 89, 0.45)',
    border: '1px solid rgba(167, 243, 208, 0.60)',
    Icon: BadgeCheck,
  },
};

export function GlassClayRoleBadge({ role }: { role: ProfileRoleType }) {
  const style = ROLE_STYLES[role] ?? ROLE_STYLES.USER;
  const { Icon } = style;

  return (
    <span
      style={{
        background: style.gradient,
        boxShadow: style.shadow,
        border: style.border,
      }}
      className="relative inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full backdrop-blur-md text-white font-bold text-xs tracking-wider uppercase select-none overflow-hidden transition-transform duration-200 hover:scale-105"
    >
      {/* উপরের গ্লসি হাইলাইট লেয়ার */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-2 top-0.5 h-1/2 rounded-full bg-gradient-to-b from-white/40 to-transparent"
      />
      <Icon className="w-3.5 h-3.5 shrink-0 drop-shadow-sm relative z-10" />
      <span className="relative z-10 drop-shadow-sm">{style.label}</span>
    </span>
  );
}
