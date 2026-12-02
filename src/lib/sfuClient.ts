import {
  ConnectionState,
  LocalTrackPublication,
  RemoteParticipant,
  RemoteTrack,
  Room,
  RoomEvent,
} from 'livekit-client';

export interface SfuRoomHandle {
  publishStream: (stream: MediaStream | null) => Promise<void>;
  disconnect: () => void;
}

export interface ConnectSfuRoomOptions {
  url: string;
  token: string;
  hostUid: string;
  selfUid: string;
  onHostStream: (stream: MediaStream | null) => void;
  onGuestStream: (uid: string, stream: MediaStream | null) => void;
  onPeerCount?: (count: number) => void;
  onBroadcastState?: (state: 'connecting' | 'live' | 'ended') => void;
}

function buildParticipantStream(participant: RemoteParticipant): MediaStream | null {
  const tracks: MediaStreamTrack[] = [];
  participant.trackPublications.forEach((pub) => {
    const mediaTrack = pub.track?.mediaStreamTrack;
    if (mediaTrack) tracks.push(mediaTrack);
  });
  return tracks.length > 0 ? new MediaStream(tracks) : null;
}

export async function connectSfuRoom(
  options: ConnectSfuRoomOptions
): Promise<SfuRoomHandle> {
  const {
    url,
    token,
    hostUid,
    selfUid,
    onHostStream,
    onGuestStream,
    onPeerCount,
    onBroadcastState,
  } = options;

  const room = new Room({
    adaptiveStream: true,
    dynacast: true,
  });

  let disconnected = false;
  let publishedTracks: LocalTrackPublication[] = [];
  let publishedStream: MediaStream | null = null;

  const emitParticipantStream = (participant: RemoteParticipant) => {
    if (disconnected || participant.identity === selfUid) return;
    const stream = buildParticipantStream(participant);
    if (participant.identity === hostUid) {
      onHostStream(stream);
      if (stream) onBroadcastState?.('live');
    } else {
      onGuestStream(participant.identity, stream);
    }
  };

  const clearParticipantStream = (identity: string) => {
    if (identity === selfUid) return;
    if (identity === hostUid) {
      onHostStream(null);
    } else {
      onGuestStream(identity, null);
    }
  };

  const updatePeerCount = () => {
    if (!disconnected) {
      onPeerCount?.(room.remoteParticipants.size);
    }
  };

  room.on(RoomEvent.ConnectionStateChanged, (state) => {
    if (disconnected) return;
    if (state === ConnectionState.Connected) {
      onBroadcastState?.('live');
    } else if (state === ConnectionState.Disconnected) {
      onBroadcastState?.('ended');
    } else {
      onBroadcastState?.('connecting');
    }
  });

  room.on(RoomEvent.ParticipantConnected, () => {
    updatePeerCount();
  });

  room.on(RoomEvent.ParticipantDisconnected, (participant) => {
    clearParticipantStream(participant.identity);
    updatePeerCount();
  });

  room.on(
    RoomEvent.TrackSubscribed,
    (_track: RemoteTrack, _pub, participant: RemoteParticipant) => {
      emitParticipantStream(participant);
    }
  );

  room.on(
    RoomEvent.TrackUnsubscribed,
    (_track: RemoteTrack, _pub, participant: RemoteParticipant) => {
      emitParticipantStream(participant);
    }
  );

  onBroadcastState?.('connecting');
  await room.connect(url, token);

  if (disconnected) {
    await room.disconnect();
    return {
      publishStream: async () => {},
      disconnect: () => {},
    };
  }

  // Emit any tracks already present upon joining
  room.remoteParticipants.forEach((participant) => {
    emitParticipantStream(participant);
  });
  updatePeerCount();

  const unpublishAll = async () => {
    const current = publishedTracks;
    publishedTracks = [];
    publishedStream = null;
    for (const pub of current) {
      if (pub.track) {
        try {
          await room.localParticipant.unpublishTrack(pub.track, false);
        } catch {
          // ignore unpublish errors on teardown
        }
      }
    }
  };

  const publishStream = async (stream: MediaStream | null) => {
    if (disconnected) return;
    if (stream === publishedStream) return;
    await unpublishAll();
    if (!stream || disconnected) return;
    publishedStream = stream;
    const pubs: LocalTrackPublication[] = [];
    for (const track of stream.getTracks()) {
      try {
        const pub = await room.localParticipant.publishTrack(track, {
          stopMicTrackOnMute: false,
        });
        pubs.push(pub);
      } catch {
        // ignore if participant lacks publish permission or room closed
      }
    }
    publishedTracks = pubs;
  };

  const disconnect = () => {
    if (disconnected) return;
    disconnected = true;
    void unpublishAll().finally(() => {
      void room.disconnect();
    });
  };

  return { publishStream, disconnect };
}
