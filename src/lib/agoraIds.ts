/**
 * Deterministic client/server ID mapping for Agora RTC.
 *
 * Agora RTC requires a 32-bit unsigned integer UID (1 .. 2^32 - 1) and a
 * channel name shorter than 64 bytes from a restricted character set. Firebase
 * UIDs and room IDs do not satisfy either constraint, so both are mapped
 * deterministically on the server (when minting the token) and in the client
 * adapter (when identifying remote participants).
 */

export function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function toAgoraUid(uid: string): number {
  const hash = fnv1a32(`addabuzz:agora-uid:${uid}`);
  // 0 and 0xFFFFFFFF are reserved by Agora; remap to a safe positive integer.
  return hash === 0 || hash === 0xffffffff ? 1 : hash;
}

const AGORA_CHANNEL_MAX_BYTES = 63;
const AGORA_CHANNEL_ALLOWED = /^[A-Za-z0-9 !#$%&()+\-:;<=>?.@[\]^_{}|~,]+$/;

export function toAgoraChannel(roomId: string): string {
  if (
    roomId.length > 0 &&
    roomId.length <= AGORA_CHANNEL_MAX_BYTES &&
    AGORA_CHANNEL_ALLOWED.test(roomId)
  ) {
    return roomId;
  }
  const suffix = fnv1a32(`addabuzz:agora-channel:${roomId}`).toString(36);
  const prefix = roomId
    .replace(/[^A-Za-z0-9_-]/g, '')
    .slice(0, AGORA_CHANNEL_MAX_BYTES - suffix.length - 3);
  return `ab_${prefix}_${suffix}`.slice(0, AGORA_CHANNEL_MAX_BYTES);
}
