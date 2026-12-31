import React from 'react';
import {
  House,
  UsersRound,
  MessagesSquare,
  CircleUserRound,
  Radio,
  LogIn,
  LogOut,
  Joystick,
  LayoutDashboard,
} from 'lucide-react';
import { AppSection, UserProfile } from '../../types/app';
import { BrandLogo } from '../BrandLogo';
import { Avatar } from '../ui/Avatar';
import { PWAInstallButton } from '../ui/PWAInstallButton';
import { ThemeToggle } from '../ui/ThemeToggle';

interface SidebarNavProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  onOpenGoLive: () => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  currentUser: UserProfile | null;
  unreadMessagesCount: number;
  isOffline: boolean;
  isAdminUser?: boolean;
  hideWallet?: boolean;
}

type NavItem = {
  id: AppSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  idleChip: string;
  activeChip: string;
};

const NAV_ITEMS: NavItem[] = [
  {
    id: 'discover',
    label: 'Home',
    icon: House,
    idleChip: 'bg-sky-500/12 text-sky-300',
    activeChip:
      'bg-gradient-to-br from-sky-300 via-sky-500 to-blue-600 text-white shadow-lg shadow-sky-500/40 ring-1 ring-white/25',
  },
  {
    id: 'following',
    label: 'Friends',
    icon: UsersRound,
    idleChip: 'bg-rose-500/12 text-rose-300',
    activeChip:
      'bg-gradient-to-br from-rose-300 via-pink-500 to-fuchsia-600 text-white shadow-lg shadow-rose-500/40 ring-1 ring-white/25',
  },
  {
    id: 'messages',
    label: 'Messages',
    icon: MessagesSquare,
    idleChip: 'bg-emerald-500/12 text-emerald-300',
    activeChip:
      'bg-gradient-to-br from-emerald-300 via-teal-500 to-cyan-600 text-white shadow-lg shadow-emerald-500/40 ring-1 ring-white/25',
  },
  {
    id: 'games',
    label: 'Games',
    icon: Joystick,
    idleChip: 'bg-violet-500/12 text-violet-300',
    activeChip:
      'bg-gradient-to-br from-violet-300 via-purple-500 to-fuchsia-600 text-white shadow-lg shadow-violet-500/40 ring-1 ring-white/25',
  },
  {
    id: 'profile',
    label: 'Profile',
    icon: CircleUserRound,
    idleChip: 'bg-amber-500/12 text-amber-300',
    activeChip:
      'bg-gradient-to-br from-amber-300 via-orange-500 to-rose-500 text-white shadow-lg shadow-amber-500/40 ring-1 ring-white/25',
  },
  {
    id: 'admin-panel',
    label: 'Admin Panel',
    icon: LayoutDashboard,
    idleChip: 'bg-slate-500/15 text-slate-300',
    activeChip:
      'bg-gradient-to-br from-slate-300 via-slate-400 to-slate-500 text-slate-900 shadow-lg shadow-slate-500/40 ring-1 ring-white/25',
  },
];

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeSection,
  onSelectSection,
  onOpenGoLive,
  onOpenAuth,
  onSignOut,
  currentUser,
  unreadMessagesCount,
  isOffline,
  hideWallet = false,
  isAdminUser = false,
}) => {
  return (
    <aside className="hidden lg:flex lg:flex-col lg:w-[248px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen border-r border-[var(--ab-border)] bg-[linear-gradient(180deg,rgba(255,255,255,0.03),transparent_28%),var(--ab-bg)] shadow-[inset_-1px_0_0_var(--ab-hairline)] px-4 py-5 justify-between backdrop-blur-xl">
      <div className="space-y-6">
        <div className="px-2 pt-1 flex items-center justify-between">
          <BrandLogo />
        </div>

        <button
          type="button"
          onClick={onOpenGoLive}
          disabled={isOffline}
          className="shimmer relative overflow-hidden w-full h-11 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-sky-500 hover:from-violet-500 hover:via-indigo-500 hover:to-sky-400 disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-[0_14px_30px_-16px_rgba(99,102,241,0.9)] ring-1 ring-white/15 transition-all active:scale-[0.98] whitespace-nowrap shrink-0"
        >
          <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Go Live</span>
        </button>

        <nav className="space-y-1" aria-label="Primary navigation">
          <p className="section-label px-3 pb-1.5 tracking-[0.18em] text-[10px] text-[var(--ab-text-muted)]">Menu</p>
          {NAV_ITEMS.filter(
            (item) => !(item.id === 'admin-panel' && !isAdminUser)
          ).map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`group relative w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[var(--ab-tab-active-bg)] text-[var(--ab-text)] shadow-[inset_0_0_0_1px_var(--ab-border-strong),inset_0_1px_0_var(--ab-hairline)]'
                    : 'text-[var(--ab-text-muted)] hover:text-[var(--ab-text)] hover:bg-[var(--ab-pill-bg)]'
                }`}
              >
                {isActive && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-full bg-gradient-to-b from-sky-400 to-violet-400" />
                )}
                <span className="flex items-center gap-3">
                  <span
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-[10px] transition-all duration-200 ${
                      isActive
                        ? item.activeChip
                        : `${item.idleChip} group-hover:scale-105 group-hover:brightness-125`
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span>{item.label}</span>
                </span>
                {item.id === 'messages' && unreadMessagesCount > 0 && (
                  <span className="text-xs font-mono tabular-nums text-sky-700 dark:text-sky-300 font-semibold bg-sky-500/10 border border-sky-500/25 rounded-full px-1.5 py-0.5">
                    {unreadMessagesCount}
                  </span>
                )}
              </button>
            );
          })}
          {!currentUser && (
            <button
              type="button"
              onClick={() => onSelectSection('signin')}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 whitespace-nowrap shrink-0 ${
                activeSection === 'signin'
                  ? 'bg-[var(--ab-tab-active-bg)] text-[var(--ab-text)] shadow-[inset_0_0_0_1px_var(--ab-border-strong),inset_0_1px_0_var(--ab-hairline)]'
                  : 'text-[var(--ab-text-muted)] hover:text-[var(--ab-text)] hover:bg-[var(--ab-pill-bg)]'
              }`}
            >
              <span className="flex items-center gap-3">
                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-[10px] ${
                    activeSection === 'signin'
                      ? 'bg-gradient-to-br from-sky-300 via-sky-500 to-blue-600 text-white shadow-lg shadow-sky-500/40 ring-1 ring-white/25'
                      : 'bg-[var(--ab-pill-bg)] text-[var(--ab-text-muted)]'
                  }`}
                >
                  <LogIn className="w-4 h-4" />
                </span>
                <span>Sign In</span>
              </span>
            </button>
          )}
        </nav>
      </div>

      <div className="space-y-3 pt-4 border-t border-[var(--ab-border)]">
        <ThemeToggle />
        <PWAInstallButton />
        {currentUser ? (
          <div className="flex items-center justify-between gap-2.5 px-2 py-2 rounded-xl bg-[var(--ab-surface)] border border-[var(--ab-border)] shadow-[inset_0_1px_0_var(--ab-hairline)] hover:border-[var(--ab-border-strong)] transition-colors">
            <button
              type="button"
              onClick={() => onSelectSection('profile')}
              className="flex items-center gap-2.5 min-w-0 text-left flex-1"
            >
              <Avatar
                name={currentUser.displayName}
                color={currentUser.avatarColor}
                size="sm"
              />
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--ab-text)] truncate">
                  {currentUser.displayName}
                </p>
                <p className="text-xs text-[var(--ab-text-muted)] truncate font-mono">
                  {currentUser.platformId} · {currentUser.accountType}
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="p-2 rounded-lg text-[var(--ab-text-muted)] hover:text-rose-500 dark:hover:text-rose-300 hover:bg-[var(--ab-pill-bg)] transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="w-full h-11 rounded-xl bg-[var(--ab-tab-active-bg)] hover:opacity-90 border border-[var(--ab-border-strong)] text-sm font-medium text-[var(--ab-text)] inline-flex items-center justify-center gap-2 transition-all shadow-[inset_0_1px_0_var(--ab-hairline)]"
          >
            <LogIn className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <span>Sign In / Register</span>
          </button>
        )}
      </div>
    </aside>
  );
};
