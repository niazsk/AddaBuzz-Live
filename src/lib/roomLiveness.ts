import type { LiveRoom } from '../types/app';

/**
 * Live-room liveness is judged from the host heartbeat (`updatedAt`, bumped
 * every 30s while hosting). Android/WebView backgrounding can pause those
 * timers, so the window allows generous slack before a room is treated as
 * stale. Home/Discover, Admin and any other surface must use this one rule so
 * they never disagree about which rooms are actually live.
 */
export const ROOM_HEARTBEAT_WINDOW_MS = 5 * 60 * 1000;

export type RoomLivenessInput = Pick<LiveRoom, 'status' | 'lastHeartbeatMs'>;

export function roomHeartbeatAgeMs(room: RoomLivenessInput, now = Date.now()): number {
  return Math.max(0, now - room.lastHeartbeatMs);
}

export function isRoomLiveNow(room: RoomLivenessInput, now = Date.now()): boolean {
  return room.status === 'LIVE' && roomHeartbeatAgeMs(room, now) < ROOM_HEARTBEAT_WINDOW_MS;
}

/** A room still marked LIVE in the DB but with no recent host heartbeat. */
export function isStaleLiveRoom(room: RoomLivenessInput, now = Date.now()): boolean {
  return room.status === 'LIVE' && !isRoomLiveNow(room, now);
}
