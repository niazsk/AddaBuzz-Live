import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClearedSeatPayload,
  endLiveRoomInTx,
  normalizeSeatCount,
  SUPPORTED_SEAT_COUNTS,
} from './roomLifecycle';

test('normalizeSeatCount accepts supported counts and defaults others to 8', () => {
  for (const count of SUPPORTED_SEAT_COUNTS) {
    assert.equal(normalizeSeatCount(count), count);
  }
  assert.equal(normalizeSeatCount(undefined), 8);
  assert.equal(normalizeSeatCount(null), 8);
  assert.equal(normalizeSeatCount(4), 8);
  assert.equal(normalizeSeatCount(99), 8);
  assert.equal(normalizeSeatCount('16'), 16);
});

test('endLiveRoomInTx throws when room does not exist', async () => {
  await assert.rejects(
    () =>
      endLiveRoomInTx({
        getRoom: async () => ({ exists: false, data: undefined }),
        getSeat: async () => ({ exists: false, ref: 'unused' }),
        updateRoom: () => {
          throw new Error('should not update');
        },
        updateSeat: () => {
          throw new Error('should not update');
        },
        timestamp: () => 'TS',
      }),
    /Live room not found\./
  );
});

test('endLiveRoomInTx is a no-op when room is already ENDED', async () => {
  let roomUpdated = false;
  let seatUpdated = false;

  const result = await endLiveRoomInTx({
    getRoom: async () => ({ exists: true, data: { status: 'ENDED', seatCount: 8 } }),
    getSeat: async () => ({ exists: true, ref: 'seat' }),
    updateRoom: () => {
      roomUpdated = true;
    },
    updateSeat: () => {
      seatUpdated = true;
    },
    timestamp: () => 'TS',
  });

  assert.deepEqual(result, { ended: false, clearedSeats: 0 });
  assert.equal(roomUpdated, false);
  assert.equal(seatUpdated, false);
});

test('endLiveRoomInTx marks LIVE room ENDED and clears existing seats only', async () => {
  const roomUpdates: Array<{ status: 'ENDED'; updatedAt: string }> = [];
  const seatUpdates: Array<{ ref: string; payload: ReturnType<typeof buildClearedSeatPayload<string>> }> = [];
  const existingSeats = new Set([1, 2, 5, 12]);

  const result = await endLiveRoomInTx<string, string>({
    getRoom: async () => ({ exists: true, data: { status: 'LIVE', seatCount: 12 } }),
    getSeat: async (seatNumber) => ({
      exists: existingSeats.has(seatNumber),
      ref: `seat_${seatNumber}`,
    }),
    updateRoom: (payload) => roomUpdates.push(payload),
    updateSeat: (ref, payload) => seatUpdates.push({ ref, payload }),
    timestamp: () => 'SERVER_TS',
  });

  assert.deepEqual(result, { ended: true, clearedSeats: 4 });
  assert.deepEqual(roomUpdates, [{ status: 'ENDED', updatedAt: 'SERVER_TS' }]);
  assert.deepEqual(
    seatUpdates.map((u) => u.ref),
    ['seat_1', 'seat_2', 'seat_5', 'seat_12']
  );
  for (const update of seatUpdates) {
    assert.deepEqual(update.payload, buildClearedSeatPayload('SERVER_TS'));
  }
});
