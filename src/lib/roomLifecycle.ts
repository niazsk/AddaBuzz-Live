export const SUPPORTED_SEAT_COUNTS = [7, 15, 24] as const;
// Older rooms may still carry these capacities; they are kept readable so
// existing rooms are not disrupted.
const LEGACY_SEAT_COUNTS = [8, 12, 14, 16, 18, 20, 26] as const;

/** Multi-guest capacity is restricted to the supported grid sizes. */
export const normalizeSeatCount = (value: unknown): number => {
  const n = Number(value);
  if ((SUPPORTED_SEAT_COUNTS as readonly number[]).includes(n)) return n;
  if ((LEGACY_SEAT_COUNTS as readonly number[]).includes(n)) return n;
  return 8;
};

export function buildClearedSeatPayload<T>(updatedAt: T) {
  return {
    status: 'AVAILABLE' as const,
    occupantUid: '',
    occupantName: '',
    occupantUsername: '',
    occupantAvatarColor: '#6366F1',
    occupantFrameId: '',
    isLocked: false,
    isMuted: false,
    isSpeaking: false,
    updatedAt,
  };
}

export interface RoomDocSnapshot {
  exists: boolean;
  data: { status?: unknown; seatCount?: unknown } | undefined;
}

export interface SeatDocSnapshot<TRef> {
  exists: boolean;
  ref: TRef;
}

export interface EndLiveRoomTxAdapter<TRef, TTimestamp> {
  getRoom: () => Promise<RoomDocSnapshot>;
  getSeat: (seatNumber: number) => Promise<SeatDocSnapshot<TRef>>;
  updateRoom: (payload: { status: 'ENDED'; updatedAt: TTimestamp }) => void;
  updateSeat: (ref: TRef, payload: ReturnType<typeof buildClearedSeatPayload<TTimestamp>>) => void;
  timestamp: () => TTimestamp;
}

/**
 * Pure transactional state transition for ending a live room and resetting all
 * existing guest seats back to AVAILABLE.
 */
export async function endLiveRoomInTx<TRef, TTimestamp>(
  adapter: EndLiveRoomTxAdapter<TRef, TTimestamp>
): Promise<{ ended: boolean; clearedSeats: number }> {
  const roomSnap = await adapter.getRoom();
  if (!roomSnap.exists) {
    throw new Error('Live room not found.');
  }
  const roomData = roomSnap.data ?? {};
  if (roomData.status !== 'LIVE') {
    return { ended: false, clearedSeats: 0 };
  }

  const seatCount = normalizeSeatCount(roomData.seatCount);
  const seatSnapshots = await Promise.all(
    Array.from({ length: seatCount }, (_, index) => adapter.getSeat(index + 1))
  );

  const ts = adapter.timestamp();
  adapter.updateRoom({ status: 'ENDED', updatedAt: ts });

  let clearedSeats = 0;
  for (const seatSnap of seatSnapshots) {
    if (!seatSnap.exists) continue;
    adapter.updateSeat(seatSnap.ref, buildClearedSeatPayload(ts));
    clearedSeats += 1;
  }

  return { ended: true, clearedSeats };
}
