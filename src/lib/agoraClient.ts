import {
  checkSystemRequirements,
  createClient,
  createCustomAudioTrack,
  createCustomVideoTrack,
  resumeAudioContext,
  type IAgoraRTCClient,
  type IAgoraRTCRemoteUser,
  type ILocalAudioTrack,
  type ILocalVideoTrack,
} from 'agora-rtc-sdk-ng/esm';
import { toAgoraUid } from './agoraIds';

export type AgoraBroadcastState = 'connecting' | 'live' | 'ended';

export interface AgoraRoomHandle {
  publishStream: (stream: MediaStream | null) => Promise<void>;
  setAudioMuted: (muted: boolean) => Promise<void>;
  setVideoEnabled: (enabled: boolean) => Promise<void>;
  disconnect: () => Promise<void>;
}

export interface ConnectAgoraRoomOptions {
  appId: string;
  channel: string;
  token: string | null;
  /** Numeric Agora UID minted by the backend with the token. */
  uid: number;
  selfFirebaseUid: string;
  hostFirebaseUid: string;
  /** Firebase UID -> Agora numeric UID, for identifying the host and guests. */
  knownAgoraUids: Record<string, number>;
  onHostStream: (stream: MediaStream | null) => void;
  onGuestStream: (uid: string, stream: MediaStream | null) => void;
  onPeerCount?: (count: number) => void;
  onBroadcastState?: (state: AgoraBroadcastState) => void;
}

function buildRemoteStream(user: IAgoraRTCRemoteUser): MediaStream | null {
  const tracks: MediaStreamTrack[] = [];
  const audio = user.audioTrack?.getMediaStreamTrack();
  const video = user.videoTrack?.getMediaStreamTrack();
  if (audio) tracks.push(audio);
  if (video) tracks.push(video);
  return tracks.length > 0 ? new MediaStream(tracks) : null;
}

/**
 * Connects a multi-guest room to Agora RTC (communication profile).
 *
 * Local tracks wrap the existing MediaStream from `mediaProvider`, so device
 * preferences, quality, mic mute, camera toggle and wake-lock remain owned by
 * the view. `disconnect()` always calls `client.leave()` and is idempotent.
 */
