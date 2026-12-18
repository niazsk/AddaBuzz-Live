import {
  AccountPromotionRecord,
  AdminAuditRecord,
  AdminWalletSnapshot,
  AnnouncementRecord,
  LiveRoom,
  ReportRecord,
  UserProfile,
  WalletTransaction,
} from '../../types/app';

export type AdminTab =
  | 'overview'
  | 'users'
  | 'roles'
  | 'wallet'
  | 'agents'
  | 'live'
  | 'reports'
  | 'games'
  | 'broadcast'
  | 'audit'
  | 'settings';

export type AdminTheme = 'dark' | 'light';

export interface ConfirmState {
  title: string;
  body: string;
  confirmLabel: string;
  danger?: boolean;
  run: () => Promise<unknown>;
}

export interface AdminNavItem {
  id: AdminTab;
  label: string;
  group: 'Core' | 'Operations' | 'System';
  badge?: number;
}

export interface AdminSharedProps {
  theme: AdminTheme;
  currentUser: UserProfile | null;
  users: UserProfile[];
  wallets: AdminWalletSnapshot[];
  transactions: WalletTransaction[];
  rooms: LiveRoom[];
  reports: ReportRecord[];
  promotions: AccountPromotionRecord[];
  auditLogs: AdminAuditRecord[];
  activeAnnouncement: AnnouncementRecord | null;
  isOffline: boolean;
  onToast: (
    title: string,
    desc?: string,
    tone?: 'info' | 'success' | 'warning' | 'error'
  ) => void;
  onConfirm: (state: ConfirmState) => void;
  onOpenUserProfile: (user: UserProfile) => void;
  onWatchRoom: (roomId: string) => void;
}

export const getThemeClasses = (theme: AdminTheme) => {
  const isDark = theme === 'dark';
  return {
    isDark,
    // Surfaces, text and borders come from the shared design tokens
    // (src/styles/design-system.css); only the two themes' values differ.
    shell: 'bg-[var(--ds-bg)] text-[var(--ds-text)]',
    sidebar: 'bg-[var(--ds-surface)] border-[var(--ds-border)]',
    topbar: 'bg-[var(--ds-surface)] border-[var(--ds-border)]',
    card: 'rounded-[var(--ds-radius-lg)] border border-[var(--ds-border)] bg-[var(--ds-surface)] shadow-[var(--ds-shadow-sm)]',
    subCard: 'rounded-[var(--ds-radius-md)] border border-[var(--ds-border)] bg-[var(--ds-surface-glass)]',
    input:
      'w-full h-9 px-3 rounded-[var(--ds-radius-sm)] bg-[var(--ds-surface-2)] border border-[var(--ds-border)] text-xs text-[var(--ds-text)] placeholder:text-[var(--ds-text-faint)] focus:border-[var(--ds-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--ds-accent)] transition-all',
    textPrimary: 'text-[var(--ds-text)]',
    textSecondary: 'text-[var(--ds-text-muted)]',
    textMuted: 'text-[var(--ds-text-faint)]',
    border: 'border-[var(--ds-border)]',
    tableHead: 'bg-[var(--ds-surface-glass)] text-[var(--ds-text-muted)] border-b border-[var(--ds-border)]',
    tableRow: 'border-b border-[var(--ds-border)] hover:bg-[var(--ds-surface-glass)]',
    btnPrimary:
      'h-9 px-3.5 rounded-[var(--ds-radius-sm)] bg-[var(--ds-accent)] hover:brightness-110 text-xs font-semibold text-[var(--ds-accent-contrast)] shadow-[var(--ds-glow-mint)] transition-all active:scale-[0.98] inline-flex items-center justify-center gap-1.5 disabled:opacity-50',
    btnGhost:
      'h-9 px-3 rounded-[var(--ds-radius-sm)] border border-[var(--ds-border)] bg-[var(--ds-surface-glass)] text-xs font-medium text-[var(--ds-text-2)] hover:text-[var(--ds-text)] hover:bg-[var(--ds-surface-glass-strong)] transition-all inline-flex items-center justify-center gap-1.5 disabled:opacity-50',
    btnDanger:
      'h-9 px-3 rounded-[var(--ds-radius-sm)] border border-rose-500/25 bg-rose-500/10 text-xs font-semibold text-rose-500 hover:bg-rose-500/20 transition-all inline-flex items-center justify-center gap-1.5 disabled:opacity-50',
    btnSuccess:
      'h-9 px-3 rounded-[var(--ds-radius-sm)] border border-emerald-500/25 bg-emerald-500/10 text-xs font-semibold text-emerald-500 hover:bg-emerald-500/20 transition-all inline-flex items-center justify-center gap-1.5 disabled:opacity-50',
  };
};
