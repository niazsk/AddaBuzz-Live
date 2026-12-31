import React from 'react';
import {
  House,
  UsersRound,
  MessagesSquare,
  CircleUserRound,
  Radio,
  Bell,
} from 'lucide-react';
import { AppSection } from '../../types/app';
import { useTheme } from '../../context/ThemeContext';
import { BrandLogo } from '../BrandLogo';
import { PWAInstallButton } from '../ui/PWAInstallButton';
import { ThemeToggle } from '../ui/ThemeToggle';
import {
  ClayFriendsIcon,
  ClayHomeIcon,
  ClayLiveIcon,
  ClayMessagesIcon,
  ClayProfileIcon,
} from './ClayNavIcons';

interface MobileNavProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  onOpenGoLive: () => void;
  onOpenNotifications: () => void;
  unreadNotificationsCount: number;
  unreadMessagesCount: number;
  isOfflineSimulated: boolean;
  isSignedIn?: boolean;
  onToggleWallet?: () => void;
  hideWallet?: boolean;
}

export const MobileTopBar: React.FC<MobileNavProps> = ({
  activeSection,
  onSelectSection,
  onOpenNotifications,
  unreadNotificationsCount,
  isSignedIn = false,
}) => {
  return (
    <header className="lg:hidden sticky top-0 z-30 flex h-[calc(52px+var(--safe-top))] max-h-[calc(52px+var(--safe-top))] shrink-0 flex-nowrap items-center justify-between gap-1.5 overflow-x-clip px-2.5 pt-[var(--safe-top)] sm:gap-2 sm:px-4 bg-[color-mix(in_srgb,var(--ab-bg)_82%,transparent)] backdrop-blur-xl border-b border-[var(--ab-border)] shadow-[0_16px_40px_-32px_rgba(56,189,248,0.45)]">
      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden sm:gap-2">
        <BrandLogo className="h-8 w-8 shrink-0" />
        <span className="flex min-w-0 items-center gap-1 sm:gap-1.5">
          <span className="min-w-0 truncate whitespace-nowrap font-display text-[15px] font-black leading-none tracking-[-0.04em] text-[var(--ab-text)] min-[380px]:text-[17px]">
            AddaBuzz
          </span>
          <span className="inline-flex shrink-0 items-center gap-[3px] rounded-full border border-rose-400/25 bg-gradient-to-r from-rose-500/15 via-fuchsia-500/10 to-transparent px-1.5 py-[2px]">
            <span className="live-dot h-[5px] w-[5px] rounded-full bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.9)]" />
            <span className="whitespace-nowrap bg-gradient-to-r from-rose-200 to-fuchsia-200 bg-clip-text text-[7px] font-black uppercase leading-none tracking-[0.22em] text-transparent">
              Live
            </span>
          </span>
        </span>
      </div>
      <div className="flex shrink-0 flex-nowrap items-center gap-0.5 sm:gap-1">
        <ThemeToggle compact />
        <PWAInstallButton compact />
        {!isSignedIn && (
          <button
            type="button"
            onClick={() => onSelectSection('signin')}
            className="shrink-0 whitespace-nowrap rounded-xl border border-violet-500/35 bg-violet-600/20 px-2 py-1.5 text-[11px] font-medium text-violet-200 hover:bg-violet-600/30 sm:px-2.5 sm:text-xs"
          >
            Sign In
          </button>
        )}
        <button
          type="button"
          onClick={onOpenNotifications}
          aria-label="Open Notifications"
          className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/[0.05] transition-colors sm:h-9 sm:w-9"
        >
          <Bell className="h-[17px] w-[17px] sm:h-[18px] sm:w-[18px]" />
          {unreadNotificationsCount > 0 && (
            <span className="absolute top-1 right-1 min-w-[15px] h-[15px] px-0.5 rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 text-[9px] leading-[15px] font-bold text-white text-center shadow-[0_4px_10px_-2px_rgba(244,63,94,0.8)]">
              {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
};

const PROFILE_GROUP: AppSection[] = [
  'profile',
  'wallet',
  'coins-trading',
  'super-agent-list',
  'agent-list',
  'agent-promote',
  'rank',
  'agent-ranking',
  'invite',
  'invite-agent',
  'deposit',
  'salary',
  'fruit-manor',
  'game-history',
  'games',
  'golden-flower',
  'gf-history',
  'coin-flip',
  'plinko',
  'hi-lo',
  'roulette',
];

interface TabProps {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
  onClick: () => void;
  badge?: number;
  gradient: string;
}

const Tab: React.FC<TabProps> = ({ label, icon: Icon, active, onClick, badge, gradient }) => (
  <button
    type="button"
    onClick={onClick}
    className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors ${
      active ? 'text-[var(--ab-text)]' : 'text-[var(--ab-text-muted)]'
    }`}
  >
    <span
      className={`relative flex h-8 w-12 items-center justify-center rounded-xl transition-all duration-200 ${
        active
          ? `bg-gradient-to-br ${gradient} ring-1 ring-white/30 shadow-[0_10px_22px_-10px_rgba(167,139,250,0.75)]`
          : ''
      }`}
    >
      <Icon className={`w-[19px] h-[19px] ${active ? 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]' : ''}`} />
      {typeof badge === 'number' && badge > 0 && (
        <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-0.5 rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 text-[9px] leading-[15px] font-bold text-white text-center shadow-[0_3px_8px_-2px_rgba(244,63,94,0.9)]">
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </span>
    <span>{label}</span>
  </button>
);

export const MobileBottomBar: React.FC<MobileNavProps> = ({
  activeSection,
  onSelectSection,
  onOpenGoLive,
  unreadMessagesCount,
  isOfflineSimulated,
}) => {
  const isProfileGroup = PROFILE_GROUP.includes(activeSection);
  const { theme } = useTheme();

  if (theme === 'light') {
    const clayTab = (
      label: string,
      icon: React.ReactNode,
      active: boolean,
      onClick: () => void,
      badge?: number
    ) => (
      <button
        type="button"
        onClick={onClick}
        className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-transform duration-200 ${
          active ? 'scale-105' : ''
        }`}
      >
        <span
          className={`relative flex h-8 w-12 items-center justify-center rounded-2xl transition-all duration-200 ${
            active
              ? 'bg-[var(--ds-surface)] shadow-[var(--ds-shadow-sm)] ring-1 ring-[var(--ds-border)]'
              : ''
          }`}
        >
          {icon}
          {typeof badge === 'number' && badge > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-0.5 rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 text-[9px] leading-[15px] font-bold text-white text-center shadow-[0_3px_8px_-2px_rgba(244,63,94,0.9)]">
              {badge > 9 ? '9+' : badge}
            </span>
          )}
        </span>
        <span
          className="text-[11px] font-medium"
          style={{ color: active ? 'var(--ds-primary)' : 'var(--ds-text-faint)' }}
        >
          {label}
        </span>
      </button>
    );

    return (
      <nav
        aria-label="Mobile navigation"
        className="mint-bottom-nav lg:hidden fixed bottom-2 left-2 right-2 z-30 h-[calc(64px+var(--safe-bottom))] rounded-[22px] border border-[var(--ds-border)] grid grid-cols-5 items-center px-1 pb-[var(--safe-bottom)] backdrop-blur-xl shadow-[var(--ds-shadow-md)]"
      >
        {clayTab(
          'Home',
          <ClayHomeIcon active={activeSection === 'discover'} />,
          activeSection === 'discover',
          () => onSelectSection('discover')
        )}
        {clayTab(
          'Friends',
          <ClayFriendsIcon active={activeSection === 'following'} />,
          activeSection === 'following',
          () => onSelectSection('following')
        )}
        <button
          type="button"
          onClick={onOpenGoLive}
          disabled={isOfflineSimulated}
          aria-label="Go Live"
          className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 disabled:opacity-45"
        >
          <span className="mint-live-pill flex h-9 w-12 items-center justify-center rounded-[18px] bg-gradient-to-b from-emerald-400 to-teal-600 shadow-[0_8px_18px_-6px_rgba(16,185,129,0.65),inset_0_1px_0_rgba(255,255,255,0.55),inset_0_-3px_6px_rgba(5,150,105,0.55)] ring-1 ring-white/40 transition-transform active:scale-95">
            <ClayLiveIcon />
          </span>
          <span className="text-[11px] font-bold" style={{ color: '#059669' }}>
            Live
          </span>
        </button>
        {clayTab(
          'Messages',
          <ClayMessagesIcon active={activeSection === 'messages'} />,
          activeSection === 'messages',
          () => onSelectSection('messages'),
          unreadMessagesCount
        )}
        {clayTab(
          'Profile',
          <ClayProfileIcon active={isProfileGroup} />,
          isProfileGroup,
          () => onSelectSection('profile')
        )}
      </nav>
    );
  }

  return (
    <nav
      aria-label="Mobile navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-[calc(62px+var(--safe-bottom))] bg-[color-mix(in_srgb,var(--ab-bg)_84%,transparent)] backdrop-blur-xl border-t border-[var(--ab-border)] grid grid-cols-5 items-center px-1 pb-[var(--safe-bottom)] shadow-[0_-12px_40px_-28px_rgba(0,0,0,0.8)]"
    >
      <Tab
        label="Home"
        icon={House}
        active={activeSection === 'discover'}
        onClick={() => onSelectSection('discover')}
        gradient="from-violet-400 via-fuchsia-400 to-cyan-400"
      />
      <Tab
        label="Friends"
        icon={UsersRound}
        active={activeSection === 'following'}
        onClick={() => onSelectSection('following')}
        gradient="from-violet-400 via-fuchsia-400 to-cyan-400"
      />
      <button
        type="button"
        onClick={onOpenGoLive}
        disabled={isOfflineSimulated}
        aria-label="Go Live"
        className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 disabled:opacity-45"
      >
        <span className="w-12 h-9 rounded-2xl bg-gradient-to-r from-violet-500 via-fuchsia-500 to-cyan-500 flex items-center justify-center text-white shadow-[0_12px_28px_-10px_rgba(167,139,250,0.95)] ring-1 ring-white/30 transition-transform active:scale-95">
          <Radio className="w-5 h-5" />
        </span>
        <span className="text-[10px] font-semibold text-fuchsia-200/90">Live</span>
      </button>
      <Tab
        label="Messages"
        icon={MessagesSquare}
        active={activeSection === 'messages'}
        onClick={() => onSelectSection('messages')}
        badge={unreadMessagesCount}
        gradient="from-violet-400 via-fuchsia-400 to-cyan-400"
      />
      <Tab
        label="Profile"
        icon={CircleUserRound}
        active={isProfileGroup}
        onClick={() => onSelectSection('profile')}
        gradient="from-violet-400 via-fuchsia-400 to-cyan-400"
      />
    </nav>
  );
};
