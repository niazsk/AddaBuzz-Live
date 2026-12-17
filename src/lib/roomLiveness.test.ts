import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ROOM_HEARTBEAT_WINDOW_MS,
  isRoomLiveNow,
  isStaleLiveRoom,
} from './roomLiveness';

const now = 1_700_000_000_000;

test('a LIVE room with a fresh heartbeat is live', () => {
  assert.equal(isRoomLiveNow({ status: 'LIVE', lastHeartbeatMs: now - 30_000 }, now), true);
});

test('a LIVE room without a heartbeat inside the window is stale', () => {
  const room = { status: 'LIVE' as const, lastHeartbeatMs: now - ROOM_HEARTBEAT_WINDOW_MS - 1 };
  assert.equal(isRoomLiveNow(room, now), false);
  assert.equal(isStaleLiveRoom(room, now), true);
});

test('an ENDED room is never live even with a fresh heartbeat', () => {
  const room = { status: 'ENDED' as const, lastHeartbeatMs: now };
  assert.equal(isRoomLiveNow(room, now), false);
  assert.equal(isStaleLiveRoom(room, now), false);
});
