import React from 'react';
import { Gift, Moon } from 'lucide-react';
import type { RoomComment } from '../../types/app';
import { formatCompact } from '../../lib/compactNumber';

const TEXT_SHADOW = '0 1px 2px rgba(0, 0, 0, 0.8)';

/** @mention tokens (latin + bengali + arabic + cjk word chars). */
const MENTION_RE = /(@[\p{L}\p{N}_]+)/gu;

function TextWithMentions({ text }: { text: string }) {
  const parts = text.split(MENTION_RE);
  return (
    <>
      {parts.map((part, i) =>
        part.startsWith('@') ? (
          <span
            key={i}
            className="font-semibold"
            style={{ color: '#38BDF8', textShadow: '0 0 6px rgba(56, 189, 248, 0.45)' }}
          >
            {part}
          </span>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        )
      )}
    </>
  );
}

/** Inline honor-level pill: gold at low levels, coral at high ones. */
export function LevelBadge({ level }: { level: number }) {
  const lv = Math.max(1, Math.floor(level));
  const background =
    lv < 10
      ? 'linear-gradient(90deg, #F59E0B, #FBBF24)'
      : lv < 20
        ? 'linear-gradient(90deg, #FB923C, #F43F5E)'
        : 'linear-gradient(90deg, #F43F5E, #E11D48)';
  return (
    <span
      className="inline-flex h-[14px] shrink-0 items-center gap-0.5 rounded-md px-1 align-middle ring-1 ring-white/25"
      style={{ background, boxShadow: '0 1px 3px rgba(0,0,0,0.45)' }}
    >
      <Moon className="h-[9px] w-[9px] text-[var(--text-primary)]" strokeWidth={2.5} />
      <span className="text-[9px] font-bold leading-none text-[var(--text-primary)] tabular-nums">{lv}</span>
    </span>
  );
}

/** Green agent tag. */
export function RoleTag({ accountType }: { accountType: RoomComment['accountType'] }) {
  if (accountType !== 'AGENT') return null;
  return (
    <span
      className="inline-flex h-[13px] shrink-0 items-center rounded px-1 align-middle"
      style={{ background: '#22C55E', boxShadow: '0 1px 3px rgba(0,0,0,0.4)' }}
    >
      <span className="text-[7.5px] font-black leading-none tracking-wide text-[var(--text-primary)]">AGENT</span>
    </span>
  );
}

interface RoomChatMessageProps {
  comment: RoomComment;
  /** Opens the same profile card/drawer used for seated users. */
  onOpenUserProfile?: (comment: RoomComment) => void;
}

/**
 * Live-room chat message renderer with the four visual variants:
 * A. standard chat (level badge + role tag + name + white text)
 * B. VIP highlighted bubble (purple/indigo gradient)
 * C. room join notice (dark pill, green level chip, ": Joined")
 * D. system / game-win broadcast (emerald box, gold prize)
 */
