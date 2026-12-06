import { formatCompactNumber } from '../../lib/formatCompact';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Coins, Gem, ReceiptText, ShoppingBag, Sparkles, Image, Check, Crown } from 'lucide-react';
import { WalletTransaction } from '../../types/app';
import {
  PROFILE_FRAMES,
  LEGACY_FRAMES,
  FRAME_CHANGE_EVENT,
  addOwnedFrame,
  getEquippedFrame,
  getOwnedFrames,
  isFrameOwned,
  setEquippedFrame,
} from '../../data/profileFrames';
import { gameCoinDebit, updateUserCosmetics } from '../../lib/firestoreService';
import { FRAME_DESIGNS } from '../../data/generatedFrames';
import {
  PROFILE_NAME_FRAMES,
  NAME_FRAME_CHANGE_EVENT,
  addOwnedNameFrame,
  getEquippedNameFrame,
  getNameFramesOwned,
  isNameFrameOwned,
  setEquippedNameFrame,
} from '../../data/profileNameFrames';
import { ProfileFrameOverlay } from '../ui/ProfileFrameOverlay';
import { ProfileNamePlate } from '../ui/ProfileNamePlate';
import { Avatar } from '../ui/Avatar';

const NAME_DESIGN_FILTERS = Array.from(
  new Map(
    PROFILE_NAME_FRAMES.filter((f) => f.id.endsWith('_1')).map((f) => {
      const key = f.id.slice(6, -2);
      return [key, { key, name: f.name.replace(/\s+I$/, ''), accent: f.accent }];
    })
  ).values()
);

