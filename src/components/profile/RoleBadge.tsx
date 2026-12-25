import React from 'react';
import { Compass, Shield, Crown, BadgeCheck } from 'lucide-react';

export type ProfileRoleType = 'USER' | 'AGENCY' | 'SP' | 'BD AGENT';

const ROLE_STYLES: Record<
  ProfileRoleType,
  {
    label: string;
    gradient: string;
    border: string;
    Icon: React.ElementType;
  }
> = {
  USER: {
    label: 'USER',
    gradient: 'linear-gradient(135deg, rgba(124, 58, 237, 0.92) 0%, rgba(99, 102, 241, 0.92) 100%)', // Violet / Indigo
    border: '1px solid rgba(199, 210, 254, 0.45)',
    Icon: Compass,
  },
  AGENCY: {
    label: 'AGENCY',
    gradient: 'linear-gradient(135deg, rgba(245, 158, 11, 0.92) 0%, rgba(217, 119, 6, 0.95) 100%)', // Golden-Amber
    border: '1px solid rgba(254, 243, 199, 0.55)',
    Icon: Crown,
  },
  SP: {
    label: 'SP',
    gradient: 'linear-gradient(135deg, rgba(225, 29, 72, 0.92) 0%, rgba(190, 18, 60, 0.95) 100%)', // Deep Crimson / Rose
    border: '1px solid rgba(254, 205, 211, 0.5)',
    Icon: Shield,
  },
  'BD AGENT': {
    label: 'BD AGENT',
    gradient: 'linear-gradient(135deg, rgba(16, 185, 129, 0.92) 0%, rgba(13, 148, 136, 0.95) 100%)', // Emerald / Teal
    border: '1px solid rgba(167, 243, 208, 0.5)',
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
        border: style.border,
      }}
      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-white font-semibold text-[11px] tracking-wide uppercase select-none"
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{style.label}</span>
    </span>
  );
}
