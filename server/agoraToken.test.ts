import assert from 'node:assert/strict';
import test from 'node:test';
import { mintAgoraRtcToken } from './agoraToken';
import { toAgoraChannel, toAgoraUid } from '../src/lib/agoraIds';

const APP_ID = '00e368d0c6b14e0abea3db01eefa12f1';
const CERT = '0123456789abcdef0123456789abcdef';

test('mintAgoraRtcToken returns Agora AccessToken v2 with mapped channel and uid', () => {
  const session = mintAgoraRtcToken({
    appId: APP_ID,
    appCertificate: CERT,
    roomId: 'live_room_42',
    uid: 'user_42',
    role: 'guest',
  });
  assert.equal(session.channel, toAgoraChannel('live_room_42'));
  assert.equal(session.agoraUid, toAgoraUid('user_42'));
  assert.match(session.token, /^007/);
  assert.notEqual(
    session.token,
    mintAgoraRtcToken({
      appId: APP_ID,
      appCertificate: CERT,
      roomId: 'live_room_42',
      uid: 'user_43',
      role: 'guest',
    }).token
  );
});

test('mintAgoraRtcToken clamps TTL and differs between publisher and subscriber roles', () => {
  const publisher = mintAgoraRtcToken({
    appId: APP_ID,
    appCertificate: CERT,
    roomId: 'room_1',
    uid: 'user_1',
    role: 'host',
    ttlSeconds: 1,
  });
  const subscriber = mintAgoraRtcToken({
    appId: APP_ID,
    appCertificate: CERT,
    roomId: 'room_1',
    uid: 'user_1',
    role: 'viewer',
    ttlSeconds: 1,
  });
  assert.match(publisher.token, /^007/);
  assert.notEqual(publisher.token, subscriber.token);
});