interface StoreViewProps {
  coinBalance: number;
  diamondBalance: number;
  transactions?: WalletTransaction[];
  currentUser?: {
    uid: string;
    displayName?: string;
    avatarColor?: string;
    avatarUrl?: string;
    frameId?: string;
    nameFrameId?: string;
    ownedFrameIds?: string[];
    ownedNameFrameIds?: string[];
  } | null;
  onBack: () => void;
  onToast?: (title: string, desc?: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

const FRAME_REASON_PREFIX = 'Profile frame: ';
const NAME_FRAME_REASON_PREFIX = 'Profile name frame: ';

export const StoreView: React.FC<StoreViewProps> = ({
  coinBalance,
  diamondBalance,
  transactions = [],
  currentUser,
  onBack,
  onToast,
}) => {
  const uid = currentUser?.uid ?? 'guest';
  const [storeMode, setStoreMode] = useState<'BUY' | 'MY'>('BUY');
  const [tab, setTab] = useState<'ORDERS' | 'FRAMES' | 'NAMES'>('FRAMES');
  const [owned, setOwned] = useState<string[]>(() => getOwnedFrames(uid));
  const [equipped, setEquipped] = useState<string>(() => getEquippedFrame(uid));
  const [nameOwned, setNameOwned] = useState<string[]>(() => getNameFramesOwned(uid));
  const [nameEquipped, setNameEquipped] = useState<string>(() => getEquippedNameFrame(uid));
  const [busy, setBusy] = useState<string | null>(null);
  const [frameFilter, setFrameFilter] = useState<string>('all');
  const [nameFilter, setNameFilter] = useState<string>('all');

  const ownedFrameIds = Array.from(new Set([...owned, ...(currentUser?.ownedFrameIds ?? [])]));
  const ownedNameFrameIds = Array.from(new Set([...nameOwned, ...(currentUser?.ownedNameFrameIds ?? [])]));
  const ownedLegacyFrames = LEGACY_FRAMES.filter((f) => ownedFrameIds.includes(f.id));
  const allOwnedFrames = [...PROFILE_FRAMES, ...ownedLegacyFrames].filter((f) =>
    ownedFrameIds.includes(f.id)
  );

  const visibleFrames =
    storeMode === 'MY'
      ? allOwnedFrames.filter((f) => frameFilter === 'all' || f.id.startsWith(`art_${frameFilter}_`))
      : frameFilter === 'all'
        ? PROFILE_FRAMES
        : PROFILE_FRAMES.filter((f) => f.id.startsWith(`art_${frameFilter}_`));

  const visibleNameFrames =
    storeMode === 'MY'
      ? PROFILE_NAME_FRAMES.filter(
          (f) => ownedNameFrameIds.includes(f.id) && (nameFilter === 'all' || f.id.startsWith(`plate_${nameFilter}_`))
        )
      : nameFilter === 'all'
        ? PROFILE_NAME_FRAMES
        : PROFILE_NAME_FRAMES.filter((f) => f.id.startsWith(`plate_${nameFilter}_`));

  const nameCards =
    nameFilter === 'all'
      ? [
          { id: 'none', name: 'No Name Frame', price: 0, image: '', accent: '#64748B', filter: undefined },
          ...visibleNameFrames,
        ]
      : visibleNameFrames;

  const orders = transactions.filter((tx) => tx.direction === 'DEBIT');

  const refresh = useCallback(() => {
    setOwned(getOwnedFrames(uid));
    setEquipped(getEquippedFrame(uid));
    setNameOwned(getNameFramesOwned(uid));
    setNameEquipped(getEquippedNameFrame(uid));
  }, [uid]);

  useEffect(() => {
    refresh();
    const handler = () => refresh();
    window.addEventListener(FRAME_CHANGE_EVENT, handler);
    window.addEventListener(NAME_FRAME_CHANGE_EVENT, handler);
    return () => {
      window.removeEventListener(FRAME_CHANGE_EVENT, handler);
      window.removeEventListener(NAME_FRAME_CHANGE_EVENT, handler);
    };
  }, [refresh]);

  // Re-grant frames the user already paid for by reading the wallet ledger.
  // This recovers purchases made before ownership was stored on the profile.
  const reconcilePurchases = useCallback(() => {
    if (!currentUser) return;
    let changed = false;
    transactions.forEach((tx) => {
      if (tx.direction !== 'DEBIT') return;
      const reason = typeof tx.reason === 'string' ? tx.reason : '';
      if (reason.startsWith(FRAME_REASON_PREFIX)) {
        const name = reason.slice(FRAME_REASON_PREFIX.length).trim();
        const frame = [...PROFILE_FRAMES, ...LEGACY_FRAMES].find((f) => f.name === name);
        if (frame && !isFrameOwned(uid, frame.id)) {
          addOwnedFrame(uid, frame.id);
          changed = true;
        }
        return;
      }
      if (reason.startsWith(NAME_FRAME_REASON_PREFIX)) {
        const name = reason.slice(NAME_FRAME_REASON_PREFIX.length).trim();
        const frame = PROFILE_NAME_FRAMES.find((f) => f.name === name);
        if (frame && !isNameFrameOwned(uid, frame.id)) {
          addOwnedNameFrame(uid, frame.id);
          changed = true;
        }
      }
    });
    if (changed) refresh();
  }, [currentUser, transactions, uid, refresh]);

  useEffect(() => {
    reconcilePurchases();
  }, [reconcilePurchases]);

  // One-time migration: push local ownership/equipped state to the profile so
  // it survives reinstall. Firestore is now the permanent copy.
  const persistedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentUser || persistedRef.current === uid) return;
    persistedRef.current = uid;

    const localOwned = getOwnedFrames(uid);
    const localNameOwned = getNameFramesOwned(uid);
    const serverOwned = currentUser.ownedFrameIds ?? [];
    const serverNameOwned = currentUser.ownedNameFrameIds ?? [];
    const localEquipped = getEquippedFrame(uid);
    const localNameEquipped = getEquippedNameFrame(uid);
    const hasLocalOnlyOwnership =
      localOwned.some((id) => id !== 'none' && !serverOwned.includes(id)) ||
      localNameOwned.some((id) => id !== 'none' && !serverNameOwned.includes(id));
    const hasLocalEquipChange =
      localEquipped !== (currentUser.frameId || 'none') ||
      localNameEquipped !== (currentUser.nameFrameId || 'none');

    if (!hasLocalOnlyOwnership && !hasLocalEquipChange) return;

    void updateUserCosmetics(uid, {
      ownedFrameIds: Array.from(new Set([...localOwned, ...serverOwned])),
      ownedNameFrameIds: Array.from(new Set([...localNameOwned, ...serverNameOwned])),
      frameId: localEquipped,
      nameFrameId: localNameEquipped,
    }).catch(() => {
      /* retry on the next Store open */
    });
  }, [currentUser, uid]);

  const equip = (frameId: string) => {
    setEquippedFrame(uid, frameId);
    setEquipped(frameId);
    if (currentUser) {
      void updateUserCosmetics(uid, { frameId }).catch(() => {
        /* local equip still applies */
      });
    }
    onToast?.('Frame applied', 'Your profile frame has been updated.', 'success');
  };

  const buyFrame = async (frameId: string, price: number, name: string) => {
    if (!currentUser) {
      onToast?.('Sign in required', 'Sign in to buy profile frames.', 'warning');
      return;
    }
    if (frameId === 'none' || ownedFrameIds.includes(frameId)) {
      equip(frameId);
      return;
    }
    if (coinBalance < price) {
      onToast?.('Not enough Coins', `You need ${price.toLocaleString()} Coins for ${name}.`, 'warning');
      return;
    }
    setBusy(frameId);
    try {
      await gameCoinDebit(uid, price, `${FRAME_REASON_PREFIX}${name}`, `frame_${frameId}_${uid}`);
      addOwnedFrame(uid, frameId);
      setEquippedFrame(uid, frameId);
      setOwned(getOwnedFrames(uid));
      setEquipped(frameId);
      void updateUserCosmetics(uid, {
        frameId,
        ownedFrameIds: getOwnedFrames(uid),
      }).catch(() => {
        /* local purchase still valid; retried on next Store open */
      });
      onToast?.('Frame purchased', `${name} unlocked and applied to your profile.`, 'success');
    } catch (err) {
      onToast?.('Purchase failed', err instanceof Error ? err.message : 'Unable to buy frame.', 'warning');
    } finally {
      setBusy(null);
    }
  };

  const equipName = (frameId: string) => {
    setEquippedNameFrame(uid, frameId);
    setNameEquipped(frameId);
    if (currentUser) {
      void updateUserCosmetics(uid, { nameFrameId: frameId }).catch(() => {
        /* local equip still applies */
      });
    }
    onToast?.('Name frame applied', 'Your profile name plate has been updated.', 'success');
  };

  const buyNameFrame = async (frameId: string, price: number, name: string) => {
    if (!currentUser) {
      onToast?.('Sign in required', 'Sign in to buy name frames.', 'warning');
      return;
    }
    if (frameId === 'none' || ownedNameFrameIds.includes(frameId)) {
      equipName(frameId);
      return;
    }
    if (coinBalance < price) {
      onToast?.('Not enough Coins', `You need ${price.toLocaleString()} Coins for ${name}.`, 'warning');
      return;
    }
    setBusy(frameId);
    try {
      await gameCoinDebit(uid, price, `${NAME_FRAME_REASON_PREFIX}${name}`, `nameframe_${frameId}_${uid}`);
      addOwnedNameFrame(uid, frameId);
      setEquippedNameFrame(uid, frameId);
      setNameOwned(getNameFramesOwned(uid));
      setNameEquipped(frameId);
      void updateUserCosmetics(uid, {
        nameFrameId: frameId,
        ownedNameFrameIds: getNameFramesOwned(uid),
      }).catch(() => {
        /* local purchase still valid; retried on next Store open */
      });
      onToast?.('Name frame purchased', `${name} unlocked and applied to your profile name.`, 'success');
    } catch (err) {
      onToast?.('Purchase failed', err instanceof Error ? err.message : 'Unable to buy name frame.', 'warning');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to profile"
            className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 flex items-center justify-center text-white transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-amber-400" />
            <h1 className="font-display text-lg font-bold text-white">Store</h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs font-mono font-bold text-amber-300">
            <Coins className="w-3.5 h-3.5 text-amber-400" />
            <span>{formatCompactNumber(coinBalance)}</span>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/10 border border-sky-500/20 text-xs font-mono font-bold text-sky-300">
            <Gem className="w-3.5 h-3.5 text-sky-400" />
            <span>{formatCompactNumber(diamondBalance)}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-2xl border border-white/[0.08] bg-[#111420] p-1">
        {(
          [
            { id: 'BUY', label: 'Buy Store', icon: ShoppingBag },
            { id: 'MY', label: 'My Store', icon: Sparkles },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = storeMode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setStoreMode(item.id);
                setTab('FRAMES');
                setFrameFilter('all');
                setNameFilter('all');
              }}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold transition-colors ${
                active
                  ? 'bg-amber-500 text-[#0B0D14] shadow-lg shadow-amber-950/30'
                  : 'text-slate-400 hover:bg-white/[0.05] hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Store tabs */}
      <div className="flex gap-1.5 p-1 rounded-xl bg-[#111420] border border-white/[0.08] w-full sm:w-auto">
        {(
          [
            { id: 'FRAMES', label: 'Profile Frames', icon: Image },
            { id: 'NAMES', label: 'Name Frames', icon: Crown },
            ...(storeMode === 'BUY'
              ? ([{ id: 'ORDERS', label: 'Purchase History', icon: ReceiptText }] as const)
              : []),
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === item.id ? 'bg-amber-500 text-[#0B0D14] font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'ORDERS' && (
        <section className="space-y-2">
          <div className="rounded-2xl bg-[#111420] border border-white/[0.08] divide-y divide-white/[0.06] overflow-hidden">
            {orders.length === 0 ? (
              <div className="px-4 py-8 text-center space-y-1.5">
                <ReceiptText className="w-6 h-6 text-slate-500 mx-auto" />
                <p className="text-xs text-slate-400">No purchases in the loaded wallet history.</p>
              </div>
            ) : (
              orders.map((tx) => (
                <div key={tx.transactionId} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-200 truncate">{tx.reason}</p>
                    <p className="text-[10px] text-slate-500">
                      {tx.counterparty ? `${tx.counterparty} · ` : ''}
                      {tx.timestampLabel}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-rose-300 tabular-nums shrink-0">
                    -{tx.amount.toLocaleString()} {tx.currency === 'COIN' ? '🪙' : '💎'}
                  </span>
                </div>
              ))
            )}
          </div>
          <p className="text-[10px] text-slate-500 px-1">Purchases are recorded in your audited wallet ledger.</p>
        </section>
      )}

      {tab === 'FRAMES' && (
        <section className="space-y-3">
          <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {[
              { key: 'all', name: 'All', accent: '#F59E0B' },
              ...FRAME_DESIGNS,
            ].map((palette) => {
              const active = frameFilter === palette.key;
              return (
                <button
                  key={palette.key}
                  type="button"
                  onClick={() => setFrameFilter(palette.key)}
                  aria-pressed={active}
                  className={`flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold transition-all ${
                    active
                      ? 'border-transparent text-[#0B0D14]'
                      : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                  }`}
                  style={active ? { background: palette.accent } : undefined}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ background: active ? '#0B0D14' : palette.accent }}
                  />
                  {palette.name}
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between px-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
              {visibleFrames.length} frames
            </p>
            <p className="text-[10px] text-slate-500">
              {storeMode === 'BUY' ? 'Buy with Coins' : 'Apply an owned frame'}
            </p>
          </div>
          {storeMode === 'MY' && visibleFrames.length === 0 && (
            <div className="rounded-2xl border border-dashed border-white/10 px-4 py-8 text-center text-xs text-slate-400">
              No owned frames in this collection yet.
            </div>
          )}
          {storeMode === 'BUY' && ownedLegacyFrames.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setStoreMode('MY');
                setFrameFilter('all');
              }}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-left transition-colors hover:bg-emerald-500/15"
            >
              <span className="text-[11px] font-semibold text-emerald-200">
                You own {ownedLegacyFrames.length} earlier frame
                {ownedLegacyFrames.length === 1 ? '' : 's'} — find them in My Store.
              </span>
              <span className="shrink-0 text-[10px] font-black uppercase tracking-wider text-emerald-300">
                View
              </span>
            </button>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {visibleFrames.map((frame) => {
              const ownedFrame = frame.id === 'none' || ownedFrameIds.includes(frame.id);
              const isEquipped = equipped === frame.id;
              const affordable = coinBalance >= frame.price;
              const isBusy = busy === frame.id;
              const accent =
                frame.id === 'none'
                  ? '#64748B'
                  : frame.glow ??
                    frame.ring.match(/#[0-9A-Fa-f]{6}/g)?.slice(-1)[0] ??
                    '#8B5CF6';
              return (
                <div
                  key={frame.id}
                  className={`shimmer group relative overflow-hidden rounded-2xl border bg-[linear-gradient(160deg,#151A2B_0%,#0D1018_100%)] p-2.5 transition-all ${
                    isEquipped
                      ? 'border-amber-400/70 shadow-[0_0_0_1px_rgba(251,191,36,0.35),0_18px_40px_-24px_rgba(251,191,36,0.55)]'
                      : 'border-white/[0.07] hover:-translate-y-0.5 hover:border-white/20'
                  }`}
                >
                  <span
                    className="pointer-events-none absolute -top-10 left-1/2 h-24 w-24 -translate-x-1/2 rounded-full opacity-30 blur-2xl transition-opacity duration-300 group-hover:opacity-60"
                    style={{ background: accent }}
                    aria-hidden="true"
                  />
                  {isEquipped && (
                    <span className="absolute right-2 top-2 z-10 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-1.5 py-0.5 text-[8px] font-black tracking-wider text-[#1A1206]">
                      EQUIPPED
                    </span>
                  )}

                  <div
                    className="relative grid h-28 place-items-center overflow-hidden rounded-2xl border bg-[#090D16]"
                    style={{
                      borderColor: 'rgba(255,255,255,0.08)',
                      background: `radial-gradient(circle at 50% 42%, ${accent} 0%, transparent 62%), #090D16`,
                    }}
                  >
                    <span
                      className="pointer-events-none absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-25 blur-2xl transition-opacity duration-300 group-hover:opacity-45"
                      style={{ background: accent }}
                      aria-hidden="true"
                    />
                    <span
                      className="pointer-events-none absolute bottom-3 left-1/2 h-px w-16 -translate-x-1/2 rounded-full opacity-50 blur-[1px]"
                      style={{ background: accent }}
                      aria-hidden="true"
                    />
                    <div className="relative transition-transform duration-300 ease-out group-hover:-translate-y-1 group-hover:scale-[1.045]">
                      <Avatar
                        name={currentUser?.displayName ?? 'AddaBuzz'}
                        color={currentUser?.avatarColor}
                        src={currentUser?.avatarUrl}
                        size="lg"
                        className="border-2 border-white/20 shadow-[0_10px_24px_rgba(0,0,0,0.45)]"
                      />
                      <ProfileFrameOverlay frameId={frame.id} />
                    </div>
                  </div>

                  <div className="relative mt-2.5 min-w-0">
                    <p className="truncate text-[11px] font-bold text-white">{frame.name}</p>
                    {storeMode === 'MY' ? (
                      <p className="mt-0.5 flex items-center gap-1 text-[10px] font-bold text-emerald-300">
                        <Check className="h-3 w-3 shrink-0" />
                        {frame.id === 'none' ? 'Default' : 'Owned'}
                      </p>
                    ) : (
                      <p className="mt-0.5 flex items-center gap-1 text-[10px] font-mono font-bold text-amber-300">
                        <Coins className="h-3 w-3 shrink-0 text-amber-400" />
                        <span className="truncate">
                          {frame.price === 0 ? 'Free' : frame.price.toLocaleString()}
                        </span>
                        {ownedFrame && !isEquipped && frame.id !== 'none' && (
                          <span className="ml-auto shrink-0 text-[8px] font-sans font-black uppercase tracking-wider text-emerald-300">
                            Owned
                          </span>
                        )}
                      </p>
                    )}
                  </div>

                  {frame.id === 'none' ? (
                    <button
                      type="button"
                      onClick={() => equip('none')}
                      className="relative mt-2 w-full rounded-xl bg-white/[0.06] px-2.5 py-1.5 text-[10px] font-bold text-slate-200 ring-1 ring-white/10 transition-colors hover:bg-white/[0.12]"
                    >
                      {isEquipped ? 'Equipped' : 'Use'}
                    </button>
                  ) : ownedFrame ? (
                    <button
                      type="button"
                      onClick={() => equip(frame.id)}
                      disabled={isEquipped}
                      className="relative mt-2 inline-flex w-full items-center justify-center gap-1 rounded-xl bg-amber-500 px-2.5 py-1.5 text-[10px] font-bold text-[#0B0D14] transition-colors hover:bg-amber-400 disabled:opacity-60"
                    >
                      {isEquipped ? (<><Check className="w-3 h-3" />Equipped</>) : 'Apply'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void buyFrame(frame.id, frame.price, frame.name)}
                      disabled={isBusy || !affordable || !currentUser}
                      className={`relative mt-2 inline-flex w-full items-center justify-center gap-1 rounded-xl px-2.5 py-1.5 text-[10px] font-bold transition-all ${
                        affordable && currentUser
                          ? 'bg-gradient-to-r from-fuchsia-500 to-violet-600 text-white hover:opacity-90'
                          : 'bg-white/[0.05] text-slate-400 ring-1 ring-white/10'
                      } disabled:opacity-60`}
                    >
                      <Coins className="w-3 h-3" />
                      {isBusy ? 'Buying…' : affordable ? 'Buy' : 'Not enough'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {tab === 'NAMES' && (
        <section className="space-y-3">
          <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {[{ key: 'all', name: 'All', accent: '#F59E0B' }, ...NAME_DESIGN_FILTERS].map((design) => {
              const active = nameFilter === design.key;
              return (
                <button
                  key={design.key}
                  type="button"
                  onClick={() => setNameFilter(design.key)}
                  aria-pressed={active}
                  className={`flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold transition-all ${
                    active
                      ? 'border-transparent text-[#0B0D14]'
                      : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                  }`}
                  style={active ? { background: design.accent } : undefined}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ background: active ? '#0B0D14' : design.accent }}
                  />
                  {design.name}
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between px-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
              {visibleNameFrames.length} name frames
            </p>
            <p className="text-[10px] text-slate-500">
              {storeMode === 'BUY' ? 'Buy with Coins' : 'Apply an owned name frame'}
            </p>
          </div>
          {storeMode === 'MY' && visibleNameFrames.length === 0 && (
            <div className="rounded-2xl border border-dashed border-white/10 px-4 py-8 text-center text-xs text-slate-400">
              No owned name frames in this collection yet.
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {nameCards.map((frame) => {
              const isNone = frame.id === 'none';
              const ownedFrame = isNone || ownedNameFrameIds.includes(frame.id);
              const isEquipped = nameEquipped === frame.id;
              const affordable = coinBalance >= frame.price;
              const isBusy = busy === frame.id;
              const accent = frame.accent;
              return (
                <div
                  key={frame.id}
                  className={`shimmer group relative overflow-hidden rounded-2xl border bg-[linear-gradient(160deg,#151A2B_0%,#0D1018_100%)] p-2.5 transition-all ${
                    isEquipped
                      ? 'border-amber-400/70 shadow-[0_0_0_1px_rgba(251,191,36,0.35),0_18px_40px_-24px_rgba(251,191,36,0.55)]'
                      : 'border-white/[0.07] hover:-translate-y-0.5 hover:border-white/20'
                  }`}
                >
                  <span
                    className="pointer-events-none absolute -top-10 left-1/2 h-24 w-24 -translate-x-1/2 rounded-full opacity-30 blur-2xl transition-opacity duration-300 group-hover:opacity-60"
                    style={{ background: accent }}
                    aria-hidden="true"
                  />
                  {isEquipped && (
                    <span className="absolute right-2 top-2 z-10 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-1.5 py-0.5 text-[8px] font-black tracking-wider text-[#1A1206]">
                      EQUIPPED
                    </span>
                  )}

                  <div
                    className="relative grid h-24 place-items-center overflow-hidden rounded-xl border bg-[radial-gradient(circle_at_50%_35%,rgba(255,255,255,0.08),rgba(255,255,255,0.01)_62%)]"
                    style={{ borderColor: 'rgba(255,255,255,0.08)' }}
                  >
                    <ProfileNamePlate frameId={frame.id} className="w-[94%]">
                      <span className="truncate text-[15px] font-extrabold tracking-wide text-white">
                        {isNone ? 'Your Name' : (currentUser?.displayName ?? 'Your Name')}
                      </span>
                    </ProfileNamePlate>
                  </div>

                  <div className="relative mt-2.5 min-w-0">
                    <p className="truncate text-[11px] font-bold text-white">{frame.name}</p>
                    {storeMode === 'MY' ? (
                      <p className="mt-0.5 flex items-center gap-1 text-[10px] font-bold text-emerald-300">
                        <Check className="h-3 w-3 shrink-0" />
                        {isNone ? 'Default' : 'Owned'}
                      </p>
                    ) : (
                      <p className="mt-0.5 flex items-center gap-1 text-[10px] font-mono font-bold text-amber-300">
                        <Coins className="h-3 w-3 shrink-0 text-amber-400" />
                        <span className="truncate">
                          {frame.price === 0 ? 'Free' : frame.price.toLocaleString()}
                        </span>
                        {ownedFrame && !isEquipped && !isNone && (
                          <span className="ml-auto shrink-0 text-[8px] font-sans font-black uppercase tracking-wider text-emerald-300">
                            Owned
                          </span>
                        )}
                      </p>
                    )}
                  </div>

                  {isNone ? (
                    <button
                      type="button"
                      onClick={() => equipName('none')}
                      className="relative mt-2 w-full rounded-xl bg-white/[0.06] px-2.5 py-1.5 text-[10px] font-bold text-slate-200 ring-1 ring-white/10 transition-colors hover:bg-white/[0.12]"
                    >
                      {isEquipped ? 'Equipped' : 'Use'}
                    </button>
                  ) : ownedFrame ? (
                    <button
                      type="button"
                      onClick={() => equipName(frame.id)}
                      disabled={isEquipped}
                      className="relative mt-2 inline-flex w-full items-center justify-center gap-1 rounded-xl bg-amber-500 px-2.5 py-1.5 text-[10px] font-bold text-[#0B0D14] transition-colors hover:bg-amber-400 disabled:opacity-60"
                    >
                      {isEquipped ? (<><Check className="w-3 h-3" />Equipped</>) : 'Apply'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void buyNameFrame(frame.id, frame.price, frame.name)}
                      disabled={isBusy || !affordable || !currentUser}
                      className={`relative mt-2 inline-flex w-full items-center justify-center gap-1 rounded-xl px-2.5 py-1.5 text-[10px] font-bold transition-all ${
                        affordable && currentUser
                          ? 'bg-gradient-to-r from-fuchsia-500 to-violet-600 text-white hover:opacity-90'
                          : 'bg-white/[0.05] text-slate-400 ring-1 ring-white/10'
                      } disabled:opacity-60`}
                    >
                      <Coins className="w-3 h-3" />
                      {isBusy ? 'Buying…' : affordable ? 'Buy' : 'Not enough'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