export async function connectAgoraRoom(
  options: ConnectAgoraRoomOptions
): Promise<AgoraRoomHandle> {
  const {
    appId,
    channel,
    token,
    uid,
    selfFirebaseUid,
    hostFirebaseUid,
    knownAgoraUids,
    onHostStream,
    onGuestStream,
    onPeerCount,
    onBroadcastState,
  } = options;

  if (!checkSystemRequirements()) {
    throw new Error('Agora RTC is not supported in this browser/WebView.');
  }

  const client: IAgoraRTCClient = createClient({ mode: 'rtc', codec: 'vp8' });
  let disconnected = false;
  let publishedStream: MediaStream | null = null;
  let localAudioTrack: ILocalAudioTrack | null = null;
  let localVideoTrack: ILocalVideoTrack | null = null;
  let publishChain: Promise<void> = Promise.resolve();

  const reverseUids = new Map<number, string>();
  for (const [firebaseUid, agoraUid] of Object.entries(knownAgoraUids)) {
    reverseUids.set(agoraUid, firebaseUid);
  }
  reverseUids.set(uid, selfFirebaseUid);
  reverseUids.set(toAgoraUid(hostFirebaseUid), hostFirebaseUid);

  const resolveFirebaseUid = (agoraUid: number): string =>
    reverseUids.get(agoraUid) ?? `agora-${agoraUid}`;

  const emitUser = (user: IAgoraRTCRemoteUser) => {
    if (disconnected) return;
    const numericUid = Number(user.uid);
    const firebaseUid = resolveFirebaseUid(numericUid);
    if (firebaseUid === selfFirebaseUid) return;
    const stream = buildRemoteStream(user);
    if (firebaseUid === hostFirebaseUid) {
      onHostStream(stream);
      if (stream) onBroadcastState?.('live');
    } else {
      onGuestStream(firebaseUid, stream);
    }
  };

  const clearUser = (agoraUid: number) => {
    if (disconnected) return;
    const firebaseUid = resolveFirebaseUid(agoraUid);
    if (firebaseUid === selfFirebaseUid) return;
    if (firebaseUid === hostFirebaseUid) onHostStream(null);
    else onGuestStream(firebaseUid, null);
  };

  const updatePeerCount = () => {
    if (!disconnected) onPeerCount?.(client.remoteUsers.length);
  };

  client.on('user-joined', () => {
    updatePeerCount();
  });

  client.on('user-published', (user, mediaType) => {
    if (disconnected || mediaType === 'datachannel') return;
    void (async () => {
      try {
        await client.subscribe(user, mediaType);
        if (disconnected) return;
        if (mediaType === 'audio') {
          user.audioTrack?.play();
        }
        emitUser(user);
      } catch {
        // A peer may leave or mute while the subscription is in flight.
      }
    })();
  });

  client.on('user-unpublished', (user) => {
    emitUser(user);
  });

  client.on('user-left', (user) => {
    clearUser(Number(user.uid));
    updatePeerCount();
  });

  client.on('connection-state-change', (state) => {
    if (disconnected) return;
    if (state === 'CONNECTED') onBroadcastState?.('live');
    else if (state === 'RECONNECTING' || state === 'CONNECTING') onBroadcastState?.('connecting');
    else onBroadcastState?.('ended');
  });

  // Autoplay blocking: resume Agora's audio context on the next user gesture
  // instead of leaving remote participants silent.
  const resumeAudio = () => {
    void resumeAudioContext().catch(() => {});
  };
  document.addEventListener('pointerdown', resumeAudio, true);
  document.addEventListener('keydown', resumeAudio, true);

  onBroadcastState?.('connecting');
  try {
    await client.join(appId, channel, token, uid);
  } catch (err) {
    disconnected = true;
    client.removeAllListeners();
    document.removeEventListener('pointerdown', resumeAudio, true);
    document.removeEventListener('keydown', resumeAudio, true);
    throw err;
  }

  if (disconnected) {
    await client.leave().catch(() => {});
    document.removeEventListener('pointerdown', resumeAudio, true);
    document.removeEventListener('keydown', resumeAudio, true);
    return {
      publishStream: async () => {},
      setAudioMuted: async () => {},
      setVideoEnabled: async () => {},
      disconnect: async () => {},
    };
  }

  // Emit peers already publishing when we joined.
  client.remoteUsers.forEach((user) => {
    if (user.hasAudio || user.hasVideo) emitUser(user);
  });
  updatePeerCount();

  const unpublishAll = async () => {
    // Do not call track.stop() on custom tracks: that would stop the shared
    // MediaStream owned by mediaProvider (camera/mic preview).
    localAudioTrack = null;
    localVideoTrack = null;
    publishedStream = null;
    try {
      await client.unpublish();
    } catch {
      // ignore unpublish errors on teardown
    }
  };

  const publishStream = (stream: MediaStream | null): Promise<void> => {
    publishChain = publishChain.then(async () => {
      if (disconnected) return;
      if (stream === publishedStream) return;
      await unpublishAll();
      if (!stream || disconnected) return;
      publishedStream = stream;
      const audioTrack = stream.getAudioTracks()[0];
      const videoTrack = stream.getVideoTracks()[0];
      if (audioTrack) {
        localAudioTrack = createCustomAudioTrack({ mediaStreamTrack: audioTrack });
      }
      if (videoTrack) {
        localVideoTrack = createCustomVideoTrack({
          mediaStreamTrack: videoTrack,
          bitrateMax: 1200,
        });
      }
      const tracks = [localAudioTrack, localVideoTrack].filter(
        (t): t is ILocalAudioTrack | ILocalVideoTrack => Boolean(t)
      );
      if (tracks.length > 0) {
        try {
          await client.publish(tracks);
        } catch {
          // Ignore publish failures (e.g. role/permission revoked mid-call).
        }
      }
    });
    return publishChain;
  };

  const setAudioMuted = async (muted: boolean) => {
    if (!localAudioTrack || disconnected) return;
    try {
      await localAudioTrack.setEnabled(!muted);
    } catch {
      // Track may have been unpublished concurrently.
    }
  };

  const setVideoEnabled = async (enabled: boolean) => {
    if (!localVideoTrack || disconnected) return;
    try {
      await localVideoTrack.setEnabled(enabled);
    } catch {
      // Track may have been unpublished concurrently.
    }
  };

  const disconnect = async (): Promise<void> => {
    if (disconnected) return;
    disconnected = true;
    document.removeEventListener('pointerdown', resumeAudio, true);
    document.removeEventListener('keydown', resumeAudio, true);
    client.removeAllListeners();
    localAudioTrack = null;
    localVideoTrack = null;
    publishedStream = null;
    try {
      await client.leave();
    } catch {
      // leave() is idempotent; never let teardown throw.
    }
  };

  return { publishStream, setAudioMuted, setVideoEnabled, disconnect };
}
