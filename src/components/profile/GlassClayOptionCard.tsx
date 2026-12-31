import React from "react";
import { OptionTileSpec } from "./optionTilesData";

interface GlassClayOptionCardProps {
  item: OptionTileSpec;
  isDark: boolean;
  onClick?: () => void;
}

function renderGlyph(key: OptionTileSpec["key"], topGrad: string, bottomGrad: string) {
  switch (key) {
    case "reward":
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 drop-shadow-[0_4px_6px_rgba(0,0,0,0.22)]">
          <defs>
            <linearGradient id="g-rew-top" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFA480" />
              <stop offset="100%" stopColor="#FF5733" />
            </linearGradient>
            <linearGradient id="g-rew-rib" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFE082" />
              <stop offset="100%" stopColor="#FFB300" />
            </linearGradient>
          </defs>
          <path d="M32 18c-3-6-11-8-14-4s-1 10 8 11h6zm0 0c3-6 11-8 14-4s1 10-8 11h-6z" fill="url(#g-rew-rib)" />
          <rect x="12" y="23" width="40" height="9" rx="3" fill="url(#g-rew-top)" stroke="rgba(255,255,255,0.65)" strokeWidth="1.2" />
          <rect x="15" y="32" width="34" height="22" rx="4" fill="url(#g-rew-top)" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
          <rect x="29" y="23" width="6" height="31" fill="url(#g-rew-rib)" />
          <rect x="15" y="32" width="34" height="4" fill="url(#g-rew-rib)" />
        </svg>
      );
    case "rank":
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 drop-shadow-[0_4px_6px_rgba(0,0,0,0.22)]">
          <defs>
            <linearGradient id="g-rank" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFF0A8" />
              <stop offset="55%" stopColor="#FFC107" />
              <stop offset="100%" stopColor="#E68A00" />
            </linearGradient>
          </defs>
          <path d="M18 14h28v13c0 8-6 14-14 14s-14-6-14-14V14z" fill="url(#g-rank)" stroke="rgba(255,255,255,0.7)" strokeWidth="1.2" />
          <path d="M18 18h-5c0 8 3 12 7 13" fill="none" stroke="url(#g-rank)" strokeWidth="4" strokeLinecap="round" />
          <path d="M46 18h5c0 8-3 12-7 13" fill="none" stroke="url(#g-rank)" strokeWidth="4" strokeLinecap="round" />
          <rect x="29" y="41" width="6" height="8" fill="url(#g-rank)" />
          <rect x="21" y="49" width="22" height="5" rx="2.5" fill="url(#g-rank)" />
        </svg>
      );
    case "level":
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 drop-shadow-[0_4px_6px_rgba(0,0,0,0.22)]">
          <defs>
            <linearGradient id="g-lvl" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#A7F3D0" />
              <stop offset="55%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#047857" />
            </linearGradient>
          </defs>
          <path d="M32 10L48 16v14c0 11-7 19-16 23-9-4-16-12-16-23V16l16-6z" fill="url(#g-lvl)" stroke="rgba(255,255,255,0.75)" strokeWidth="1.3" />
          <path d="M23 32l6 6 12-12" fill="none" stroke="#FFFFFF" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "games":
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 drop-shadow-[0_4px_6px_rgba(0,0,0,0.22)]">
          <defs>
            <linearGradient id="g-game" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#A5F3FC" />
              <stop offset="55%" stopColor="#06B6D4" />
              <stop offset="100%" stopColor="#0E7490" />
            </linearGradient>
          </defs>
          <rect x="11" y="21" width="42" height="24" rx="12" fill="url(#g-game)" stroke="rgba(255,255,255,0.75)" strokeWidth="1.2" />
          <path d="M22 29v8M18 33h8" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="40" cy="30" r="2.5" fill="#FFFFFF" />
          <circle cx="45" cy="35" r="2.5" fill="#FFFFFF" />
        </svg>
      );
    case "invite":
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 drop-shadow-[0_4px_6px_rgba(0,0,0,0.22)]">
          <defs>
            <linearGradient id="g-inv" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#99F6E4" />
              <stop offset="55%" stopColor="#14B8A6" />
              <stop offset="100%" stopColor="#0F766E" />
            </linearGradient>
          </defs>
          <path d="M52 14L13 29l14 6 4 14 7-9 10 8 4-33z" fill="url(#g-inv)" stroke="rgba(255,255,255,0.75)" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    case "wallet":
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 drop-shadow-[0_4px_6px_rgba(0,0,0,0.22)]">
          <defs>
            <linearGradient id="g-wal" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FED7AA" />
              <stop offset="55%" stopColor="#F97316" />
              <stop offset="100%" stopColor="#C2410C" />
            </linearGradient>
          </defs>
          <rect x="12" y="18" width="40" height="30" rx="7" fill="url(#g-wal)" stroke="rgba(255,255,255,0.7)" strokeWidth="1.2" />
          <rect x="36" y="28" width="16" height="11" rx="5" fill="#FFEDD5" stroke="#EA580C" strokeWidth="1.5" />
          <circle cx="42" cy="33.5" r="2.2" fill="#EA580C" />
        </svg>
      );
    case "deposit":
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 drop-shadow-[0_4px_6px_rgba(0,0,0,0.22)]">
          <defs>
            <linearGradient id="g-dep" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#BAE6FD" />
              <stop offset="55%" stopColor="#0EA5E9" />
              <stop offset="100%" stopColor="#0369A1" />
            </linearGradient>
          </defs>
          <rect x="11" y="18" width="42" height="28" rx="6" fill="url(#g-dep)" stroke="rgba(255,255,255,0.75)" strokeWidth="1.2" />
          <rect x="11" y="24" width="42" height="6" fill="rgba(255,255,255,0.45)" />
          <rect x="17" y="36" width="12" height="4" rx="2" fill="#FFFFFF" />
        </svg>
      );
    case "store":
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 drop-shadow-[0_4px_6px_rgba(0,0,0,0.22)]">
          <defs>
            <linearGradient id="g-str" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#C7D2FE" />
              <stop offset="55%" stopColor="#4F46E5" />
              <stop offset="100%" stopColor="#3730A3" />
            </linearGradient>
          </defs>
          <path d="M14 17h36l4 10H10l4-10z" fill="url(#g-str)" stroke="rgba(255,255,255,0.75)" strokeWidth="1.2" strokeLinejoin="round" />
          <rect x="14" y="27" width="36" height="22" rx="4" fill="url(#g-str)" stroke="rgba(255,255,255,0.55)" strokeWidth="1.2" />
          <rect x="27" y="35" width="10" height="14" rx="2" fill="#EEF2FF" />
        </svg>
      );
    case "my_agency":
    case "agent_list":
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 drop-shadow-[0_4px_6px_rgba(0,0,0,0.22)]">
          <defs>
            <linearGradient id={`g-${key}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#A7F3D0" />
              <stop offset="55%" stopColor="#0D9488" />
              <stop offset="100%" stopColor="#115E59" />
            </linearGradient>
          </defs>
          <circle cx="25" cy="24" r="7" fill={`url(#g-${key})`} stroke="rgba(255,255,255,0.75)" strokeWidth="1.2" />
          <path d="M13 46c0-7 5.5-12 12-12s12 5 12 12" fill={`url(#g-${key})`} stroke="rgba(255,255,255,0.65)" strokeWidth="1.2" />
          <circle cx="40" cy="26" r="5.5" fill="#FFFFFF" fillOpacity="0.88" />
          <path d="M34 46c0-5.5 4-9.5 8.5-9.5 4.8 0 8.5 4 8.5 9.5" fill="#FFFFFF" fillOpacity="0.82" />
        </svg>
      );
    case "coins_trading":
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 drop-shadow-[0_4px_6px_rgba(0,0,0,0.22)]">
          <circle cx="24" cy="36" r="13" fill="#F59E0B" stroke="rgba(255,255,255,0.75)" strokeWidth="1.4" />
          <circle cx="39" cy="25" r="13" fill="#FDE047" stroke="rgba(255,255,255,0.85)" strokeWidth="1.4" />
          <path d="M39 18v14M35 22c0-2 8-2 8 1s-8 2-8 5 8 2 8 0" fill="none" stroke="#B45309" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case "my_host":
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 drop-shadow-[0_4px_6px_rgba(0,0,0,0.22)]">
          <defs>
            <linearGradient id="g-mic" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#BBF7D0" />
              <stop offset="55%" stopColor="#22C55E" />
              <stop offset="100%" stopColor="#15803D" />
            </linearGradient>
          </defs>
          <rect x="24" y="13" width="16" height="25" rx="8" fill="url(#g-mic)" stroke="rgba(255,255,255,0.75)" strokeWidth="1.3" />
          <path d="M18 30a14 14 0 0028 0M32 44v9M24 53h16" fill="none" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    case "invite_agent":
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 drop-shadow-[0_4px_6px_rgba(0,0,0,0.22)]">
          <defs>
            <linearGradient id="g-inv-ag" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#BFDBFE" />
              <stop offset="55%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>
          </defs>
          <circle cx="27" cy="24" r="8" fill="url(#g-inv-ag)" stroke="rgba(255,255,255,0.75)" strokeWidth="1.3" />
          <path d="M14 47c0-7.5 6-13 13-13s13 5.5 13 13" fill="url(#g-inv-ag)" stroke="rgba(255,255,255,0.65)" strokeWidth="1.3" />
          <path d="M47 22v10M42 27h10" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    case "agent_ranking":
    default:
      return (
        <svg viewBox="0 0 64 64" className="w-11 h-11 drop-shadow-[0_4px_6px_rgba(0,0,0,0.22)]">
          <defs>
            <linearGradient id="g-rk-bar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#86EFAC" />
              <stop offset="100%" stopColor="#16A34A" />
            </linearGradient>
          </defs>
          <rect x="15" y="36" width="8" height="14" rx="2.5" fill="url(#g-rk-bar)" />
          <rect x="28" y="28" width="8" height="22" rx="2.5" fill="url(#g-rk-bar)" />
          <rect x="41" y="20" width="8" height="30" rx="2.5" fill="url(#g-rk-bar)" />
          <path d="M16 26l12-8 10 5 12-10M44 13h6v6" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}

export const GlassClayOptionCard: React.FC<GlassClayOptionCardProps> = ({
  item,
  isDark,
  onClick,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        background: isDark ? item.darkTileBg : item.lightTileBg,
      }}
      className={`group w-full rounded-[22px] p-3 flex flex-col items-center justify-center gap-2 transition-transform duration-150 active:scale-[0.97] border ${
        isDark
          ? "border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
          : "border-black/[0.05] shadow-[0_6px_16px_-6px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.85)]"
      }`}
    >
      <div
        style={{
          boxShadow: isDark
            ? `0 8px 18px -4px ${item.glowColor}, inset 0 1.5px 1px rgba(255,255,255,0.28)`
            : `0 10px 20px -6px ${item.glowColor}, inset 0 2px 1.5px rgba(255,255,255,0.85)`,
        }}
        className="w-16 h-16 rounded-[20px] flex items-center justify-center relative overflow-hidden bg-[var(--bg-surface)]/30] dark:bg-[var(--bg-surface)]/0.06] backdrop-blur-md"
      >
        <div className="pointer-events-none absolute inset-x-1 top-0.5 h-5 rounded-t-[16px] bg-gradient-to-b from-[var(--bg-surface)]/55 to-transparent" />
        {renderGlyph(item.key, item.glossTopGradient, item.glossBottomGradient)}
      </div>
      <span
        className={`text-[13px] font-semibold tracking-[-0.01em] text-center leading-tight ${
          isDark ? "text-slate-100" : "text-slate-800"
        }`}
      >
        {item.label}
      </span>
    </button>
  );
};
