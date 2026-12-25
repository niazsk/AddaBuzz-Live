import { createRequire } from 'node:module';
import { toAgoraChannel, toAgoraUid } from '../src/lib/agoraIds';

// agora-token is CommonJS with a computed module.exports object; load via
// createRequire so both tsx and Node's native ESM loader resolve it reliably.
const require = createRequire(import.meta.url);
const { RtcRole, RtcTokenBuilder } = require('agora-token') as typeof import('agora-token');

export type AgoraMediaRole = 'host' | 'guest' | 'viewer';

export interface MintAgoraTokenParams {
  appId: string;
  appCertificate: string;
  roomId: string;
  uid: string;
  role: AgoraMediaRole;
  ttlSeconds?: number;
}

export interface MintedAgoraSession {
  channel: string;
  agoraUid: number;
  token: string;
}

const DEFAULT_TTL_SECONDS = 3600;
const MIN_TTL_SECONDS = 300;
const MAX_TTL_SECONDS = 86400;

/** Mints an Agora RTC access-token v2 entirely server-side. */
export function mintAgoraRtcToken(params: MintAgoraTokenParams): MintedAgoraSession {
  const ttl = Math.min(
    MAX_TTL_SECONDS,
    Math.max(MIN_TTL_SECONDS, Math.floor(params.ttlSeconds ?? DEFAULT_TTL_SECONDS))
  );
  const channel = toAgoraChannel(params.roomId);
  const agoraUid = toAgoraUid(params.uid);
  const role = params.role === 'viewer' ? RtcRole.SUBSCRIBER : RtcRole.PUBLISHER;
  const token = RtcTokenBuilder.buildTokenWithUid(
    params.appId,
    params.appCertificate,
    channel,
    agoraUid,
    role,
    ttl,
    ttl
  );
  return { channel, agoraUid, token };
}
