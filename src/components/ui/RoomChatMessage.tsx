import React from 'react';
import { Moon } from 'lucide-react';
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
        MENTION_RE.test(part) ? (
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
      className="inline-flex h-4 shrink-0 items-center gap-0.5 rounded-lg px-1.5 align-middle"
      style={{ background, boxShadow: '0 1px 3px rgba(0,0,0,0.45)' }}
    >
      <Moon className="h-2 w-2 text-white" strokeWidth={2.5} />
      <span className="text-[10px] font-bold leading-none text-white tabular-nums">{lv}</span>
    </span>
  );
}

/** Green role/club tag (AGENT / SVIP). */
export function RoleTag({ accountType }: { accountType: RoomComment['accountType'] }) {
  if (accountType === 'USER') return null;
  return (
    <span
      className="inline-flex h-4 shrink-0 items-center rounded-md px-1.5 align-middle"
      style={{ background: '#22C55E', boxShadow: '0 1px 3px rgba(0,0,0,0.4)' }}
    >
      <span className="text-[8.5px] font-black leading-none tracking-wide text-white">
        {accountType === 'SUPER_AGENT' ? 'SVIP' : 'AGENT'}
      </span>
    </span>
  );
}

interface RoomChatMessageProps {
  comment: RoomComment;
  /** Small overlay variant used in the multi-guest chat strip. */
  compact?: boolean;
}

/**
 * Live-room chat message renderer with the four visual variants:
 * A. standard chat (level badge + role tag + name + white text)
 * B. VIP highlighted bubble (purple/indigo gradient)
 * C. room join notice (dark pill, green level chip, ": Joined")
 * D. system / game-win broadcast (emerald box, gold prize)
 */
export const RoomChatMessage: React.FC<RoomChatMessageProps> = ({ comment, compact = false }) => {
  const isVip = comment.accountType !== 'USER';

  // ---- C. Room join notification -------------------------------------------
  if (comment.kind === 'join') {
    return (
      <div
        dir="auto"
        className="inline-flex w-fit max-w-full items-center gap-1.5 rounded-[10px] px-2 py-[3px]"
        style={{ background: 'rgba(0, 0, 0, 0.35)' }}
      >
        {comment.level ? (
          <span
            className="inline-flex h-4 shrink-0 items-center gap-0.5 rounded-md px-1.5"
            style={{ background: '#16A34A' }}
          >
            <span className="text-[9px] font-bold leading-none text-white">▲</span>
            <span className="text-[10px] font-bold leading-none text-white tabular-nums">
              {comment.level}
            </span>
          </span>
        ) : null}
        <span
          className="truncate text-xs font-semibold"
          style={{ color: '#CBD5E1', textShadow: TEXT_SHADOW }}
        >
          {comment.displayName}
        </span>
        <span className="shrink-0 text-xs" style={{ color: '#94A3B8' }}>
          : Joined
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
          className="w-fit max-w-full rounded-lg px-2.5 py-1.5"
          style={{ background: 'rgba(6, 78, 59, 0.65)', border: '1px solid #4ADE80' }}
        >
          <p className="text-xs leading-snug" style={{ textShadow: TEXT_SHADOW }}>
            <span className="font-semibold" style={{ color: '#FDBA74' }}>
              {winner}
            </span>{' '}
            <span style={{ color: '#E2E8F0' }}>{middle}</span>{' '}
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
        className="w-fit max-w-full rounded-lg px-2.5 py-1.5"
        style={{ background: 'rgba(6, 78, 59, 0.65)', border: '1px solid #4ADE80' }}
      >
        <p className="text-xs leading-snug" style={{ color: '#E2E8F0', textShadow: TEXT_SHADOW }}>
          {comment.text}
        </p>
      </div>
    );
  }

  // ---- A/B. Standard + VIP chat ---------------------------------------------
  const gift = comment.isGiftEvent ? (
    comment.giftAmount ? (
      <span
        className="ml-1 inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-400/25 px-1.5 py-px align-middle text-[9px] font-bold text-amber-200 tabular-nums"
        title={`${comment.giftName ?? 'Gift'} — ${formatCompact(comment.giftAmount)}`}
      >
        🎁 {formatCompact(comment.giftAmount)}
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
        className="mr-0.5 inline-block max-w-[110px] truncate align-middle text-[13px] font-semibold"
        style={{
          color: isVip ? '#FDE047' : '#93C5FD',
          textShadow: TEXT_SHADOW,
        }}
      >
        {comment.displayName}
      </span>
      <span className="mr-1 inline-block align-middle text-[13px] font-semibold" style={{ color: '#E2E8F0', textShadow: TEXT_SHADOW }}>
        :
      </span>
      {comment.isGiftEvent && comment.giftId ? null : null}
      <span
        dir="auto"
        className="align-middle text-[13px] font-medium leading-[1.35]"
        style={{
          color: '#FFFFFF',
          textShadow: isVip ? `${TEXT_SHADOW}, 0 0 8px rgba(255,255,255,0.25)` : TEXT_SHADOW,
        }}
      >
        <TextWithMentions text={comment.text} />
      </span>
      {gift}
    </>
  );

  if (isVip) {
    // ---- B. VIP highlighted bubble -------------------------------------------
    return (
      <div
        dir="auto"
        className="w-fit max-w-full rounded-[10px]"
        style={{
          background: 'linear-gradient(90deg, rgba(109, 40, 217, 0.75), rgba(76, 29, 149, 0.65))',
          border: '1px solid rgba(196, 181, 253, 0.4)',
          padding: '6px 10px',
        }}
      >
        {body}
      </div>
    );
  }

  // ---- A. Standard message ---------------------------------------------------
  return (
    <div
      dir="auto"
      className="w-fit max-w-full rounded-xl px-2 py-1"
      style={{ background: compact ? 'rgba(0,0,0,0.22)' : 'rgba(0, 0, 0, 0.28)' }}
    >
      {body}
    </div>
  );
};
