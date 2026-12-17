import React from 'react';
import { Lock, ShieldCheck, Sliders } from 'lucide-react';
import { AdminSharedProps, getThemeClasses } from './adminTypes';

export const AdminSettingsTab: React.FC<AdminSharedProps> = ({
  theme,
  currentUser,
}) => {
  const t = getThemeClasses(theme);

  const facts = [
    { label: 'Signed in as', value: currentUser ? `@${currentUser.username}` : '—' },
    { label: 'Display name', value: currentUser?.displayName ?? '—' },
    { label: 'Account type', value: currentUser?.accountType ?? '—' },
    { label: 'Platform ID', value: currentUser?.platformId ?? '—' },
    { label: 'UID', value: currentUser?.uid ?? '—' },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className={`${t.card} p-4 space-y-3`}>
          <h3 className={`text-sm font-bold flex items-center gap-2 ${t.textPrimary}`}>
            <Lock className="w-4 h-4 text-emerald-400" />
            Admin Account & Session
          </h3>
          <div className="space-y-1.5">
            {facts.map((f) => (
              <div
                key={f.label}
                className={`flex items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-xs ${t.subCard}`}
              >
                <span className={t.textSecondary}>{f.label}</span>
                <span className={`font-mono font-semibold truncate ${t.textPrimary}`}>{f.value}</span>
              </div>
            ))}
          </div>
          <p className={`inline-flex items-start gap-1.5 text-[11px] ${t.textSecondary}`}>
            <ShieldCheck className="mt-0.5 w-3.5 h-3.5 shrink-0 text-emerald-400" />
            All privileged operations are enforced server-side by Firestore Security Rules.
          </p>
        </div>

        <div className={`${t.card} p-4 space-y-2.5`}>
          <h3 className={`text-sm font-bold flex items-center gap-2 ${t.textPrimary}`}>
            <Sliders className="w-4 h-4 text-emerald-400" />
            Platform & LiveKit Configuration
          </h3>
          <p className={`text-xs ${t.textSecondary}`}>
            • Max guest seats per live room: <strong>8, 14 or 20</strong>
          </p>
          <p className={`text-xs ${t.textSecondary}`}>
            • Real-money payments: <strong>Disabled (Virtual Economy Only)</strong>
          </p>
          <p className={`text-xs ${t.textSecondary}`}>
            • LiveKit / OpenVidu secrets: <strong>Server-side only (never exposed to client)</strong>
          </p>
        </div>
      </div>
    </div>
  );
};