export const RoomChatMessage: React.FC<RoomChatMessageProps> = ({
  comment,
  onOpenUserProfile,
}) => {
  const isVip = comment.accountType !== 'USER';

  // ---- C. Room join notification -------------------------------------------
  if (comment.kind === 'join') {
    return (
      <div
        dir="auto"
        className="inline-flex w-fit max-w-full items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/0.06] px-2 py-0.5 backdrop-blur-sm"
      >
        {comment.level ? (
          <span
            className="inline-flex h-[14px] shrink-0 items-center gap-0.5 rounded-full bg-gradient-to-r from-emerald-500 to-green-600 px-1 ring-1 ring-white/25 shadow-[0_2px_6px_-2px_rgba(16,185,129,0.85)]"
          >
            <span className="text-[8px] font-bold leading-none text-[var(--text-primary)]">▲</span>
            <span className="text-[9px] font-bold leading-none text-[var(--text-primary)] tabular-nums">
              {comment.level}
            </span>
          </span>
        ) : null}
        {onOpenUserProfile ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenUserProfile(comment);
            }}
            className="max-w-full truncate text-left text-[11px] font-semibold text-[#CBD5E1] hover:underline active:opacity-80 focus:outline-none focus-visible:underline touch-manipulation"
            style={{ textShadow: TEXT_SHADOW }}
          >
            {comment.displayName}
          </button>
        ) : (
          <span
            className="truncate text-[11px] font-semibold text-[#CBD5E1]"
            style={{ textShadow: TEXT_SHADOW }}
          >
            {comment.displayName}
          </span>
        )}
        <span className="shrink-0 text-[10px] text-[#94A3B8]">
          joined
        </span>
      </div>
    );
  }

  // ---- D. System / game-win broadcast box -----------------------------------
  if (comment.kind === 'system') {
    // Structured form: "Winner|won in Golden Flower|4,050,000 diamonds — Go and see >>"
    const parts = comment.text.split('|');
    if (parts.length >= 3) {
      const [winner, middle, prize] = parts;
      return (
        <div
          dir="auto"
          className="w-fit max-w-full"
        >
          <p className="text-xs leading-snug" style={{ textShadow: TEXT_SHADOW }}>
            <span className="font-semibold text-orange-300">
              {winner}
            </span>{' '}
            <span className="text-[#E2E8F0]">{middle}</span>{' '}
            <span className="font-semibold" style={{ color: '#FDE047' }}>
              {prize}
            </span>
          </p>
        </div>
      );
    }
    return (
      <div
        dir="auto"
        className="w-fit max-w-full"
      >
        <p className="text-xs leading-snug text-[#E2E8F0]" style={{ textShadow: TEXT_SHADOW }}>
          {comment.text}
        </p>
      </div>
    );
  }

  // ---- A/B. Standard + VIP chat ---------------------------------------------
  const gift = comment.isGiftEvent ? (
    comment.giftAmount ? (
      <span
        className="ml-1 inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-400/10 px-1.5 py-px align-middle text-[9px] font-bold text-amber-200 tabular-nums"
        title={`${comment.giftName ?? 'Gift'} — ${formatCompact(comment.giftAmount)}`}
      >
        <Gift className="h-2.5 w-2.5" aria-hidden="true" />
        {formatCompact(comment.giftAmount)}
      </span>
    ) : null
  ) : null;

  const body = (
    <>
      {comment.level ? (
        <span className="mr-1 inline-flex align-middle">
          <LevelBadge level={comment.level} />
        </span>
      ) : null}
      <span className="mr-1 inline-flex align-middle">
        <RoleTag accountType={comment.accountType} />
      </span>
      <span
        className="mr-1 inline-block max-w-[96px] truncate align-middle rounded-md px-1 py-px text-[11.5px] font-bold"
        style={{
          color: isVip ? '#FDE047' : '#93C5FD',
          background: isVip ? 'rgba(253,224,71,0.12)' : 'rgba(147,197,253,0.12)',
          textShadow: TEXT_SHADOW,
        }}
      >
        {comment.displayName}
      </span>
      <span className="mr-1 inline-block align-middle text-[12px] font-medium text-[var(--text-primary)]/40">
        :
      </span>
      <span
        dir="auto"
        className="align-middle text-[12px] font-medium leading-[1.4] text-[var(--text-primary)]"
        style={{ textShadow: TEXT_SHADOW }}
      >
        <TextWithMentions text={comment.text} />
      </span>
      {gift}
    </>
  );

  if (isVip) {
    // ---- B. VIP highlighted bubble -------------------------------------------
    return (
      <div dir="auto" className="w-fit max-w-full py-0.5">
        {body}
      </div>
    );
  }

  // ---- A. Standard message ---------------------------------------------------
  return (
    <div dir="auto" className="w-fit max-w-full py-0.5">
      {body}
    </div>
  );
};
